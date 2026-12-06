/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // FIX (11 Agu 2026, audit Aaron — temuan M2): matikan header
  // "x-powered-by: Next.js" — info disclosure versi framework yang
  // memudahkan attacker mencari CVE versi tertentu.
  poweredByHeader: false,
  // FIX (upgrade Next 16, 6 Des 2026): experimental.serverComponentsExternalPackages
  // dipindah ke serverExternalPackages (top-level) — Next 16 menolak kunci lama.
  // instrumentationHook dihapus: instrumentation.js terdeteksi otomatis.
  serverExternalPackages: ['pdfkit'],
  // FIX (5 Agu 2026, security audit — temuan #1): security headers.
  // Sebelumnya TIDAK ADA CSP/X-Frame/HSTS — risiko clickjacking + dampak
  // XSS lebih besar. CSP di-set longgar (default-src 'self' + inline styles
  // + widget TradingView via frame-src https://s.tradingview.com) supaya
  // tidak merusak widget & gaya tailwind inline.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          // FIX (5 Des 2026, perintah Boss): allowlist Cloudflare Web Analytics
          // (beacon.min.js + kirim data ke /cdn-cgi/rum) — script-src + connect-src.
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline' https://s.tradingview.com https://www.tradingview.com https://s3.tradingview.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-src https://s.tradingview.com https://www.tradingview.com https://s3.tradingview.com; connect-src 'self' https://open.er-api.com https://s.tradingview.com https://www.tradingview.com https://s3.tradingview.com https://static.cloudflareinsights.com; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';" },
        ],
      },
    ];
  },
  // FIX (2 Sep 2026 — pembersihan route lama): blok redirects /admin/*
  // DIHAPUS — folder app/admin, /pengaturan, /laporan sudah tidak ada
  // (versi terbaiknya: /settings, /reporting, tab Vault). Redirect lama
  // malah menunjuk ke route mati. API /api/admin/* TETAP dipakai.
};

module.exports = nextConfig;
