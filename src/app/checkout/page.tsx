"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft, CheckCircle, Loader2, Truck,
  MessageCircle, CreditCard, Package,
  ChevronDown, Gift, Clock, Minus, Plus, Trash2,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatUGX } from "@/lib/utils";
import type { CartItem } from "@/types";
import { PESAPAL_SURCHARGE_RATE, qualifiesForFreeDelivery, DELIVERY_FEE, CONTACT } from "@/lib/constants";
import { activeGiftPromo, qualifiesForGift } from "@/lib/campaign";
import GiftProgress from "@/components/shared/GiftProgress";
import CartUpdates from "@/components/shared/CartUpdates";
import Celebration from "@/components/shared/Celebration";

const PAYMENT_LOGOS = [
  { src: "/payments/mtn-momo.jpg", alt: "MTN Mobile Money" },
  { src: "/payments/airtel-money.png", alt: "Airtel Money" },
  { src: "/payments/visa.png", alt: "Visa" },
  { src: "/payments/mastercard.jpg", alt: "Mastercard" },
];
import LocationPicker, { PickedLocation } from "@/components/shared/LocationPicker";
import PesapalModal, { cancelPesapalOrder } from "@/components/checkout/PesapalModal";
import {
  getCartToken, identifyPushUser, markCartConverted, maybePromptPush, parkConversion,
  setConversionUserData, trackBeginCheckout, trackPurchase,
} from "@/lib/track";

type PaymentMethod = "pesapal" | "cod";

/** Open Pesapal payment session, rendered in the on-page modal. */
interface PesapalSession {
  paymentUrl: string;
  orderRef: string;
  trackingId: string;
  amount: number;
}

/**
 * Unfinished payments are the biggest bucket of lost sales here: the customer
 * starts a payment, the browser or the network eats it, and the order sits
 * pending in Woo with nobody chasing it. The session is parked in
 * localStorage so the next visit to checkout offers it back in one tap
 * instead of asking them to build the whole order again.
 */
const PENDING_PAYMENT_KEY = "kafunda:pending-payment";
/** A Pesapal payment page goes stale; past this we stop offering to resume. */
const PENDING_PAYMENT_TTL_MS = 45 * 60 * 1000;

interface StoredPayment extends PesapalSession {
  savedAt: number;
}

function readPendingPayment(): StoredPayment | null {
  try {
    const raw = window.localStorage.getItem(PENDING_PAYMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPayment>;
    if (!parsed.paymentUrl || !parsed.orderRef || !parsed.trackingId) return null;
    if (!parsed.savedAt || Date.now() - parsed.savedAt > PENDING_PAYMENT_TTL_MS) {
      window.localStorage.removeItem(PENDING_PAYMENT_KEY);
      return null;
    }
    return parsed as StoredPayment;
  } catch {
    return null;
  }
}

function writePendingPayment(session: PesapalSession) {
  try {
    window.localStorage.setItem(
      PENDING_PAYMENT_KEY,
      JSON.stringify({ ...session, savedAt: Date.now() })
    );
  } catch {
    // Private mode / storage full — resuming is a bonus, never a requirement.
  }
}

function clearPendingPayment() {
  try {
    window.localStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // ignore
  }
}

interface FormData {
  fullName: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  paymentMethod: PaymentMethod;
}

interface FormErrors {
  fullName?: string;
  phone?: string;
  email?: string;
  address?: string;
}

/**
 * Details from the last order on this device, so a returning customer finds
 * everything filled in (pin and delivery fee included) and only taps Pay.
 * Saved only after an order goes through; "Not you?" wipes it.
 */
const SAVED_DETAILS_KEY = "kafunda_checkout_details";

interface SavedDetails {
  form: Omit<FormData, "notes"> & { notes?: string };
  pin: PickedLocation | null;
  pinLabel: string;
}

function readSavedDetails(): SavedDetails | null {
  try {
    const raw = window.localStorage.getItem(SAVED_DETAILS_KEY);
    const d = raw ? (JSON.parse(raw) as SavedDetails) : null;
    return d?.form?.phone ? d : null;
  } catch {
    return null;
  }
}

function writeSavedDetails(d: SavedDetails) {
  try {
    window.localStorage.setItem(SAVED_DETAILS_KEY, JSON.stringify(d));
  } catch {
    // storage full / private mode: they just type it again next time
  }
}

/**
 * What's typed so far, so a reload (or a phone that drops the tab) doesn't
 * wipe the form. Kept for this tab only and cleared once the order is in.
 */
const DRAFT_KEY = "kafunda_checkout_draft";

function readDraft(): SavedDetails | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    const d = raw ? (JSON.parse(raw) as SavedDetails) : null;
    return d?.form ? d : null;
  } catch {
    return null;
  }
}

function writeDraft(d: SavedDetails | null) {
  try {
    if (d) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // private mode: nothing lost but the convenience
  }
}

/** Field order on the page — the first invalid one gets focus. */
const FIELD_ORDER: (keyof FormErrors)[] = ["fullName", "phone", "email", "address"];

/** "Leo Ajule Mukasa" → first "Leo", last "Ajule Mukasa". One word → no last name. */
function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

interface DeliveryQuote {
  feeUgx: number;
  distanceKm: number;
  durationMin: number;
  storeName: string;
}

/** out_of_range: we don't deliver there. unavailable: we couldn't work the fee out, so it's agreed by phone. */
type QuoteState = "idle" | "loading" | "ok" | "out_of_range" | "unavailable";

/** A failed order request. `unanswered`: no clear reply, so the order may exist. */
class OrderError extends Error {
  constructor(message: string, public unanswered: boolean, public productId?: string, public serverDown = false, public status = 0) {
    super(message);
  }
}

