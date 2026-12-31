// src/components/shared/ProductDetailsClient.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ChevronLeft, Minus, Plus, ShoppingBag, ChevronDown, ChevronUp, Truck, Smartphone, BadgeCheck, MessageCircle, Zap, Gift } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatUGX } from "@/lib/utils";
import { CONTACT, FREE_DELIVERY } from "@/lib/constants";
import ProductCard from "@/components/shared/ProductCard";
import { categoryLabel, categoryPath } from "@/lib/shop-seo";
import StickyAddToCart from "@/components/shared/StickyAddToCart";
import { Product } from "@/types";
import { trackViewItem } from "@/lib/track";
import { activeGiftPromo } from "@/lib/campaign";

const RV_KEY = "kafunda_recently_viewed";

function trackPageView(product: Product) {
  try {
    const raw = localStorage.getItem(RV_KEY);
    const prev: Product[] = raw ? JSON.parse(raw) : [];
    const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, 12);
    localStorage.setItem(RV_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

interface ProductDetailsProps {
    product: Product;
    relatedProducts: Product[];
}

export default function ProductDetailsClient({ product, relatedProducts }: ProductDetailsProps) {
    const { addToCart, subtotal } = useCart();
    const router = useRouter();
    const [quantity, setQuantity] = useState(1);
    /** One tap to checkout: add the item and skip the cart drawer. */
    const buyNow = () => {
        addToCart(product, quantity, { openDrawer: false, replace: true });
        router.push("/checkout");
    };
    const [activeImage, setActiveImage] = useState(product.image_url);
    const [openAccordion, setOpenAccordion] = useState<string | null>("description");
    const addToCartBtnRef = useRef<HTMLButtonElement>(null);

    // Track this product in Recently Viewed on full page load
    useEffect(() => {
        trackPageView(product);
        trackViewItem(product); // Google + Meta: product viewed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [product.id]);

    const toggleAccordion = (id: string) => {
        setOpenAccordion(openAccordion === id ? null : id);
    };

    // lib/api fills this in when WooCommerce has no text: nothing worth reading.
    const hasDescription = !!product.description && !/^no description/i.test(product.description);
    const hasBrand = product.brand && product.brand !== "Kafunda Selection";
    const savings = product.original_price_ugx ? product.original_price_ugx - product.price_ugx : 0;

    // Free gift nudge: what this bottle does for the free-gift offer.
    const giftPromo = activeGiftPromo();
    const withThis = subtotal + product.price_ugx * quantity;
    const giftNote = !giftPromo || !product.in_stock || subtotal >= giftPromo.thresholdUgx
        ? null
        : withThis >= giftPromo.thresholdUgx
            ? <>Buy this and get a <b>FREE {giftPromo.giftName}</b></>
            : <>Add {formatUGX(giftPromo.thresholdUgx - withThis)} more with this for a <b>FREE {giftPromo.giftName}</b></>;

    // "Take 2": the smallest amount of this bottle that earns the gift, if that's only a few.
    const giftQty = giftPromo ? Math.ceil((giftPromo.thresholdUgx - subtotal) / product.price_ugx) : 0;
    const offerQty = giftNote && giftQty > quantity && giftQty <= 3 ? giftQty : 0;

    return (
        <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5 py-3 sm:py-5.5">
            {/* Breadcrumbs */}
            <nav className="flex items-center space-x-2 text-[11px] sm:text-xs font-bold uppercase tracking-widest text-gray-400 mb-2.5 sm:mb-5.5 overflow-x-auto whitespace-nowrap pb-2">
                <Link href="/" className="hover:text-black transition-colors">Home</Link>
                <ChevronRight className="h-3 w-3" />
                <Link href={categoryPath(product.category.split(',')[0].trim())} className="hover:text-black transition-colors">
                    {categoryLabel(product.category.split(',')[0])}
                </Link>
                <ChevronRight className="h-3 w-3" />
                <span className="text-zinc-900 truncate max-w-50">{product.name}</span>
            </nav>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-8 lg:gap-12 mb-10 sm:mb-14">
                {/* Left: Gallery */}
                <div className="space-y-3 sm:space-y-4">
                    {/* Shorter on phones so the name and price show on the first screen. */}
                    <div className="relative aspect-[4/3] sm:aspect-square bg-white rounded-2xl overflow-hidden border border-gray-100 flex items-center justify-center p-4 sm:p-8">
                        <Image
                            src={activeImage}
                            alt={product.name}
                            fill
          sizes="(max-width: 1024px) 100vw, 600px"
                            className="object-contain p-2 sm:p-5.5"
                            preload
                        />
                    </div>
                    {product.gallery_urls.length > 1 && (
                        <div className="grid grid-cols-4 gap-2 sm:gap-4">
                            {product.gallery_urls.map((url, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => setActiveImage(url)}
                                    className={`relative aspect-square rounded-md overflow-hidden bg-gray-50 border-2 transition-all ${activeImage === url ? "border-primary-red" : "border-transparent hover:border-gray-200"
                                        }`}
                                >
                                    <Image
                                        src={url}
                                        alt={`${product.name} thumbnail ${idx + 1}`}
                                        fill
          sizes="120px"
                                        className="object-contain p-2"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Right: Buy Box */}
                <div className="flex flex-col">
                    {hasBrand ? (
                        <Link
                            href={`/shop?brand=${encodeURIComponent(product.brand)}`}
                            className="self-start text-sm font-bold text-kafunda-green mb-1.5 hover:underline"
                        >
                            More from {product.brand} →
                        </Link>
                    ) : null}
                    <h1 className="text-2xl sm:text-4xl font-black text-black mb-2.5 sm:mb-4 leading-tight tracking-tight">
                        {product.name}
                    </h1>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 sm:mb-6">
                        <span className="text-3xl font-black text-black">
                            {formatUGX(product.price_ugx)}
                        </span>
                        {savings > 0 && product.original_price_ugx && (
                            <>
                                <span className="text-lg text-gray-400 line-through">
                                    {formatUGX(product.original_price_ugx)}
                                </span>
                                <span className="bg-kafunda-crimson text-white px-2 py-1 rounded-md text-xs font-black uppercase tracking-wide">
                                    Save {formatUGX(savings)}
                                </span>
                            </>
                        )}
                        {!product.in_stock && (
                            <span className="bg-gray-100 text-zinc-600 px-2.5 py-1 rounded-full text-xs font-bold">
                                Sold out
                            </span>
                        )}
                        {product.in_stock && (
                            <span className="bg-emerald-50 text-success-green px-2.5 py-1 rounded-full text-xs font-bold flex items-center">
                                <span className="w-2 h-2 bg-success-green rounded-full mr-2 animate-pulse"></span>
                                In stock
                            </span>
                        )}
                    </div>

                    {!product.in_stock && (
                        <p className="mb-5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm font-medium text-zinc-600">
                            Sold out for now. Ask us on WhatsApp, or pick another one below.
                        </p>
                    )}
                    {giftNote && (
                        <p className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
                            <Gift className="h-4 w-4 shrink-0" />
                            <span className="flex-1">{giftNote}</span>
                            {offerQty > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setQuantity(offerQty)}
                                    className="min-h-11 shrink-0 rounded-lg bg-kafunda-crimson px-4 text-sm font-black text-white transition-colors hover:bg-kafunda-crimson-hover"
                                >
                                    Take {offerQty}
                                </button>
                            )}
                        </p>
                    )}

                    {product.in_stock && (<div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4 mb-3 sm:mb-5">
                        {/* Quantity Selector */}
                        <div className="flex items-center justify-between border-2 border-gray-200 bg-white rounded-xl overflow-hidden w-full sm:w-auto">
                            <button
                                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                className="grid h-13 w-16 place-items-center hover:bg-gray-50 transition-colors"
                                aria-label="Decrease quantity"
                            >
                                <Minus className="h-5 w-5" />
                            </button>
                            <span className="px-4 text-lg font-black text-zinc-900 min-w-12.5 text-center">{quantity}</span>
                            <button
                                onClick={() => setQuantity(quantity + 1)}
                                className="grid h-13 w-16 place-items-center hover:bg-gray-50 transition-colors"
                                aria-label="Increase quantity"
                            >
                                <Plus className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Add to Cart Button */}
                        <button
                            ref={addToCartBtnRef}
                            onClick={() => addToCart(product, quantity)}
                            className="grow bg-primary-red hover:bg-primary-red-hover text-white min-h-14 px-5.5 rounded-xl font-black text-lg transition-colors flex items-center justify-center gap-2.5"
                        >
                            <ShoppingBag className="h-5 w-5" />
                            <span>Add to cart</span>
                        </button>
                    </div>)}

                    {/* Straight to checkout: for people who already know what they want. */}
                    {product.in_stock && (
                        <button
                            type="button"
                            onClick={buyNow}
                            className="w-full mb-4 sm:mb-5 flex items-center justify-center gap-2 rounded-xl bg-zinc-900 hover:bg-black text-white min-h-14 px-5.5 font-black text-lg transition-colors"
                        >
                            <Zap className="h-5 w-5" />
                            <span>Buy now · {formatUGX(product.price_ugx * quantity)}</span>
                        </button>
                    )}

                    {/* Reassurance right at the decision point: the questions
                        people have before they tap Add to Cart. */}
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 mb-5 text-sm font-semibold text-zinc-700">
                        <li className="flex items-center gap-2">
                            <Truck className="h-4 w-4 text-kafunda-green shrink-0" /> Delivery in 1–2 hours
                        </li>
                        <li className="flex items-center gap-2">
                            <Smartphone className="h-4 w-4 text-kafunda-green shrink-0" /> Cash, Mobile Money or card
                        </li>
                        <li className="flex items-center gap-2">
                            <BadgeCheck className="h-4 w-4 text-kafunda-green shrink-0" /> Genuine, sealed bottles
                        </li>
                        <li className="flex items-center gap-2">
                            <ShoppingBag className="h-4 w-4 text-kafunda-green shrink-0" /> {FREE_DELIVERY.shortLabel}
                        </li>
                    </ul>

                    <a
                        href={`${CONTACT.whatsapp}?text=${encodeURIComponent(product.in_stock
                            ? `Hi! I'd like to order ${quantity} x ${product.name} (${formatUGX(product.price_ugx)}) from the Kafunda website.`
                            : `Hi! When will ${product.name} be back in stock?`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mb-6 flex min-h-13 items-center justify-center gap-2 border-2 border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 px-4 rounded-xl text-base font-black transition-colors"
                    >
                        <MessageCircle className="h-4 w-4" /> {product.in_stock ? "Order on WhatsApp" : "Ask on WhatsApp"}
                    </a>

                    {/* Accordions */}
                    <div className="border-t border-gray-100 divide-y divide-gray-100">
                        {hasDescription && (
                            <AccordionItem
                                title="Description"
                                isOpen={openAccordion === "description"}
                                toggle={() => toggleAccordion("description")}
                            >
                                <p className="text-sm leading-relaxed text-zinc-600">
                                    {product.description}
                                </p>
                            </AccordionItem>
                        )}

                        {product.volume && (
                            <AccordionItem
                                title="Size"
                                isOpen={openAccordion === "size"}
                                toggle={() => toggleAccordion("size")}
                            >
                                <p className="text-sm text-zinc-600">{product.volume}</p>
                            </AccordionItem>
                        )}

                        <AccordionItem
                            title="Delivery & returns"
                            isOpen={openAccordion === "shipping"}
                            toggle={() => toggleAccordion("shipping")}
                        >
                            <p className="text-sm leading-relaxed text-zinc-600">
                                {FREE_DELIVERY.shortLabel}. Kampala delivery takes 1–2 hours.
                                Return within 24 hours if the seal is not broken.
                            </p>
                        </AccordionItem>
                    </div>
                </div>
            </div>

            {product.in_stock && <StickyAddToCart product={product} quantity={quantity} triggerRef={addToCartBtnRef} onBuyNow={buyNow} />}

            {/* Recommended — horizontal scroll carousel */}
            {relatedProducts.length > 0 && (
                <RelatedCarousel products={relatedProducts} />
            )}
        </div>
    );
}

function RelatedCarousel({ products }: { products: Product[] }) {
    const scrollRef = useRef<HTMLDivElement>(null);

    const scroll = (dir: "left" | "right") => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollBy({ left: dir === "left" ? -300 : 300, behavior: "smooth" });
    };

    return (
        <section className="mt-8 pt-8 border-t border-gray-100">
            <div className="flex items-end justify-between mb-5.5">
                <h2 className="text-2xl md:text-3xl font-black tracking-tight">
                    More like this
                </h2>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => scroll("left")}
                        className="p-2 rounded-full border-2 border-gray-200 hover:border-zinc-900 text-zinc-500 hover:text-zinc-900 transition-all"
                        aria-label="Scroll left"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => scroll("right")}
                        className="p-2 rounded-full border-2 border-gray-200 hover:border-zinc-900 text-zinc-500 hover:text-zinc-900 transition-all"
                        aria-label="Scroll right"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <div
                ref={scrollRef}
                className="flex gap-5 overflow-x-auto pb-3.5 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']"
            >
                {products.map((p) => (
                    <div key={p.id} className="shrink-0 w-56 sm:w-64 snap-start">
                        <ProductCard product={p} />
                    </div>
                ))}
            </div>
        </section>
    );
}

const AccordionItem = ({ title, children, isOpen, toggle }: { title: string, children: React.ReactNode, isOpen: boolean, toggle: () => void }) => (
    <div className="py-3.5">
        <button
            onClick={toggle}
            className="w-full flex items-center justify-between text-left group"
        >
            <span className="font-bold text-zinc-900 uppercase tracking-widest text-xs group-hover:text-primary-red transition-colors">
                {title}
            </span>
            {isOpen ? <ChevronUp className="h-4 w-4 text-zinc-400" /> : <ChevronDown className="h-4 w-4 text-zinc-400" />}
        </button>
        {isOpen && (
            <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-300">
                {children}
            </div>
        )}
    </div>
);