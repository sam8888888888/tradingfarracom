// robots.txt generator — Next.js App Router (file .js, tanpa type import)
// FIX (24 Agu 2026, Item 1 audit white-label): sitemap URL dari
// NEXT_PUBLIC_BASE_URL (fallback ke domain Boss) — bukan hard-code.
// FIX (2 Sep 2026 malam — pembersihan route mati): disallow list
// dirapikan — hanya route yang MASIH ADA. Route lama (/ringkasan,
// /summary, /reports, /calendar, /pengaturan, /kontrol, /laporan,
// /kinerja, /admin, /kontak) sudah dihapus dari aplikasi.
import { getSiteBaseUrl } from "@/lib/siteBaseUrl";

export default function robots() {
  const base = getSiteBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/login",
          "/setup",
          "/home",
          "/performance",
          "/control",
          "/risk",
          "/vault",
          "/reporting",
          "/roadmap",
          "/investor",
          "/monitoring",
          "/connections",
          "/settings",
          "/audit-trading",
          "/analytics",
          "/wealth",
          "/presentasi",
          "/contact",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
