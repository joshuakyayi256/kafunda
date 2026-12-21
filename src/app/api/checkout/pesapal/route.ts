/**
 * /api/checkout/pesapal - Pesapal Payment Initialization
 * --------------------------------------------------------
 * Server-side only. Trusts NO pricing data from the client.
 * Delivery: if the customer pinned a location, the fee is recomputed HERE
 * from the coordinates (src/lib/delivery.ts) and charged with the order.
 * Orders whose goods subtotal clears FREE_DELIVERY_THRESHOLD_UGX ship free —
 * the distance/store info is kept for the rider but the fee is zeroed.
 * If there's no pin (or the quote engine can't price it), the fee falls
 * back to being quoted per location on the confirmation call, so the
 * amount sent to Pesapal is the goods subtotal only.
 */

import { NextRequest, NextResponse, after } from "next/server";
import { cancelStalePesapalOrdersThrottled, saveTrackingIdOnOrder } from "@/lib/staleOrders";
import { getProductsByIds } from "@/lib/api";
import { PESAPAL_SURCHARGE_RATE, qualifiesForFreeDelivery } from "@/lib/constants";
import { orderNoteWithGift } from "@/lib/campaign";
import { getDeliveryQuote, isInUganda, type DeliveryQuote } from "@/lib/delivery";

// -- Constants --------------------------------------------------------------

const PESAPAL_BASE = "https://pay.pesapal.com/v3";
const IDEMPOTENCY_TTL_MS = 60 * 60 * 1000; // 1 hour

