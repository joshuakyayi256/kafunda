/**
 * What a /shop URL is, for search engines. The page, its metadata and the
 * sitemap all read this, so a URL is never listed in one place and hidden in
 * another.
 *
 * Indexable: /shop, one real category, one brand we stock, and their page 2+.
 * Everything else (search, price, offers, mixed filters, unknown names) is
 * noindex with links still followed.
 */

import { BRANDS, brandKey, matchesBrand } from "@/lib/brands";
import type { Product } from "@/types";

type Params = { [key: string]: string | string[] | undefined };

export const SHOP_PAGE_SIZE = 24;

/** WooCommerce names on the left; what people read and search for on the right. */
const CATEGORY_LABELS: Record<string, string> = {
  whiskys: "Whisky",
  vodkas: "Vodka",
  gins: "Gin",
  rums: "Rum",
  tequilas: "Tequila",
  cognacs: "Cognac",
  brandys: "Brandy",
  champagnes: "Champagne",
  proseccos: "Prosecco",
  beers: "Beer",
  wines: "Wine",
  "dry red wines": "Dry Red Wine",
  "dry white wines": "Dry White Wine",
  "sweet red wines": "Sweet Red Wine",
  "sweet white wines": "Sweet White Wine",
  "sparkling wines": "Sparkling Wine",
  "rose wines": "Rosé Wine",
  "altar wines": "Altar Wine",
  creams: "Cream Liqueurs",
  "cocktail syrups": "Cocktail Syrups",
  offers: "Drinks on Offer",
};

export function categoryLabel(name: string): string {
  return CATEGORY_LABELS[name.trim().toLowerCase()] ?? name;
}

export const categoryPath = (name: string) => `/shop?category=${encodeURIComponent(name)}`;
export const brandPath = (name: string) => `/shop?brand=${encodeURIComponent(name)}`;

/** Our spelling of a brand from the URL, or null when it isn't one we list. */
export function knownBrand(value: string): string | null {
  const key = brandKey(value);
  return BRANDS.find((b) => brandKey(b.name) === key)?.name ?? null;
}

/** Brands with something on the shelf right now. */
export function stockedBrands(products: Product[]): string[] {
  return BRANDS.filter((b) => products.some((p) => matchesBrand(p, b.name))).map((b) => b.name);
}

/** ?page= as a whole number from 1; anything else is page 1. */
export function pageNumber(value: string | string[] | undefined): number {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : 1;
  return Number.isFinite(n) && n > 1 ? n : 1;
}

export interface ShopView {
  /** Category as WooCommerce spells it, or null. */
  category: string | null;
  brand: string | null;
  page: number;
  /** A plain shop, category or brand page: no search, price or offers filter. */
  clean: boolean;
  /** Clean, and the category or brand really exists. */
  indexable: boolean;
  /** Path of page 1. */
  basePath: string;
  /** Path of this page. */
  canonical: string;
}

/**
 * `categories` are the live WooCommerce names. Empty means we couldn't reach
 * the store, and then a category is taken at its word: an outage must not
 * noindex real pages.
 */
export function shopView(params: Params, categories: string[]): ShopView {
  const text = (k: string) => (typeof params[k] === "string" && params[k] ? (params[k] as string) : null);

  const asked = text("category");
  const wanted = asked && asked.toLowerCase() !== "all" ? asked : null;
  const match = wanted ? categories.find((c) => c.toLowerCase() === wanted.toLowerCase()) : undefined;
  const category = match ?? wanted;

  const askedBrand = text("brand");
  const listed = askedBrand ? knownBrand(askedBrand) : null;
  const brand = listed ?? askedBrand;

  const page = pageNumber(params.page);
  const clean = !["search", "filter", "minPrice", "maxPrice"].some((k) => params[k] !== undefined)
    && !(category && brand);
  const categoryExists = !category || !!match || categories.length === 0;
  const indexable = clean && categoryExists && (!brand || !!listed);

  const basePath = !indexable ? "/shop" : category ? categoryPath(category) : brand ? brandPath(brand) : "/shop";
  const canonical = page > 1 && indexable
    ? `${basePath}${basePath.includes("?") ? "&" : "?"}page=${page}`
    : basePath;

  return { category, brand, page, clean, indexable, basePath, canonical };
}
