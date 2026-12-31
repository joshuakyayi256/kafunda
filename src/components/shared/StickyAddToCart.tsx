"use client";

import { useEffect, useState, RefObject } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { ShoppingBag, Zap } from "lucide-react";
import { Product } from "@/types";
import { formatUGX } from "@/lib/utils";
import { useCart } from "@/context/CartContext";

interface Props {
  product: Product;
  quantity: number;
  /** ref to the main "Add to Cart" button — when it goes off-screen, we appear */
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** Straight to checkout. On phones the main button starts below the fold. */
  onBuyNow: () => void;
}

export default function StickyAddToCart({ product, quantity, triggerRef, onBuyNow }: Props) {
  const { addToCart } = useCart();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      // The bottom menu and this bar cover ~140px: a button under them isn't "in view".
      { threshold: 0, rootMargin: "0px 0px -140px 0px" }
    );
    if (triggerRef.current) observer.observe(triggerRef.current);
    return () => observer.disconnect();
  }, [triggerRef]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 35 }}
          className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-100"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5 py-2.5 flex items-center gap-2 sm:gap-4">
            {/* Thumbnail */}
            <div className="relative w-12 h-12 rounded-lg bg-gray-50 border border-gray-100 overflow-hidden shrink-0 hidden sm:block">
              <Image
                src={product.image_url}
                alt={product.name}
                fill
          sizes="48px"
                className="object-contain p-1"
              />
            </div>

            {/* Name + price */}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-zinc-900 truncate">{product.name}</p>
              <p className="text-sm font-black text-primary-red">{formatUGX(product.price_ugx)}</p>
            </div>

            {/* CTA */}
            <button
              onClick={() => addToCart(product, quantity)}
              aria-label={`Add ${product.name} to cart`}
              className="flex items-center gap-2 bg-primary-red hover:bg-primary-red-hover text-white px-4 min-h-13 rounded-xl font-black text-sm transition-colors shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Add<span className="hidden sm:inline"> to Cart</span></span>
            </button>
            <button
              onClick={onBuyNow}
              className="flex items-center gap-1.5 bg-zinc-900 hover:bg-black text-white px-4 min-h-13 rounded-xl font-black text-sm transition-colors shrink-0"
            >
              <Zap className="h-4 w-4" />
              <span>Buy now</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
