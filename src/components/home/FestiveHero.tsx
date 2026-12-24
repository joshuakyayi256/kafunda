"use client";

/**
 * Christmas / festive-season homepage hero (Dec 2026).
 *
 * Leads with the offer from the posters — "Spend more. Get more!": shop for
 * UGX 50k+ and get a FREE Coffee Travel Mug — then puts four real bottles with
 * one-tap Add to cart right under it, so ad and push traffic can act without
 * scrolling. The poster artwork (public/promo) sits beside the copy.
 *
 * Shown only while GIFT_PROMO (lib/campaign.ts) is live; otherwise the
 * homepage falls back to DailyPicksHero.
 */

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Gift, MessageCircle, Truck, Banknote } from "lucide-react";
import { Product } from "@/types";
import type { GiftPromo } from "@/lib/campaign";
import { CONTACT, DELIVERY } from "@/lib/constants";
import { PickCard } from "@/components/home/DailyPicksHero";
import FestiveHangers from "@/components/home/FestiveHangers";

/** Midnight starting Christmas Day, Kampala time. */
const CHRISTMAS = new Date("2026-12-25T00:00:00+03:00").getTime();
/** Midnight starting New Year's Day, Kampala time: the countdown after Christmas. */
const NEW_YEAR = new Date("2027-01-01T00:00:00+03:00").getTime();

/** Which moment we're counting down to right now. */
function countdownTarget(now: number) {
  return now < CHRISTMAS ? { at: CHRISTMAS, label: "Christmas in" } : { at: NEW_YEAR, label: "New Year in" };
}

