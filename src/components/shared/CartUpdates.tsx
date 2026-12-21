"use client";

/** Tells the customer what changed in their cart since they filled it: new prices and sold-out items. */

import { useEffect } from "react";
import { useCart } from "@/context/CartContext";

export default function CartUpdates() {
  const { cart, cartNotices, refreshCart, removeFromCart } = useCart();
  const hasItems = cart.length > 0;

  useEffect(() => {
    if (hasItems) void refreshCart();
    // Once per visit to the page, as soon as the saved cart has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasItems]);

  const gone = cart.filter((i) => i.unavailable);
  if (gone.length === 0 && cartNotices.length === 0) return null;

  return (
    <div role="status" className="mb-5 space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm font-medium text-amber-900">
      {cartNotices.map((n) => <p key={n}>{n}</p>)}
      {gone.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-3">
          <p><span className="font-bold">{i.name}</span> is sold out. Remove it to order the rest.</p>
          <button type="button" onClick={() => removeFromCart(i.id)}
            className="min-h-11 shrink-0 rounded-xl bg-zinc-900 px-3.5 text-xs font-bold text-white hover:bg-black">
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
