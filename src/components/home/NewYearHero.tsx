/**
 * New Year homepage hero (Jan 2027): midnight green and gold, few words, two
 * big buttons, then four bottles with Add to cart. Shown while the New Year
 * Sale (lib/campaign.ts) runs; afterwards the homepage goes back to
 * DailyPicksHero by itself. The fireworks burst inside the banner only,
 * never over the products.
 */

import Link from "next/link";
import { Gift, MessageCircle, ShoppingBag } from "lucide-react";
import type { Product } from "@/types";
import type { GiftPromo } from "@/lib/campaign";
import { CONTACT } from "@/lib/constants";
import { PickCard } from "@/components/home/DailyPicksHero";

/**
 * One firework: rays burst outwards, then the sparks at their tips twinkle out.
 * Two layers so each is a single GPU-only animation (.ny-rays / .ny-sparks in
 * globals.css). `delay` staggers them; still for prefers-reduced-motion.
 */
function Firework({ className, rays = 12, delay }: { className: string; rays?: number; delay: number }) {
  const turns = Array.from({ length: rays }, (_, i) => ({ i, turn: `rotate(${(360 / rays) * i})` }));
  const layer = { className: "absolute inset-0 h-full w-full", viewBox: "-50 -50 100 100" };
  const style = { animationDelay: `${delay}s` };
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`}>
      <svg {...layer} className={`ny-rays ${layer.className}`} style={style}>
        {turns.map(({ i, turn }) => (
          <line key={i} transform={turn} x1="0" y1="-14" x2="0" y2={i % 2 ? -30 : -40} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        ))}
      </svg>
      <svg {...layer} className={`ny-sparks ${layer.className}`} style={style}>
        {turns.map(({ i, turn }) => (
          <circle key={i} transform={turn} cx="0" cy={i % 2 ? -35 : -46} r="1.8" fill="currentColor" />
        ))}
      </svg>
    </div>
  );
}

export default function NewYearHero({ picks, gift }: { picks: Product[]; gift: GiftPromo | null }) {
  const waHref = `${CONTACT.whatsapp}?text=${encodeURIComponent("Hi Kafunda! Happy New Year. I'd like to order.")}`;

  return (
    <div className="mx-auto max-w-7xl px-2.5 pt-2.5 sm:px-4 md:pt-4 lg:px-5.5">
      <section
        aria-labelledby="new-year-title"
        className="relative overflow-hidden rounded-2xl bg-linear-to-b from-[#06240f] to-[#0f4a20] md:rounded-3xl"
      >
        <Firework delay={0} className="-right-6 -top-6 h-36 w-36 text-amber-300 sm:right-10 sm:top-0 sm:h-56 sm:w-56" />
        <Firework rays={10} delay={-1.3} className="right-30 top-1 h-14 w-14 text-amber-100 sm:right-72 sm:top-28 sm:h-28 sm:w-28" />
        <Firework rays={10} delay={-2.5} className="hidden text-amber-200 lg:right-[34rem] lg:top-4 lg:block lg:h-32 lg:w-32" />

        <div className="relative p-3 sm:p-5 lg:p-7">
          <p className="text-5xl font-black leading-[0.95] tracking-tight text-white sm:text-6xl lg:text-7xl">
            Happy
            <span className="block text-amber-300">New Year</span>
          </p>
          <h1 id="new-year-title" className="mt-3 text-base font-semibold text-white sm:text-lg">
            Drinks delivered in Kampala. Pay on delivery.
          </h1>
          {gift && (
            <p className="mt-2 inline-flex items-center gap-2 text-base font-bold text-amber-300">
              <Gift className="h-5 w-5" /> Free mug when you buy for {gift.thresholdUgx / 1000}k
            </p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:gap-3">
            <Link
              href="/shop"
              className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-amber-300 px-4 text-base font-black text-zinc-900 transition-colors hover:bg-amber-200 sm:px-8"
            >
              <ShoppingBag className="h-5 w-5" /> Shop now
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-black text-emerald-700 transition-colors hover:bg-emerald-50 sm:px-8"
            >
              <MessageCircle className="h-5 w-5" /> WhatsApp
            </a>
          </div>

          {picks.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-6 sm:gap-3 md:grid-cols-4">
              {picks.map((p) => <PickCard key={p.id} product={p} />)}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
