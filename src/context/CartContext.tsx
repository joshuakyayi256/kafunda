"use client";

import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { CartItem, Product } from "@/types";
import { useToast } from "@/context/ToastContext";
import { formatUGX } from "@/lib/utils";
import { maybePromptPush, syncCartTags, trackAddToCart } from "@/lib/track";

interface CartContextType {
    cart: CartItem[];
    addToCart: (product: Product, quantity?: number, opts?: { openDrawer?: boolean; replace?: boolean }) => void;
    removeFromCart: (productId: string) => void;
    updateQuantity: (productId: string, quantity: number) => void;
    clearCart: () => void;
    restoreCart: (items: { product: Product; quantity: number }[]) => void;
    /** Checks the cart against live prices and stock. */
    refreshCart: () => Promise<void>;
    /** Checkout found this line can't be bought any more. */
    markUnavailable: (productId: string) => void;
    /** What the last refresh changed, in the customer's words. */
    cartNotices: string[];
    itemsCount: number;
    subtotal: number;
    isCartOpen: boolean;
    openCart: () => void;
    closeCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** NOTE: CartProvider must be nested INSIDE <ToastProvider> (see layout.tsx). */
export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [cart, setCart] = useState<CartItem[]>([]);
    const [cartNotices, setCartNotices] = useState<string[]>([]);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const { toast } = useToast();

    // Load cart from localStorage on mount
    useEffect(() => {
        const savedCart = localStorage.getItem("kafunda_cart");
        if (savedCart) {
            try {
                const parsedCart = JSON.parse(savedCart);
                // Defer the state update to avoid the strict synchronous cascade error
                setTimeout(() => {
                    setCart(parsedCart);
                }, 0);
            } catch (e) {
                console.error("Failed to parse cart from localStorage", e);
            }
        }
    }, []);

    // Save cart to localStorage on changes (and keep the OneSignal
    // abandoned-cart tags in step). Skip the very first run: the cart is
    // still [] before the saved one loads, and that would wipe the tags.
    const loadedRef = useRef(false);
    useEffect(() => {
        localStorage.setItem("kafunda_cart", JSON.stringify(cart));
        if (loadedRef.current) syncCartTags(cart);
        else if (cart.length > 0) loadedRef.current = true;
    }, [cart]);
    useEffect(() => {
        // Nothing saved → the cart really is empty; tags may sync from now on.
        const t = setTimeout(() => { loadedRef.current = true; }, 500);
        return () => clearTimeout(t);
    }, []);

    const openCart = () => setIsCartOpen(true);
    const closeCart = () => setIsCartOpen(false);

    const addToCart = (product: Product, quantity: number = 1, opts?: { openDrawer?: boolean; replace?: boolean }) => {
        setCart((prevCart) => {
            const existingItem = prevCart.find((item) => item.id === product.id);
            if (existingItem) {
                return prevCart.map((item) =>
                    // "Buy now" sets the amount shown on its button; "Add to cart" adds to what's there.
                    item.id === product.id
                        ? { ...item, ...product, unavailable: undefined, quantity: opts?.replace ? quantity : item.quantity + quantity }
                        : item
                );
            }
            return [...prevCart, { ...product, quantity }];
        });
        trackAddToCart(product, quantity);
        maybePromptPush(); // high-intent moment to ask for offer/order-update pushes
        // Sept 2026: open the cart drawer on every add — the customer sees what's
        // in the cart and a one-tap Checkout button (client request: fewer
        // steps to buy). The drawer itself is the confirmation, so no toast.
        // "Buy now" skips it and goes straight to checkout.
        if (opts?.openDrawer !== false) openCart();
    };

    const removeFromCart = (productId: string) => {
        const removed = cart.find((item) => item.id === productId);
        setCart((prevCart) => prevCart.filter((item) => item.id !== productId));
        if (removed) toast(`${removed.name} removed from cart`, "info");
    };

    const updateQuantity = (productId: string, quantity: number) => {
        if (quantity <= 0) {
            removeFromCart(productId);
            return;
        }
        setCart((prevCart) =>
            prevCart.map((item) => (item.id === productId ? { ...item, quantity } : item))
        );
    };

    const clearCart = () => setCart([]);

    /** Abandoned-cart link: put the saved lines back (merging with anything already here). */
    const restoreCart = (items: { product: Product; quantity: number }[]) => {
        setCart((prev) => {
            const next = [...prev];
            for (const { product, quantity } of items) {
                const at = next.findIndex((i) => i.id === product.id);
                if (at >= 0) next[at] = { ...next[at], quantity: Math.max(next[at].quantity, quantity) };
                else next.push({ ...product, quantity });
            }
            return next;
        });
    };

    const markUnavailable = (productId: string) =>
        setCart((prev) => prev.map((i) => (i.id === productId ? { ...i, unavailable: true } : i)));

    const refreshCart = async () => {
        if (cart.length === 0) return;
        const asked = new Set(cart.map((i) => i.id));
        type Live = Pick<Product, "id" | "price_ugx" | "original_price_ugx" | "is_sale" | "in_stock">;
        let live: Map<string, Live>;
        try {
            const res = await fetch(`/api/cart/refresh?ids=${[...asked].join(",")}`, { cache: "no-store" });
            const data = (await res.json()) as { ok?: boolean; products?: Live[] };
            if (!res.ok || !data.ok || !data.products) return; // couldn't check: checkout re-checks anyway
            live = new Map(data.products.map((p) => [p.id, p]));
        } catch {
            return;
        }
        setCartNotices(
            cart.flatMap((i) => {
                const now = live.get(i.id);
                return now?.in_stock && now.price_ugx > 0 && now.price_ugx !== i.price_ugx
                    ? [`${i.name} is now ${formatUGX(now.price_ugx)} (it was ${formatUGX(i.price_ugx)}).`]
                    : [];
            })
        );
        setCart((prev) =>
            prev.map((i) => {
                if (!asked.has(i.id)) return i; // added while we were checking
                const now = live.get(i.id);
                if (!now || !now.in_stock || now.price_ugx <= 0) return { ...i, unavailable: true };
                return { ...i, ...now, unavailable: undefined };
            })
        );
    };

    const itemsCount = cart.reduce((total, item) => total + item.quantity, 0);
    const subtotal = cart.reduce((total, item) => total + item.price_ugx * item.quantity, 0);

    return (
        <CartContext.Provider
            value={{
                cart,
                addToCart,
                removeFromCart,
                updateQuantity,
                clearCart,
                restoreCart,
                refreshCart,
                markUnavailable,
                cartNotices,
                itemsCount,
                subtotal,
                isCartOpen,
                openCart,
                closeCart
            }}
        >
            {children}
        </CartContext.Provider>
    );
};

export const useCart = () => {
    const context = useContext(CartContext);
    if (context === undefined) {
        throw new Error("useCart must be used within a CartProvider");
    }
    return context;
};