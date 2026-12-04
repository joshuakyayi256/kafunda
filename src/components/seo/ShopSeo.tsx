/**
 * Search-engine helpers for /shop and category pages:
 *  - ItemList schema of the products on this page (product carousel eligibility)
 *  - BreadcrumbList schema (Home › Shop › Category)
 *  - A short, honest intro + links to other categories (internal linking),
 *    placed BELOW the products so shoppers see bottles first.
 * Server component, no JS.
 */

import Link from "next/link";
import { SITE } from "@/lib/constants";
import { productPath } from "@/lib/utils";
import type { Product } from "@/types";

const POPULAR = ["Whiskys", "Wines", "Beers", "Gins", "Vodkas", "Champagnes", "Cognacs", "Tequilas", "Creams"];

export default function ShopSeo({
  category,
  products,
  showCopy,
}: {
  /** WooCommerce category name, or null for the whole shop. */
  category: string | null;
  /** Products shown on this page, in order. */
  products: Product[];
  /** Only on clean category/shop URLs (not search or filtered views). */
  showCopy: boolean;
}) {
  const pageUrl = category ? `${SITE.url}/shop?category=${encodeURIComponent(category)}` : `${SITE.url}/shop`;
  const label = category ?? "Wines, Spirits & Beer";

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${label} at Kafunda Wines & Spirits`,
    url: pageUrl,
    itemListElement: products.slice(0, 24).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE.url}${productPath(p)}`,
      name: p.name,
    })),
  };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE.url}/shop` },
      ...(category ? [{ "@type": "ListItem", position: 3, name: category, item: pageUrl }] : []),
    ],
  };

  const prices = products.map((p) => p.price_ugx).filter((n) => n > 0);
  const from = prices.length ? Math.min(...prices) : 0;
  const lower = category?.toLowerCase();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([itemList, breadcrumbs]).replace(/</g, "\\u003c") }}
      />
      {showCopy && (
        <section className="mt-8 border-t border-gray-100 pt-5.5 text-sm leading-relaxed text-zinc-600">
          <h2 className="text-base font-black tracking-tight text-zinc-900">
            {category ? `Buy ${category} online in Uganda` : "Buy drinks online in Uganda"}
          </h2>
          <p className="mt-2 max-w-3xl">
            {category
              ? `Shop ${lower} at Kafunda Wines & Spirits${from ? `, from UGX ${from.toLocaleString("en-US")}` : ""}. `
              : "Kafunda Wines & Spirits is Kampala's online liquor store, with wines, whiskies, gins, vodkas, beers, champagnes and more. "}
            Order online and we deliver across Kampala in 1–2 hours. Pay with MTN Mobile Money,
            Airtel Money, Visa or Mastercard, or cash on delivery. Prices are shown in Uganda shillings and
            updated with our stock.
          </p>
          <nav aria-label="Popular categories" className="mt-4 flex flex-wrap gap-2">
            {POPULAR.filter((c) => c !== category).map((c) => (
              <Link
                key={c}
                href={`/shop?category=${encodeURIComponent(c)}`}
                className="rounded-full border border-gray-200 px-2.5 py-1 text-xs font-bold text-zinc-700 hover:border-kafunda-green hover:text-kafunda-green"
              >
                {c}
              </Link>
            ))}
          </nav>
        </section>
      )}
    </>
  );
}
