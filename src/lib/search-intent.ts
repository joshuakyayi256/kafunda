/**
 * search-intent.ts  ->  src/lib/search-intent.ts
 *
 * "Smart" search WITHOUT any AI/API. It expands a customer's natural-language
 * query into matching terms + sort hints using hand-written maps over the data
 * you already have (name, category, brand, description, price, volume).
 *
 * Used by BOTH /api/search (navbar suggestions) and /shop (full results) so
 * search behaves identically everywhere.
 *
 * Examples it now understands:
 *   "smooth whisky for a gift"  -> whisky terms + premium price sort
 *   "sweet red for a party"     -> sweet+red wine terms + large-volume boost
 *   "cheap gin"                 -> gin + ascending price sort
 *   "bubbly"                    -> champagne/sparkling/prosecco
 */

import type { Product } from "@/types";

/** Words -> extra terms to match against name/category/brand/description. */
const SYNONYMS: Record<string, string[]> = {
  // categories / drink types
  bubbly: ["champagne", "sparkling", "prosecco", "cava"],
  fizz: ["champagne", "sparkling", "prosecco"],
  whiskey: ["whisky", "bourbon", "scotch"],
  whisky: ["whisky", "bourbon", "scotch"],
  spirit: ["whisky", "gin", "vodka", "rum", "tequila", "brandy", "cognac"],
  spirits: ["whisky", "gin", "vodka", "rum", "tequila", "brandy", "cognac"],
  liquor: ["whisky", "gin", "vodka", "rum", "tequila", "brandy", "cognac"],
  hard: ["whisky", "gin", "vodka", "rum", "tequila", "brandy", "cognac"],
  soft: ["juice", "water", "soda", "mixer", "non-alcoholic"],
  mixer: ["soda", "tonic", "juice", "water"],
  // flavour / style descriptors -> match in name/description
  smooth: ["smooth", "blended", "cream", "aged", "reserve"],
  sweet: ["sweet", "cream", "liqueur"],
  dry: ["dry", "brut"],
  strong: ["strong", "extreme", "overproof"],
  red: ["red", "merlot", "cabernet", "shiraz"],
  white: ["white", "chardonnay", "sauvignon"],
  rose: ["rose", "rosato"],
};

/** Occasion / intent words -> matching terms (loose, best-effort). */
const INTENT_TERMS: Record<string, string[]> = {
  gift: ["reserve", "premium", "xo", "single malt", "aged"],
  celebration: ["champagne", "sparkling", "prosecco"],
  party: ["pack", "5l", "1.5l", "case"],
  wedding: ["champagne", "sparkling", "wine"],
  dinner: ["wine", "red", "white"],
};

/** Price-sort hints from intent words. */
type PriceSort = "asc" | "desc" | null;
const CHEAP_WORDS = ["cheap", "cheapest", "affordable", "budget", "low", "inexpensive"];
const PREMIUM_WORDS = ["premium", "luxury", "expensive", "high-end", "top", "best", "finest", "gift"];
const PRICE_WORDS = new Set([...CHEAP_WORDS, ...PREMIUM_WORDS]);
function priceSortFromQuery(words: string[]): PriceSort {
  if (words.some((w) => CHEAP_WORDS.includes(w))) return "asc";
  if (words.some((w) => PREMIUM_WORDS.includes(w))) return "desc";
  return null;
}

/** "party"/"bulk" should favour large volumes. */
function volumeBoostFromQuery(words: string[]): boolean {
  return words.some((w) => ["party", "bulk", "case", "crate"].includes(w));
}

export interface ParsedQuery {
  /** All terms to match (original words + expansions), deduped. */
  terms: string[];
  priceSort: PriceSort;
  volumeBoost: boolean;
  /** The raw cleaned query (for plain substring fallback). */
  raw: string;
}

const STOPWORDS = new Set([
  "a", "an", "the", "for", "of", "to", "and", "or", "with", "me", "my",
  "some", "something", "i", "want", "need", "looking", "good", "nice",
  "under", "around", "about", "that", "is", "are",
]);

