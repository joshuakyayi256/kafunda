"use client";

/**
 * "Spend more. Get more!" progress bar — how far the cart is from the free
 * festive gift (lib/campaign.ts → GIFT_PROMO). Renders nothing outside the
 * promo window or with an empty cart. Used in the cart drawer, cart page and
 * checkout so the customer sees the same promise at every step.
 */

import Link from "next/link";
import { Gift } from "lucide-react";
import { activeGiftPromo } from "@/lib/campaign";
import { formatUGX } from "@/lib/utils";

export default function GiftProgress({
  subtotal,
  variant = "card",
  showShopLink = false,
}: {
  subtotal: number;
  /** "card" = rounded box, "bar" = full-width strip (cart drawer). */
  variant?: "card" | "bar";
  showShopLink?: boolean;
}) {
  const promo = activeGiftPromo();
  if (!promo || subtotal <= 0) return null;

  const unlocked = subtotal >= promo.thresholdUgx;
  const remaining = Math.max(0, promo.thresholdUgx - subtotal);
  const pct = Math.min(100, Math.round((subtotal / promo.thresholdUgx) * 100));

  return (
    <div
      className={
        variant === "bar"
          ? "border-b border-kafunda-crimson/15 bg-linear-to-r from-red-50 to-amber-50 px-3.5 py-2.5 sm:px-4"
          : "rounded-xl border border-kafunda-crimson/15 bg-linear-to-r from-red-50 to-amber-50 p-3"
      }
      aria-live="polite"
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            unlocked ? "bg-kafunda-crimson text-white" : "bg-white text-kafunda-crimson ring-1 ring-kafunda-crimson/20"
          }`}
        >
          <Gift className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold leading-snug text-zinc-800">
            {unlocked ? (
              <>
                You&apos;ve unlocked a <span className="font-black text-kafunda-crimson">FREE {promo.giftName}</span>!
                It comes with your order.
              </>
            ) : (
              <>
                Add <span className="font-black text-kafunda-crimson">{formatUGX(remaining)}</span> more to get a{" "}
                <span className="font-black">FREE {promo.giftName}</span>
              </>
            )}
          </p>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-black/5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={`Progress to free ${promo.giftName}`}
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-kafunda-crimson to-amber-400 transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {!unlocked && showShopLink && (
            <Link href="/shop" className="mt-1.5 inline-block text-[11px] font-bold text-kafunda-crimson hover:underline">
              Add something →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
