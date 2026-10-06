import "./globals.css";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { getSiteBaseUrl } from "@/lib/siteBaseUrl";

const SITE_URL = getSiteBaseUrl();
const SITE_DESC =
  "Command Center — kendalikan puluhan EA dan akun trading dari satu layar, tanpa buka MetaTrader atau VPS. Monitoring real-time, risk engine, kill switch, pembukuan profit, dan audit trading. Produk eksklusif TheDonLabs.";

// ── FONT PREMIUM (self-host via next/font — ringan, tanpa request eksternal) ──
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Command Center — Dashboard Trading Institusional | TheDonLabs",
    template: "%s | Command Center",
  },
  description: SITE_DESC,
  alternates: { canonical: "/" },
  keywords: [
    "command center trading",
    "dashboard EA",
    "monitoring akun trading",
    "risk management trading",
    "kill switch trading",
    "white label trading platform",
    "TheDonLabs",
    "Tante Hedon",
    "audit trading",
  ],
  applicationName: "Command Center",
  authors: [{ name: "TheDonLabs" }],
  creator: "TheDonLabs",
  publisher: "TheDonLabs",
  openGraph: {
    title: "Command Center — Dashboard Trading Institusional",
    description:
      "Kendalikan puluhan EA dan akun trading dari satu layar HP. Monitoring real-time, risk engine, kill switch, pembukuan profit, dan audit trading. Sekali bayar, tanpa langganan.",
    type: "website",
    locale: "id_ID",
    siteName: "Command Center",
    url: "/",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "Command Center — TheDonLabs",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Command Center — Dashboard Trading Institusional",
    description:
      "Kendalikan puluhan EA dan akun trading dari satu layar, tanpa buka MetaTrader.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
    shortcut: "/favicon.ico",
  },
};

export const viewport = {
  themeColor: "#05080F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  // JSON-LD (SEO 22 Sep 2026): Organization + WebSite + SoftwareApplication.
  // Harga SENGAJA tidak dicantumkan — tidak boleh dikarang, isi kalau Boss tentukan.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "TheDonLabs",
        url: SITE_URL,
        logo: `${SITE_URL}/icon.png`,
      },
      {
        "@type": "WebSite",
        name: "Command Center",
        url: SITE_URL,
        inLanguage: "id-ID",
        description: SITE_DESC,
      },
      {
        "@type": "SoftwareApplication",
        name: "Command Center",
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        url: SITE_URL,
        description: SITE_DESC,
      },
    ],
  };

  return (
    <html
      lang="id"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#05080F] text-slate-200 antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
