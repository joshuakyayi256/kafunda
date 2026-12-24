import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Next's default list plus Googlebot: crawlers get title, description and
  // canonical inside <head>. Shoppers still get the streamed (faster) page.
  htmlLimitedBots:
    /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i,
  images: {
    // Optimization back ON (Dec 2026): kafundawines.com now serves a full,
    // verifiable SSL chain. Product photos are resized to the size actually
    // shown and served as WebP — a 236 KB PNG bottle becomes ~15 KB.
    formats: ["image/webp"],
    qualities: [75],
    // Next's defaults minus the extremes nothing here uses (32/48 px icons,
    // 2048/3840 px screens). Every image lists each size in its srcset, so
    // with ~190 images on the home page this trims the HTML. The sizes kept
    // are the ones already cached, so no photo has to be fetched again.
    imageSizes: [64, 96, 128, 256, 384],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Product photo URLs don't change content, so cache resized copies 30 days.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "plus.unsplash.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "kafundawines.com" },
      { protocol: "https", hostname: "www.kafundawines.com" },
    ],
  },
  // Static artwork in /public: let browsers and the CDN keep it for a day and
  // refresh in the background (file names are reused, so not "immutable").
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return ["/promo/:path*", "/badges/:path*", "/logos/:path*", "/payments/:path*"].map((source) => ({
      source,
      headers: cache,
    }));
  },
  // The marketing dashboard lives in WordPress (Kafunda Marketing snippet).
  async redirects() {
    return [
      { source: "/marketing", destination: "https://kafundawines.com/marketing", permanent: false },
    ];
  },
};

export default nextConfig;