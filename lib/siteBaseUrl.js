/**
 * lib/siteBaseUrl.js
 * BASE URL SITUS (24 Agu 2026 — Item 1 audit white-label readiness):
 * domain dashboard diambil dari env NEXT_PUBLIC_BASE_URL, fallback ke
 * https://tradingcenter.site (domain produksi instance Boss).
 * SEO FIX (22 Sep 2026): fallback lama masih tantehedon.coblai.com →
 * robots.txt & sitemap.xml mengumumkan domain yang salah ke crawler.
 *
 * Buyer white-label cukup set NEXT_PUBLIC_BASE_URL=https://domain-mereka.com
 * → sitemap.xml & robots.txt otomatis pakai domain mereka.
 */

const FALLBACK = "https://tradingcenter.site";

export function getSiteBaseUrl() {
  return (process.env.NEXT_PUBLIC_BASE_URL || "").replace(/\/+$/, "") || FALLBACK;
}