function ChristmasCountdown() {
  // null until mounted so server and client markup match.
  const [left, setLeft] = useState<{ d: number; h: number; m: number; s: number; label: string } | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const { at, label } = countdownTarget(now);
      const s = Math.floor(Math.max(0, at - now) / 1000);
      setLeft({ d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60, label });
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);

  if (left && left.d + left.h + left.m + left.s === 0) return null; // New Year is here

  const cells: [string, number | undefined][] = [
    ["Days", left?.d], ["Hrs", left?.h], ["Min", left?.m], ["Sec", left?.s],
  ];

  return (
    <div className="flex items-center gap-2" aria-label={`Countdown: ${left?.label ?? "Christmas in"}`}>
      <span className="min-w-22 text-[10px] font-black uppercase tracking-[0.18em] text-white/70">{left?.label ?? " "}</span>
      <div className="flex gap-1">
        {cells.map(([label, v]) => (
          <span key={label} className="flex min-w-10 flex-col items-center rounded-lg bg-black/25 px-1.5 py-1 ring-1 ring-white/15">
            <span className="text-sm font-black tabular-nums leading-none text-white">
              {v === undefined ? "--" : String(v).padStart(2, "0")}
            </span>
            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-white/60">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function FestiveHero({
  picks,
  promo,
  saleEnds,
}: {
  picks: Product[];
  promo: GiftPromo;
  saleEnds?: string;
}) {
  const poster = promo.posters[0];
  const thresholdK = `${promo.thresholdUgx / 1000}k`;
  const waHref = `${CONTACT.whatsapp}?text=${encodeURIComponent(
    `Hi Kafunda! I'd like to order for the festive season (and get the free ${promo.giftName}).`
  )}`;

  return (
    <div className="relative mx-auto max-w-7xl px-2.5 pt-2.5 sm:px-4 md:pt-4 lg:px-5.5">
      <FestiveHangers />
      <section
        aria-labelledby="festive-hero-title"
        className="relative overflow-hidden rounded-2xl bg-linear-to-br from-[#b3141c] via-[#d0201f] to-[#7d0d12] md:rounded-3xl"
      >
        {/* Decorative: soft glows + a light sprinkle of "snow" */}
        <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-amber-300/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 right-10 h-80 w-80 rounded-full bg-kafunda-green/30 blur-3xl" />
        <div aria-hidden className="festive-snow pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative p-2.5 sm:p-4 lg:p-5.5">
          <div className="grid grid-cols-[1fr_auto] items-center gap-3 sm:gap-6 lg:grid-cols-[1fr_auto]">
            {/* Copy */}
            <div className="min-w-0 px-1 pt-1 sm:p-0">
              <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200 ring-1 ring-white/25">
                <Gift className="h-3 w-3" /> Festive season{saleEnds ? ` · ${saleEnds}` : ""}
              </p>

              <p className="text-[28px] font-black uppercase leading-[0.95] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Spend more.
                <span className="block text-amber-300">Get more!</span>
              </p>

              {/* The heading says what we sell; the slogan above doesn't. */}
              <h1 id="festive-hero-title" className="mt-2 max-w-md text-xs font-medium leading-relaxed text-white/85 sm:text-sm">
                Festive wines, whisky &amp; bubbly delivered across Kampala in{" "}
                {DELIVERY.estimatedTime.replace("-", "–")}. Pay on delivery.
              </h1>

              {/* The offer */}
              <div className="mt-3 inline-flex items-center gap-3 rounded-2xl bg-white px-2.5 py-2 sm:mt-4 sm:px-3.5 sm:py-2.5">
                <div className="leading-none">
                  <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 sm:text-[10px]">Shop for</p>
                  <p className="text-2xl font-black text-kafunda-crimson sm:text-4xl">{thresholdK}+</p>
                </div>
                <div className="h-9 w-px bg-zinc-200 sm:h-12" />
                <div className="leading-tight">
                  <p className="text-sm font-black uppercase text-kafunda-green sm:text-lg">1 Free</p>
                  <p className="text-[11px] font-bold text-zinc-700 sm:text-sm">{promo.giftName}</p>
                </div>
              </div>

              <div className="mt-3 hidden sm:block">
                <ChristmasCountdown />
              </div>

              {/* Desktop CTAs */}
              <div className="mt-5 hidden flex-wrap gap-2 lg:flex">
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-300 px-5 py-3 text-xs font-black uppercase tracking-wider text-zinc-900 transition-colors hover:bg-amber-200"
                >
                  Shop Christmas drinks <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-3 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-white/20"
                >
                  <MessageCircle className="h-4 w-4" /> Order on WhatsApp
                </a>
              </div>

              <ul className="mt-4 hidden flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-white/80 lg:flex">
                <li className="inline-flex items-center gap-1.5"><Truck className="h-3.5 w-3.5 text-amber-300" /> 1–2 hr delivery</li>
                <li className="inline-flex items-center gap-1.5"><Banknote className="h-3.5 w-3.5 text-amber-300" /> Cash, Mobile Money or Card</li>
              </ul>
            </div>

            {/* Poster */}
            <Link
              href="/shop"
              aria-label={`Shop now: free ${promo.giftName} on orders over UGX ${thresholdK}`}
              className="relative block w-28 shrink-0 -rotate-2 overflow-hidden rounded-xl ring-4 ring-white/90 transition-transform hover:rotate-0 sm:w-48 md:w-56 lg:w-64"
            >
              <Image
                src={poster.src}
                alt={poster.alt}
                width={poster.width}
                height={poster.height}
                preload
                sizes="(max-width: 640px) 112px, (max-width: 1024px) 224px, 256px"
                className="h-auto w-full"
              />
            </Link>
          </div>

          {/* Mobile countdown */}
          <div className="mt-3 sm:hidden">
            <ChristmasCountdown />
          </div>

          {/* Today's picks — one tap to cart */}
          {picks.length > 0 && (
            <div className="mt-4 sm:mt-6">
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-white/80">
                Today&apos;s Christmas picks
              </p>
              <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
                {picks.map((p) => <PickCard key={p.id} product={p} />)}
              </div>
            </div>
          )}

          {/* Phones and tablets: CTAs after the bottles */}
          <div className="mt-3 grid grid-cols-2 gap-2 lg:hidden">
            <Link
              href="/shop"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-300 px-2.5 py-2.5 text-[11px] font-black uppercase tracking-wide text-zinc-900"
            >
              Shop now <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-2.5 py-2.5 text-[11px] font-black uppercase tracking-wide text-white"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
