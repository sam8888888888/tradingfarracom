// sitemap.xml generator — Next.js App Router (file .js, tanpa type import)
// FIX (24 Agu 2026, Item 1 audit white-label): base URL dari
// NEXT_PUBLIC_BASE_URL (fallback ke domain Boss) — bukan hard-code.
// SEO FIX (22 Sep 2026): hanya halaman PUBLIK yang masuk sitemap.
// "/login" dikeluarkan — statusnya disallow di robots.txt (kontradiktif)
// dan tidak punya nilai indeks. Semua route lain butuh autentikasi.
import { getSiteBaseUrl } from "@/lib/siteBaseUrl";

export default function sitemap() {
  const base = getSiteBaseUrl();
  return [
    {
      url: base,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1.0,
    },
  ];
}
