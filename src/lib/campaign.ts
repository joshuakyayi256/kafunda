/**
 * Store-wide sales shown on the homepage (hero, picks grid, WhatsApp band).
 *
 * To run the next one, add it here AND in kafunda_mkt_campaign() in the
 * WordPress snippet, so pushes and the site name the same sale. Outside every
 * window the homepage simply says "Today's Picks", so a sale never lingers.
 *
 * A saving is only ever shown for products with a sale price in WooCommerce
 * (wp-admin → Products, with the "Schedule" dates).
 */
export interface Campaign {
  name: string;
  start: Date;
  end: Date;
  /** Shown on the hero, e.g. "Ends 30 Nov". */
  endsLabel: string;
}

/** Kampala time (EAT, UTC+3). */
export const CAMPAIGNS: Campaign[] = [
  {
    name: "Black November",
    start: new Date("2026-11-01T00:00:00+03:00"),
    end: new Date("2026-11-30T23:59:59+03:00"),
    endsLabel: "Ends 30 Nov",
  },
  {
    name: "Christmas Sale",
    start: new Date("2026-12-01T00:00:00+03:00"),
    end: new Date("2026-12-25T23:59:59+03:00"),
    endsLabel: "Ends 25 Dec",
  },
];

export function currentCampaign(now: number = Date.now()): Campaign | null {
  return CAMPAIGNS.find((c) => now >= c.start.getTime() && now <= c.end.getTime()) ?? null;
}

/* ── Spend-and-get gift ─────────────────────────────────────────────────────
 * "Spend more. Get more!" — shop for UGX 50k+ and get a free Coffee Travel Mug.
 * Shown on the hero, the cart and checkout, and stamped on qualifying orders
 * (server-verified subtotal) so the packing team adds the mug. Outside the
 * window nothing shows. To change the offer, edit only this object.
 */
export interface GiftPromo {
  /** Goods subtotal (before delivery / online charge) that unlocks the gift. */
  thresholdUgx: number;
  giftName: string;
  start: Date;
  end: Date;
  /** Poster artwork in /public/promo. */
  posters: { src: string; alt: string; width: number; height: number }[];
}

export const GIFT_PROMO: GiftPromo = {
  thresholdUgx: 50_000,
  giftName: "Coffee Travel Mug",
  start: new Date("2026-12-01T00:00:00+03:00"),
  end: new Date("2026-12-31T23:59:59+03:00"),
  posters: [
    {
      src: "/promo/festive-mug-red.jpg",
      alt: "Kafunda festive season offer: shop for UGX 50k and above and get 1 free coffee travel mug",
      width: 1024,
      height: 1280,
    },
    {
      src: "/promo/festive-mug-gold.jpg",
      alt: "Festive Season Special at Kafunda WineStore: spend more, get more — free coffee travel mug on orders of 50k and above",
      width: 1024,
      height: 1280,
    },
  ],
};

/** The gift offer if it's running now, else null. */
export function activeGiftPromo(now: number = Date.now()): GiftPromo | null {
  const p = GIFT_PROMO;
  return now >= p.start.getTime() && now <= p.end.getTime() ? p : null;
}

/** Does this goods subtotal earn the gift right now? */
export function qualifiesForGift(goodsSubtotalUgx: number, now: number = Date.now()): boolean {
  const p = activeGiftPromo(now);
  return !!p && goodsSubtotalUgx >= p.thresholdUgx;
}

/**
 * Order note with the gift line prepended when the (server-verified)
 * subtotal qualifies — so whoever packs the order sees it first.
 */
export function orderNoteWithGift(customerNote: string | undefined, goodsSubtotalUgx: number): string {
  const note = (customerNote || "").trim();
  if (!qualifiesForGift(goodsSubtotalUgx)) return note;
  // Plain ASCII on purpose — emoji have turned into mojibake on this stack.
  const gift = `*** FREE GIFT: 1 x ${GIFT_PROMO.giftName} (festive promo - order over UGX ${GIFT_PROMO.thresholdUgx.toLocaleString("en-US")}). Please pack it. ***`;
  return note ? `${gift}\n\n${note}` : gift;
}
