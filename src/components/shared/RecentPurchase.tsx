"use client";

/**
 * "Someone just bought ..." note. Real orders only (/api/recent-orders); shows
 * nothing when there are none. A few per visit, each for a few seconds, fading
 * in and out in place. Under the header on phones, where it covers no button;
 * bottom left on computers. Closing it stops them for the visit. Never on cart
 * or checkout.
 */

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { isOverlayOpen } from "@/lib/useScrollLock";
import { productPath } from "@/lib/utils";
import type { RecentPurchase as Purchase } from "@/lib/recentOrders";

const KEY = "kafunda:bought-notes"; // how many shown this visit; "off" once closed
const MAX_PER_VISIT = 4;
const FIRST_MS = 12_000;
const GAP_MS = 35_000;
const SHOW_MS = 7_000;

function shown(): number {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === "off" ? MAX_PER_VISIT : Number(v) || 0;
  } catch {
    return MAX_PER_VISIT;
  }
}
function remember(v: string) {
  try { sessionStorage.setItem(KEY, v); } catch { /* private mode */ }
}

function ago(at: number): string {
  const min = Math.max(1, Math.round((Date.now() - at) / 60_000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hour${h === 1 ? "" : "s"} ago` : "in the last 2 days";
}

export default function RecentPurchase() {
  const blocked = /^\/(cart|checkout)/.test(usePathname() ?? "");
  const [note, setNote] = useState<{ item: Purchase; text: string; when: string } | null>(null);

  useEffect(() => {
    if (blocked || shown() >= MAX_PER_VISIT) return;
    let stop = false;
    let items: Purchase[] | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const next = async () => {
      if (stop || shown() >= MAX_PER_VISIT) return;
      if (!items) {
        try {
          const res = await fetch("/api/recent-orders");
          items = ((await res.json()) as { items?: Purchase[] }).items ?? [];
        } catch {
          return;
        }
      }
      if (stop || items.length === 0) return;
      // Someone reading the cart, search or age check isn't interrupted.
      if (isOverlayOpen() || document.hidden) { timer = setTimeout(next, 5_000); return; }
      const n = shown();
      if (n >= items.length) return; // each real purchase once
      const item = items[n];
      const fresh = Date.now() - item.at < 60 * 60_000;
      setNote({ item, text: fresh ? "Someone just bought" : "Someone bought", when: ago(item.at) });
      remember(String(n + 1));
      timer = setTimeout(() => { setNote(null); timer = setTimeout(next, GAP_MS); }, SHOW_MS);
    };
    timer = setTimeout(next, FIRST_MS);
    return () => { stop = true; clearTimeout(timer); setNote(null); };
  }, [blocked]);

  if (!note || blocked) return null;
  return (
    <div
      role="status"
      className="k-fade fixed inset-x-3 top-38 z-40 flex items-center gap-2.5 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg md:inset-x-auto md:bottom-6 md:left-6 md:top-auto md:w-88"
    >
      <Link href={productPath(note.item)} className="flex min-w-0 flex-1 items-center gap-2.5">
        <Image src={note.item.image_url} alt="" width={64} height={64} className="h-14 w-14 shrink-0 rounded-xl object-contain" />
        <span className="min-w-0">
          <span className="block text-xs text-zinc-500">{note.text} · {note.when}</span>
          <span className="line-clamp-2 text-sm font-bold leading-snug text-zinc-900">{note.item.name}</span>
        </span>
      </Link>
      <button
        type="button"
        aria-label="Close"
        onClick={() => { remember("off"); setNote(null); }}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-400 hover:text-zinc-900"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
