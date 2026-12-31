/**
 * Real recent purchases for the "Someone just bought" note.
 *
 * Only confirmed WooCommerce orders (processing or completed) count, and only
 * the drink and a rounded time leave the server: never a name, phone, place,
 * amount or order number. No recent orders means an empty list and no note.
 * Do not add made-up purchases here: they mislead customers.
 */
import type { Product } from "@/types";

const WINDOW_MS = 48 * 60 * 60 * 1000;
const ROUND_MS = 5 * 60 * 1000;
const MAX_NOTES = 8;

export interface RecentPurchase {
  id: string;
  name: string;
  image_url: string;
  /** When it was ordered (ms), rounded down to 5 minutes. */
  at: number;
}

export interface WooOrderLines {
  status?: string;
  date_created_gmt?: string;
  line_items?: { product_id?: number }[];
}

/** One drink per order (the dearest still on sale), newest first, no drink twice. */
export function toRecentPurchases(orders: WooOrderLines[], catalogue: Product[], now: number): RecentPurchase[] {
  const byId = new Map(catalogue.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const out: RecentPurchase[] = [];
  const dated = orders
    .filter((o) => o.status === "processing" || o.status === "completed")
    .map((o) => ({ o, at: Date.parse(`${o.date_created_gmt}Z`) }))
    .filter(({ at }) => Number.isFinite(at) && at <= now && now - at <= WINDOW_MS)
    .sort((a, b) => b.at - a.at);
  for (const { o, at } of dated) {
    const best = (o.line_items ?? [])
      .map((l) => byId.get(String(l.product_id)))
      .filter((p): p is Product => !!p && p.in_stock && !!p.image_url && !seen.has(p.id))
      .sort((a, b) => b.price_ugx - a.price_ugx)[0];
    if (!best) continue;
    seen.add(best.id);
    out.push({ id: best.id, name: best.name, image_url: best.image_url, at: Math.floor(at / ROUND_MS) * ROUND_MS });
    if (out.length >= MAX_NOTES) break;
  }
  return out;
}

export async function fetchRecentOrders(): Promise<WooOrderLines[]> {
  const host = (process.env.NEXT_PUBLIC_WORDPRESS_API_URL || "https://kafundawines.com")
    .replace(/\/graphql\/?$/, "")
    .replace(/^https?:\/\//, "");
  const ip = process.env.WP_ORIGIN_IP;
  const key = process.env.WC_CONSUMER_KEY || process.env.WP_APP_USER;
  const secret = process.env.WC_CONSUMER_SECRET || process.env.WP_APP_PASS;
  if (!key || !secret) return [];
  const res = await fetch(
    `${ip ? `http://${ip}` : `https://${host}`}/wp-json/wc/v3/orders?status=processing,completed&orderby=date&order=desc&per_page=20` +
      `&_fields=status,date_created_gmt,line_items`,
    {
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`,
        ...(ip ? { Host: host } : {}),
      },
      signal: AbortSignal.timeout(8_000),
      // WordPress is asked at most once every 10 minutes, however many shoppers there are.
      next: { revalidate: 600 },
    }
  );
  if (!res.ok) throw new Error(`Woo orders ${res.status}`);
  const data: unknown = await res.json();
  return Array.isArray(data) ? (data as WooOrderLines[]) : [];
}
