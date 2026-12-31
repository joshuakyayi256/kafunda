import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/context/ToastContext";
import { CartProvider } from "@/context/CartContext";
import BackToTop from "@/components/shared/BackToTop";
import CartBar from "@/components/shared/CartBar";
import RecentPurchase from "@/components/shared/RecentPurchase";
import Navbar from "@/components/layout/Navbar";
import CartDrawer from "@/components/shared/CartDrawer";
import Footer from "@/components/layout/Footer";
import AgeVerification from "@/components/shared/AgeVerification";
import OffersSignup from "@/components/shared/OffersSignup";
import SiteChrome from "@/components/layout/SiteChrome";
import MarketingScripts from "@/components/marketing/MarketingScripts";
import { SITE, CONTACT, SOCIAL, STORES, IOS_APP_ID } from "@/lib/constants";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = SITE.url;
// Was /og-default.jpg, which doesn't exist — shared links showed no image.
const OG_IMAGE = `${SITE_URL}/kafunda-logo-full.png`;

/** schema.org store data — helps "liquor store near me" / Google Maps results. */
const STORE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "LiquorStore",
  name: SITE.name,
  url: SITE_URL,
  logo: `${SITE_URL}/kafunda-icon.png`,
  image: OG_IMAGE,
  description: SITE.description,
  telephone: CONTACT.phoneDial,
  email: CONTACT.email,
  priceRange: "UGX",
  currenciesAccepted: "UGX",
  paymentAccepted: "Cash, Mobile Money, Credit Card",
  areaServed: { "@type": "City", name: "Kampala" },
  address: {
    "@type": "PostalAddress",
    streetAddress: CONTACT.address,
    addressLocality: "Kampala",
    addressCountry: "UG",
  },
  sameAs: Object.values(SOCIAL),
  department: STORES.map((s) => ({
    "@type": "LiquorStore",
    name: s.name,
    telephone: s.phone,
    address: { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Kampala", addressCountry: "UG" },
    geo: { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng },
  })),
};

/**
 * WebSite + Organization — lets Google show the brand name, logo and a
 * sitelinks search box that searches the shop directly.
 */
const SITE_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    alternateName: ["Kafunda Wines", "Kafunda WineStore"],
    url: SITE_URL,
    inLanguage: "en-UG",
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/shop?search={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE.name,
    url: SITE_URL,
    logo: `${SITE_URL}/kafunda-logo-full.png`,
    email: CONTACT.email,
    sameAs: Object.values(SOCIAL),
    contactPoint: {
      "@type": "ContactPoint",
      telephone: CONTACT.phoneDial,
      contactType: "customer service",
      areaServed: "UG",
      availableLanguage: ["English"],
    },
  },
];

export const viewport: Viewport = {
  themeColor: "#228f22",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Kafunda Wines & Spirits | Premium Liquor Delivery in Kampala",
    template: "%s | Kafunda Wines & Spirits",
  },
  description:
    "Kampala's premium online liquor store. Shop 500+ wines, whiskies, gins, and spirits with 1–2 hour delivery to your door.",
  keywords: [
    "wine delivery kampala", "whisky uganda", "spirits delivery", "kafunda wines",
    "wine and spirits delivery kampala", "buy wine online uganda", "liquor store kampala",
    "gin uganda", "champagne kampala", "beer delivery kampala",
    "new year drinks kampala", "drinks delivery kampala",
    "online liquor store uganda", "whisky price in uganda",
  ],
  authors: [{ name: "Kafunda Wines & Spirits" }],
  applicationName: "Kafunda WineStore",
  category: "shopping",
  formatDetection: { telephone: true },
  // No canonical here: a root canonical is inherited by every page that
  // doesn't set its own, which told Google /shop, /about, etc. were copies
  // of the homepage. Each page declares its own canonical instead.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  icons: { icon: "/kafunda-icon.png", apple: "/kafunda-icon.png" },
  // Safari Smart App Banner: "Open" if the Kafunda app is installed, "Get" if not.
  itunes: { appId: IOS_APP_ID },
  openGraph: {
    type: "website",
    siteName: "Kafunda Wines & Spirits",
    url: SITE_URL,
    title: "Kafunda Wines & Spirits | Premium Liquor Delivery in Kampala",
    description:
      "Kampala's premium online liquor store. Shop 500+ wines, whiskies, gins, and spirits with 1–2 hour delivery.",
    images: [{ url: OG_IMAGE, alt: "Kafunda Wines & Spirits" }],
    locale: "en_UG",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kafunda Wines & Spirits | Premium Liquor Delivery in Kampala",
    description:
      "Kampala's premium online liquor store. Shop 500+ wines, whiskies, gins, and spirits with 1–2 hour delivery.",
    images: [OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* kafunda-textured-site puts the barkcloth texture behind the whole
          site; sections float on top of it (see globals.css). */}
      <body
        className="kafunda-textured-site min-h-full flex flex-col font-sans text-kafunda-ink overflow-x-clip"
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STORE_JSON_LD).replace(/</g, "\\u003c") }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD).replace(/</g, "\\u003c") }}
        />
        <ToastProvider>
          <CartProvider>
            <SiteChrome>
              <AgeVerification />
              <Navbar />
              <CartDrawer />
              <OffersSignup />
              <BackToTop />
              <RecentPurchase />
            </SiteChrome>
              <main className="grow pb-11 md:pb-0">
                {children}
              </main>
            <SiteChrome>
              <Footer />
              <CartBar />
            </SiteChrome>
          </CartProvider>
        </ToastProvider>
        <MarketingScripts />
      </body>
    </html>
  );
}