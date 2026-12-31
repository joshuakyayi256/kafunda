import Link from "next/link";

/**
 * One-tap category tiles right under the hero. Eight big tiles, all on screen
 * at once: no sideways swiping to find out what else there is.
 */
const TILES = [
  { label: "Whisky", icon: "🥃", href: "/shop?category=Whiskys" },
  { label: "Wine", icon: "🍷", href: "/shop?category=Wines" },
  { label: "Beer", icon: "🍺", href: "/shop?category=Beers" },
  { label: "Gin", icon: "🍸", href: "/shop?category=Gins" },
  { label: "Vodka", icon: "❄️", href: "/shop?category=Vodkas" },
  { label: "Bubbly", icon: "🍾", href: "/shop?category=Champagnes" },
  { label: "Cognac", icon: "🥂", href: "/shop?category=Cognacs" },
  { label: "Under 50k", icon: "💵", href: "/shop?maxPrice=50000" },
];

export default function QuickCategories() {
  return (
    <nav aria-label="Shop by category" className="mx-auto max-w-7xl px-2.5 pt-3.5 sm:px-4 md:pt-4 lg:px-5.5">
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-3">
        {TILES.map((t) => (
          <li key={t.label}>
            <Link
              href={t.href}
              className="flex min-h-21 flex-col items-center justify-center gap-1.5 rounded-2xl border border-kafunda-bone-soft bg-white px-1 py-3 text-center transition-colors hover:border-kafunda-green active:bg-kafunda-green-tint"
            >
              <span className="text-3xl leading-none" aria-hidden>{t.icon}</span>
              <span className="text-[13px] font-bold leading-tight text-kafunda-ink">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
