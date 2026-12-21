"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Search, ShoppingCart, X, MessageCircle,
  Flame, Sparkles, Home, Store, Menu,
  Zap, ArrowRight, User, Loader2, Truck, Clock, Gift, Smartphone,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useScrollLock } from "@/lib/useScrollLock";
import { formatUGX, productPath } from "@/lib/utils";
import { APP_LINKS, FREE_DELIVERY } from "@/lib/constants";
import { activeGiftPromo, currentCampaign } from "@/lib/campaign";

// Config
const SALE_END = new Date("2026-04-30T23:59:59");

// Announcement ticker. Each item pairs a lucide icon with a message -- NO emoji
// (unicode emoji was corrupting into mojibake on save). Icons are real SVGs.
interface TickerItem {
  Icon: typeof Zap;
  text: string;
  cta: string;
  /** "app" = App Store on iPhone/iPad, Google Play everywhere else. */
  href: string | "app";
}

const WHATSAPP_ORDER = "https://wa.me/256785498279";

const BASE_TICKER: TickerItem[] = [
  { Icon: Zap, text: "1-2 Hour Delivery across Kampala", cta: "Order Now", href: "/shop" },
  { Icon: Truck, text: FREE_DELIVERY.label, cta: "Shop Now", href: "/shop" },
  { Icon: MessageCircle, text: "Order directly via WhatsApp: +256 785 498 279", cta: "Chat Now", href: WHATSAPP_ORDER },
];

// Festive promos lead the ticker while they run (lib/campaign.ts); the bar
// also turns Christmas red.
const giftPromo = activeGiftPromo();
const saleCampaign = currentCampaign();
const FESTIVE = !!giftPromo || saleCampaign?.name === "Christmas Sale";
const TICKER: TickerItem[] = [
  ...(giftPromo
    ? [{
        Icon: Gift,
        text: `Spend more, get more! Shop for UGX ${giftPromo.thresholdUgx / 1000}k+ and get a FREE ${giftPromo.giftName}`,
        cta: "Shop Now",
        href: "/shop",
      }]
    : []),
  ...(saleCampaign
    ? [{
        Icon: Sparkles,
        text: `${saleCampaign.name} is on - ${saleCampaign.endsLabel}`,
        cta: "See Offers",
        href: "/shop?filter=offers",
      }]
    : []),
  ...BASE_TICKER,
  ...(FESTIVE
    ? [{ Icon: Smartphone, text: "Get the Kafunda WineStore app for faster ordering", cta: "Download", href: "app" }]
    : []),
];

// Top-bar categories -- NO emoji (encoding-safe). category= values match the
// real WooCommerce names; the shop page also normalises spaces/hyphens.
const CATEGORIES = [
  { label: "Wines",       href: "/shop?category=Wines" },
  { label: "Whisky",     href: "/shop?category=Whiskys" },
  { label: "Creams",      href: "/shop?category=Creams" },
  { label: "Cognacs",     href: "/shop?category=Cognacs" },
  { label: "Vodkas",      href: "/shop?category=Vodkas" },
  { label: "Champagnes",  href: "/shop?category=Champagnes" },
  { label: "Beers",       href: "/shop?category=Beers" },
  { label: "Soft Drinks", href: "/shop?category=Soft Drinks" },
];

// Helpers
type TimeLeft = { h: number; m: number; s: number; expired: boolean };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function getTimeLeft(end: Date): TimeLeft {
  const diff = Math.max(0, end.getTime() - Date.now());
  return {
    h: Math.floor(diff / 1000 / 60 / 60),
    m: Math.floor((diff / 1000 / 60) % 60),
    s: Math.floor((diff / 1000) % 60),
    expired: diff === 0,
  };
}

