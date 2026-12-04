/**
 * Homepage FAQ — answers the questions people actually type into Google
 * ("alcohol delivery Kampala", "can I pay cash on delivery"…), visible on the
 * page AND as FAQPage schema. Every answer is built from lib/constants, so it
 * can't drift from what checkout really does. Server component, no JS.
 */

import { CONTACT, DELIVERY_FEE, STORES } from "@/lib/constants";
import { activeGiftPromo } from "@/lib/campaign";

function faqs(): { q: string; a: string }[] {
  const gift = activeGiftPromo();
  const stores = STORES.map((s) => s.name.replace(/^Kafunda\s*[—-]\s*/, "")).join(", ");
  const free = DELIVERY_FEE.FREE_DELIVERY_THRESHOLD_UGX.toLocaleString("en-US");

  return [
    ...(gift
      ? [{
          q: "What is the Kafunda festive season offer?",
          a: `Spend more, get more: shop for UGX ${gift.thresholdUgx.toLocaleString("en-US")} or more and get a FREE ${gift.giftName} with your order. It's added automatically, no code needed.`,
        }]
      : []),
    {
      q: "Do you deliver wine and spirits in Kampala?",
      a: `Yes. Kafunda Wines & Spirits delivers wine, whisky, beer, gin, champagne and other drinks across Kampala, usually within 1–2 hours. Orders go out from our stores in ${stores}.`,
    },
    {
      q: "How much is delivery?",
      a: `The delivery fee is calculated from the driving distance between your pinned location and our nearest store, starting from UGX ${DELIVERY_FEE.MIN_UGX.toLocaleString("en-US")}. Delivery is free on orders over UGX ${free}.`,
    },
    {
      q: "How can I pay?",
      a: "Pay online with MTN Mobile Money, Airtel Money, Visa or Mastercard (securely through Pesapal), or pay cash when your order arrives.",
    },
    {
      q: "Can I order on WhatsApp or by phone?",
      a: `Yes. Message or call us on ${CONTACT.phone} and we'll take your order. You can also order in the Kafunda WineStore app on Google Play and the App Store.`,
    },
    {
      q: "When are you open?",
      a: `${CONTACT.hours.weekday}. ${CONTACT.hours.weekend}.`,
    },
    {
      q: "Do I need to be 18 to order?",
      a: "Yes. We only sell to adults aged 18 and over, and riders may ask for ID on delivery.",
    },
  ];
}

export default function HomeFaq() {
  const items = faqs();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <section aria-labelledby="home-faq-title" className="mx-auto max-w-4xl px-3.5 py-4 sm:px-4 md:py-6.5">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-kafunda-green">Good to know</p>
      <h2 id="home-faq-title" className="mt-1 text-2xl font-black tracking-tight text-zinc-900 sm:text-3xl">
        Wine &amp; spirits delivery in Kampala: your questions answered
      </h2>
      <div className="mt-5 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
        {items.map((f) => (
          <details key={f.q} className="group px-4.5 py-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-bold text-zinc-900">
              {f.q}
              <span aria-hidden className="text-lg leading-none text-kafunda-green transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
