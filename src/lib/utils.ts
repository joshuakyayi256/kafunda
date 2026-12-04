// src/lib/utils.ts

/** Format a number in UGX with locale grouping. */
export const formatUGX = (amount: number) => {
  return `UGX ${amount.toLocaleString("en-UG")}`;
};

/**
 * Decode HTML entities returned by the WooCommerce REST API.
 *
 * Woo returns names like "Disposables &amp; More" or "Crème &#038; Cassis".
 * React renders these literally (as &amp;), so we decode before passing
 * names to JSX. This is intentionally minimal — Woo only emits a small
 * set of entities and we don't want a heavy `he` dependency.
 */
export function decodeEntities(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/&amp;/g, "&")
    .replace(/&#0?38;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8217;/g, "’")
    .replace(/&#8216;/g, "‘")
    .replace(/&#8220;/g, "“")
    .replace(/&#8221;/g, "”")
    .replace(/&#8211;/g, "–")
    .replace(/\s*(&#8212;|—)\s*/g, " - ") // no em dashes on the site
    // Numeric entities — catch-all
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

/**
 * URL segment for a product: its name followed by its Woo id, e.g.
 * "glenmorangie-10yrs-single-malt-whisky-1l-15509". The name is for people
 * and search engines; the id is what the lookup uses (productIdFromParam), so
 * renamed products keep working and the page can still be served from the
 * id-keyed stale catalogue when WooCommerce is down.
 */
export function productSlug(product: { id: string; name: string }): string {
  const name = product.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // é -> e
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’‘]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return name ? `${name}-${product.id}` : product.id;
}

export function productPath(product: { id: string; name: string }): string {
  return `/product/${productSlug(product)}`;
}

/** The id at the end of a product URL segment, or null if there isn't one. */
export function productIdFromParam(param: string): string | null {
  return param.match(/(?:^|-)(\d+)$/)?.[1] ?? null;
}
