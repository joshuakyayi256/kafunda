/**
 * /api/cart/refresh?ids=1,2,3 - live price and stock for the lines in a cart.
 * Carts live in the browser for days, so a price saved before a sale ended (or
 * a bottle that has since sold out) has to be corrected before checkout, which
 * always charges the live price.
 */
import { NextRequest, NextResponse } from "next/server";
import { getProductsByIds } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ids = (request.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => /^\d{1,10}$/.test(id))
    .slice(0, 100);
  if (ids.length === 0) return NextResponse.json({ ok: true, products: [] });

  try {
    const products = await getProductsByIds(ids);
    return NextResponse.json(
      {
        ok: true,
        products: products.map((p) => ({
          id: p.id,
          price_ugx: p.price_ugx,
          original_price_ugx: p.original_price_ugx,
          is_sale: p.is_sale,
          in_stock: p.in_stock,
        })),
      },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } }
    );
  } catch (err) {
    // Unknown is not "sold out": the cart keeps what it has and checkout re-checks.
    console.warn("[cart/refresh] failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
