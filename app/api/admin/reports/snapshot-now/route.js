import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { computeDailyAggregate, saveDailySnapshot } from '@/lib/dailySnapshot';
import { getAllAccountsPublicView } from '@/lib/accountStore';

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

/**
 * Endpoint TES MANUAL — ambil snapshot SEKARANG JUGA (bukan nunggu
 * jadwal 23:55). Berguna untuk testing tanpa perlu nunggu semalaman.
 * TIDAK dipakai dashboard biasa, cuma untuk keperluan verifikasi awal.
 */
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const accountsList = getAllAccountsPublicView();
    const aggregate = computeDailyAggregate(accountsList);
    saveDailySnapshot(aggregate);
    return NextResponse.json({ success: true, snapshot: aggregate });
  } catch (err) {
    console.error('Error snapshot manual:', err.message);
    return NextResponse.json({ error: 'gagal_snapshot' }, { status: 500 });
  }
}