// Compact countdown shown inside the category strip
function InlineCountdown() {
  const [time, setTime] = useState<TimeLeft | null>(null);

  useEffect(() => {
    // Sale over: don't keep a 1-second timer re-rendering the header forever.
    if (SALE_END.getTime() <= Date.now()) return;
    let id = 0;
    const tick = () => {
      const t = getTimeLeft(SALE_END);
      setTime(t);
      if (t.expired) window.clearInterval(id);
    };
    const initial = setTimeout(tick, 0);
    id = window.setInterval(tick, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(id);
    };
  }, []);

  if (!time || time.expired) return null;

  return (
    <div className="flex items-center gap-2.5 shrink-0 ml-auto pl-4 border-l border-white/20">
      <div className="hidden sm:flex items-center gap-1.5">
        <Clock className="h-3 w-3 text-kafunda-mustard" />
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/90">
          Flash Sale
        </span>
      </div>

      <div className="flex items-center gap-0.5 font-black tabular-nums text-white text-sm">
        <span className="bg-black/25 rounded px-1.5 py-0.5">{pad(time.h)}</span>
        <span className="text-kafunda-mustard text-xs">:</span>
        <span className="bg-black/25 rounded px-1.5 py-0.5">{pad(time.m)}</span>
        <span className="text-kafunda-mustard text-xs">:</span>
        <span className="bg-black/25 rounded px-1.5 py-0.5">{pad(time.s)}</span>
      </div>

      <Link
        href="/shop?filter=offers"
        className="hidden sm:flex items-center gap-1 bg-kafunda-mustard hover:bg-amber-400 text-kafunda-burgundy text-[10px] font-bold uppercase tracking-widest px-2.5 py-1.5 rounded-lg transition-colors"
      >
        Shop Deals
        <ArrowRight className="h-3 w-3" />
      </Link>
    </div>
  );
}

