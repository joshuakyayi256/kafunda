"use client";

/**
 * "Add these too?" - what goes with this cart (tonic with gin, cola with
 * whisky...), led by one bottle that would earn the free gift. Used in the
 * cart drawer and on the cart page. The choice is made on the server
 * (lib/suggest.ts). Renders nothing when there's nothing to suggest.
 */

import { useEffect, useState } from "react";
import Image from "next/image";
import { Gift, Plus } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatUGX } from "@/lib/utils";
import type { Suggestion } from "@/lib/suggest";

export default function CompleteYourOrder({ active = true, max = 4 }: {
  /** The drawer is always in the page: only ask while it's open. */
  active?: boolean;
  max?: number;
}) {
  const { cart, subtotal, addToCart } = useCart();
  const [items, setItems] = useState<Suggestion[]>([]);
  const ids = cart.map((c) => c.id).sort().join(",");

  useEffect(() => {
    if (!active || !ids) return;
    const ctl = new AbortController();
    // A short wait, so tapping + several times asks once.
    const t = setTimeout(() => {
      fetch(`/api/cart/suggest?ids=${ids}&subtotal=${subtotal}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d: { items?: Suggestion[] }) => setItems(d.items ?? []))
        .catch(() => { /* optional extra */ });
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [active, ids, subtotal]);

  const show = items.filter((s) => !cart.some((c) => c.id === s.product.id)).slice(0, max);
  if (show.length === 0 || !ids) return null;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-3">
      <h3 className="mb-2.5 text-base font-black text-zinc-900">Add these too?</h3>
      <div className="space-y-2.5">
        {show.map(({ product: p, unlocksGift }) => (
          <div key={p.id} className="flex items-center gap-2.5">
            <Image src={p.image_url} alt="" width={64} height={64} className="h-12 w-12 shrink-0 rounded-lg object-contain" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-bold leading-snug text-zinc-900">{p.name}</p>
              <p className="text-sm font-black text-zinc-900">{formatUGX(p.price_ugx)}</p>
              {unlocksGift && (
                <p className="flex items-center gap-1 text-xs font-bold text-kafunda-crimson">
                  <Gift className="h-3.5 w-3.5" /> Gets you the free mug
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => addToCart(p)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-kafunda-green px-4 text-sm font-black text-white transition-colors hover:bg-kafunda-green-deep"
              aria-label={`Add ${p.name} to cart`}
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
