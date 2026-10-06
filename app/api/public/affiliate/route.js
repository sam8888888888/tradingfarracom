import { getSettingsFresh } from '@/lib/settingsStore';

/**
 * PUBLIC AFFILIATE LINK API — FIX (11 Agu 2026, permintaan Boss)
 * =====================================================================
 * GET /api/public/affiliate — untuk LANDING PAGE (tanpa login).
 * Mengembalikan link affiliate yang dikonfigurasi admin di Settings.
 * HANYA link string marketing (bukan data sensitif) — aman publik.
 * Kalau kosong → landing fallback ke https://thedonlabs.com/produk.
 *
 * PAKAI getSettingsFresh (bukan getSettings) — landing harus lihat
 * update paling baru dari admin, tanpa cache per-route-bundle.
 */
// FIX (11 Agu 2026): tanpa ini Next.js meng-cache GET statis → response
// pertama (kosong) di-cache selamanya → update affiliate dari admin tidak
// pernah terlihat. Pola sama seperti bug route captcha.
export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = getSettingsFresh();
  return Response.json({
    affiliateLink: settings.affiliateLink || "",
  });
}
