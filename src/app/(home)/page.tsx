// Render on-demand (not at build time) and cache the result for 5 minutes.
// `force-dynamic` ensures `next build` NEVER reaches out to WooCommerce, so a
// transient Woo 403/SSL/network blip (or a greylisted build IP) can't fail the
// deploy. The first real request fills the cache; ISR keeps it fast after that.
export const dynamic = "force-dynamic";
export const revalidate = 300;

import Hero from "@/components/shared/Hero";
import BrandMarquee from "@/components/shared/BrandMarquee";
import CategoryShelf from "@/components/shared/CategoryShelf";
import RecentlyViewed from "@/components/shared/RecentlyViewed";
import RecommendedForYou from "@/components/shared/RecommendedForYou";
import DailyPicksHero from "@/components/home/DailyPicksHero";
import QuickCategories from "@/components/home/QuickCategories";
import DealsGrid from "@/components/home/DealsGrid";
import TrustStrip from "@/components/home/TrustStrip";
import WhatsAppBand from "@/components/home/WhatsAppBand";
import { getAllProducts } from "@/lib/api";
import { activeGiftPromo, currentCampaign } from "@/lib/campaign";
import FestiveHero from "@/components/home/FestiveHero";
import FestivePromoBand from "@/components/home/FestivePromoBand";
import HomeFaq from "@/components/seo/HomeFaq";
import type { Metadata } from "next";
import { SITE } from "@/lib/constants";

/** Homepage SEO — seasonal while the festive offer runs, evergreen otherwise. */
export function generateMetadata(): Metadata {
  const promo = activeGiftPromo();
  const title = promo
    ? "Christmas Drinks Delivery in Kampala | Wine, Whisky & Champagne | Kafunda"
    : "Kafunda Wines & Spirits | Premium Liquor Delivery in Kampala";
  const description = promo
    ? `Order Christmas wine, whisky, champagne & spirits online in Kampala, delivered in 1–2 hours. Shop for UGX ${promo.thresholdUgx / 1000}k+ and get a FREE ${promo.giftName}. Pay by Mobile Money, card or cash.`
    : "Kampala's premium online liquor store. Shop 500+ wines, whiskies, gins and spirits with 1–2 hour delivery. Pay by Mobile Money, card or cash on delivery.";
  const image = promo
    ? { url: promo.posters[0].src, width: promo.posters[0].width, height: promo.posters[0].height, alt: promo.posters[0].alt }
    : { url: "/kafunda-logo-full.png", alt: SITE.name };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "website", url: "/", title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}
import { kampalaDay, pickDailyProducts } from "@/lib/dailyPicks";
import { Product } from "@/types";
import { cardProduct, cards } from "@/lib/card";

/** Case-insensitive: does the product's category string contain any keyword? */
function inCategory(p: Product, keywords: string[]): boolean {
  const cat = p.category?.toLowerCase() || "";
  return keywords.some((kw) => cat.includes(kw));
}

/** A fresh order for every visit (the home page renders per request). */
function shuffled<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function discount(p: Product): number {
  return p.original_price_ugx ? 1 - p.price_ugx / p.original_price_ugx : 0;
}

/**
 * Homepage, built for paid traffic (Nov 2026 redesign):
 *  1. Daily picks hero — four real bottles with Add to cart, new every day
 *  2. One-tap category tiles
 *  3. Trust strip — delivery time, pay on delivery, stores, free delivery
 *  4. Deals GRID (biggest discounts first) — visible without swiping
 *  5. Price-led shelf (Under UGX 50k) + best-selling categories
 *  6. WhatsApp ordering band, then the rest of the catalogue
 * The photo hero only shows if the catalogue is too thin for the picks hero.
 */
