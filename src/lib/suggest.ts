/**
 * What to offer next to a cart: the mixers and extras that go with what's in
 * it, led by one bottle that would reach the free gift. Plain rules over the
 * real catalogue. First match in each list that is in stock wins.
 */
import type { Product } from "@/types";
import type { GiftPromo } from "@/lib/campaign";

const COLA = [/coca-cola original soda -\s*2l/i, /pepsi soda - 2l/i, /coca-cola/i];
const TONIC = [/tonic water\s*-\s*500/i, /tonic water/i];
const SODA_WATER = [/soda water/i];
const JUICE = [/delmonte tropical juice/i, /juice/i];
const LEMON = [/schweppes lemon/i, /sprite soda -\s*2l/i, /sprite soda/i];
const LIME = [/lime cordial/i];
const CUPS = [/disposable cups.*300ml/i, /disposable cups/i];
const NAPKINS = [/napkins/i];
const OPENER = [/wine opener/i];
const WATER = [/drinking water - 1\.5l/i, /drinking water - 500ml/i];

const GOES_WITH: { match: RegExp; add: RegExp[][] }[] = [
  { match: /gin/i, add: [TONIC, LEMON, CUPS] },
  { match: /tequila/i, add: [LIME, JUICE, CUPS] },
  { match: /vodka/i, add: [JUICE, LEMON, CUPS] },
  { match: /whisk|bourbon|scotch|cognac|brandy/i, add: [COLA, SODA_WATER, CUPS] },
  { match: /\brum|spirit/i, add: [COLA, LIME, CUPS] },
  { match: /wine|champagne|prosecco|sparkling/i, add: [OPENER, CUPS, NAPKINS] },
  { match: /cream|liqueur|bitter/i, add: [CUPS, COLA, NAPKINS] },
  { match: /beer|cider/i, add: [CUPS, WATER, NAPKINS] },
];

/** Furthest a cart can be from the gift and still be offered one bottle to reach it. */
const MAX_GAP_UGX = 40_000;

export interface Suggestion {
  product: Product;
  /** Offered because adding this one item earns the free gift (at most one per cart). */
  unlocksGift: boolean;
}

export function suggestForCart(catalogue: Product[], cartIds: string[], subtotal: number, gift: GiftPromo | null): Suggestion[] {
  const inCart = new Set(cartIds);
  const lines = catalogue.filter((p) => inCart.has(p.id));
  if (lines.length === 0) return [];
  const free = catalogue.filter((p) => !inCart.has(p.id) && p.in_stock && p.price_ugx > 0 && p.image_url);
  const out: Suggestion[] = [];

  const gap = gift ? gift.thresholdUgx - subtotal : 0;
  if (gap > 0 && gap <= MAX_GAP_UGX) {
    // The cheapest thing that gets there, from a shelf already in the cart if possible.
    const shelves = new Set(lines.flatMap((p) => p.category.split(",").map((c) => c.trim())));
    const enough = free
      .filter((p) => p.price_ugx >= gap && p.price_ugx <= gap + 25_000 && !/altar|refill/i.test(p.name))
      .sort((a, b) => a.price_ugx - b.price_ugx);
    const pick = enough.find((p) => p.category.split(",").some((c) => shelves.has(c.trim()))) ?? enough[0];
    if (pick) out.push({ product: pick, unlocksGift: true });
  }

  const cats = lines.map((p) => p.category).join(",");
  const extras = GOES_WITH.filter((g) => g.match.test(cats)).flatMap((g) => g.add);
  for (const options of extras) {
    if (out.length >= 4) break;
    // Skip a kind they already have (any cola covers cola).
    if (options.some((re) => lines.some((p) => re.test(p.name)))) continue;
    const taken = new Set(out.map((s) => s.product.id));
    if (options.some((re) => out.some((s) => re.test(s.product.name)))) continue;
    for (const re of options) {
      const hit = free.find((p) => !taken.has(p.id) && !/\+/.test(p.name) && re.test(p.name));
      if (hit) { out.push({ product: hit, unlocksGift: false }); break; }
    }
  }
  return out;
}
