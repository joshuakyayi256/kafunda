"use client";

import { useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { SlidersHorizontal, X, ChevronDown, ChevronUp, Check } from "lucide-react";
import { categoryLabel } from "@/lib/shop-seo";

interface Props {
  categories: string[];
  currentCategory: string;
  currentFilter: string | null;
  currentSearch: string | null;
  totalProducts: number;
}

const PRICE_RANGES = [
  { label: "Under 50,000", min: 0, max: 50000 },
  { label: "50k – 100k", min: 50000, max: 100000 },
  { label: "100k – 250k", min: 100000, max: 250000 },
  { label: "250k – 500k", min: 250000, max: 500000 },
  { label: "Over 500k", min: 500000, max: Infinity },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-b border-gray-100 py-3.5">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full text-left group"
      >
        <span className="text-[11px] font-black uppercase tracking-[0.2em] text-zinc-700 group-hover:text-zinc-900 transition-colors">
          {title}
        </span>
        {open
          ? <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
          : <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
        }
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-2.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// currentSearch is part of Props (passed by the shop page) but not used for
// rendering filters here, so it is intentionally not destructured.
export default function ShopFilters({ categories, currentCategory, currentFilter, totalProducts }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentMinPrice = searchParams.get("minPrice");
  const currentMaxPrice = searchParams.get("maxPrice");
  const activeCount = [
    currentCategory !== "All",
    currentFilter === "offers",
    currentMinPrice,
  ].filter(Boolean).length;

  function navigate(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page"); // reset pagination on filter change
    for (const [k, v] of Object.entries(updates)) {
      if (v === null) params.delete(k);
      else params.set(k, v);
    }
    router.push(`${pathname}?${params.toString()}`);
    setDrawerOpen(false);
  }

  function clearAll() {
    router.push("/shop");
    setDrawerOpen(false);
  }

  // Visible, removable chips for whatever is currently narrowing results.
  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (currentCategory !== "All") {
    activeChips.push({ key: "cat", label: categoryLabel(currentCategory), clear: () => navigate({ category: null }) });
  }
  if (currentMinPrice !== null) {
    const min = Number(currentMinPrice);
    const max = currentMaxPrice !== null ? Number(currentMaxPrice) : null;
    activeChips.push({
      key: "price",
      label: max !== null
        ? `UGX ${min.toLocaleString()}–${max.toLocaleString()}`
        : `Over ${min.toLocaleString()}`,
      clear: () => navigate({ minPrice: null, maxPrice: null }),
    });
  }
  if (currentFilter === "offers") {
    activeChips.push({ key: "offers", label: "On Sale", clear: () => navigate({ filter: null }) });
  }

  // Plain JSX element (NOT a nested component) — avoids the
  // react-hooks/static-components error and preserves <Section> state.
  const filterContent = (
    <div className="space-y-0">
      {/* Active filter count + clear */}
      {activeCount > 0 && (
        <div className="pb-3.5 border-b border-gray-100">
          <button
            onClick={clearAll}
            className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-primary-red hover:text-primary-red-hover transition-colors"
          >
            <X className="h-3 w-3" />
            Clear all filters ({activeCount})
          </button>
        </div>
      )}

      {/* Category */}
      <Section title="Category">
        <ul className="space-y-1">
          {categories.map((cat) => {
            const active = currentCategory.toLowerCase() === cat.toLowerCase();
            return (
              <li key={cat}>
                <button
                  onClick={() => navigate({ category: cat === "All" ? null : cat })}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-all ${active
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-gray-50 hover:text-zinc-900"
                    }`}
                >
                  <span>{categoryLabel(cat)}</span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* Price Range */}
      <Section title="Price Range">
        <ul className="space-y-1">
          {PRICE_RANGES.map((range) => {
            const active =
              currentMinPrice === String(range.min) &&
              currentMaxPrice === (range.max === Infinity ? null : String(range.max));
            return (
              <li key={range.label}>
                <button
                  onClick={() =>
                    navigate({
                      minPrice: active ? null : String(range.min),
                      maxPrice: active || range.max === Infinity ? null : String(range.max),
                    })
                  }
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-all ${active
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-gray-50 hover:text-zinc-900"
                    }`}
                >
                  <span>{range.label}</span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* No availability filter: the catalogue only ever lists in-stock
          products now, so "In Stock Only" would filter nothing. */}

      {/* Offers */}
      <Section title="Promotions">
        <button
          onClick={() => navigate({ filter: currentFilter === "offers" ? null : "offers" })}
          className="flex items-center gap-3 w-full"
        >
          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${currentFilter === "offers" ? "bg-zinc-900 border-zinc-900" : "border-gray-300"
            }`}>
            {currentFilter === "offers" && <Check className="h-3 w-3 text-white" />}
          </div>
          <span className="text-xs font-semibold text-zinc-600">On Sale</span>
        </button>
      </Section>
    </div>
  );

  return (
    <>
      {/* ── ACTIVE FILTER CHIPS (visible on ALL breakpoints) ──
          Makes it obvious which filters are narrowing results, e.g. when
          "Under 50,000" is picked while still inside a category, the shopper
          sees [Beers ✕] [UGX 0–50,000 ✕] and can drop either in one tap.
          This fixes the "under 50k only showed beers" confusion. */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mr-1">
            Filtering by:
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              onClick={chip.clear}
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide px-2.5 py-1.5 rounded-full transition-colors ${
                chip.key === "offers"
                  ? "bg-primary-red text-white hover:opacity-90"
                  : "bg-zinc-900 text-white hover:bg-zinc-700"
              }`}
            >
              {chip.label} <X className="h-3 w-3" />
            </button>
          ))}
          <button
            onClick={clearAll}
            className="text-[11px] font-bold text-gray-400 hover:text-zinc-900 uppercase tracking-widest underline ml-1"
          >
            Clear all
          </button>
        </div>
      )}

      {/* ── Mobile: Filter trigger button ── */}
      <div className="lg:hidden mb-6">
        <button
          onClick={() => setDrawerOpen(true)}
          className="flex items-center gap-2 border-2 border-gray-200 hover:border-zinc-900 text-zinc-700 hover:text-zinc-900 px-4.5 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeCount > 0 && (
            <span className="bg-primary-red text-white text-[10px] font-black rounded-full w-4.5 h-4.5 flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Desktop: Sidebar ── */}
      <aside className="hidden lg:block w-56 shrink-0">
        {/* Own scroll when the category list is taller than the screen, so
            the sidebar never scrolls away with the products. */}
        <div
          className="max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain pr-2 pb-4 [scrollbar-width:thin]"
          data-lenis-prevent
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-zinc-900">
              Filters
            </h2>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
              {totalProducts} items
            </span>
          </div>
          {filterContent}
        </div>
      </aside>

      {/* ── Mobile: Slide-in drawer ── */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm lg:hidden"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              key="drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="fixed top-0 left-0 bottom-0 z-51 w-72 bg-white overflow-y-auto lg:hidden"
            >
              <div className="flex items-center justify-between px-4.5 py-3.5 border-b border-gray-100">
                <h2 className="text-sm font-black uppercase tracking-widest text-zinc-900">
                  Filters
                </h2>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 text-zinc-500 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="px-4 py-4 space-y-2">
                {filterContent}
              </div>
              <div className="sticky bottom-0 px-4 py-4 bg-white border-t border-gray-100">
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="w-full bg-zinc-950 hover:bg-black text-white h-14 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all active:scale-95"
                >
                  Show {totalProducts} Results
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}