"use client";

/**
 * "Spend more. Get more!" progress bar — how far the cart is from the free
 * free gift (lib/campaign.ts → GIFT_PROMO). Renders nothing outside the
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
          ? "border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 sm:px-4"
          : "rounded-xl border border-amber-200 bg-amber-50 p-3"
      }
      aria-live="polite"
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            unlocked ? "bg-kafunda-green text-white" : "bg-white text-amber-700 ring-1 ring-amber-200"
          }`}
        >
          <Gift className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-zinc-800">
            {unlocked ? (
              <>
                <span className="font-black text-kafunda-green">Free {promo.giftName}</span> added
              </>
            ) : (
              <>
                Add <span className="font-black">{formatUGX(remaining)}</span> for a{" "}
                <span className="font-black">free mug</span>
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
              className="h-full rounded-full bg-amber-400 transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {!unlocked && showShopLink && (
            <Link href="/shop" className="mt-1.5 inline-block text-sm font-bold text-kafunda-green hover:underline">
              Add something →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
