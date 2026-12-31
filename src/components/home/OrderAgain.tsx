"use client";

/**
 * "Order again" for returning customers: their last order in one tap, at
 * today's prices, without what has sold out. The order is remembered on their
 * own phone only (lib/track.ts). Nothing shows for first-time visitors.
 */

import { useEffect, useState } from "react";
import Image from "next/image";
import { Loader2, RotateCcw } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { getLastOrder } from "@/lib/track";
import type { CartItem, Product } from "@/types";

export default function OrderAgain() {
  const { cart, restoreCart, openCart } = useCart();
  const { toast } = useToast();
  const [items, setItems] = useState<CartItem[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setItems(getLastOrder()), 0);
    return () => clearTimeout(t);
  }, []);

  if (items.length === 0 || cart.length > 0) return null;

  const again = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/cart/refresh?ids=${items.map((i) => i.id).join(",")}`, { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; products?: Partial<Product>[] };
      if (!data.ok || !data.products) throw new Error("unavailable");
      const live = new Map(data.products.map((p) => [p.id, p]));
      const ready = items.flatMap(({ quantity, ...product }) => {
        const now = live.get(product.id);
        return now?.in_stock && (now.price_ugx ?? 0) > 0 ? [{ product: { ...product, ...now }, quantity }] : [];
      });
      if (ready.length === 0) { toast("Sorry, those are sold out today", "info"); return; }
      restoreCart(ready);
      if (ready.length < items.length) toast("Some items are sold out, so we left them out", "info");
      openCart();
    } catch {
      toast("Could not load your order. Please try again", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Order again" className="mx-auto max-w-7xl px-2.5 pt-2.5 sm:px-4 lg:px-5.5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3">
        <div className="flex -space-x-2">
          {items.slice(0, 3).map((i) => (
            <Image key={i.id} src={i.image_url} alt="" width={64} height={64} className="h-13 w-13 rounded-full border border-gray-200 bg-white object-contain p-1" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-tight text-zinc-900">Welcome back</p>
          <p className="truncate text-sm text-zinc-600">
            {items[0].name}{items.length > 1 ? ` + ${items.length - 1} more` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={again}
          disabled={busy}
          className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-kafunda-green px-6 text-base font-black text-white transition-colors hover:bg-kafunda-green-deep sm:w-auto"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <RotateCcw className="h-5 w-5" />} Order again
        </button>
      </div>
    </section>
  );
}
