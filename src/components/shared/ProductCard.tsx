"use client";

import React, { useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { Plus, Eye, Check } from "lucide-react";
import { Product } from "@/types";
import { formatUGX, productPath } from "@/lib/utils";
import { useCart } from "@/context/CartContext";
import QuickViewModal from "@/components/shared/QuickViewModal";
import { categoryLabel } from "@/lib/shop-seo";
import LinkPending from "@/components/shared/LinkPending";

const KEY = "kafunda_recently_viewed";

function trackView(product: Product) {
    try {
        const raw = localStorage.getItem(KEY);
        const prev: Product[] = raw ? JSON.parse(raw) : [];
        const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, 12);
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch { /* ignore */ }
}

/**
 * Product card - refreshed (June 2026).
 * Green circular + button floats on the image; brief check-tick on add.
 *
 * CONSISTENCY FIX: every card is now the SAME height regardless of how long
 * the product name is. Key changes:
 *  - the card fills its cell:           h-full
 *  - the product name ALWAYS reserves   min-h-[2.5rem] (room for 2 lines),
 *    so a 1-line name and a 2-line name take identical vertical space
 *  - the price row is pinned to bottom  (mt-auto, unchanged)
 * Result: image boxes align, names align, prices align across the whole row.
 */
const ProductCard: React.FC<{
    product: Product;
    /** On screen at first paint: load the photo now and don't fade it in. */
    eager?: boolean;
}> = ({ product, eager = false }) => {
    const { addToCart } = useCart();
    const [quickViewOpen, setQuickViewOpen] = useState(false);
    const [justAdded, setJustAdded] = useState(false);

    const handleQuickView = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        trackView(product);
        setQuickViewOpen(true);
    }, [product]);

    const handleAdd = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!product.in_stock) return;
        addToCart(product);
        setJustAdded(true);
        window.setTimeout(() => setJustAdded(false), 1100);
    }, [product, addToCart]);

    const category = categoryLabel((product.category || "Uncategorized").split(",")[0]);
    // A concrete "−20%" sells harder than a generic "Sale" tag.
    const discountPct = product.original_price_ugx
        ? Math.round((1 - product.price_ugx / product.original_price_ugx) * 100)
        : 0;

    return (
        <>
            {/* h-full so the card fills its (now fixed-width) shelf cell and all
                cards in a row share one height. */}
            <div className="group relative h-full w-full bg-white rounded-2xl overflow-hidden border border-kafunda-bone-soft hover:border-kafunda-green/30 transition-all duration-300 flex flex-col">

                {/* Image — fixed square box; identical height on every card */}
                {/* Photos show as soon as they download. They used to stay hidden until
                    the page's JavaScript loaded, which on a slow phone took seconds. */}
                <div className="relative aspect-square overflow-hidden shrink-0 bg-white">
                    <Link
                        href={productPath(product)}
                        className="absolute inset-0 z-10"
                        aria-label={product.name}
                        onClick={() => trackView(product)}
                    >
                        <LinkPending />
                    </Link>

                    <Image
                        src={product.image_url}
                        alt={product.name}
                        // Fixed size (cards are at most ~300px wide): the srcset lists
                        // 2 files (384w / 640w) instead of 8, which trims ~1.5 KB of
                        // HTML per card, and the same files the cache already holds.
                        width={300}
                        height={300}
                        loading={eager ? "eager" : "lazy"}
                        fetchPriority={eager ? "high" : "auto"}
                        className={`absolute inset-0 h-full w-full object-contain p-1.5 sm:p-2 transition-transform duration-500 group-hover:scale-105 ${
                            !product.in_stock ? "opacity-40 grayscale" : ""
                        }`}
                    />

                    {product.is_sale && (
                        <span className="absolute top-3 left-3 z-20 bg-kafunda-crimson text-white text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-md">
                            {discountPct >= 5 ? `−${discountPct}%` : "Sale"}
                        </span>
                    )}

                    <button
                        onClick={handleQuickView}
                        className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm border border-kafunda-bone-soft flex items-center justify-center text-zinc-400 hover:text-kafunda-green active:scale-90 transition-all md:opacity-0 md:scale-90 md:group-hover:opacity-100 md:group-hover:scale-100"
                        aria-label={`Quick view ${product.name}`}
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </button>

                    {!product.in_stock && (
                        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center pb-2.5">
                            <span className="bg-white/90 backdrop-blur-sm text-[9px] font-black uppercase tracking-widest text-zinc-500 px-2.5 py-1 rounded-full border border-gray-200">
                                Out of Stock
                            </span>
                        </div>
                    )}

                    {product.in_stock && (
                        <button
                            onClick={handleAdd}
                            className={`absolute bottom-3 right-3 z-20 w-11 h-11 rounded-full flex items-center justify-center  active:scale-90 transition-all duration-200 text-white ${
                                justAdded
                                    ? "bg-kafunda-green-deep"
                                    : "bg-kafunda-green hover:bg-kafunda-green-deep"
                            }`}
                            aria-label={justAdded ? `${product.name} added` : `Add ${product.name} to cart`}
                        >
                            {justAdded
                                ? <Check className="h-5 w-5" strokeWidth={3} />
                                : <Plus className="h-5 w-5" strokeWidth={2.5} />}
                        </button>
                    )}
                </div>

                {/* Info — grows to fill remaining height; price pinned to bottom */}
                <div className="px-2 sm:px-2.5 pt-1.5 sm:pt-2 pb-2 sm:pb-2.5 flex flex-col grow">
                    <p className="text-[10px] font-bold text-kafunda-green uppercase tracking-widest mb-0.5 truncate">
                        {category}
                    </p>

                    <Link
                        href={productPath(product)}
                        onClick={() => trackView(product)}
                        className="mb-1.5"
                    >
                        {/* Up to 3 lines so long bottle names show in full; min-h reserves
                            3 lines so short and long names take the SAME space -> prices line up. */}
                        <h3 title={product.name} className="text-sm md:text-[15px] font-bold text-zinc-900 leading-snug line-clamp-3 min-h-[3lh] break-words hover:text-kafunda-green transition-colors">
                            {product.name}
                        </h3>
                        <LinkPending />
                    </Link>

                    <div className="mt-auto flex items-end justify-between gap-1">
                        <div>
                            <p className="text-sm font-black text-zinc-900 leading-none">
                                {formatUGX(product.price_ugx)}
                            </p>
                            {product.original_price_ugx && (
                                <p className="text-[10px] text-gray-400 line-through mt-0.5">
                                    {formatUGX(product.original_price_ugx)}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <QuickViewModal
                product={quickViewOpen ? product : null}
                onClose={() => setQuickViewOpen(false)}
            />
        </>
    );
};

export default ProductCard;