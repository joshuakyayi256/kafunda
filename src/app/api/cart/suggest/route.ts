/**
 * /api/cart/suggest?ids=1,2&subtotal=36000 - up to four things to add to this
 * cart (lib/suggest.ts). Uses the cached catalogue, never WordPress live, and
 * sends four products instead of the whole shop.
 */
import { NextRequest, NextResponse } from "next/server";
import { getAllProducts } from "@/lib/api";
import { activeGiftPromo } from "@/lib/campaign";
import { cardProduct } from "@/lib/card";
import { suggestForCart } from "@/lib/suggest";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const ids = (q.get("ids") ?? "").split(",").filter((id) => /^\d{1,10}$/.test(id)).slice(0, 100);
  const subtotal = Math.max(0, Number(q.get("subtotal")) || 0);
  if (ids.length === 0) return NextResponse.json({ items: [] });
  try {
    const items = suggestForCart(await getAllProducts(), ids, subtotal, activeGiftPromo())
      .map((s) => ({ ...s, product: cardProduct(s.product) }));
    return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
