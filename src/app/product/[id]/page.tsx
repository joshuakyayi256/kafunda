// src/app/product/[id]/page.tsx
import React from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getProductBySlug, getProductsPreview } from "@/lib/api";
import { SITE } from "@/lib/constants";
import { productPath, productSlug } from "@/lib/utils";
import { categoryLabel, categoryPath } from "@/lib/shop-seo";
import ProductDetailsClient from "@/components/shared/ProductDetailsClient";
import type { Product } from "@/types";

/** Woo descriptions are HTML — search snippets need plain, short text. */
function plainDescription(product: Product): string {
  const text = (product.description || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  const fallback = product.in_stock
    ? `Buy ${product.name} online in Uganda from Kafunda Wines & Spirits. Fast delivery across Kampala. Pay by mobile money, card or cash on delivery.`
    : `See the ${product.name} price in Uganda and similar drinks in stock at Kafunda Wines & Spirits, Kampala.`;
  // Woo placeholder text is not a description.
  if (!text || /^no description( available)?\.?$/i.test(text)) return fallback;
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductBySlug(id);

  if (!product) {
    return { title: "Product Not Found", robots: { index: false } };
  }

  const title = `${product.name} Price in Uganda`;
  // Price + delivery up front in the search snippet: that's what wins the click.
  const price = product.price_ugx > 0 ? `UGX ${product.price_ugx.toLocaleString("en-US")}` : "";
  const lead = `${product.name}${price ? ` for ${price}` : ""}. ${product.in_stock ? "In stock, delivered in Kampala in 1–2 hours." : "Out of stock right now."}`;
  const body = plainDescription(product);
  const description = (`${lead} ${body}`.length > 160 ? `${lead} ${body}`.slice(0, 157).trimEnd() + "…" : `${lead} ${body}`);

  return {
    title,
    description,
    alternates: { canonical: productPath(product) },
    openGraph: {
      type: "website",
      url: productPath(product),
      title: `${product.name} | Kafunda Wines & Spirits`,
      description,
      images: product.image_url ? [{ url: product.image_url, alt: product.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | Kafunda Wines & Spirits`,
      description,
      images: product.image_url ? [product.image_url] : [],
    },
  };
}

/** schema.org Product — lets Google show price and stock in search results. */
function productJsonLd(product: Product) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    // The main photo is also the first gallery photo.
    image: [...new Set([product.image_url, ...(product.gallery_urls || [])].filter(Boolean))],
    description: plainDescription(product),
    sku: product.id,
    // "Kafunda Selection" is our placeholder for "brand not detected".
    ...(product.brand && product.brand !== "Kafunda Selection" ? { brand: { "@type": "Brand", name: product.brand } } : {}),
    category: product.category.split(",")[0]?.trim() || undefined,
    offers: {
      "@type": "Offer",
      url: `${SITE.url}${productPath(product)}`,
      priceCurrency: "UGX",
      price: product.price_ugx,
      availability: product.in_stock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: SITE.name },
    },
  };
}

/** schema.org BreadcrumbList — Home › Category › Product in search results. */
function breadcrumbJsonLd(product: Product) {
  const category = product.category.split(",")[0]?.trim();
  const items = [
    { name: "Home", url: SITE.url },
    { name: "Shop", url: `${SITE.url}/shop` },
    ...(category ? [{ name: categoryLabel(category), url: `${SITE.url}${categoryPath(category)}` }] : []),
    { name: product.name, url: `${SITE.url}${productPath(product)}` },
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
    // Await the params to get the product slug/id
    const { id } = await params;
    
    // Fetch product and a preview pool for related items in parallel
    const [product, previewProducts] = await Promise.all([
        getProductBySlug(id),
        getProductsPreview(20),
    ]);

    // Real 404 status (not a 200 "not found" page) so search engines drop it.
    if (!product) notFound();

    // Old /product/15509 links, and links from before a rename, land on the
    // current name-based URL.
    if (id !== productSlug(product)) permanentRedirect(productPath(product));

    const primaryCategory = product.category.split(',')[0].trim();
    const relatedProducts = previewProducts
        .filter((p) => p.id !== product.id && p.category.includes(primaryCategory))
        .slice(0, 4);

    return (
        <>
            <script
                type="application/ld+json"
                // JSON-LD must be raw JSON; "<" is escaped so product text can't break out of the tag.
                dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product)).replace(/</g, "\\u003c") }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(product)).replace(/</g, "\\u003c") }}
            />
            <ProductDetailsClient product={product} relatedProducts={relatedProducts} />
        </>
    );
}