"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Truck,
  Loader2,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatUGX, productPath } from "@/lib/utils";
import { useRouter } from "next/navigation";
import CompleteYourOrder from "@/components/shared/CompleteYourOrder";
import GiftProgress from "@/components/shared/GiftProgress";
import CartUpdates from "@/components/shared/CartUpdates";
import { qualifiesForFreeDelivery } from "@/lib/constants";

const CartPage = () => {
  const { cart, removeFromCart, updateQuantity, itemsCount, subtotal, restoreCart } =
    useCart();
  const router = useRouter();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  // "Complete my order" link from a cart-reminder email / WhatsApp:
  // /cart?restore=<token> puts the saved items back in the cart.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("restore");
    if (!token) return;
    let cancelled = false;
    const start = setTimeout(() => setIsRestoring(true), 0);
    (async () => {
      try {
        const res = await fetch(`/api/cart/restore?token=${encodeURIComponent(token)}`, { cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (Array.isArray(data.items) && data.items.length > 0) {
          restoreCart(data.items);
          // Keep the same cart record so the sale counts as "recovered".
          try { window.localStorage.setItem("kafunda:cart-token", token); } catch { /* ignore */ }
        }
      } catch {
        // Link expired or offline — the cart page still works.
      } finally {
        if (!cancelled) {
          setIsRestoring(false);
          router.replace("/cart");
        }
      }
    })();
    return () => { cancelled = true; clearTimeout(start); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Wrap in a setTimeout to satisfy strict ESLint rules about synchronous updates
    const timer = setTimeout(() => {
      setIsMounted(true);
      setIsRedirecting(false); // Reset redirect state if returning from checkout
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const handleCheckout = () => {
    setIsRedirecting(true);
    router.push("/checkout");
  };

  if (!isMounted || isRestoring) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary-red" />
      </div>
    );
  }

  if (itemsCount === 0) {
    return (
      <div className="max-w-7xl mx-auto px-3.5 py-17 text-center">
        <div className="bg-gray-50 rounded-2xl p-8 max-w-2xl mx-auto border border-gray-100">
          <h1 className="text-3xl md:text-4xl font-black mb-4 uppercase tracking-tighter text-zinc-900">
            Your Cart is Empty
          </h1>
          <p className="text-zinc-500 mb-5.5">
            Looks like you haven&apos;t added any premium selections to your
            cart yet.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center bg-primary-red hover:bg-black text-white px-5.5 py-3.5 text-sm font-bold tracking-widest uppercase transition-colors rounded-full"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            <span>Start Shopping</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5 py-8 pb-22 lg:pb-8">
      <div className="flex items-center justify-between mb-5.5 pb-3.5 border-b border-gray-100">
        <h1 className="text-3xl font-black uppercase tracking-tighter text-zinc-900">
          Your Cart
        </h1>
        <span className="bg-gray-100 text-zinc-600 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-widest">
          {itemsCount} {itemsCount === 1 ? "Item" : "Items"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left: Item List */}
        <div className="lg:col-span-8 space-y-6">
          <CartUpdates />
          <div className="bg-white rounded-2xl border border-gray-100 p-2 sm:p-4">
            <div className="divide-y divide-gray-100">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center gap-6 group"
                >
                  {/* Product Image */}
                  <div className="relative w-28 h-28 bg-gray-50 rounded-xl border border-gray-100 overflow-hidden shrink-0 mx-auto sm:mx-0">
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      fill
          sizes="112px"
                      className="object-contain p-2.5 group-hover:scale-110 transition-transform duration-500"
                    />
                  </div>

                  {/* Info & Actions combined for sleeker UI */}
                  <div className="flex-1 flex flex-col justify-between">
                    <div className="flex flex-col sm:flex-row sm:justify-between items-start gap-4">
                      <div>
                        <span className="text-[10px] font-bold text-primary-red uppercase tracking-widest mb-1 block">
                          {item.category || item.brand}
                        </span>
                        <Link href={productPath(item)} className="block">
                          <h3 className="text-lg font-bold text-zinc-900 leading-tight hover:text-primary-red transition-colors capitalize">
                            {item.name}
                          </h3>
                        </Link>
                        <p className="text-xs text-gray-500 font-medium mt-1">
                          {formatUGX(item.price_ugx)} each
                        </p>
                      </div>

                      <div className="text-right w-full sm:w-auto">
                        <p className="text-xl font-black text-black">
                          {formatUGX(item.price_ugx * item.quantity)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-6 pt-3.5 border-t border-gray-50">
                      {/* Quantity Controls */}
                      <div className="flex items-center border border-gray-200 rounded-lg bg-gray-50/50">
                        <button
                          onClick={() =>
                            updateQuantity(item.id, item.quantity - 1)
                          }
                          aria-label={`One less ${item.name}`}
                          className="grid h-11 w-11 place-items-center text-zinc-500 hover:text-black hover:bg-white rounded-l-lg transition-colors"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="px-3.5 font-black text-sm text-zinc-900 min-w-10 text-center">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(item.id, item.quantity + 1)
                          }
                          aria-label={`One more ${item.name}`}
                          className="grid h-11 w-11 place-items-center text-zinc-500 hover:text-black hover:bg-white rounded-r-lg transition-colors"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Remove Button */}
                      <button
                        onClick={() => removeFromCart(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="flex min-h-11 items-center text-xs font-bold text-gray-400 hover:text-red-600 transition-colors uppercase tracking-widest px-3.5 rounded-lg hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4 sm:mr-2" />
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Smart bundle suggestions — "Complete your order" (zero-AI, rule-based) */}
          <CompleteYourOrder />

          <Link
            href="/shop"
            className="inline-flex items-center text-zinc-500 font-bold uppercase tracking-widest text-xs hover:text-black transition-colors px-3.5"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            <span>Continue Shopping</span>
          </Link>
        </div>

        {/* Right: Premium Order Summary Card */}
        <div className="lg:col-span-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5.5 sticky top-32">
            <h2 className="text-lg font-black uppercase tracking-widest mb-6">
              Order Summary
            </h2>

            <div className="mb-5">
              <GiftProgress subtotal={subtotal} showShopLink />
            </div>

            <div className="space-y-4 mb-6">
              <div className="flex justify-between text-sm text-zinc-600 font-medium">
                <span>Subtotal</span>
                <span className="text-zinc-900 font-bold">
                  {formatUGX(subtotal)}
                </span>
              </div>

              {/* Delivery: worked out from the pin at checkout */}
              <div className="flex justify-between text-sm text-zinc-600 font-medium pb-4 border-b border-gray-100">
                <span className="flex items-center">Delivery</span>
                {qualifiesForFreeDelivery(subtotal) ? (
                  <span className="font-bold text-kafunda-green">Free</span>
                ) : (
                  <span className="text-xs text-zinc-500 text-right">Calculated at checkout</span>
                )}
              </div>

              <div className="flex justify-between items-baseline pt-2">
                <span className="text-sm font-bold uppercase tracking-widest text-zinc-500">
                  {qualifiesForFreeDelivery(subtotal) ? "Total" : "Total before delivery"}
                </span>
                <span className="text-2xl font-black text-primary-red">
                  {formatUGX(subtotal)}
                </span>
              </div>
            </div>

            {/* Delivery explainer */}
            <div className="mb-5.5 bg-gray-50 rounded-xl p-3.5 border border-gray-100">
              <div className="flex items-start gap-3">
                <Truck className="h-5 w-5 text-zinc-500 mt-0.5 shrink-0" />
                <p className="text-xs text-zinc-500 leading-relaxed">
                  We deliver across Kampala in 1-2 hours.{" "}
                  {qualifiesForFreeDelivery(subtotal)
                    ? "Delivery is free on this order."
                    : "Set your location at checkout and you see the delivery fee before you order."}
                </p>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={isRedirecting}
              className="w-full bg-black hover:bg-zinc-800 text-white py-4.5 font-bold text-sm tracking-widest uppercase transition-all flex items-center justify-center rounded-xl disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isRedirecting ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  <span>Loading...</span>
                </>
              ) : (
                <>
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </button>

            <div className="mt-6 flex flex-col items-center">
              <div className="flex items-center text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-4">
                <ShieldCheck className="h-4 w-4 mr-1 text-success-green" />
                <span>256-bit Encrypted Handshake</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: checkout always one tap away — the summary card sits below
          the item list, easy to never scroll to. Sits above the bottom nav. */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-60 border-t border-gray-200 bg-white/95 backdrop-blur px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          onClick={handleCheckout}
          disabled={isRedirecting}
          className="w-full flex items-center justify-between gap-3 bg-kafunda-green hover:bg-kafunda-green-deep text-white px-4.5 py-3.5 rounded-xl font-black text-sm uppercase tracking-wider disabled:opacity-70"
        >
          <span>{formatUGX(subtotal)}</span>
          <span className="flex items-center gap-2">
            {isRedirecting ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Checkout <ArrowRight className="h-4 w-4" /></>}
          </span>
        </button>
      </div>
    </div>
  );
};

export default CartPage;