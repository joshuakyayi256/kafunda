/** /api/recent-orders - drinks really bought in the last 48 hours (lib/recentOrders.ts). */
import { NextResponse } from "next/server";
import { getAllProducts } from "@/lib/api";
import { fetchRecentOrders, toRecentPurchases } from "@/lib/recentOrders";

export const dynamic = "force-dynamic";

export async function GET() {
  // On failure answer "none" and keep that for 10 minutes too: a struggling
  // WordPress must not be asked again by every visitor.
  let items: ReturnType<typeof toRecentPurchases> = [];
  try {
    const [orders, products] = await Promise.all([fetchRecentOrders(), getAllProducts()]);
    items = toRecentPurchases(orders, products, Date.now());
  } catch (err) {
    console.warn("[recent-orders]", err instanceof Error ? err.message : err);
  }
  return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=600" } });
}
