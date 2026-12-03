"use client";

/**
 * The Meta Pixel's own snippet only records the FIRST page. Moving around
 * the site doesn't reload the page in Next.js, so this sends a PageView on
 * every later route change — otherwise retargeting audiences miss most visits.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function MetaPageView() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false; // the base snippet already counted this one
      return;
    }
    window.fbq?.("track", "PageView");
  }, [pathname]);

  return null;
}