// Rotating announcement ticker
function AnnouncementBar() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setIdx((i) => (i + 1) % TICKER.length), 4000);
    return () => clearInterval(id);
  }, []);

  const msg = TICKER[idx];
  const Icon = msg.Icon;
  const external = msg.href === "app" || msg.href.startsWith("http");

  // App link picks the store on tap (iPhone/iPad → App Store).
  const openApp = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (msg.href !== "app") return;
    e.preventDefault();
    const ios = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;
    window.open(ios ? APP_LINKS.ios : APP_LINKS.android, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      className={`relative w-full text-white py-2 px-3.5 overflow-hidden ${
        FESTIVE ? "bg-linear-to-r from-[#a3121a] via-[#d0201f] to-[#a3121a]" : "bg-kafunda-burgundy"
      }`}
    >
      <div className="absolute top-0 inset-x-0 h-px bg-linear-to-r from-transparent via-kafunda-mustard/40 to-transparent" />
      {FESTIVE && <div aria-hidden className="festive-tile absolute bottom-0 inset-x-0 h-0.75 opacity-90" />}
      <AnimatePresence mode="wait">
        <motion.div
          key={idx}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="flex items-center justify-center gap-2 text-[11px] font-medium tracking-wide"
        >
          <Icon className={`h-3.5 w-3.5 shrink-0 ${FESTIVE ? "text-amber-300" : "text-kafunda-mustard"}`} />
          <span className={FESTIVE ? "text-white font-semibold line-clamp-1" : "text-white/90"}>{msg.text}</span>
          {external ? (
            <a
              href={msg.href === "app" ? APP_LINKS.android : msg.href}
              onClick={openApp}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-bold underline underline-offset-2 transition-colors ml-1 text-amber-300 hover:text-amber-200"
            >
              {msg.cta}
            </a>
          ) : (
            <Link
              href={msg.href}
              className="shrink-0 font-bold underline underline-offset-2 transition-colors ml-1 text-amber-300 hover:text-amber-200"
            >
              {msg.cta}
            </Link>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

//  Search suggestions 

interface SearchSuggestion {
  id: string;
  name: string;
  category: string;
  price_ugx: number;
  image_url: string;
  is_sale: boolean;
}

function MatchHighlight({ text, query }: { text: string; query: string }) {
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-primary-red">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}

function SearchSuggestionsList({
  suggestions, loading, failed, query, activeIdx, onSelect, onSeeAll,
}: {
  suggestions: SearchSuggestion[];
  loading: boolean;
  /** The search itself didn't work (offline), so "no matches" would be untrue. */
  failed: boolean;
  query: string;
  activeIdx: number;
  onSelect: (s: SearchSuggestion) => void;
  onSeeAll: () => void;
}) {
  if (loading && suggestions.length === 0) {
    return (
      <div className="px-3.5 py-3.5 flex items-center gap-2 text-xs text-kafunda-burgundy/50 font-medium">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching the cellar...
      </div>
    );
  }
  if (suggestions.length === 0) {
    return (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onSeeAll}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-600 hover:bg-kafunda-cream/40"
      >
        <span>
          {failed ? "Couldn't search just now. Check your connection." : <>No quick matches for &ldquo;{query}&rdquo;.</>}
        </span>
        <span className="flex shrink-0 items-center gap-1 font-bold text-kafunda-green">
          Search the shop <ArrowRight className="h-3 w-3" />
        </span>
      </button>
    );
  }
  return (
    <ul role="listbox" aria-label="Product suggestions">
      {suggestions.map((s, i) => (
        <li key={s.id} role="option" aria-selected={i === activeIdx}>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect(s)}
            className={`w-full flex items-center gap-3 px-3.5 py-2 text-left transition-colors ${
              i === activeIdx ? "bg-kafunda-cream/60" : "hover:bg-kafunda-cream/40"
            }`}
          >
            <div className="relative w-9 h-9 rounded-lg bg-kafunda-cream/40 border border-kafunda-cream-soft overflow-hidden shrink-0">
              <Image src={s.image_url} alt="" fill sizes="36px" className="object-contain p-0.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-zinc-900 line-clamp-2">
                <MatchHighlight text={s.name} query={query} />
              </p>
              <p className="text-[10px] text-kafunda-burgundy/50 line-clamp-1">{s.category}</p>
            </div>
            <div className="shrink-0 text-right">
              {s.is_sale && (
                <span className="block text-[8px] font-black uppercase tracking-wider text-kafunda-crimson">
                  Sale
                </span>
              )}
              <span className="text-xs font-black text-zinc-900">{formatUGX(s.price_ugx)}</span>
            </div>
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onSeeAll}
          className={`w-full flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-[11px] font-black uppercase tracking-widest text-primary-red border-t border-kafunda-cream-soft transition-colors ${
            activeIdx === suggestions.length ? "bg-kafunda-cream/60" : "hover:bg-kafunda-cream/40"
          }`}
        >
          See all results for &ldquo;{query}&rdquo; <ArrowRight className="h-3 w-3" />
        </button>
      </li>
    </ul>
  );
}

// Deals running right now (lib/campaign.ts). Shown in the search hint and in
// the "Deals going on now" panel when the search box is opened empty.
interface Deal {
  Icon: typeof Zap;
  title: string;
  sub: string;
  href: string;
  /** Short line for the rotating search hint. */
  hint: string;
}

const DEALS: Deal[] = [
  ...(giftPromo
    ? [{
        Icon: Gift,
        title: `FREE ${giftPromo.giftName}`,
        sub: `On every order of UGX ${giftPromo.thresholdUgx / 1000}k and above`,
        href: "/shop",
        hint: `Free ${giftPromo.giftName.toLowerCase()} on ${giftPromo.thresholdUgx / 1000}k+`,
      }]
    : []),
  ...(saleCampaign
    ? [{
        Icon: Sparkles,
        title: `${saleCampaign.name} offers`,
        sub: `Bottles on sale now. ${saleCampaign.endsLabel}`,
        href: "/shop?filter=offers",
        hint: `${saleCampaign.name}: ${saleCampaign.endsLabel.toLowerCase()}`,
      }]
    : []),
  {
    Icon: Zap,
    title: "Great bottles under 50k",
    sub: "Wines, spirits and more for less",
    href: "/shop?maxPrice=50000",
    hint: "Great bottles under 50k",
  },
  {
    Icon: Truck,
    title: "Free delivery",
    sub: FREE_DELIVERY.label.replace(/^Free delivery /, "").replace(/^on /, "On "),
    href: "/shop",
    hint: FREE_DELIVERY.shortLabel,
  },
];

function DealsPanel({ onPick }: { onPick: () => void }) {
  return (
    <div className="p-2">
      <p className="px-2.5 pb-1 pt-2 text-[10px] font-black uppercase tracking-[0.18em] text-kafunda-crimson">
        Deals going on now
      </p>
      {DEALS.map((d) => (
        <Link
          key={d.title}
          href={d.href}
          onClick={onPick}
          className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-red-50"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-kafunda-crimson">
            <d.Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-zinc-900">{d.title}</span>
            <span className="block truncate text-xs text-zinc-500">{d.sub}</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-zinc-300" />
        </Link>
      ))}
    </div>
  );
}

// Rotating search hint: "Search whisky..." → "Search wine..." → a deal → ...
const SEARCH_WORDS = ["whisky", "wine", "gin", "champagne", "beer", "vodka", "cognac", "tequila"];

/** Drink words with a live deal after every second word. */
type HintItem = { kind: "word"; text: string } | { kind: "deal"; text: string };
const HINT_ITEMS: HintItem[] = SEARCH_WORDS.flatMap((w, idx) => {
  const items: HintItem[] = [{ kind: "word", text: w }];
  const deal = DEALS[Math.floor(idx / 2) % DEALS.length];
  if (idx % 2 === 1 && deal) items.push({ kind: "deal", text: deal.hint });
  return items;
});

function AnimatedSearchHint({ className = "" }: { className?: string }) {
  const [i, setI] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) return;
    // Deals stay up a little longer — they take longer to read.
    const ms = HINT_ITEMS[i].kind === "deal" ? 3200 : 2200;
    const t = setTimeout(() => setI((n) => (n + 1) % HINT_ITEMS.length), ms);
    return () => clearTimeout(t);
  }, [i, reduceMotion]);

  const item = HINT_ITEMS[i];

  return (
    <span aria-hidden className={`pointer-events-none absolute inset-y-0 flex items-center overflow-hidden whitespace-nowrap text-zinc-400 ${className}`}>
      <span className="relative inline-flex h-6 min-w-0 items-center overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={item.text}
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "-100%", opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex min-w-0 items-center gap-1"
          >
            {item.kind === "word" ? (
              <>
                Search <span className="font-semibold text-kafunda-green">{item.text}</span>...
              </>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-kafunda-crimson">
                <Gift className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.text}</span>
              </span>
            )}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}

// Main Navbar
const Navbar = () => {
  const { itemsCount, openCart } = useCart();
  const pathname = usePathname();
  const router = useRouter();

  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");

  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  /** The last text we have an answer for; anything else is still being searched. */
  const [answered, setAnswered] = useState({ query: "", failed: false });
  const [activeIdx, setActiveIdx] = useState(-1);
  const [desktopOpen, setDesktopOpen] = useState(false);

  const overlaySearchRef = useRef<HTMLInputElement>(null);
  const desktopFormRef = useRef<HTMLFormElement>(null);

  const query = searchValue.trim();
  const isSuggesting = query.length >= 2 && answered.query !== query;

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Only auto-focus with a mouse/trackpad. On phones, focusing pops the
    // keyboard open by itself — the customer taps the box when ready.
    if (isSearchOpen && window.matchMedia("(pointer: fine)").matches) {
      setTimeout(() => overlaySearchRef.current?.focus(), 60);
    }
  }, [isSearchOpen]);

  useScrollLock(isSearchOpen || isMoreOpen);

  useEffect(() => {
    const t = setTimeout(() => {
      setIsSearchOpen(false);
      setIsMoreOpen(false);
      setDesktopOpen(false);
    }, 0);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    const q = searchValue.trim();
    if (q.length < 2) {
      const t = setTimeout(() => {
        setSuggestions([]);
        setAnswered({ query: "", failed: false });
        setActiveIdx(-1);
      }, 0);
      return () => clearTimeout(t);
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        setSuggestions(Array.isArray(data?.results) ? data.results : []);
        setActiveIdx(-1);
        setAnswered({ query: q, failed: false });
      } catch {
        if (ctrl.signal.aborted) return; // a newer search has taken over
        setSuggestions([]);
        setAnswered({ query: q, failed: true });
      }
    }, 220);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [searchValue]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (desktopFormRef.current && !desktopFormRef.current.contains(e.target as Node)) {
        setDesktopOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const closeAll = () => {
    setIsSearchOpen(false);
    setIsMoreOpen(false);
    setDesktopOpen(false);
  };

  const handleSearch = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const q = searchValue.trim();
    if (!q) return;
    closeAll();
    setSearchValue("");
    router.push(`/shop?search=${encodeURIComponent(q)}`);
  };

  const selectSuggestion = (s: SearchSuggestion) => {
    closeAll();
    setSearchValue("");
    router.push(productPath(s));
  };

  const totalRows = suggestions.length > 0 ? suggestions.length + 1 : 0;
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setDesktopOpen(false);
      setIsSearchOpen(false);
      return;
    }
    if (totalRows === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % totalRows);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + totalRows) % totalRows);
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      if (activeIdx < suggestions.length) selectSuggestion(suggestions[activeIdx]);
      else handleSearch(e);
    }
  };

  return (
    <>
      <AnnouncementBar />

      <header
        className={`sticky top-0 z-50 w-full bg-white transition-all duration-300 ${
          isScrolled ? "border-b border-zinc-200" : "border-b border-zinc-100"
        }`}
      >
        {/* Main row */}
        <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5">
          <div className="flex items-center h-16 md:h-18 gap-3">
            {/* Logo */}
            <Link
              href="/"
              className="shrink-0 flex items-center group"
              aria-label="Kafunda Wine Store and Spirits - Home"
            >
              <div className="relative h-9 sm:h-11 w-32.5 sm:w-42.5 transition-transform duration-300 group-hover:scale-105">
                <Image
                  src="/kafunda-logo-wordmark.png"
                  alt="Kafunda Wine Store and Spirits"
                  fill
                  preload
                  sizes="(max-width: 640px) 130px, 170px"
                  className="object-contain object-left"
                />
              </div>
            </Link>

            {/* Desktop search */}
            <form
              ref={desktopFormRef}
              onSubmit={handleSearch}
              className="hidden md:flex flex-1 max-w-2xl mx-auto relative"
            >
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-zinc-400" />
              </div>
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onFocus={() => setDesktopOpen(true)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search wines, whisky, gin, champagne..."
                role="combobox"
                aria-expanded={desktopOpen && query.length >= 2}
                aria-controls="navbar-search-suggestions"
                aria-label="Search products"
                className="w-full h-11 pl-11 pr-28 text-sm bg-white border border-zinc-200 rounded-full placeholder:text-transparent text-zinc-900 focus:outline-none focus:border-kafunda-green focus:ring-2 focus:ring-kafunda-green/15 transition-colors duration-200"
              />
              {!searchValue && <AnimatedSearchHint className="left-11 right-28 text-sm" />}
              {searchValue && (
                <button
                  type="button"
                  onClick={() => setSearchValue("")}
                  aria-label="Clear search"
                  className="absolute inset-y-0 right-24 flex items-center px-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="absolute inset-y-1 right-1 flex items-center gap-1.5 rounded-full bg-kafunda-green px-3.5 text-[11px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-kafunda-green-deep"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>

              {desktopOpen && query.length < 2 && (
                <div className="absolute top-13 left-0 right-0 z-50 bg-white border border-zinc-200 rounded-2xl overflow-hidden">
                  <DealsPanel onPick={closeAll} />
                </div>
              )}
              {desktopOpen && query.length >= 2 && (
                <div
                  id="navbar-search-suggestions"
                  className="absolute top-13 left-0 right-0 z-50 bg-white border border-zinc-200 rounded-2xl overflow-hidden"
                >
                  <SearchSuggestionsList
                    suggestions={suggestions}
                    loading={isSuggesting} failed={answered.failed}
                    query={query}
                    activeIdx={activeIdx}
                    onSelect={selectSuggestion}
                    onSeeAll={() => handleSearch({ preventDefault() {} })}
                  />
                </div>
              )}
            </form>

            {/* Right actions */}
            <div className="flex items-center gap-1 ml-auto md:ml-0">
              <button
                onClick={() => {
                  setIsSearchOpen(true);
                  setIsMoreOpen(false);
                }}
                className="md:hidden p-3 rounded-full text-zinc-700 hover:bg-kafunda-green-tint hover:text-kafunda-green transition-colors"
                aria-label="Open search"
              >
                <Search className="h-5 w-5" />
              </button>

              <button
                className="hidden md:flex p-2 rounded-full text-zinc-700 hover:bg-kafunda-green-tint hover:text-kafunda-green transition-colors"
                aria-label="My Account"
              >
                <User className="h-5 w-5" />
              </button>

              <Link
                href="/cart"
                onClick={(e) => { e.preventDefault(); openCart(); }}
                className="relative p-2 rounded-full text-zinc-700 hover:bg-kafunda-green-tint hover:text-kafunda-green transition-colors"
                aria-label={`Cart with ${itemsCount} items`}
              >
                <ShoppingCart className="h-5 w-5" />
                <AnimatePresence>
                  {itemsCount > 0 && (
                    <motion.span
                      key="badge"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      className="absolute top-1.5 right-1.5 translate-x-1/2 -translate-y-1/2 min-w-4.5 h-4.5 px-1 flex items-center justify-center text-[9px] font-black text-white bg-primary-red rounded-full ring-2 ring-white leading-none"
                    >
                      {itemsCount > 99 ? "99+" : itemsCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </Link>

              <a
                href="https://wa.me/256785498279"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:flex items-center gap-2 h-11 bg-kafunda-green hover:bg-kafunda-green-deep active:scale-95 text-white px-4.5 rounded-full text-[11px] font-bold uppercase tracking-widest transition-all ml-1"
              >
                <MessageCircle className="h-4 w-4" />
                Order on WhatsApp
              </a>
            </div>
          </div>
        </div>

        {/*  Category sub-nav strip (redesigned) 
            Deeper green, clearer active/hover states, an underline accent on
            hover, and a right-aligned flash-sale countdown. No emojis. */}
        <div className="relative bg-kafunda-green border-t border-white/10">
          
          <div className="max-w-7xl mx-auto px-3.5 sm:px-4 lg:px-5.5">
            <div className="flex items-center h-11 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
              <Link
                href="/shop"
                className={`flex items-center gap-1.5 px-3.5 h-full text-[11px] font-bold uppercase tracking-widest shrink-0 transition-colors border-b-2 ${
                  pathname === "/shop"
                    ? "border-white bg-white/10 text-white"
                    : "border-transparent text-white/90 hover:text-white hover:bg-white/10 hover:border-amber-300"
                }`}
              >
                <Flame className="h-3 w-3" />
                All Products
              </Link>

              {CATEGORIES.map((cat) => (
                <Link
                  key={cat.label}
                  href={cat.href}
                  className="flex items-center gap-1.5 px-3.5 h-full text-[11px] font-bold uppercase tracking-widest shrink-0 transition-colors border-b-2 border-transparent text-white/90 hover:text-white hover:bg-white/10 hover:border-amber-300"
                >
                  {cat.label}
                </Link>
              ))}

              <Link
                href="/shop?filter=offers"
                className="flex items-center gap-1.5 px-3.5 h-full text-[11px] font-bold uppercase tracking-widest shrink-0 transition-colors border-b-2 border-transparent text-amber-300 hover:text-amber-200 hover:bg-white/10 hover:border-amber-300"
              >
                <Sparkles className="h-3 w-3" />
                Today&apos;s Offers
              </Link>

              <InlineCountdown />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white border-t border-kafunda-cream-soft safe-area-inset-bottom">
        <div className="flex items-stretch h-16">
          {[
            { href: "/", label: "Home", Icon: Home, exact: true },
            { href: "/shop", label: "Shop", Icon: Store, exact: true },
          ].map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                  active ? "text-primary-red" : "text-kafunda-burgundy/50 hover:text-kafunda-burgundy"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`} />
                {label}
              </Link>
            );
          })}

          <button
            onClick={() => {
              setIsSearchOpen(true);
              setIsMoreOpen(false);
            }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors ${
              isSearchOpen ? "text-primary-red" : "text-kafunda-burgundy/50 hover:text-kafunda-burgundy"
            }`}
          >
            <Search className={`h-5 w-5 ${isSearchOpen ? "stroke-[2.5]" : ""}`} />
            Search
          </button>

          <Link
            href="/cart"
            onClick={(e) => { e.preventDefault(); openCart(); }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wide relative transition-colors ${
              pathname === "/cart" ? "text-primary-red" : "text-kafunda-burgundy/50 hover:text-kafunda-burgundy"
            }`}
          >
            <div className="relative">
              <ShoppingCart className={`h-5 w-5 ${pathname === "/cart" ? "stroke-[2.5]" : ""}`} />
              {itemsCount > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-4 h-4 px-0.5 flex items-center justify-center text-[9px] font-black text-white bg-primary-red rounded-full leading-none">
                  {itemsCount > 99 ? "99+" : itemsCount}
                </span>
              )}
            </div>
            Cart
          </Link>

          <button
            onClick={() => {
              setIsMoreOpen(!isMoreOpen);
              setIsSearchOpen(false);
            }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors ${
              isMoreOpen ? "text-primary-red" : "text-kafunda-burgundy/50 hover:text-kafunda-burgundy"
            }`}
          >
            <Menu className={`h-5 w-5 ${isMoreOpen ? "stroke-[2.5]" : ""}`} />
            More
          </button>
        </div>
      </nav>

      {/* Search overlay */}
      <AnimatePresence>
        {isSearchOpen && (
          <>
            <motion.div
              key="search-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-60 bg-kafunda-burgundy/55 backdrop-blur-sm"
              onClick={() => setIsSearchOpen(false)}
            />
            <motion.div
              key="search-panel"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
              className="fixed top-0 left-0 right-0 z-61 bg-white border-b border-kafunda-cream-soft"
            >
              <form
                onSubmit={handleSearch}
                className="max-w-3xl mx-auto px-3.5 py-3.5 flex items-center gap-3"
              >
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400" />
                  <input
                    ref={overlaySearchRef}
                    type="text"
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Search wines, whisky, gin, champagne..."
                    aria-label="Search products"
                    className="w-full h-12 pl-12 pr-4 text-base bg-white border border-zinc-200 rounded-full placeholder:text-transparent text-zinc-900 focus:outline-none focus:border-kafunda-green focus:ring-2 focus:ring-kafunda-green/15 transition-colors"
                  />
                  {!searchValue && <AnimatedSearchHint className="left-12 right-4 text-base" />}
                </div>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  className="shrink-0 p-2 rounded-full text-zinc-700 hover:bg-kafunda-green-tint hover:text-kafunda-green transition-colors"
                  aria-label="Close search"
                >
                  <X className="h-5 w-5" />
                </button>
              </form>

              {query.length >= 2 ? (
                <div className="max-w-3xl mx-auto px-3.5 pb-3.5">
                  <div className="bg-white border border-kafunda-cream-soft rounded-2xl overflow-hidden">
                    <SearchSuggestionsList
                      suggestions={suggestions}
                      loading={isSuggesting} failed={answered.failed}
                      query={query}
                      activeIdx={activeIdx}
                      onSelect={selectSuggestion}
                      onSeeAll={() => handleSearch({ preventDefault() {} })}
                    />
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto px-3.5 pb-3.5 space-y-3">
                <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
                  <DealsPanel onPick={closeAll} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => (
                    <Link
                      key={cat.label}
                      href={cat.href}
                      onClick={closeAll}
                      className="flex items-center px-2.5 py-1.5 bg-kafunda-cream/50 hover:bg-kafunda-cream rounded-full text-xs font-semibold text-kafunda-burgundy hover:text-kafunda-burgundy-hover transition-colors"
                    >
                      {cat.label}
                    </Link>
                  ))}
                </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile More bottom sheet */}
      <AnimatePresence>
        {isMoreOpen && (
          <>
            <motion.div
              key="more-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 md:hidden bg-kafunda-burgundy/40"
              onClick={() => setIsMoreOpen(false)}
            />
            <motion.div
              key="more-sheet"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="fixed bottom-16 left-0 right-0 z-51 md:hidden bg-white rounded-t-[2.5rem] max-h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-center pt-3.5 pb-2">
                <div className="w-12 h-1.5 bg-kafunda-cream rounded-full" />
              </div>

              <div className="px-4 pt-3.5 pb-8 space-y-8">
                <div className="flex items-center justify-between">
                  <div className="relative h-10 w-35">
                    <Image
                      src="/kafunda-logo-wordmark.png"
                      alt="Kafunda Wine Store and Spirits"
                      fill
                      sizes="140px"
                      className="object-contain object-left"
                    />
                  </div>
                  <button
                    onClick={() => setIsMoreOpen(false)}
                    className="w-9 h-9 bg-kafunda-cream rounded-full flex items-center justify-center hover:bg-kafunda-cream-soft transition-colors"
                  >
                    <X className="w-4 h-4 text-kafunda-burgundy" />
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-kafunda-burgundy/50">
                      Product Catalog
                    </p>
                    <Link
                      href="/shop"
                      onClick={closeAll}
                      className="text-[10px] font-bold text-primary-red uppercase tracking-widest"
                    >
                      View All
                    </Link>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {CATEGORIES.map((cat) => (
                      <Link
                        key={cat.label}
                        href={cat.href}
                        onClick={closeAll}
                        className="flex items-center justify-center text-center py-4.5 px-2 rounded-2xl bg-kafunda-cream/40 border border-kafunda-cream-soft active:scale-95 transition-all"
                      >
                        <span className="text-[10px] font-black uppercase tracking-tight text-kafunda-burgundy leading-tight">
                          {cat.label}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <Link
                    href="/shop?filter=offers"
                    onClick={closeAll}
                    className="flex items-center justify-between w-full p-4.5 rounded-2xl bg-amber-50 text-amber-900 border border-amber-100"
                  >
                    <div className="flex items-center gap-3 font-black text-xs uppercase tracking-widest">
                      <div className="w-8 h-8 bg-kafunda-mustard rounded-lg flex items-center justify-center text-white">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      Today&apos;s Highlights
                    </div>
                    <ArrowRight className="h-4 w-4 text-kafunda-mustard" />
                  </Link>

                  <a
                    href="https://wa.me/256785498279"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeAll}
                    className="flex items-center justify-between w-full p-4.5 rounded-2xl bg-emerald-50 text-emerald-900 border border-emerald-100"
                  >
                    <div className="flex items-center gap-3 font-black text-xs uppercase tracking-widest">
                      <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center text-white">
                        <MessageCircle className="h-4 w-4" />
                      </div>
                      Chat with a Sommelier
                    </div>
                    <ArrowRight className="h-4 w-4 text-emerald-400" />
                  </a>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-kafunda-cream-soft pt-5.5">
                  {[
                    { label: "About Us",       href: "/about"    },
                    { label: "Delivery Info",  href: "/delivery" },
                    { label: "Contact Us",     href: "/contact"  },
                    { label: "Privacy Policy", href: "/privacy"  },
                    { label: "Terms",          href: "/terms"    },
                  ].map(({ label, href }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={closeAll}
                      className="text-kafunda-burgundy/60 hover:text-kafunda-burgundy text-xs font-bold uppercase tracking-widest flex items-center gap-2"
                    >
                      <div className="w-1 h-1 bg-kafunda-burgundy/30 rounded-full" />
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default Navbar;