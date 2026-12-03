import Link from "next/link";

/**
 * One-tap category tiles right under the hero. Ad visitors usually arrive
 * knowing roughly what they want ("whisky", "beer for tonight") — this gets
 * them there without hunting through the menu.
 *
 * `festive` (Christmas): candy-stripe red/yellow/green borders and an
 * "Offers" tile up front. See .festive-tile in globals.css.
 */
const TILES = [
  { label: "Whisky", icon: "🥃", href: "/shop?category=Whiskys" },
  { label: "Wine", icon: "🍷", href: "/shop?category=Wines" },
  { label: "Beer", icon: "🍺", href: "/shop?category=Beers" },
  { label: "Gin", icon: "🌿", href: "/shop?category=Gins" },
  { label: "Vodka", icon: "❄️", href: "/shop?category=Vodkas" },
  { label: "Champagne", icon: "🍾", href: "/shop?category=Champagnes" },
  { label: "Cognac", icon: "🥂", href: "/shop?category=Cognacs" },
  { label: "Under 50k", icon: "💸", href: "/shop?maxPrice=50000" },
];

const OFFERS_TILE = { label: "Offers", icon: "🎄", href: "/shop?filter=offers" };

export default function QuickCategories({ festive = false }: { festive?: boolean }) {
  const tiles = festive ? [OFFERS_TILE, ...TILES] : TILES;

  return (
    <nav aria-label="Shop by category" className="mx-auto max-w-7xl px-3 pt-4 sm:px-6 md:pt-6 lg:px-8">
      <ul
        className={`flex overflow-x-auto pb-1 scrollbar-hide ${
          festive ? "gap-2.5 pt-1 sm:grid sm:grid-cols-9 sm:gap-3" : "gap-2 sm:grid sm:grid-cols-8 sm:gap-3"
        }`}
        style={{ scrollbarWidth: "none" }}
      >
        {tiles.map((t) => {
          const isOffers = t === OFFERS_TILE;

          if (festive) {
            return (
              <li key={t.label} className="shrink-0">
                <Link
                  href={t.href}
                  className="festive-tile block w-21 rounded-[22px] p-0.75 transition-transform hover:-translate-y-0.5 hover:shadow-md sm:w-auto"
                >
                  <span
                    className={`flex h-full flex-col items-center gap-1.5 rounded-[19px] px-2 py-3 text-center ${
                      isOffers ? "bg-red-50" : "bg-white"
                    }`}
                  >
                    <span className="text-3xl leading-none" aria-hidden>{t.icon}</span>
                    <span
                      className={`text-xs font-black tracking-tight ${
                        isOffers ? "text-kafunda-crimson" : "text-kafunda-ink"
                      }`}
                    >
                      {t.label}
                    </span>
                  </span>
                </Link>
              </li>
            );
          }

          return (
            <li key={t.label} className="shrink-0">
              <Link
                href={t.href}
                className="flex w-20 flex-col items-center gap-1 rounded-2xl border border-kafunda-bone-soft bg-white px-2 py-3 text-center transition-all hover:-translate-y-0.5 hover:border-kafunda-green/40 hover:shadow-md sm:w-auto"
              >
                <span className="text-2xl leading-none" aria-hidden>{t.icon}</span>
                <span className="text-[11px] font-black uppercase tracking-wide text-kafunda-ink">{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
