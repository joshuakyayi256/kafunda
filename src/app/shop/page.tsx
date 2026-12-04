// Render on-demand so `next build` never depends on a live WooCommerce fetch (a Woo 403/SSL blip or greylisted build IP must not fail the deploy). ISR-style caching still applies underneath via lib/api tags.
export const dynamic = "force-dynamic";

import React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ProductCard from "@/components/shared/ProductCard";
import ShopFilters from "@/components/shared/ShopFilters";
import { getAllProducts, getCategories } from "@/lib/api";
import { Product } from "@/types";
import type { Metadata } from "next";
import { smartSearch } from "@/lib/search-intent";
import { matchesBrand } from "@/lib/brands";
import { CONTACT } from "@/lib/constants";
import ShopSeo from "@/components/seo/ShopSeo";

/**
 * Category pages are real landing pages ("buy whisky online uganda"), so each
 * gets its own title and a self-canonical. Search, price, brand and page-2+
 * variants are near-duplicates: noindex them (links still followed) and point
 * the canonical at the clean category/shop URL.
 */
export async function generateMetadata({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
    const params = await searchParams;
    const category = typeof params.category === "string" && params.category !== "All" ? params.category : null;
    const isVariant = ["search", "brand", "filter", "minPrice", "maxPrice"].some((k) => params[k] !== undefined)
        || (typeof params.page === "string" && params.page !== "1");

    const canonical = category ? `/shop?category=${encodeURIComponent(category)}` : "/shop";
    const title = category
        ? `Buy ${category} Online in Uganda | Prices & Delivery in Kampala`
        : "Shop Wines, Spirits & Beer Online in Uganda";
    const description = category
        ? `Shop ${category.toLowerCase()} at the best prices in Uganda. Order online from Kafunda Wines & Spirits for 1–2 hour delivery across Kampala. Pay by Mobile Money, card or cash on delivery.`
        : "Browse 500+ wines, whiskies, gins, tequilas, beers and spirits at Kafunda. 1–2 hour delivery across Kampala. Pay by Mobile Money, card or cash on delivery.";

    return {
        title,
        description,
        alternates: { canonical },
        robots: isVariant ? { index: false, follow: true } : undefined,
        openGraph: { title: `${title} | Kafunda Wines & Spirits`, description, url: canonical },
    };
}

export default async function ShopPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const params = await searchParams;

    const currentCategory = typeof params.category === "string" ? params.category : "All";
    const currentBrand    = typeof params.brand    === "string" ? params.brand    : null;
    const currentFilter   = typeof params.filter   === "string" ? params.filter   : null;
    const currentSearch   = typeof params.search   === "string" ? params.search   : null;
    const currentMinPrice = typeof params.minPrice === "string" ? Number(params.minPrice) : null;
    const currentMaxPrice = typeof params.maxPrice === "string" ? Number(params.maxPrice) : null;
    const currentPage     = typeof params.page     === "string" ? parseInt(params.page) : 1;

    const ITEMS_PER_PAGE = 24;

    // getAllProducts() THROWS when Woo is unreachable — catch it so the shop
    // renders empty instead of a 500 error page.
    const [allProducts, wpCategories] = await Promise.all([
        getAllProducts().catch((err) => {
            console.error("[shop] Catalogue unavailable — rendering without products:", err);
            return [] as Product[];
        }),
        getCategories(),
    ]);
    const safeProducts   = allProducts  || [];
    const safeCategories = wpCategories || [];

    const dynamicCategories = ["All", ...safeCategories.map((c) => c.name)];

    let filteredProducts = currentCategory === "All"
        ? safeProducts
        : safeProducts.filter(p => p.category.toLowerCase().includes(currentCategory.toLowerCase()));

    if (currentBrand)
        filteredProducts = filteredProducts.filter(p => matchesBrand(p, currentBrand));
    if (currentFilter === "offers")
        filteredProducts = filteredProducts.filter(p => p.is_sale);
    if (currentSearch) {
        filteredProducts = smartSearch(filteredProducts, currentSearch);
    }
    if (currentMinPrice !== null) filteredProducts = filteredProducts.filter(p => p.price_ugx >= currentMinPrice);
    if (currentMaxPrice !== null) filteredProducts = filteredProducts.filter(p => p.price_ugx <= currentMaxPrice);

    const totalProducts     = filteredProducts.length;
    const totalPages        = Math.ceil(totalProducts / ITEMS_PER_PAGE);
    const paginatedProducts = filteredProducts.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    const buildPageUrl = (pageNumber: number) => {
        const query = new URLSearchParams();
        if (currentCategory !== "All") query.set("category", currentCategory);
        if (currentBrand)              query.set("brand", currentBrand);
        if (currentFilter)             query.set("filter", currentFilter);
        if (currentSearch)             query.set("search", currentSearch);
        if (currentMinPrice !== null)  query.set("minPrice", String(currentMinPrice));
        if (currentMaxPrice !== null)  query.set("maxPrice", String(currentMaxPrice));
        query.set("page", pageNumber.toString());
        return `/shop?${query.toString()}`;
    };

    const pageTitle = currentSearch
        ? `Results for "${currentSearch}"`
        : currentBrand
        ? currentBrand
        : currentFilter === "offers"
        ? "Special Offers"
        : currentCategory !== "All"
        ? currentCategory
        : "Our Collection";

    const sharedFiltersProps = {
        categories: dynamicCategories,
        currentCategory,
        currentFilter,
        currentSearch,
        totalProducts,
    };

    return (
        <div className="bg-white min-h-screen">
            <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5 py-4 lg:py-7">

                {/* Page header */}
                <div className="mb-5 lg:mb-5.5">
                    <h1 className="text-2xl md:text-4xl font-black uppercase tracking-tighter mb-1.5">
                        {pageTitle}
                    </h1>
                    <div className="flex flex-wrap items-center gap-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                            {totalProducts} products
                        </p>
                        {currentBrand && (
                            <span className="text-xs font-bold text-primary-red uppercase bg-red-50 px-2.5 py-1 rounded-full">
                                Brand: {currentBrand}
                            </span>
                        )}
                        {currentSearch && (
                            <Link href="/shop" className="text-xs font-bold text-primary-red uppercase tracking-widest hover:underline">
                                ✕ Clear search
                            </Link>
                        )}
                    </div>
                </div>

                {/* ── Mobile: category pills + filter trigger ──
                    On mobile, ShopFilters renders only its drawer trigger button (the aside is hidden lg:block).
                    Category pills scroll horizontally above it. */}
                <div className="lg:hidden mb-5 space-y-3">
                    <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-3.5 [scrollbar-width:none] [-webkit-overflow-scrolling:touch]">
                        {dynamicCategories.map((cat) => {
                            const isActive = currentCategory.toLowerCase() === cat.toLowerCase();
                            const href = cat === "All"
                                ? `/shop${currentFilter === "offers" ? "?filter=offers" : ""}`
                                : `/shop?category=${cat}${currentFilter === "offers" ? "&filter=offers" : ""}`;
                            return (
                                <Link
                                    key={cat}
                                    href={href}
                                    className={`shrink-0 px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all border-2 ${
                                        isActive
                                            ? "bg-zinc-900 border-zinc-900 text-white"
                                            : "bg-white border-gray-100 text-gray-500 hover:border-gray-300"
                                    }`}
                                >
                                    {cat}
                                </Link>
                            );
                        })}
                    </div>
                    <ShopFilters {...sharedFiltersProps} />
                </div>

                {/* ── Main layout: desktop sidebar + content ── */}
                <div className="flex gap-10">

                    {/* Desktop sidebar only — ShopFilters mobile button is lg:hidden inside it.
                        self-start + sticky: the sidebar stays put under the header while
                        only the products scroll (a stretched flex child can't stick). */}
                    <div className="hidden lg:block self-start sticky top-32">
                        <ShopFilters {...sharedFiltersProps} />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">

                        {/* Desktop category pills */}
                        <div className="hidden lg:flex gap-2 mb-5.5 overflow-x-auto pb-2 [scrollbar-width:none]">
                            {dynamicCategories.map((cat) => {
                                const isActive = currentCategory.toLowerCase() === cat.toLowerCase();
                                const href = cat === "All"
                                    ? `/shop${currentFilter === "offers" ? "?filter=offers" : ""}`
                                    : `/shop?category=${cat}${currentFilter === "offers" ? "&filter=offers" : ""}`;
                                return (
                                    <Link
                                        key={cat}
                                        href={href}
                                        className={`shrink-0 px-4.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest transition-all border-2 ${
                                            isActive
                                                ? "bg-zinc-900 border-zinc-900 text-white"
                                                : "bg-transparent border-gray-100 text-gray-400 hover:border-gray-300 hover:text-zinc-700"
                                        }`}
                                    >
                                        {cat}
                                    </Link>
                                );
                            })}
                        </div>

                        {/* Product grid */}
                        {paginatedProducts.length > 0 ? (
                            <>
                                <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-4 mb-8">
                                    {paginatedProducts.map((product: Product) => (
                                        <ProductCard key={product.id} product={product} />
                                    ))}
                                </div>

                                {totalPages > 1 && (
                                    <div className="flex justify-center items-center gap-4 border-t border-gray-100 pt-5.5">
                                        {currentPage > 1 ? (
                                            <Link
                                                href={buildPageUrl(currentPage - 1)}
                                                className="flex items-center px-4.5 py-2 border-2 border-gray-200 rounded-full text-xs font-bold uppercase tracking-widest hover:border-zinc-900 hover:text-zinc-900 transition-colors"
                                            >
                                                <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                                            </Link>
                                        ) : (
                                            <div className="flex items-center px-4.5 py-2 border-2 border-gray-100 text-gray-300 rounded-full text-xs font-bold uppercase tracking-widest cursor-not-allowed">
                                                <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                                            </div>
                                        )}

                                        <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                                            {currentPage} / {totalPages}
                                        </span>

                                        {currentPage < totalPages ? (
                                            <Link
                                                href={buildPageUrl(currentPage + 1)}
                                                className="flex items-center px-4.5 py-2 border-2 border-gray-200 rounded-full text-xs font-bold uppercase tracking-widest hover:border-zinc-900 hover:text-zinc-900 transition-colors"
                                            >
                                                Next <ChevronRight className="h-4 w-4 ml-1" />
                                            </Link>
                                        ) : (
                                            <div className="flex items-center px-4.5 py-2 border-2 border-gray-100 text-gray-300 rounded-full text-xs font-bold uppercase tracking-widest cursor-not-allowed">
                                                Next <ChevronRight className="h-4 w-4 ml-1" />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="py-17 text-center bg-gray-50 rounded-2xl border border-gray-100">
                                <p className="text-gray-400 font-bold uppercase tracking-widest mb-2 text-sm">
                                    No products found
                                </p>
                                <p className="text-sm text-zinc-500 mb-6">
                                    We couldn&apos;t find any items matching your current filters.
                                </p>
                                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                                    <a
                                        href={`${CONTACT.whatsapp}?text=${encodeURIComponent(`Hi! Do you have ${currentSearch || currentBrand || "something I'm looking for"}? I couldn't find it on the website.`)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white px-4.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-widest transition-colors"
                                    >
                                        Ask us on WhatsApp
                                    </a>
                                    <Link
                                        href="/shop?filter=offers"
                                        className="inline-flex items-center px-4.5 py-2 border-2 border-gray-200 rounded-xl text-[11px] font-bold uppercase tracking-widest hover:border-zinc-900 transition-colors"
                                    >
                                        See today&apos;s offers
                                    </Link>
                                </div>
                                <Link
                                    href="/shop"
                                    className="inline-block mt-5 text-primary-red font-bold text-xs uppercase tracking-widest hover:underline"
                                >
                                    Clear all filters
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                <ShopSeo
                    category={currentCategory !== "All" ? currentCategory : null}
                    products={paginatedProducts}
                    showCopy={!currentSearch && !currentBrand && !currentFilter
                        && currentMinPrice === null && currentMaxPrice === null && currentPage === 1}
                />
            </div>
        </div>
    );
}