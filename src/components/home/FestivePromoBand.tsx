/**
 * Mid-page reminder of the festive offer, using the gold "Festive Season
 * Special" poster. Server component — no JS shipped. Only rendered while
 * GIFT_PROMO is live (see app/page.tsx).
 */

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Gift, Check } from "lucide-react";
import type { GiftPromo } from "@/lib/campaign";
import { APP_LINKS, CONTACT } from "@/lib/constants";

export default function FestivePromoBand({ promo }: { promo: GiftPromo }) {
  const poster = promo.posters[1] ?? promo.posters[0];
  const thresholdK = `${promo.thresholdUgx / 1000}k`;

  return (
    <section aria-labelledby="festive-band-title" className="mx-auto max-w-7xl px-3 py-8 sm:px-6 md:py-12 lg:px-8">
      <div className="grid items-center gap-6 overflow-hidden rounded-3xl bg-linear-to-br from-amber-50 via-white to-red-50 p-5 ring-1 ring-amber-200/60 sm:p-8 md:grid-cols-[minmax(0,360px)_1fr] md:gap-10">
        <Link href="/shop" className="mx-auto block w-full max-w-xs overflow-hidden rounded-2xl shadow-xl md:max-w-none">
          <Image
            src={poster.src}
            alt={poster.alt}
            width={poster.width}
            height={poster.height}
            sizes="(max-width: 768px) 320px, 360px"
            className="h-auto w-full"
          />
        </Link>

        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-kafunda-crimson px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-white">
            <Gift className="h-3 w-3" /> Festive Season Special
          </p>
          <h2 id="festive-band-title" className="mt-3 text-3xl font-black uppercase leading-none tracking-tight text-zinc-900 sm:text-5xl">
            Shop for <span className="text-kafunda-crimson">{thresholdK}</span> &amp; above,
            <span className="block text-kafunda-green">get a free {promo.giftName.toLowerCase()}</span>
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-600">
            Make your festive shopping even more rewarding. Every order of UGX{" "}
            {promo.thresholdUgx.toLocaleString("en-US")} or more comes with a free Kafunda{" "}
            {promo.giftName.toLowerCase()}.
          </p>

          <ul className="mt-4 space-y-1.5 text-sm font-semibold text-zinc-700">
            {[
              "Applied automatically — no code needed",
              "Delivered with your order in 1–2 hours",
              "Pay by Mobile Money, card or cash on delivery",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-kafunda-green" strokeWidth={3} /> {t}
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-full bg-kafunda-green px-7 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-kafunda-green-deep"
            >
              Start shopping <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={`tel:${CONTACT.phoneDial}`}
              className="text-sm font-black text-zinc-800 underline-offset-4 hover:underline"
            >
              Call {CONTACT.phone}
            </a>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <a href={APP_LINKS.android} target="_blank" rel="noopener noreferrer" aria-label="Get the Kafunda app on Google Play">
              <Image src="/badges/google-play.png" alt="Get it on Google Play" width={135} height={40} className="h-10 w-auto" />
            </a>
            <a href={APP_LINKS.ios} target="_blank" rel="noopener noreferrer" aria-label="Download the Kafunda app on the App Store">
              <Image src="/badges/app-store.png" alt="Download on the App Store" width={135} height={40} className="h-10 w-auto" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
