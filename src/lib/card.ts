import type { Product } from "@/types";

/**
 * The slice of a product a card needs (grid, shelf, quick view).
 * Pages pass products to client components, and every field ends up in the
 * HTML, so full descriptions and galleries for hundreds of bottles made the
 * home page 1 MB. Quick view shows at most three lines of description.
 */
export function cardProduct(p: Product): Product {
  return {
    ...p,
    description: p.description.length > 240 ? `${p.description.slice(0, 237).trimEnd()}…` : p.description,
    gallery_urls: [],
  };
}

/** The first `n` products, trimmed for cards. */
export function cards(products: Product[], n: number): Product[] {
  return products.slice(0, n).map(cardProduct);
}
