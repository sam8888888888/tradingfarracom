import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllBrokersForAdmin } from '@/lib/accountMapping';
import { getAllRegions } from '@/lib/regionStore';
import { getAllZones } from '@/lib/zoneStore';

/**
 * BARU (13 Jul 2026, atas permintaan Boss — fitur Laporan filter
 * Zona->Broker): endpoint KHUSUS untuk Laporan, sengaja dibuat TERPISAH
 * dari /api/admin/brokers (yang mungkin admin-only) supaya Sekretaris
 * (yang juga berhak akses Laporan) tidak ke-block. Data broker di sini
 * SUDAH aman (accountId asli tidak ikut, sama seperti getAllBrokersForAdmin
 * yang dipakai AdminClient.jsx).
 *
 * Response juga sudah menyertakan `zoneValue` per broker (hasil join
 * region->zona di server), supaya frontend Laporan tidak perlu logic
 * join sendiri -- tinggal filter brokers by zoneValue.
 */
async function requireLaporanAccess() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireLaporanAccess();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const regions = getAllRegions();
  const regionToZone = {};
  for (const r of regions) regionToZone[r.value] = r.zoneValue || 'unknown';

  const brokers = getAllBrokersForAdmin().map((b) => ({
    slot: b.slot,
    label: b.label,
    region: b.region,
    zoneValue: regionToZone[b.region] || 'unknown',
    serverLocation: b.serverLocation,
  }));

  const zones = getAllZones();

  return NextResponse.json({ brokers, zones });
}
