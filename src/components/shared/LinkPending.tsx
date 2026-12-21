"use client";

import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

/**
 * Spinner over the nearest positioned parent while its <Link> is loading.
 * Product pages have no loading.tsx (so that missing products answer 404 and
 * renamed ones redirect); this shows the tap was received. The short delay
 * keeps fast navigations from flashing.
 */
export default function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/60 transition-opacity duration-150 ${
        pending ? "opacity-100 delay-100" : "opacity-0"
      }`}
    >
      {pending && <Loader2 className="h-7 w-7 animate-spin text-kafunda-green" />}
    </span>
  );
}
