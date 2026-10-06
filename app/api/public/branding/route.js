import { getSettingsFresh } from '@/lib/settingsStore';

/**
 * PUBLIC BRANDING API — FIX (11 Agu 2026, permintaan Boss — white label)
 * =====================================================================
 * GET /api/public/branding — untuk halaman depan (Home, tanpa rahasia).
 * Mengembalikan HANYA directorName (nama direktur pembeli white label)
 * untuk sapaan "Good Afternoon, {directorName}". Bukan data sensitif —
 * aman publik. Kalau kosong → frontend tampil tanpa nama (netral).
 *
 * PAKAI getSettingsFresh (bukan getSettings) — home harus lihat update
 * paling baru dari admin, tanpa cache per-route-bundle. Pola sama
 * dengan /api/public/affiliate (FIX 11 Agu 2026).
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = getSettingsFresh();
  return Response.json({
    directorName: settings.directorName || "",
  });
}