export default async function Home() {
  // getAllProducts() THROWS when Woo is unreachable. Catch it so a Woo/Cloudflare
  // blip shows the "being restocked" notice below instead of a 500 page.
  const products = await getAllProducts().catch((err) => {
    console.error("[home] Catalogue unavailable — rendering without products:", err);
    return [] as Product[];
  });
  const catalogueEmpty = products.length === 0;
  const campaign = currentCampaign();
  const giftPromo = activeGiftPromo();

  const sellable = products.filter((p) => p.in_stock && p.price_ugx > 0 && p.image_url);

  // Hero: the same four for everyone today; new ones at Kampala midnight.
  const day = kampalaDay();
  const dailyPicks = pickDailyProducts(sellable, 4, day).map(cardProduct);
  const dailyIds = new Set(dailyPicks.map((p) => p.id));

  // The picks grid's pool changes daily, then each visit gets a random 8 of it.
  const rotate = <T,>(arr: T[]) => {
    if (!arr.length) return arr;
    const start = (day * 7) % arr.length;
    return [...arr.slice(start), ...arr.slice(0, start)];
  };

  // Picks grid: 8 random in-stock bottles from UGX 20k (skips water/mixers),
  // drawn from today's 60 and shuffled here so the grid shows without waiting for JS.
  const gridPool = shuffled(rotate(sellable.filter((p) => p.price_ugx >= 20_000 && !dailyIds.has(p.id))).slice(0, 60)).slice(0, 8).map(cardProduct);

  // Each shelf shows 12 bottles, so only 12 (trimmed) go to the browser.
  const SHELF = 12;
  const under50k = sellable
    .filter((p) => p.price_ugx <= 50_000)
    .sort((a, b) => discount(b) - discount(a) || b.price_ugx - a.price_ugx)
    .slice(0, SHELF)
    .map(cardProduct);

  const beers       = cards(products.filter((p) => inCategory(p, ["beer", "cider"])), SHELF);
  const champagnes  = cards(products.filter((p) => inCategory(p, ["champagne", "sparkling", "prosecco"])), SHELF);
  const wines       = cards(products.filter((p) => inCategory(p, ["wine"]) && !inCategory(p, ["sparkling", "champagne"])), SHELF);
  const whiskies    = cards(products.filter((p) => inCategory(p, ["whisk", "bourbon", "scotch"])), SHELF);
  const ginsVodkas  = cards(products.filter((p) => inCategory(p, ["gin", "vodka"])), SHELF);
  const darkSpirits = cards(products.filter((p) => inCategory(p, ["cognac", "brandy", "rum", "tequila"])), SHELF);
  const creams      = cards(products.filter((p) => inCategory(p, ["cream", "liqueur", "bitter"])), SHELF);

  // Products per brand, so the marquee only shows brands we actually stock.
  const brandCounts = catalogueEmpty
    ? undefined
    : products.reduce<Record<string, number>>((acc, p) => {
        acc[p.brand] = (acc[p.brand] ?? 0) + 1;
        return acc;
      }, {});

  return (
    <main className="min-h-screen bg-kafunda-bone">
      {giftPromo ? (
        <FestiveHero picks={dailyPicks.length === 4 ? dailyPicks : []} promo={giftPromo} saleEnds={campaign?.endsLabel} />
      ) : dailyPicks.length === 4 ? (
        <DailyPicksHero picks={dailyPicks} saleName={campaign?.name} saleEnds={campaign?.endsLabel} />
      ) : (
        <Hero />
      )}

      <QuickCategories festive={!!giftPromo} />

      {/* Empty-catalogue notice (only when Woo is briefly unreachable) */}
      {catalogueEmpty && (
        <div className="max-w-3xl mx-auto px-3.5 py-7 text-center">
          <div className="rounded-2xl border border-kafunda-cream-soft bg-white/60 px-4 py-5.5">
            <p className="text-sm font-black uppercase tracking-widest text-kafunda-burgundy mb-1">
              Our shelves are being restocked
            </p>
            <p className="text-xs text-kafunda-burgundy/60 leading-relaxed max-w-md mx-auto">
              We&apos;re loading the latest products and prices. Please check back
              in a moment, or reach us on WhatsApp and we&apos;ll take your order
              right away.
            </p>
            <a
              href="https://wa.me/256785498279"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 mt-4 bg-emerald-500 hover:bg-emerald-600 text-white px-4.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-widest transition-colors"
            >
              Order on WhatsApp
            </a>
          </div>
        </div>
      )}

      <div className="pt-2.5 md:pt-3.5">
        <TrustStrip />
      </div>

      <DealsGrid
        pool={gridPool}
        count={8}
        eyebrow={campaign ? campaign.name : "Top picks"}
        title={
          campaign ? (
            <>{campaign.name} <span className="text-primary-red">Picks</span></>
          ) : (
            <>Today&apos;s <span className="text-primary-red">Picks</span></>
          )
        }
        note="A fresh selection every visit, delivered in 1–2 hours."
        href="/shop"
      />

      <CategoryShelf
        title="Great Bottles Under 50k"
        accentWord="Under 50k"
        eyebrow="Easy on the wallet"
        products={under50k}
        viewAllHref="/shop?maxPrice=50000"
        textured
      />

      <CategoryShelf title="Whiskies & Bourbons" accentWord="Whiskies" products={whiskies} viewAllHref="/shop?category=Whiskys" />
      <CategoryShelf title="Beers & Ciders" accentWord="Beers" products={beers} viewAllHref="/shop?category=Beers" />

      {giftPromo && <FestivePromoBand promo={giftPromo} />}

      <WhatsAppBand campaign={campaign?.name} />

      <CategoryShelf title="Fine Wines" accentWord="Wines" products={wines} viewAllHref="/shop?category=Wines" />
      <CategoryShelf title="Champagnes & Sparkling" accentWord="Champagnes" products={champagnes} viewAllHref="/shop?category=Champagnes" />
      <CategoryShelf title="Gins & Vodkas" accentWord="Gins" products={ginsVodkas} viewAllHref="/shop?category=Gins" />
      <CategoryShelf
        title="Cognacs, Rums & Tequilas"
        accentWord="Cognacs"
        products={darkSpirits}
        viewAllHref="/shop?category=Cognacs"
        textured
      />
      <CategoryShelf title="Creams & Liqueurs" accentWord="Creams" products={creams} viewAllHref="/shop?category=Creams" />

      <RecommendedForYou />
      <BrandMarquee counts={brandCounts} />
      <RecentlyViewed />
      <HomeFaq />
    </main>
  );
}
