"use client";

/**
 * "Back to top" button. Appears when the shopper scrolls UP partway down a
 * page, and hides again when they scroll down or reach the top. In the middle
 * on phones (between the two product columns, so it covers no Add to cart
 * button) and in the right corner on computers. Not on cart or checkout,
 * where the pinned Pay button must stand alone.
 */

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { cartBarPage } from "@/components/shared/CartBar";

export default function BackToTop() {
  const pathname = usePathname();
  const { itemsCount } = useCart();
  const [show, setShow] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 600) setShow(false);
      // Ignore tiny moves (a finger resting, the address bar sliding).
      else if (Math.abs(y - last) < 8) return;
      else setShow(y < last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname.startsWith("/cart") || pathname.startsWith("/checkout")) return null;

  const toTop = () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  };

  // Sit above the pinned bar: Add to cart on product pages, the cart bar elsewhere.
  const bottom = pathname.startsWith("/product")
    ? "bottom-38 md:bottom-28"
    : itemsCount > 0 && cartBarPage(pathname) ? "bottom-35 md:bottom-6" : "bottom-20 md:bottom-6";

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Back to top"
      className={`fixed left-1/2 z-40 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white bg-kafunda-crimson text-white shadow-lg transition-[opacity,visibility] duration-200 hover:bg-kafunda-crimson-hover md:left-auto md:right-6 md:translate-x-0 ${bottom} ${
        show ? "visible opacity-100" : "invisible opacity-0"
      }`}
    >
      <ArrowUp className="h-6 w-6" strokeWidth={2.5} />
    </button>
  );
}
