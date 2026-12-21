import { MetadataRoute } from 'next';
import { SITE, CATEGORIES } from '@/lib/constants';
import { getAllProducts, getCategories } from '@/lib/api';
import { productPath } from '@/lib/utils';
import { brandPath, categoryPath, stockedBrands } from '@/lib/shop-seo';

// Rebuilt at most once a day — the full catalogue walk is not cheap.
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = SITE.url;
    // No lastModified: we don't track real edit dates, and Google ignores the
    // field across a site once it sees dates that change every day.

    const routes = [
        '',
        '/shop',
        '/about',
        '/delivery',
        '/contact',
        '/privacy',
        '/terms',
    ].map((route) => ({
        url: `${baseUrl}${route}`,
        changeFrequency: 'weekly' as const,
        priority: route === '' ? 1 : route === '/shop' ? 0.9 : 0.5,
    }));

    // Real WooCommerce category names (e.g. "Whiskys"), so every URL here
    // actually lists products. The constant list is only a fallback.
    const liveCategories = (await getCategories().catch(() => [])).map((c) => c.name);
    const categoryNames = liveCategories.length ? liveCategories : [...CATEGORIES];
    const categoryRoutes = categoryNames.map((category) => ({
        url: `${baseUrl}${categoryPath(category)}`,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
    }));

    // Every product page, so search engines find them without crawling the
    // shop. If the catalogue is unreachable, ship the static part rather
    // than failing the whole sitemap.
    let productRoutes: MetadataRoute.Sitemap = [];
    let brandRoutes: MetadataRoute.Sitemap = [];
    try {
        // A product added mid-walk can appear on two Woo pages: keep one.
        const products = [...new Map((await getAllProducts()).map((p) => [p.id, p])).values()];
        brandRoutes = stockedBrands(products).map((brand) => ({
            url: `${baseUrl}${brandPath(brand)}`,
            changeFrequency: 'weekly' as const,
            priority: 0.6,
        }));
        productRoutes = products.map((p) => ({
            url: `${baseUrl}${productPath(p)}`,
            changeFrequency: 'weekly' as const,
            priority: 0.8,
            ...(p.image_url ? { images: [p.image_url] } : {}),
        }));
    } catch (err) {
        console.error('[sitemap] Product list unavailable:', err);
    }

    return [...routes, ...categoryRoutes, ...brandRoutes, ...productRoutes];
}