/** Sends an order and turns every kind of failure into something a customer can act on. */
async function postOrder(url: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new OrderError("Your connection dropped before we got a reply. Check your internet and tap again.", true);
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new OrderError("We didn't get a clear reply. Please tap again.", true);
  if (!res.ok) {
    throw new OrderError(
      data.error || "Something went wrong. Please try again, or message us on WhatsApp.",
      res.status >= 500,
      data.product_id,
      res.status >= 500, // our store server failed: offer WhatsApp instead of a dead end
      res.status
    );
  }
  return data;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function InputField({
  label, name, type = "text", placeholder, required, optional, value, onChange, error, prefix,
  autoComplete, inputMode,
}: {
  label: string; name: string; type?: string; placeholder?: string;
  required?: boolean; optional?: boolean; value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string; prefix?: string;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  // Errors use real red (not the brand token — `primary-red` is green now),
  // so a problem never looks like a friendly hint.
  return (
    <div>
      <label htmlFor={name} className="block text-base font-bold text-zinc-800 mb-1.5">
        {label}
        {optional && <span className="ml-1 text-sm font-normal text-zinc-500">(optional)</span>}
      </label>
      <div className="relative flex">
        {prefix && (
          <span className="inline-flex items-center px-2.5 bg-gray-100 border border-r-0 border-gray-200 rounded-l-xl text-xs font-bold text-zinc-500">
            {prefix}
          </span>
        )}
        <input
          id={name}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-invalid={!!error}
          aria-describedby={error ? `${name}-error` : undefined}
          aria-required={required}
          className={`w-full h-14 px-3.5 text-lg bg-gray-50 border text-zinc-900 placeholder:text-gray-400
            focus:outline-none focus:ring-2 transition-all
            ${prefix ? "rounded-r-xl" : "rounded-xl"}
            ${error
              ? "border-red-500 bg-red-50 focus:ring-red-500/20 focus:border-red-500"
              : "border-gray-200 focus:ring-kafunda-green/20 focus:border-kafunda-green"}`}
        />
      </div>
      {error && (
        <p id={`${name}-error`} role="alert" className="mt-1.5 text-sm text-red-600 font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

/** One line of the order summary: photo, full name, price, − / + and remove. */
function SummaryItem({ item, onQuantity, onRemove }: {
  item: CartItem;
  onQuantity: (q: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex gap-3.5">
      <div className="relative w-16 h-16 rounded-xl bg-gray-50 border border-gray-100 overflow-hidden shrink-0">
        <Image src={item.image_url} alt={item.name} fill sizes="64px" className="object-contain p-1.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[15px] font-bold text-zinc-900 leading-snug line-clamp-3">{item.name}</p>
          <p className="text-sm font-black text-zinc-900 shrink-0">{formatUGX(item.price_ugx * item.quantity)}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center rounded-full border border-gray-200 bg-white">
            <button type="button" onClick={() => onQuantity(item.quantity - 1)}
              aria-label={`One less ${item.name}`}
              className="w-11 h-11 flex items-center justify-center text-zinc-600 hover:text-black transition-colors">
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-6 text-center text-sm font-bold text-zinc-900">{item.quantity}</span>
            <button type="button" onClick={() => onQuantity(item.quantity + 1)}
              aria-label={`One more ${item.name}`}
              className="w-11 h-11 flex items-center justify-center text-zinc-600 hover:text-black transition-colors">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <button type="button" onClick={onRemove}
            aria-label={`Remove ${item.name}`}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 text-sm font-bold text-red-600 transition-colors hover:bg-red-600 hover:text-white sm:gap-1.5 sm:px-4 sm:text-base">
            <Trash2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" /> Remove
          </button>
        </div>
      </div>
    </div>
  );
}

function SectionCard({ number, title, children }: {
  number: number; title: string; children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100 bg-gray-50/50">
        <div className="w-9 h-9 rounded-full bg-kafunda-green text-white flex items-center justify-center text-lg font-black shrink-0">
          {number}
        </div>
        <h2 className="text-xl font-black tracking-tight text-zinc-900">{title}</h2>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

/** Generate a fresh UUID for the idempotency key (server uses this to dedupe). */
function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `kaf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const { cart, subtotal, itemsCount, clearCart, updateQuantity, removeFromCart, markUnavailable } = useCart();
  const [isMounted, setIsMounted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesapal, setPesapal] = useState<PesapalSession | null>(null); // on-page payment modal
  const [resumable, setResumable] = useState<StoredPayment | null>(null); // unfinished payment from a previous visit
  const [offerCod, setOfferCod] = useState(false); // shown after a payment falls over
  const [isSuccess, setIsSuccess] = useState(false);
  /** Payment still unconfirmed after a long wait. Shown on its own, away from any Pay button. */
  const [unconfirmed, setUnconfirmed] = useState<PesapalSession | null>(null);
  const [mapDown, setMapDown] = useState(false);
  const [paidOnline, setPaidOnline] = useState(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [serverError, setServerError] = useState("");
  const [giftWon, setGiftWon] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false); // mobile order summary
  /** Shown while a busy store server is being retried. */
  const [slowNote, setSlowNote] = useState("");
  /** The store server is down: the order can still go to us on WhatsApp. */
  const [offerWhatsApp, setOfferWhatsApp] = useState(false);

  const [form, setForm] = useState<FormData>({
    fullName: "", phone: "", email: "",
    address: "", notes: "",
    paymentMethod: "pesapal",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [showNotes, setShowNotes] = useState(false);

  // Pinned delivery location + live quote
  const [pin, setPin] = useState<PickedLocation | null>(null);
  const [pinLabel, setPinLabel] = useState("");
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [quoteState, setQuoteState] = useState<QuoteState>("idle");
  const [codFeeAtOrder, setCodFeeAtOrder] = useState(0);

  // Returning customer: details from their last order, filled in on arrival.
  const [savedPin, setSavedPin] = useState<(PickedLocation & { label?: string }) | null>(null);
  const [returning, setReturning] = useState(false);
  const [pickerKey, setPickerKey] = useState(0); // remounts the map on "Not you?"

  /** True once the customer types their own address — auto-fill then stops. */
  const addressTypedRef = useRef(false);

  /**
   * The key that stops one order being created twice. Tapping again after no
   * reply re-sends the SAME key for the same order; anything else gets a new one.
   */
  const attemptRef = useRef<{ key: string; order: string; unanswered: boolean } | null>(null);

  useEffect(() => {
    setIsMounted(true);
    setResumable(readPendingPayment());

    const lastOrder = readSavedDetails();
    const saved = readDraft() ?? lastOrder; // what they were typing wins
    if (saved) {
      addressTypedRef.current = !!saved.form.address && saved.form.address !== saved.pinLabel;
      setForm((p) => ({ ...p, ...saved.form, notes: saved.form.notes ?? "" }));
      if (saved.form.notes) setShowNotes(true);
      if (saved.pin) {
        setPin(saved.pin); // starts the delivery quote straight away
        setPinLabel(saved.pinLabel);
        setSavedPin({ ...saved.pin, label: saved.pinLabel });
      }
      setReturning(!!lastOrder);
    }

    // Back button from Pesapal can restore this page from the browser cache
    // with the button still "Opening…" — reset it and offer to resume.
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setIsSubmitting(false);
      setResumable(readPendingPayment());
      attemptRef.current = null;
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (isMounted && !isSuccess) writeDraft({ form, pin, pinLabel });
  }, [form, pin, pinLabel, isMounted, isSuccess]);

  // ── Live delivery quote whenever the pin moves ──────────────────────────────
  useEffect(() => {
    if (!pin) return;
    let cancelled = false;
    setQuoteState("loading");

    (async () => {
      try {
        const res = await fetch("/api/delivery/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: pin.lat, lng: pin.lng }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data?.ok && data.quote) {
          setQuote(data.quote);
          setQuoteState("ok");
        } else {
          setQuote(null);
          setQuoteState(data?.reason === "out_of_range" ? "out_of_range" : "unavailable");
        }
      } catch {
        if (!cancelled) {
          setQuote(null);
          setQuoteState("unavailable");
        }
      }
    })();

    return () => { cancelled = true; };
  }, [pin]);

  // ── Ads: checkout started (once per visit) ──────────────────────────────────
  const checkoutTrackedRef = useRef(false);
  useEffect(() => {
    if (checkoutTrackedRef.current || cart.length === 0) return;
    checkoutTrackedRef.current = true;
    trackBeginCheckout(cart, subtotal);
  }, [cart, subtotal]);

  // ── Abandoned cart capture ──────────────────────────────────────────────────
  // As soon as there's a usable phone or email, save the cart (debounced) so
  // WordPress can send the "you left something" email and the dashboard can
  // show it for a WhatsApp follow-up. Saved again whenever cart/contact change.
  useEffect(() => {
    if (isSuccess || cart.length === 0) return;
    const phone = form.phone.replace(/[\s-]/g, "");
    const phoneOk = /^(\+?256|0)?[7][0-9]{8}$/.test(phone);
    const email = form.email.trim();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!phoneOk && !emailOk) return;

    const timer = setTimeout(() => {
      void fetch("/api/cart/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: getCartToken(),
          name: form.fullName.trim(),
          phone: phoneOk ? phone : "",
          email: emailOk ? email : "",
          items: cart.map((i) => ({ id: i.id, quantity: i.quantity })),
        }),
        keepalive: true,
      }).catch(() => undefined);
    }, 2000);
    return () => clearTimeout(timer);
  }, [cart, form.phone, form.email, form.fullName, isSuccess]);

  /** Everything that should happen once an order is real (COD placed or paid). */
  function recordSale(orderRef: string, value: number, wcOrderId?: number | string) {
    writeSavedDetails({ form, pin, pinLabel });
    writeDraft(null);
    // Captured before the cart is cleared — the success screen needs it.
    setGiftWon(qualifiesForGift(subtotal));
    setConversionUserData(form.email, form.phone);
    trackPurchase(orderRef, value, cart);
    markCartConverted(wcOrderId ?? orderRef);
    identifyPushUser(form.phone);
    maybePromptPush(2500, true); // "get delivery updates & offers"
  }

  // ── Free delivery over the threshold ────────────────────────────────────────
  // Mirrors the server (constants.ts / qualifiesForFreeDelivery) so the price
  // the customer SEES matches what Pesapal actually charges. Without this the
  // summary showed a delivery fee the server had already waived.
  const freeDelivery = qualifiesForFreeDelivery(subtotal);
  const rawDeliveryFee = quoteState === "ok" && quote ? quote.feeUgx : 0;
  const deliveryFee = freeDelivery ? 0 : rawDeliveryFee;
  /** Our map or fee service is down: take the order and agree the fee by phone. */
  const feeByPhone = quoteState === "unavailable" || (mapDown && !pin);
  const amountToFreeDelivery = Math.max(
    0,
    DELIVERY_FEE.FREE_DELIVERY_THRESHOLD_UGX - subtotal
  );

  const surcharge =
    form.paymentMethod === "pesapal"
      ? Math.round((subtotal + deliveryFee) * PESAPAL_SURCHARGE_RATE)
      : 0;
  const total = subtotal + deliveryFee + surcharge;

  // Free gift (display only — the server stamps it on the order).
  const giftPromo = activeGiftPromo();
  const giftUnlocked = qualifiesForGift(subtotal);
  /** What the customer pays now (online) or on arrival (cash). */
  const payableTotal = form.paymentMethod === "cod" ? subtotal + deliveryFee : total;

  // ── Validation ──────────────────────────────────────────────────────────────
  /** Validates the form. On failure, jumps to and focuses the first problem
   *  field and says so next to the Pay button — tapping Pay must never look
   *  like it did nothing. */
  const validate = (): boolean => {
    const e: FormErrors = {};
    if (!form.fullName.trim()) e.fullName = "Please enter your name.";
    const phone = form.phone.replace(/[\s-]/g, "");
    if (!phone) {
      e.phone = "Please enter your phone number.";
    } else if (!/^(\+?256|0)?[7][0-9]{8}$/.test(phone)) {
      const digits = phone.replace(/\D/g, "").replace(/^256/, "").replace(/^0/, "");
      e.phone = digits.length < 9
        ? `This number is too short. It should have 10 digits, like 0712 345 678.`
        : "Please check this number. It should look like 0712 345 678.";
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      e.email = "This email doesn't look right. Check it, or leave it empty.";
    }
    if (!form.address.trim() && !pinLabel) e.address = "Please tell us where to deliver.";
    setErrors(e);

    const first = FIELD_ORDER.find((k) => e[k]);
    if (first) {
      setServerError("Please fix the parts in red.");
      const el = document.getElementById(first);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      // Focus only with a mouse — on phones it would pop the keyboard open
      // uninvited; the red highlight + message already point at the field.
      if (window.matchMedia("(pointer: fine)").matches) el?.focus({ preventScroll: true });
      return false;
    }
    return true;
  };

  /** "Not you?": forget the saved details on this device and start blank. */
  const forgetDetails = () => {
    try { window.localStorage.removeItem(SAVED_DETAILS_KEY); } catch { /* ignore */ }
    setForm({ fullName: "", phone: "", email: "", address: "", notes: "", paymentMethod: "pesapal" });
    addressTypedRef.current = false;
    setPin(null);
    setPinLabel("");
    setQuote(null);
    setQuoteState("idle");
    setSavedPin(null);
    setShowNotes(false);
    setErrors({});
    setReturning(false);
    setPickerKey((k) => k + 1);
  };

  /** Pin missing / unpriced: bring the map into view instead of the page top. */
  const scrollToMap = () =>
    document.getElementById("delivery-pin")?.scrollIntoView({ behavior: "smooth", block: "center" });

  /** Everything outside the form fields that would stop this order. Says why, and shows where. */
  const readyToOrder = (): boolean => {
    const gone = cart.find((i) => i.unavailable);
    if (gone) {
      setServerError(`${gone.name} is sold out. Remove it to order the rest.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return false;
    }
    if (quoteState === "ok" || feeByPhone) return true;
    setServerError(
      quoteState === "loading"
        ? "Checking the delivery fee. Tap again in a moment."
        : quoteState === "out_of_range"
          ? "That place is outside our delivery area. Choose a place in or near Kampala."
          : "Please tell us where to deliver: tap Use my location, or type your area."
    );
    scrollToMap();
    return false;
  };

  /** Pin placed (Use my location / map / search): fill the address box for them. */
  const handlePinChange = (loc: PickedLocation, label: string) => {
    setPin(loc);
    setServerError(""); // it may have been asking for exactly this
    if (!label) return;
    setPinLabel(label);
    const clean = label.replace(/,\s*Uganda$/i, "").trim();
    if (clean && clean !== "Pinned location" && !addressTypedRef.current) {
      setForm((p) => ({ ...p, address: clean }));
      setErrors((p) => (p.address ? { ...p, address: undefined } : p));
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === "address") addressTypedRef.current = value.trim() !== "";
    setForm((p) => ({ ...p, [name]: value }));
    if (errors[name as keyof FormErrors]) setErrors((p) => ({ ...p, [name]: undefined }));
    if (serverError) setServerError("");
  };

  function buildPayload(paymentMethod: PaymentMethod) {
    const order = {
      customer: {
        ...splitName(form.fullName),
        phone: form.phone.replace(/[\s-]/g, ""), email: form.email.trim(),
        address: form.address.trim() || pinLabel,
        location: pin,
        locationLabel: pinLabel,
        notes: form.notes,
      },
      cart: cart.map((i) => ({ id: i.id, quantity: i.quantity })),
    };
    const fingerprint = JSON.stringify([paymentMethod, order]);
    const last = attemptRef.current;
    const retry = !!last?.unanswered && last.order === fingerprint;
    if (!retry) attemptRef.current = { key: newIdempotencyKey(), order: fingerprint, unanswered: false };
    return { ...order, idempotencyKey: attemptRef.current!.key, retry };
  }

  function showOrderError(err: unknown) {
    const known = err instanceof OrderError ? err : null;
    if (attemptRef.current) attemptRef.current.unanswered = known ? known.unanswered : true;
    if (known?.serverDown) setOfferWhatsApp(true);
    if (known?.productId) {
      markUnavailable(known.productId);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setServerError(known?.message ?? "Something went wrong. Please try again.");
  }

  /** The whole order as a WhatsApp message, for when the store server is down. */
  function whatsAppOrderLink(): string {
    const lines = [
      "Hi Kafunda! The website couldn't place my order, please take it here:",
      "",
      ...cart.map((i) => `${i.quantity} x ${i.name} (${formatUGX(i.price_ugx * i.quantity)})`),
      "",
      `Items: ${formatUGX(subtotal)}`,
      freeDelivery ? "Delivery: free" : quoteState === "ok" ? `Delivery: ${formatUGX(deliveryFee)}` : "Delivery: please confirm",
      `Payment: ${form.paymentMethod === "cod" ? "cash on delivery" : "Mobile Money or card"}`,
      "",
      `Name: ${form.fullName.trim()}`,
      `Phone: ${form.phone.trim()}`,
      `Address: ${form.address.trim() || pinLabel}`,
      ...(pin ? [`Map: https://www.google.com/maps?q=${pin.lat},${pin.lng}`] : []),
      ...(form.notes.trim() ? [`Notes: ${form.notes.trim()}`] : []),
    ];
    return `${CONTACT.whatsapp}?text=${encodeURIComponent(lines.join("\n"))}`;
  }

  /** Abandoned or declined payment: clear the session and let them retry with
   *  a fresh order (the old idempotency key is spent on the dead attempt).
   *  The cart is left untouched and cash on delivery is offered right there —
   *  a failed card is not a reason to lose the order. */
  function endPesapalSession(message: string) {
    setPesapal(null);
    clearPendingPayment();
    setResumable(null);
    setServerError(message);
    setOfferCod(true);
    attemptRef.current = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** One tap out of a failed online payment: same cart, same details, paid on
   *  arrival. Validation still runs — the form may have been edited since. */
  async function placeCodInstead() {
    if (isSubmitting) return;
    if (!validate() || !readyToOrder()) return;

    setForm((p) => ({ ...p, paymentMethod: "cod" }));
    setIsSubmitting(true);
    setServerError("");
    setOfferCod(false);
    try {
      await handleCOD();
    } catch (err: unknown) {
      showOrderError(err);
      setOfferCod(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * WordPress drops out for a few seconds at a time. Rather than show an error
   * on the first "busy" reply, wait and try again (same order key, so a retry
   * can never place a second order), about 20 seconds in all.
   */
  async function patiently<T>(attempt: () => Promise<T>, canRetry: (e: OrderError) => boolean): Promise<T> {
    const waits = [3000, 6000, 10000];
    for (let i = 0; ; i++) {
      try {
        const result = await attempt();
        setSlowNote("");
        return result;
      } catch (err) {
        if (!(err instanceof OrderError) || !canRetry(err) || i >= waits.length) {
          setSlowNote("");
          throw err;
        }
        if (attemptRef.current) attemptRef.current.unanswered = err.unanswered;
        setSlowNote(`Our system is busy. Still trying, please wait (${i + 2} of ${waits.length + 1})…`);
        await new Promise((r) => setTimeout(r, waits[i]));
      }
    }
  }

  // ── COD ─────────────────────────────────────────────────────────────────────
  async function handleCOD() {
    // Any server failure is safe to retry: the server looks up an earlier order with this key first.
    const data = await patiently(() => postOrder("/api/checkout/cod", buildPayload("cod")), (e) => e.serverDown);
    if (!data.wc_order_id) throw new OrderError("We didn't get a clear reply. Please tap again.", true);
    attemptRef.current = null;
    const fee = typeof data.delivery_fee === "number" ? data.delivery_fee : 0;
    recordSale(data.order_number || `KAF-${data.wc_order_id}`, subtotal + fee, data.wc_order_id);
    clearCart();
    setCodFeeAtOrder(typeof data.delivery_fee === "number" ? data.delivery_fee : 0);
    setOrderNumber(data.order_number || `KAF-${data.wc_order_id}`);
    setIsSuccess(true);
  }

  // ── Pesapal ─────────────────────────────────────────────────────────────────
  // Payment happens in a modal over this page — the customer is never sent
  // away, so the form, the cart and the pinned location all survive a cancelled
  // or failed attempt. The tracking id is what lets the modal verify the
  // payment with Pesapal; without it there is nothing to confirm against, so
  // we fall back to the old hand-off rather than showing an unverifiable modal.
  async function handlePesapal() {
    // Embedded: Pesapal returns to /checkout/pesapal-return, which signals
    // the pop-up — or, if the customer switched to the full page, forwards
    // to /checkout/success. Both paths verify with Pesapal.
    // Only "busy" (503) is retried here: it fails before any order is made.
    const data = await patiently(
      () => postOrder("/api/checkout/pesapal", { ...buildPayload("pesapal"), embedded: true }),
      (e) => e.status === 503
    );
    if (!data.redirect_url) throw new OrderError("Could not start the payment. Please try again.", false);
    // The server prices the order; show exactly what Pesapal will ask for.
    const amount: number = typeof data.amount === "number" ? data.amount : total;

    // If the customer ends up on the full-page Pesapal flow, /checkout/success
    // fires the Ads conversion from this parked value.
    parkConversion(data.merchant_reference || `KAF-${data.wc_order_id}`, amount, cart);
    setConversionUserData(form.email, form.phone);

    // No tracking id = nothing to verify the pop-up against → full page.
    if (!data.order_tracking_id) {
      writeSavedDetails({ form, pin, pinLabel }); // this page won't see the payment finish
      window.location.assign(data.redirect_url);
      await new Promise(() => {}); // keep the spinner until the page leaves
      return;
    }

    const session: PesapalSession = {
      paymentUrl: data.redirect_url,
      orderRef: data.merchant_reference || `KAF-${data.wc_order_id}`,
      trackingId: data.order_tracking_id,
      amount,
    };
    // Parked before the pop-up opens: if the browser dies mid-payment, the
    // next visit offers "Resume payment" instead of losing the order.
    writePendingPayment(session);
    setResumable(null);
    setOfferCod(false);
    setPesapal(session);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !validate() || !readyToOrder()) return;
    setIsSubmitting(true);
    setServerError("");
    try {
      if (form.paymentMethod === "pesapal") await handlePesapal();
      else                                  await handleCOD();
    } catch (err: unknown) {
      showOrderError(err);
      setPesapal(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Guards ───────────────────────────────────────────────────────────────────
  if (!isMounted) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary-red" />
    </div>
  );

  // Payment not confirmed yet: no Pay button here, or people pay twice.
  if (unconfirmed) return (
    <div className="min-h-[80vh] flex items-center justify-center px-3.5 py-8">
      <div className="max-w-md w-full text-center">
        <Clock className="h-16 w-16 text-amber-500 mx-auto mb-5" />
        <h1 className="text-2xl font-black tracking-tight mb-3">We&apos;re confirming your payment</h1>
        <p className="text-sm font-medium text-zinc-600 mb-5 leading-relaxed">
          Order <span className="font-black text-zinc-900">{unconfirmed.orderRef}</span>. If you approved the
          prompt on your phone, please don&apos;t pay again. It&apos;s confirmed automatically, and our team will call you.
        </p>
        <a href={`https://wa.me/256785498279?text=${encodeURIComponent(`Hi! I paid for order ${unconfirmed.orderRef} on the Kafunda website but it is still confirming. Please check for me.`)}`}
          target="_blank" rel="noopener noreferrer"
          className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5.5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700">
          <MessageCircle className="h-4 w-4" /> Ask us to check on WhatsApp
        </a>
        <button type="button"
          onClick={() => { setPesapal(unconfirmed); setUnconfirmed(null); setResumable(null); }}
          className="mb-1 w-full rounded-xl border-2 border-gray-200 py-3 text-sm font-bold text-zinc-800 hover:border-zinc-900">
          Check again
        </button>
        <button type="button"
          onClick={() => { setResumable(readPendingPayment()); setUnconfirmed(null); }}
          className="min-h-11 px-3 text-xs font-bold text-zinc-500 underline underline-offset-2 hover:text-zinc-900">
          I didn&apos;t pay. Go back to checkout
        </button>
      </div>
    </div>
  );

  if (itemsCount === 0 && !isSuccess && !pesapal) return (
    <div className="max-w-7xl mx-auto px-3.5 py-17 text-center">
      <div className="bg-gray-50 rounded-2xl p-8 max-w-md mx-auto border border-gray-100">
        <h1 className="text-2xl font-black uppercase tracking-tighter mb-4">Your Cart is Empty</h1>
        <p className="text-zinc-500 mb-5.5">Add products before checking out.</p>
        <Link href="/shop"
          className="inline-flex items-center bg-kafunda-green hover:bg-kafunda-green-deep text-white px-5.5 py-3.5 text-sm font-bold tracking-widest uppercase transition-colors rounded-full">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Shop
        </Link>
      </div>
    </div>
  );

  // ── Success screen (COD placed, or Pesapal payment confirmed in the modal) ───
  if (isSuccess) return (
    <div className="min-h-[80vh] flex items-center justify-center px-3.5">
      <Celebration
        message={paidOnline ? "We got your payment. Happy New Year!" : "We got your order. Happy New Year!"}
      />
      <div className="max-w-md w-full text-center">
        <CheckCircle className="h-20 w-20 text-success-green mx-auto mb-6" />
        <h1 className="text-3xl font-black tracking-tight mb-3">
          {paidOnline ? "Payment received" : "Order placed"}
        </h1>
        <p className="text-zinc-500 mb-2 font-medium">
          Order <span className="font-black text-zinc-900">{orderNumber}</span>
        </p>
        <p className="text-zinc-500 mb-5.5 font-medium">
          {paidOnline ? (
            <>We will call <span className="font-bold text-zinc-900">{form.phone}</span> soon.</>
          ) : codFeeAtOrder > 0 ? (
            <>We will call <span className="font-bold text-zinc-900">{form.phone}</span> soon. Pay cash when it arrives. Delivery is <span className="font-bold text-zinc-900">{formatUGX(codFeeAtOrder)}</span>.</>
          ) : (
            <>We will call <span className="font-bold text-zinc-900">{form.phone}</span> soon{freeDelivery ? ". Delivery is free." : " to agree the delivery fee."}</>
          )}
        </p>
        {giftWon && giftPromo && (
          <p className="-mt-4 mb-5.5 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-2 text-sm font-bold text-amber-900 ring-1 ring-amber-200">
            <Gift className="h-4 w-4" /> Free {giftPromo.giftName} included
          </p>
        )}
        <a href={`https://wa.me/256785498279?text=Hi! I just ${paidOnline ? `paid for order ${orderNumber}` : `placed order ${orderNumber}`} on the Kafunda website.`}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5.5 min-h-14 rounded-2xl font-black text-lg transition-colors mb-3 w-full justify-center">
          <MessageCircle className="h-5 w-5" /> WhatsApp us
        </a>
        <Link href="/shop" className="inline-flex min-h-11 items-center gap-2 text-zinc-600 hover:text-black font-bold text-base transition-colors">
          <ArrowLeft className="h-4 w-4" /> Keep shopping
        </Link>
      </div>
    </div>
  );

  /** After a failed payment: the way to still get the order, shown where they're looking. */
  const codRescue = offerCod && (
    <div className="rounded-xl border-2 border-zinc-900/10 bg-white p-3.5">
      <p className="text-sm font-black text-zinc-900">Pay cash instead?</p>
      <button
        type="button"
        onClick={placeCodInstead}
        disabled={isSubmitting}
        className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-base font-black text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSubmitting ? (
          <><Loader2 className="h-4 w-4 animate-spin" /> Sending...</>
        ) : (
          <><Package className="h-5 w-5" /> Pay cash on delivery</>
        )}
      </button>
    </div>
  );

  // ── Main checkout form ───────────────────────────────────────────────────────
  return (
    <div className="bg-gray-50 min-h-screen">
      {/* Pesapal payment, on this page — no redirect away from checkout. */}
      {pesapal && (
        <PesapalModal
          paymentUrl={pesapal.paymentUrl}
          orderRef={pesapal.orderRef}
          trackingId={pesapal.trackingId}
          amountLabel={formatUGX(pesapal.amount)}
          onCompleted={() => {
            recordSale(pesapal.orderRef, pesapal.amount);
            clearCart();
            clearPendingPayment();
            setResumable(null);
            setOfferCod(false);
            setOrderNumber(pesapal.orderRef);
            setPaidOnline(true);
            setPesapal(null);
            setIsSuccess(true);
          }}
          onFailed={(message) => endPesapalSession(message)}
          onUnconfirmed={() => {
            // The parked session is kept, so "Check again" and a later visit can still confirm it.
            setUnconfirmed(pesapal);
            setPesapal(null);
          }}
          onDismiss={() =>
            endPesapalSession(
              "Payment stopped. Tap Pay to try again, or pay cash on delivery."
            )
          }
        />
      )}

      <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5 py-4 pb-28 lg:py-8">

        {/* Header */}
        <div className="mb-4">
          <div>
            <Link href="/cart"
              className="inline-flex min-h-11 items-center gap-1.5 text-zinc-600 hover:text-black font-bold text-base transition-colors">
              <ArrowLeft className="h-5 w-5" /> Cart
            </Link>
            <h1 className="text-3xl font-black tracking-tight text-zinc-900">
              {returning && form.fullName ? `Welcome back, ${splitName(form.fullName).firstName}!` : "Checkout"}
            </h1>
          </div>
        </div>

        <CartUpdates />

        {offerCod && (
          <div className="mb-5 space-y-3 lg:hidden">
            {serverError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{serverError}</p>
            )}
            {codRescue}
          </div>
        )}

        {/* Phones: what they're buying, up front (the full summary is at the bottom). */}
        <div className="mb-5 overflow-hidden rounded-2xl border border-gray-100 bg-white lg:hidden">
          <button
            type="button"
            onClick={() => setSummaryOpen((o) => !o)}
            aria-expanded={summaryOpen}
            aria-controls="mobile-order-summary"
            className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-base font-bold text-zinc-700">
              <span className="flex -space-x-2">
                {cart.slice(0, 3).map((item) => (
                  <span key={item.id} className="relative h-8 w-8 overflow-hidden rounded-full border-2 border-white bg-gray-50">
                    <Image src={item.image_url} alt="" fill sizes="32px" className="object-contain p-0.5" />
                  </span>
                ))}
              </span>
              {itemsCount} item{itemsCount === 1 ? "" : "s"}
              <ChevronDown className={`h-4 w-4 transition-transform ${summaryOpen ? "rotate-180" : ""}`} />
            </span>
            <span className="text-lg font-black text-kafunda-green">{formatUGX(payableTotal)}</span>
          </button>
          {summaryOpen && (
            <div id="mobile-order-summary" className="space-y-4 border-t border-gray-100 px-3.5 py-3.5">
              {cart.map((item) => (
                <SummaryItem key={item.id} item={item}
                  onQuantity={(q) => updateQuantity(item.id, q)}
                  onRemove={() => removeFromCart(item.id)} />
              ))}
            </div>
          )}
          {giftPromo && (
            <div className="border-t border-gray-100 p-2.5">
              <GiftProgress subtotal={subtotal} showShopLink />
            </div>
          )}
        </div>

        {/* Unfinished payment from an earlier attempt — one tap back into it. */}
        {resumable && !pesapal && !isSuccess && (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border-2 border-kafunda-green/30 bg-kafunda-green-tint/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white">
                <CreditCard className="h-4 w-4 text-kafunda-green" />
              </div>
              <div>
                <p className="text-base font-black text-zinc-900">
                  Finish your payment
                </p>
                <p className="text-sm font-medium text-zinc-600">
                  {formatUGX(resumable.amount)} not yet paid
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => { setOfferCod(false); setPesapal(resumable); setResumable(null); }}
                className="min-h-13 rounded-xl bg-kafunda-green px-6 text-base font-black text-white transition-colors hover:bg-kafunda-green-deep"
              >
                Pay now
              </button>
              <button
                type="button"
                onClick={() => {
                  // Close the abandoned order so it doesn't sit as "Pending payment".
                  void cancelPesapalOrder(resumable.trackingId).catch(() => undefined);
                  clearPendingPayment();
                  setResumable(null);
                }}
                className="min-h-13 px-3 text-sm font-bold text-zinc-500 transition-colors hover:text-zinc-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          onKeyDown={(e) => {
            // The phone keyboard's "Go" key must not place a real order: only the Pay button does.
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              e.target.blur();
            }
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">

            {/* ── Left: Form sections ── */}
            <div className="lg:col-span-6 space-y-5">

              {/* Returning customer: everything below is already filled in. */}
              {returning && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-kafunda-green/25 bg-kafunda-green-tint/60 px-3.5 py-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-kafunda-green-deep">
                    <CheckCircle className="h-4 w-4 shrink-0" />
                    We filled in your details
                  </p>
                  <button type="button" onClick={forgetDetails}
                    className="min-h-11 shrink-0 text-sm font-bold text-zinc-600 underline underline-offset-2 hover:text-zinc-900 hover:underline">
                    Not you?
                  </button>
                </div>
              )}

              {/* Section 1: Contact */}
              <SectionCard number={1} title="Your details">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <InputField label="Name" name="fullName" placeholder="Your name" required
                      autoComplete="name"
                      value={form.fullName} onChange={handleChange} error={errors.fullName} />
                  </div>
                  <InputField label="Phone number" name="phone" type="tel" placeholder="0712 345 678"
                    required autoComplete="tel" inputMode="tel"
                    value={form.phone} onChange={handleChange} error={errors.phone} />
                  <InputField label="Email" name="email" type="email" placeholder="For the receipt"
                    optional autoComplete="email" inputMode="email"
                    value={form.email} onChange={handleChange} error={errors.email} />
                </div>
              </SectionCard>

              {/* Section 2: Delivery */}
              <SectionCard number={2} title="Where to deliver">
                <div className="space-y-5">
                  {/* Pin location FIRST → instant delivery fee + auto-filled address */}
                  <div id="delivery-pin" className="scroll-mt-32">
                    <LocationPicker key={pickerKey} onChange={handlePinChange} onMapDown={setMapDown} initial={savedPin} />

                    {/* Quote status */}
                    {quoteState === "loading" && (
                      <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
                        <Loader2 className="h-4 w-4 text-zinc-400 animate-spin shrink-0" />
                        <p className="text-base text-zinc-600 font-medium">Checking the delivery fee…</p>
                      </div>
                    )}
                    {quoteState === "ok" && quote && (
                      <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-kafunda-green-tint border border-kafunda-green/20 px-3 py-2.5">
                        <Truck className="h-5 w-5 text-kafunda-green mt-0.5 shrink-0" />
                        <p className="text-base text-kafunda-green-deep font-bold">
                          {freeDelivery ? (
                            "Free delivery"
                          ) : (
                            <>Delivery: {formatUGX(quote.feeUgx)}</>
                          )}
                        </p>
                      </div>
                    )}
                    {(quoteState === "out_of_range" || feeByPhone) && (
                      <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2.5">
                        <Truck className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                        <p className="text-sm leading-snug text-amber-900 font-semibold">
                          {quoteState === "out_of_range"
                            ? "That place is outside our delivery area. Choose a place in or near Kampala."
                            : freeDelivery
                              ? "You can order. We will call to ask where you are. Delivery is free."
                              : "You can order. We will call to tell you the delivery fee."}
                        </p>
                      </div>
                    )}
                  </div>

                  <InputField label="Building or street" name="address"
                    placeholder="e.g. near Shell, Ntinda" required
                    autoComplete="street-address"
                    value={form.address} onChange={handleChange} error={errors.address} />

                  {/* Notes are rarely needed — keep them out of the way. */}
                  {showNotes || form.notes ? (
                    <div>
                      <label htmlFor="notes" className="block text-base font-bold text-zinc-800 mb-1.5">
                        Note for the rider
                      </label>
                      <textarea id="notes" name="notes" value={form.notes} onChange={handleChange} rows={2}
                        placeholder="e.g. black gate"
                        className="w-full px-3.5 py-2.5 text-lg bg-gray-50 border border-gray-200 rounded-xl text-zinc-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-kafunda-green/20 focus:border-kafunda-green transition-all resize-none" />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setShowNotes(true)}
                      className="min-h-11 text-base font-bold text-kafunda-green hover:underline">
                      + Note for the rider
                    </button>
                  )}
                </div>
              </SectionCard>

            </div>

            {/* ── Right: Order Summary ── */}
            <div className="lg:col-span-6">
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden sticky top-32">

                {/* Header */}
                <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-baseline justify-between gap-3">
                  <h2 className="text-xl font-black tracking-tight text-zinc-900">Your order</h2>
                  <span className="text-sm font-semibold text-zinc-500">{itemsCount} item{itemsCount === 1 ? "" : "s"}</span>
                </div>

                {/* Items scroll inside the box, so the Pay button stays on screen. */}
                <div className="px-4 sm:px-5 py-4 max-h-[min(30rem,50vh)] lg:max-h-[max(7rem,calc(100vh-43rem))] overflow-y-auto overscroll-contain space-y-4 border-b border-gray-100" data-lenis-prevent>
                  {cart.map((item) => (
                    <SummaryItem key={item.id} item={item}
                      onQuantity={(q) => updateQuantity(item.id, q)}
                      onRemove={() => removeFromCart(item.id)} />
                  ))}
                  {giftUnlocked && giftPromo && (
                    <div className="flex items-center gap-3.5">
                      <div className="flex w-16 h-16 shrink-0 items-center justify-center rounded-xl bg-amber-50 border border-amber-200">
                        <Gift className="h-6 w-6 text-amber-700" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-zinc-900 line-clamp-1">{giftPromo.giftName}</p>
                      </div>
                      <p className="text-sm font-black text-kafunda-green shrink-0">Free</p>
                    </div>
                  )}
                </div>

                {/* Free gift progress */}
                {giftPromo && !giftUnlocked && (
                  <div className="hidden px-4 pt-3.5 lg:block">
                    <GiftProgress subtotal={subtotal} showShopLink />
                  </div>
                )}

                {/* Step 3: beside the total it changes and the button it leads to. */}
                <div role="radiogroup" aria-labelledby="pay-title" className="border-b border-gray-100 px-4 py-3.5">
                  <h3 id="pay-title" className="mb-3 flex items-center gap-2.5 text-lg font-black tracking-tight text-zinc-900">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-kafunda-green text-sm font-black text-white">3</span>
                    How to pay
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                  {/* Pesapal */}
                  <label className={`flex items-center gap-3 p-3 rounded-2xl border-2 cursor-pointer transition-all ${
                    form.paymentMethod === "pesapal" ? "border-kafunda-green bg-kafunda-green-tint/40" : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}>
                    <input type="radio" name="paymentMethod" value="pesapal"
                      checked={form.paymentMethod === "pesapal"} onChange={handleChange}
                      className="h-6 w-6 accent-kafunda-green shrink-0" />
                    <div className="flex-1">
                      <p className="text-base font-black leading-tight text-zinc-900">Mobile Money or card</p>
                      <p className="mb-2 text-sm text-zinc-600">
                        Pay now. 3.5% fee added.
                        {feeByPhone && !freeDelivery && " Delivery is paid later."}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {PAYMENT_LOGOS.map((l) => (
                          <span key={l.alt} className="flex h-7 w-11 items-center justify-center rounded-md border border-gray-100 bg-white p-0.5">
                            <Image src={l.src} alt={l.alt} width={40} height={24} className="h-full w-auto object-contain" />
                          </span>
                        ))}
                      </div>
                    </div>
                  </label>

                  {/* COD */}
                  <label className={`flex items-center gap-3 p-3 rounded-2xl border-2 cursor-pointer transition-all ${
                    form.paymentMethod === "cod" ? "border-zinc-800 bg-zinc-50/50" : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}>
                    <input type="radio" name="paymentMethod" value="cod"
                      checked={form.paymentMethod === "cod"} onChange={handleChange}
                      className="h-6 w-6 accent-zinc-900 shrink-0" />
                    <div>
                      <p className="text-base font-black leading-tight text-zinc-900">Cash on delivery</p>
                      <p className="text-sm text-zinc-600">Pay when it arrives. No extra fee.</p>
                    </div>
                  </label>
                  </div>
                </div>

                {/* Totals */}
                <div className="px-4 py-3.5 space-y-3 border-b border-gray-100">
                  <div className="flex justify-between text-base text-zinc-600 font-medium">
                    <span>Drinks</span>
                    <span className="font-bold text-zinc-800">{formatUGX(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-base text-zinc-600 font-medium">
                    <span>Delivery</span>
                    {freeDelivery ? (
                      <span className="font-black text-kafunda-green">Free</span>
                    ) : quoteState === "ok" && quote ? (
                      <span className="font-bold text-zinc-800">{formatUGX(quote.feeUgx)}</span>
                    ) : (
                      <span className="text-zinc-500 text-sm text-right">{feeByPhone ? "We will call you" : "Add your location"}</span>
                    )}
                  </div>

                  {/* Nudge: how much more to unlock free delivery */}
                  {!freeDelivery && subtotal > 0 && amountToFreeDelivery > 0 && (
                    <p className="text-sm text-kafunda-green font-semibold">
                      Add {formatUGX(amountToFreeDelivery)} for free delivery
                    </p>
                  )}

                  {/* Online payment charge line (Pesapal only) */}
                  {form.paymentMethod === "pesapal" && surcharge > 0 && (
                    <div className="flex justify-between text-base text-zinc-600 font-medium">
                      <span>Online fee (3.5%)</span>
                      <span className="font-bold text-zinc-800">{formatUGX(surcharge)}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-baseline pt-2 border-t border-gray-100">
                    <span className="text-base font-bold text-zinc-700">
                      {form.paymentMethod === "cod" ? "Pay on delivery" : "Pay now"}
                    </span>
                    <span className="text-2xl font-black text-kafunda-green">
                      {formatUGX(payableTotal)}
                    </span>
                  </div>
                </div>

                {slowNote && (
                  <p role="status" className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-sm font-semibold text-amber-800">{slowNote}</p>
                )}

                {/* Error */}
                {serverError && (
                  <div role="alert" className="mx-6 mt-4 p-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-semibold leading-relaxed">
                    {serverError}
                  </div>
                )}

                {offerWhatsApp && (
                  <div className="mx-4 mt-3 rounded-xl border-2 border-emerald-500/30 bg-emerald-50 p-3.5">
                    <p className="text-sm font-black text-zinc-900">Our system is busy</p>
                    <p className="mt-1 text-sm text-zinc-600">
                      Send this order on WhatsApp. Just tap send.
                    </p>
                    <a href={whatsAppOrderLink()} target="_blank" rel="noopener noreferrer"
                      className="mt-3 flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-black text-white transition-colors hover:bg-emerald-700">
                      <MessageCircle className="h-4 w-4" /> Send order on WhatsApp
                    </a>
                  </div>
                )}

                {/* A failed online payment should cost us the payment, not the
                    order, same cart, same details, settled on the doorstep. */}
                {codRescue && <div className="mx-4 mt-3 hidden lg:block">{codRescue}</div>}

                {/* Submit */}
                <div className="px-4 pb-4 pt-3.5">
                  {/* Not disabled for a missing pin: tapping must always DO
                      something, handleSubmit explains what's missing. */}
                  <button type="submit" disabled={isSubmitting}
                    className={`hidden lg:flex w-full min-h-15 font-black text-lg rounded-2xl transition-colors items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed
                      ${form.paymentMethod === "cod"
                        ? "bg-zinc-900 hover:bg-black text-white"
                        : "bg-kafunda-green hover:bg-kafunda-green-deep text-white"
                    }`}>
                    {isSubmitting ? (
                      <><Loader2 className="h-5 w-5 animate-spin" />
                        {form.paymentMethod === "pesapal" ? "Opening payment..." : "Sending..."}
                      </>
                    ) : form.paymentMethod === "pesapal" ? (
                      <>Pay {formatUGX(total)}</>
                    ) : (
                      "Place order"
                    )}
                  </button>

                  <a
                    href="https://wa.me/256785498279?text=Hi%20Kafunda!%20I%20need%20help%20with%20my%20order%20on%20the%20website."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-13 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-600 text-base font-black text-emerald-700 hover:bg-emerald-50 lg:mt-3"
                  >
                    <MessageCircle className="h-5 w-5" /> Need help? WhatsApp us
                  </a>
                </div>
              </div>
            </div>

          </div>

          {/* Mobile: the Pay button lives in the summary at the very bottom of
              the page, keep a copy pinned to the screen so it's never out of
              reach. Same submit, so validation/guidance is identical. */}
          <div className="lg:hidden fixed inset-x-0 bottom-0 z-60 border-t border-gray-200 bg-white/95 backdrop-blur px-3.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {slowNote && (
              <p role="status" className="mb-2 text-sm font-semibold text-amber-800">{slowNote}</p>
            )}
            {serverError && (
              <p role="alert" className="mb-2 text-sm font-semibold text-red-600 line-clamp-3">{serverError}</p>
            )}
            <button type="submit" disabled={isSubmitting}
              className={`w-full flex items-center justify-between gap-3 px-5 min-h-15 rounded-2xl font-black text-lg text-white disabled:opacity-70
                ${form.paymentMethod === "cod" ? "bg-zinc-900 hover:bg-black" : "bg-kafunda-green hover:bg-kafunda-green-deep"}`}>
              <span className="flex flex-col items-start leading-tight">
                <span>{formatUGX(payableTotal)}</span>
                {giftUnlocked && (
                  <span className="text-xs font-bold text-white/90">+ free mug</span>
                )}
              </span>
              <span className="flex items-center gap-2">
                {isSubmitting ? (
                  <><Loader2 className="h-5 w-5 animate-spin" /> {form.paymentMethod === "pesapal" ? "Opening…" : "Sending…"}</>
                ) : form.paymentMethod === "pesapal" ? "Pay now" : "Place order"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}