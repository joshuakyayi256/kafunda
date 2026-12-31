"use client";

/**
 * Cart bar for phones: once something is in the cart, the total and a way to
 * pay stay in reach while shopping, with what's missing for the free gift.
 * Product pages have their own pinned bar; cart and checkout have Pay.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { activeGiftPromo } from "@/lib/campaign";
import { formatUGX } from "@/lib/utils";

/** Pages where the bar shows (BackToTop moves up to make room). */
export const cartBarPage = (pathname: string) => !/^\/(product|cart|checkout|marketing)/.test(pathname);

export default function CartBar() {
  const { itemsCount, subtotal } = useCart();
  const pathname = usePathname();
  if (itemsCount === 0 || !cartBarPage(pathname)) return null;

  const gift = activeGiftPromo();
  const missing = gift ? gift.thresholdUgx - subtotal : 0;
  const note = !gift ? null : missing > 0 ? `Add ${formatUGX(missing)} for a free mug` : "Free mug added";

  return (
    <>
      {/* Keeps the end of the footer clear of the bar. */}
      <div aria-hidden className="h-16 bg-kafunda-green-deep md:hidden" />
      <Link
        href="/checkout"
        className="fixed inset-x-2 bottom-17 z-40 flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-kafunda-crimson px-4 py-2 text-white shadow-lg md:hidden"
      >
        <span className="min-w-0">
          <span className="block text-base font-black leading-tight">
            {itemsCount} {itemsCount === 1 ? "item" : "items"} · {formatUGX(subtotal)}
          </span>
          {note && <span className="block text-sm font-semibold leading-tight">{note}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-base font-black">
          Checkout <ArrowRight className="h-5 w-5" />
        </span>
      </Link>
    </>
  );
}