const WC_HOSTNAME = (process.env.NEXT_PUBLIC_WORDPRESS_API_URL || "https://kafundawines.com")
  .replace(/\/graphql\/?$/, "")
  .replace(/^https?:\/\//, "");
const ORIGIN_IP = process.env.WP_ORIGIN_IP;
const WC_BASE   = ORIGIN_IP ? `http://${ORIGIN_IP}` : `https://${WC_HOSTNAME}`;
const WC_HEADERS: Record<string, string> = ORIGIN_IP ? { Host: WC_HOSTNAME } : {};
const BASE_URL  = process.env.NEXT_PUBLIC_BASE_URL || "https://shop.kafundawines.com";

// -- Types ------------------------------------------------------------------

interface IncomingCartItem {
  id: string;
  quantity: number;
}

interface IncomingCustomer {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  /** Pinned delivery coordinates from the checkout map (optional). */
  location?: { lat: number; lng: number } | null;
  /** Reverse-geocoded label for the pin (rider context / Woo city). */
  locationLabel?: string;
  notes?: string;
}

interface CheckoutPayload {
  customer: IncomingCustomer;
  cart: IncomingCartItem[];
  idempotencyKey?: string;
  /**
   * True when the customer is paying inside the on-page modal, in which case
   * Pesapal must return them to the lightweight /checkout/pesapal-return page
   * (which signals the parent window) rather than the standalone success page.
   */
  embedded?: boolean;
}

interface VerifiedLine {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

interface IdempotencyEntry {
  wcOrderId: number;
  redirectUrl: string;
  trackingId: string;
  merchantRef: string;
  amount: number;
  createdAt: number;
}

/** Subset of Pesapal's SubmitOrderRequest response we actually use. */
interface PesapalSubmitResponse {
  redirect_url?: string;
  order_tracking_id?: string;
  merchant_reference?: string;
  message?: string;
  status?: string;
  error?: { message?: string; code?: string; error_type?: string };
}

// -- In-memory caches -------------------------------------------------------
const idempotencyCache = new Map<string, IdempotencyEntry>();
let cachedIpnId: string | null = null;

function purgeExpiredIdempotency() {
  const now = Date.now();
  for (const [key, entry] of idempotencyCache.entries()) {
    if (now - entry.createdAt > IDEMPOTENCY_TTL_MS) idempotencyCache.delete(key);
  }
}

// -- Error class for user-facing validation issues -------------------------

class CheckoutError extends Error {
  constructor(message: string, public status: number = 400, public productId?: string) {
    super(message);
    this.name = "CheckoutError";
  }
}

// -- Helpers ----------------------------------------------------------------

/**
 * Pesapal tokens live ~5 minutes. Reusing one on a warm server skips a whole
 * round trip to Pesapal, so the payment window opens noticeably faster for
 * every customer after the first. Refreshed 60s before it expires.
 */
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getPesapalToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  const token = await requestPesapalToken();
  return token;
}

async function requestPesapalToken(): Promise<string> {
  const key = process.env.PESAPAL_CONSUMER_KEY;
  const secret = process.env.PESAPAL_CONSUMER_SECRET;
  if (!key || !secret) throw new Error("Missing Pesapal credentials.");

  const res = await fetch(`${PESAPAL_BASE}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ consumer_key: key, consumer_secret: secret }),
  });

  const text = await res.text();

  if (!res.ok) {
    console.error("[Pesapal] Token request non-OK:", res.status, text.slice(0, 1500));
    throw new Error(`Pesapal token request failed (${res.status}): ${text.slice(0, 200)}`);
  }

  let data: {
    token?: string;
    expiryDate?: string;
    error?: { message?: string; code?: string; error_type?: string };
    message?: string;
    status?: string;
  };
  try {
    data = JSON.parse(text);
  } catch {
    console.error("[Pesapal] Token response not JSON:", text.slice(0, 1500));
    throw new Error("Pesapal returned a non-JSON token response.");
  }

  if (!data.token) {
    const reason =
      data.message ||
      data.error?.message ||
      JSON.stringify(data).slice(0, 300);
    throw new Error(`Pesapal token refused: ${reason}`);
  }

  // expiryDate is an ISO time; fall back to 4 minutes if it's missing or odd.
  const expiry = data.expiryDate ? Date.parse(data.expiryDate) : NaN;
  const lifetime = Number.isFinite(expiry) ? expiry - Date.now() : 4 * 60_000;
  cachedToken = { token: data.token, expiresAt: Date.now() + Math.min(Math.max(lifetime - 60_000, 0), 4 * 60_000) };
  return data.token;
}

async function getOrRegisterIpnId(token: string): Promise<string> {
  // Prefer a pre-registered IPN id from the environment. Registering on every
  // cold start (the old behaviour) piles up duplicate IPN registrations on
  // Pesapal because serverless memory does not persist. Register once and set
  // PESAPAL_IPN_ID in Vercel.
  const fromEnv = process.env.PESAPAL_IPN_ID;
  if (fromEnv) return fromEnv;

  if (cachedIpnId) return cachedIpnId;

  const ipnUrl = `${BASE_URL}/api/checkout/pesapal/ipn`;
  const res = await fetch(`${PESAPAL_BASE}/api/URLSetup/RegisterIPN`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ url: ipnUrl, ipn_notification_type: "GET" }),
  });

  if (!res.ok) throw new Error(`Pesapal IPN registration failed (${res.status}).`);

  const data = await res.json();
  const id = (data.ipn_id || data.notification_id || "") as string;
  if (!id) throw new Error("Pesapal did not return an IPN id.");

  cachedIpnId = id;
  return id;
}

function validateCustomer(customer: IncomingCustomer): void {
  if (!customer) throw new CheckoutError("Customer details required.");
  if (!customer.firstName?.trim()) {
    throw new CheckoutError("Name required.");
  }
  if (!customer.phone?.trim()) throw new CheckoutError("Phone number required.");

  const cleanPhone = customer.phone.replace(/[\s-]/g, "");
  if (!/^(\+?256|0)?[7][0-9]{8}$/.test(cleanPhone)) {
    throw new CheckoutError("Invalid Ugandan phone number.");
  }
  // Email is optional (receipt only) — but if given it must be valid.
  if (customer.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
    throw new CheckoutError("That email address doesn't look right.");
  }
  if (!customer.address?.trim()) throw new CheckoutError("Delivery address required.");

  // Location pin is optional, but if present it must be sane coordinates —
  // garbage here would feed the fee calculation.
  if (customer.location) {
    const { lat, lng } = customer.location;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInUganda(lat, lng)) {
      throw new CheckoutError("Invalid delivery location pin.");
    }
  }
}

/**
 * Re-fetch the whole cart from WooCommerce in ONE batched request and compute
 * trusted totals. Uses getProductsByIds (products?include=...) -- the same
 * query shape the catalogue uses -- which fixes the false "no longer
 * available" errors caused by the WAF blocking the per-id path form.
 */
async function verifyCartAndPrice(
  cart: IncomingCartItem[]
): Promise<{ lines: VerifiedLine[]; subtotal: number }> {
  if (!cart || !Array.isArray(cart) || cart.length === 0) {
    throw new CheckoutError("Cart is empty.");
  }
  if (cart.length > 100) {
    throw new CheckoutError("Cart too large.");
  }

  const wanted = cart.map((item) => {
    if (!item.id) throw new CheckoutError("Invalid cart line: missing product id.");
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      throw new CheckoutError(`Invalid quantity for product ${item.id}.`);
    }
    return { id: String(item.id), quantity };
  });

  let products;
  try {
    products = await getProductsByIds(wanted.map((w) => w.id));
  } catch (err) {
    console.error("[Pesapal] Cart verification fetch failed:", err);
    throw new CheckoutError(
      "We could not reach the product catalogue just now. Please try again in a moment.",
      503
    );
  }

  const byId = new Map(products.map((p) => [String(p.id), p]));

  const lines: VerifiedLine[] = [];
  let subtotal = 0;

  for (const w of wanted) {
    const product = byId.get(w.id);
    if (!product) throw new CheckoutError("Something in your cart is no longer available.", 409, w.id);
    if (!product.in_stock) throw new CheckoutError(`"${product.name}" is out of stock.`, 409, w.id);
    if (product.price_ugx <= 0) throw new CheckoutError(`"${product.name}" has invalid pricing.`);

    const lineTotal = product.price_ugx * w.quantity;
    subtotal += lineTotal;

    lines.push({
      id: w.id,
      name: product.name,
      unitPrice: product.price_ugx,
      quantity: w.quantity,
      lineTotal,
    });
  }

  return { lines, subtotal };
}

/**
 * Quote the delivery fee from the pinned coordinates. AUTHORITATIVE — the
 * figure the client displayed is ignored. Returns null when the customer
 * didn't pin a location or the engine can't price it (out of range, Mapbox
 * down): in those cases NO fee is charged and the fare is settled on the
 * confirmation call, exactly like the previous flow.
 */
async function quoteDeliveryFee(
  customer: IncomingCustomer
): Promise<DeliveryQuote | null> {
  if (!customer.location) return null;
  try {
    const result = await getDeliveryQuote(customer.location.lat, customer.location.lng);
    if (result.ok) return result.quote;
    console.warn(`[Pesapal] Delivery quote fell back to call (${result.reason}).`);
    return null;
  } catch (err) {
    console.error("[Pesapal] Delivery quote error:", err);
    return null;
  }
}

/** City label for Woo / Pesapal: pin label > "Kampala". Woo caps city length. */
function cityLabel(customer: IncomingCustomer): string {
  const label = customer.locationLabel?.trim();
  return label ? label.slice(0, 90) : "Kampala";
}

async function createWooOrder(
  customer: IncomingCustomer,
  lines: VerifiedLine[],
  delivery: DeliveryQuote | null,
  surcharge: number,
  idempotencyKey: string | undefined,
  freeDelivery: boolean
): Promise<number> {
  const wcKey = process.env.WC_CONSUMER_KEY || process.env.WP_APP_USER;
  const wcSecret = process.env.WC_CONSUMER_SECRET || process.env.WP_APP_PASS;
  if (!wcKey || !wcSecret) {
    const state = {
      WC_CONSUMER_KEY:    !!process.env.WC_CONSUMER_KEY,
      WC_CONSUMER_SECRET: !!process.env.WC_CONSUMER_SECRET,
      WP_APP_USER:        !!process.env.WP_APP_USER,
      WP_APP_PASS:        !!process.env.WP_APP_PASS,
    };
    console.error("[Pesapal] WC creds state:", state);
    throw new Error(`Missing WC creds. State: ${JSON.stringify(state)}`);
  }

  const feeLines: { name: string; total: string }[] = [];
  // Delivery fee (when auto-quoted from the pin) is recorded as a fee line so
  // the Woo order total exactly matches the amount charged via Pesapal. When
  // the order qualifies for free delivery the distance/store stay in the pin
  // metadata for the rider but the CHARGE is zeroed, so the Woo total still reconciles with
  // the Pesapal amount. When there's no quote, the fee is settled on the call.
  if (delivery) {
    feeLines.push({
      name: freeDelivery ? "Free delivery" : "Delivery",
      total: freeDelivery ? "0" : delivery.feeUgx.toString(),
    });
  }
  if (surcharge > 0) {
    feeLines.push({ name: "Online payment charge (3.5%)", total: surcharge.toString() });
  }

  const metaData: { key: string; value: string }[] = [];
  if (idempotencyKey) {
    metaData.push({ key: "_kafunda_idempotency_key", value: idempotencyKey });
  }
  if (customer.location) {
    metaData.push({
      key: "_kafunda_delivery_pin",
      value: JSON.stringify({
        lat: customer.location.lat,
        lng: customer.location.lng,
        label: customer.locationLabel || "",
        distanceKm: delivery?.distanceKm ?? null,
        // Record the fee actually charged (0 when waived), not the raw quote.
        feeUgx: freeDelivery ? 0 : (delivery?.feeUgx ?? null),
        freeDelivery,
        store: delivery?.storeId ?? null,
        maps: `https://www.google.com/maps?q=${customer.location.lat},${customer.location.lng}`,
      }),
    });
  }

  const orderBody = {
    payment_method: "pesapal",
    payment_method_title: "Pesapal (Mobile Money / Card)",
    set_paid: false,
    // Hidden Draft until PAID (lib/wooOrderStatus.ts): unpaid attempts never
    // show up as "Pending payment" and never send emails.
    status: "checkout-draft",
    billing: {
      first_name: customer.firstName,
      last_name: customer.lastName,
      address_1: customer.address,
      city: cityLabel(customer),
      country: "UG",
      ...(customer.email?.trim() ? { email: customer.email.trim() } : {}),
      phone: customer.phone,
    },
    shipping: {
      first_name: customer.firstName,
      last_name: customer.lastName,
      address_1: customer.address,
      city: cityLabel(customer),
      country: "UG",
    },
    line_items: lines.map((l) => ({
      product_id: parseInt(l.id, 10),
      quantity: l.quantity,
    })),
    fee_lines: feeLines,
    // Server-verified subtotal decides the festive gift, never the client.
    customer_note: orderNoteWithGift(customer.notes, lines.reduce((sum, l) => sum + l.lineTotal, 0)),
    meta_data: metaData,
  };

  const base64Auth = Buffer.from(`${wcKey}:${wcSecret}`).toString("base64");
  const post = (body: unknown) =>
    fetch(`${WC_BASE}/wp-json/wc/v3/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Basic ${base64Auth}`,
        ...WC_HEADERS,
      },
      body: JSON.stringify(body),
    });

  let res = await post(orderBody);

  // Store doesn't accept the Draft status (400 invalid param) → create as
  // pending like before rather than failing the checkout.
  if (res.status === 400) {
    const text = await res.text();
    if (/status/i.test(text)) {
      console.warn("[Pesapal] checkout-draft not accepted; creating as pending.");
      res = await post({ ...orderBody, status: "pending" });
    } else {
      throw new Error(`WooCommerce order creation failed (400): ${text.slice(0, 200)}`);
    }
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WooCommerce order creation failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const data = await res.json();
  if (!data?.id) throw new Error("WooCommerce did not return an order id.");
  return data.id as number;
}

