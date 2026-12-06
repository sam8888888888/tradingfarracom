import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllAccountsWithId } from '@/lib/accountStore';
import { getAllBrokersForAdmin } from '@/lib/accountMapping';
import { getAllRegions } from '@/lib/regionStore';

/**
 * CONNECTION MONITOR — FIX (3 Agu 2026, atas permintaan Boss)
 * =====================================================================
 * Menampilkan status koneksi SEMUA broker terdaftar vs data live yang
 * masuk via ingest. Tujuan: langsung kelihatan broker mana yang ONLINE
 * (EA kirim data < 5 menit), STALE (pernah kirim tapi lama), atau
 * NEVER (belum pernah kirim sama sekali — EA belum terpasang/aktif).
 *
 * Data akun = yang ada di accountStore (dari ingest EA).
 * Data broker = registry (58 standard + dummy cent/propfirm).
 * Broker tanpa record di accountStore = NEVER CONNECTED.
 */
async function requireAccess() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAccess();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const now = Date.now();
  const liveAccounts = getAllAccountsWithId();

  // Map akun by slot — slot adalah identitas internal yang konsisten
  const liveBySlot = new Map();
  for (const acc of liveAccounts) liveBySlot.set(String(acc.slot), acc);

  // Map region -> zona
  const regionToZone = {};
  for (const r of getAllRegions()) regionToZone[r.value] = r.zoneValue || 'unknown';

  const brokers = getAllBrokersForAdmin();
  const connections = brokers.map((b) => {
    const live = liveBySlot.get(String(b.slot));

    let status = 'never';
    let lastUpdate = null;
    let ageMs = null;
    let balance = null;
    let tpl = null;
    let brokerName = null;

    if (live) {
      lastUpdate = live.lastUpdate ?? null;
      ageMs = live.ageMs ?? null;
      balance = live.bal ?? null;
      tpl = live.tpl ?? null;
      brokerName = live.broker ?? null;
      // ONLINE kalau data < 5 menit (sama OFFLINE_THRESHOLD accountStore)
      status = ageMs !== null && ageMs < 5 * 60 * 1000 ? 'online' : 'stale';
    }

    return {
      slot: b.slot,
      label: b.label,
      accountId: b.accountId,
      region: b.region,
      zoneValue: regionToZone[b.region] || 'unknown',
      serverLocation: b.serverLocation,
      isCent: !!b.isCent,
      isPropFirm: !!b.isPropFirm,
      status,
      lastUpdate,
      ageMs,
      balance,
      tpl,
      brokerName,
    };
  });

  // Ringkasan status
  const summary = {
    total: connections.length,
    online: connections.filter((c) => c.status === 'online').length,
    stale: connections.filter((c) => c.status === 'stale').length,
    never: connections.filter((c) => c.status === 'never').length,
  };

  return NextResponse.json({ connections, summary, serverTime: now });
}