/** "Gordon's" and "Rosé" match "gordons" and "rose". */
function plain(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’`]/g, "");
}

/** Letters to add, drop, change or swap to turn one word into the other. */
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * "hennesy" → "hennessy": swaps a word nothing in the shop contains for the closest word that
 * something does. Words we already understand, and short ones, are left alone.
 */
function fixSpelling(query: string, products: Product[]): string {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const isKnown = (w: string) => STOPWORDS.has(w) || w in SYNONYMS || w in INTENT_TERMS || PRICE_WORDS.has(w);
  if (words.every((w) => w.length < 4 || isKnown(w))) return words.join(" ");

  const texts = products.map((p) => plain(`${p.name} ${p.category} ${p.brand}`));
  const vocabulary = new Set([...Object.keys(SYNONYMS), ...texts.join(" ").split(/[^a-z]+/).filter((w) => w.length >= 4)]);
  return words
    .map((w) => {
      if (w.length < 4 || /\d/.test(w) || isKnown(w) || texts.some((t) => t.includes(w))) return w;
      const allowed = w.length <= 5 ? 1 : 2;
      let best = w;
      let bestDistance = allowed + 1;
      for (const v of vocabulary) {
        if (v[0] !== w[0] || Math.abs(v.length - w.length) > allowed) continue;
        const distance = editDistance(w, v);
        if (distance < bestDistance) { best = v; bestDistance = distance; }
      }
      return best;
    })
    .join(" ");
}

/** Parse a natural-language query into match terms + sort hints. */
export function parseQuery(rawInput: string): ParsedQuery {
  const raw = plain(rawInput.trim()).slice(0, 80);
  const words = raw.split(/\s+/).filter((w) => w && !STOPWORDS.has(w));

  const terms = new Set<string>();
  for (const w of words) {
    terms.add(w);
    if (SYNONYMS[w]) SYNONYMS[w].forEach((t) => terms.add(t));
    if (INTENT_TERMS[w]) INTENT_TERMS[w].forEach((t) => terms.add(t));
  }

  return {
    terms: [...terms],
    priceSort: priceSortFromQuery(words),
    volumeBoost: volumeBoostFromQuery(words),
    raw,
  };
}

/** Score a product against a parsed query. Higher = better match. */
export function scoreProductSmart(p: Product, parsed: ParsedQuery): number {
  const name = plain(p.name || "");
  const category = plain(p.category || "");
  const brand = plain(p.brand || "");
  const description = plain(p.description || "");
  const volume = (p.volume || "").toLowerCase();

  let s = 0;

  for (const term of parsed.terms) {
    if (!term) continue;
    // Weight by where the term hits: name/brand strongest, then category, desc.
    if (name.startsWith(term)) s += 50;
    else if (name.split(/\s+/).some((w) => w.startsWith(term))) s += 35;
    else if (name.includes(term)) s += 25;
    if (brand.includes(term)) s += 25;
    if (category.includes(term)) s += 20;
    if (description.includes(term)) s += 8;
  }

  // Plain whole-query substring fallback (covers exact phrase typing).
  if (parsed.raw && (name.includes(parsed.raw) || category.includes(parsed.raw))) {
    s += 30;
  }

  if (s === 0) return 0;

  // Light boosts
  if (p.in_stock) s += 5;
  if (parsed.volumeBoost && /\b(5l|1\.5l|case|crate|pack)\b/.test(volume + " " + name)) s += 15;

  return s;
}

/** Does the product contain this word (or something that means it) at the start of a word? */
function hasWord(p: Product, word: string): boolean {
  const text = ` ${plain(`${p.name} ${p.category} ${p.brand}`).replace(/[^a-z0-9.]+/g, " ")}`;
  return [word, ...(SYNONYMS[word] ?? [])].some((w) => text.includes(` ${w}`));
}

/** Full smart filter+sort for a product list. */
export function smartSearch(products: Product[], rawInput: string): Product[] {
  const parsed = parseQuery(fixSpelling(rawInput.slice(0, 80), products));
  if (parsed.terms.length === 0 && !parsed.raw) return products;

  // "red label" means both words, and "gin" isn't "oriGINal". Only when nothing
  // has them all do we fall back to loose matches. Wishes ("gift", "cheap") never rule anything out.
  const needed = parsed.raw.split(/\s+/).filter((w) =>
    w && !STOPWORDS.has(w) && !(w in INTENT_TERMS) && !PRICE_WORDS.has(w));
  let exact = needed.length ? products.filter((p) => needed.every((w) => hasWord(p, w))) : [];
  // "red bull" is written "Redbull" in the shop.
  if (!exact.length && needed.length > 1) {
    const joined = needed.join("");
    exact = products.filter((p) => plain(p.name).replace(/[^a-z0-9]/g, "").includes(joined));
  }

  const scored = (exact.length ? exact : products)
    .map((p) => ({ p, s: scoreProductSmart(p, parsed) }))
    .filter(({ s }) => s > 0);

  scored.sort((a, b) => {
    // Primary: price sort hint if present
    if (parsed.priceSort === "asc") return a.p.price_ugx - b.p.price_ugx;
    if (parsed.priceSort === "desc") return b.p.price_ugx - a.p.price_ugx;
    // Otherwise: relevance score
    return b.s - a.s;
  });

  return scored.map(({ p }) => p);
}