// -- Route Handler ----------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    purgeExpiredIdempotency();

    // After the response is sent: close earlier abandoned (unpaid) Pesapal
    // orders so they don't pile up as "Pending payment". Never delays checkout.
    after(cancelStalePesapalOrdersThrottled);

    const payload = (await request.json()) as CheckoutPayload;

    // 1. Validate
    validateCustomer(payload.customer);

    // 2. Idempotency replay check
    const idempotencyKey = payload.idempotencyKey?.trim();
    if (idempotencyKey && idempotencyCache.has(idempotencyKey)) {
      const existing = idempotencyCache.get(idempotencyKey)!;
      console.log(`[Pesapal] Idempotent replay key=${idempotencyKey} -> order ${existing.wcOrderId}`);
      return NextResponse.json({
        success: true,
        redirect_url: existing.redirectUrl,
        order_tracking_id: existing.trackingId,
        merchant_reference: existing.merchantRef,
        wc_order_id: existing.wcOrderId,
        amount: existing.amount,
        replayed: true,
      });
    }

    // 3–5. Cart verification, delivery quote and Pesapal auth are independent,
    //      so run them in parallel — this is the wait between tapping "Pay"
    //      and the payment window opening.
    //    Delivery quote from the pinned coordinates (null = fee settled on the
    //    confirmation call), then the trusted total: goods + delivery + 3.5%
    //    online processing charge on the amount that actually moves through
    //    Pesapal. Computed from verified prices — the client's figures are
    //    display-only. Whole UGX shillings.
    const [{ lines, subtotal }, delivery, { token, notificationId }] = await Promise.all([
      verifyCartAndPrice(payload.cart),
      quoteDeliveryFee(payload.customer),
      getPesapalToken().then(async (token) => ({
        token,
        notificationId: await getOrRegisterIpnId(token),
      })),
    ]);

    // Free delivery over the threshold (constants.ts). The distance/store
    // metadata from the quote is still kept for the rider — only the CHARGE
    // is waived. Uses the SERVER-verified subtotal, never the client's.
    const freeDelivery = qualifiesForFreeDelivery(subtotal);
    const deliveryFee = freeDelivery ? 0 : (delivery?.feeUgx ?? 0);

    // Surcharge is 3.5% of what actually moves through Pesapal (goods + any
    // delivery fee). With free delivery the fee is 0, so the surcharge drops
    // accordingly — the customer is never charged 3.5% on a waived fee.
    const surcharge = Math.round((subtotal + deliveryFee) * PESAPAL_SURCHARGE_RATE);
    const total = subtotal + deliveryFee + surcharge;

    // 6. Create pending Woo order with verified prices (delivery + surcharge
    //    recorded as fee lines so the Woo order total matches the Pesapal charge)
    const wcOrderId = await createWooOrder(
      payload.customer, lines, delivery, surcharge, idempotencyKey, freeDelivery
    );
    const merchantRef = `KAF-${wcOrderId}`;

    // 7. Submit to Pesapal with the trusted amount
    const submitBody = {
      id: merchantRef,
      currency: "UGX",
      amount: total,
      description: `Kafunda Wines Order ${merchantRef}`,
      callback_url: payload.embedded
        ? `${BASE_URL}/checkout/pesapal-return?order=${merchantRef}`
        : `${BASE_URL}/checkout/success?order=${merchantRef}`,
      notification_id: notificationId,
      branch: "Mpererwe Branch",
      billing_address: {
        ...(payload.customer.email?.trim() ? { email_address: payload.customer.email.trim() } : {}),
        phone_number: payload.customer.phone,
        country_code: "UG",
        first_name: payload.customer.firstName,
        last_name: payload.customer.lastName,
        line_1: payload.customer.address,
        city: cityLabel(payload.customer),
      },
    };

    const submitRes = await fetch(`${PESAPAL_BASE}/api/Transactions/SubmitOrderRequest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(submitBody),
    });

    const submitText = await submitRes.text();

    if (!submitRes.ok) {
      // A rejected token must not be reused by the next customer.
      if (submitRes.status === 401 || submitRes.status === 403) cachedToken = null;
      console.error("[Pesapal] SubmitOrderRequest non-OK:", submitRes.status, submitText.slice(0, 1500));
      throw new Error(`Pesapal SubmitOrderRequest failed (${submitRes.status}): ${submitText.slice(0, 200)}`);
    }

    let submitData: PesapalSubmitResponse;
    try {
      submitData = JSON.parse(submitText) as PesapalSubmitResponse;
    } catch {
      console.error("[Pesapal] Submit response not JSON:", submitText.slice(0, 1500));
      throw new Error("Pesapal returned a non-JSON response.");
    }

    if (!submitData.redirect_url) {
      cachedToken = null; // Pesapal can refuse a token with a 200 + error body
      const reason =
        submitData.message ||
        submitData.error?.message ||
        JSON.stringify(submitData).slice(0, 300);
      throw new Error(`Pesapal refused submission: ${reason}`);
    }

    // 7b. After the response: store Pesapal's tracking id on the Woo order
    //     (meta only — no email) so the stale-order check can always verify
    //     with Pesapal before touching it. Never delays the redirect.
    const trackingIdForOrder = submitData.order_tracking_id;
    if (trackingIdForOrder) after(() => saveTrackingIdOnOrder(wcOrderId, trackingIdForOrder));

    // 8. Cache for idempotency
    if (idempotencyKey) {
      idempotencyCache.set(idempotencyKey, {
        wcOrderId,
        redirectUrl: submitData.redirect_url,
        trackingId: submitData.order_tracking_id ?? "",
        merchantRef,
        amount: total,
        createdAt: Date.now(),
      });
    }

    return NextResponse.json({
      success: true,
      redirect_url: submitData.redirect_url,
      order_tracking_id: submitData.order_tracking_id,
      merchant_reference: merchantRef,
      wc_order_id: wcOrderId,
      amount: total, // what Pesapal will really ask for
      delivery_fee: deliveryFee,
      free_delivery: freeDelivery,
    });
  } catch (err: unknown) {
    if (err instanceof CheckoutError) {
      console.warn("[Pesapal API] Validation:", err.message);
      return NextResponse.json({ error: err.message, product_id: err.productId }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Unknown server error.";
    console.error("[Pesapal API] Error:", message);
    return NextResponse.json(
      { error: "Could not process payment. Please try again or contact support." },
      { status: 500 }
    );
  }
}