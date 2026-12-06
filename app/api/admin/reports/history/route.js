import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getSnapshotsInRange, getAvailableSymbols, getGrowthSeriesInRange, pickSource, getBreakdownAvailableSince } from '@/lib/dailySnapshot';

async function requireAuth() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  return session;
}

export const dynamic = "force-dynamic";

export async function GET(request) {
  const session = await requireAuth();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const until = searchParams.get('until');
  const symbol = searchParams.get('symbol'); // lama -- disembunyikan di UI baru, tetap didukung
  const zone = searchParams.get('zone');     // BARU (13 Jul 2026) -- filter Laporan
  const broker = searchParams.get('broker'); // BARU (13 Jul 2026) -- filter Laporan (value = slot)
  // FIX (3 Agu 2026, atas permintaan Boss): filter jenis akun
  // standard/cent/propfirm untuk grafik history laporan.
  const group = searchParams.get('group') || 'ALL';

  if (!from || !until) {
    return NextResponse.json({ error: 'parameter from dan until wajib diisi' }, { status: 400 });
  }

  const filters = { symbolFilter: symbol, zoneFilter: zone, brokerFilter: broker, groupFilter: group };

  const snapshots = getSnapshotsInRange(from, until);
  const availableSymbols = getAvailableSymbols(from, until);

  // FIX (12 Jul 2026, atas permintaan Boss): tambah growth harian/
  // bulanan/tahunan sebagai pilihan metrik grafik juga.
  // FIX (13 Jul 2026): growth sekarang ikut ter-filter zona/broker juga.
  const growthSeries = getGrowthSeriesInRange(from, until, filters);
  const growthByDate = Object.fromEntries(growthSeries.map((g) => [g.date, g]));

  const series = snapshots.map((snap) => {
    const source = pickSource(snap, filters);
    const growth = growthByDate[snap.date] || {};
    // FIX (11 Agu 2026, audit Reports — K2): kirim isEmpty eksplisit —
    // snapshot kosong (EA mati saat jam snapshot) harus tampil "NO DATA"
    // di UI, bukan balance $0.
    const isOverallEmpty = snap.overall?.isEmpty === true || (snap.overall?.totalAccounts ?? 0) === 0;
    const sourceIsEmpty = source ? (source.isEmpty === true || (source.totalAccounts ?? 0) === 0) : true;
    return {
      date: snap.date,
      isEmpty: isOverallEmpty || sourceIsEmpty,
      totalBalance: source?.totalBalance ?? null,
      totalTodayPL: source?.totalTodayPL ?? null,
      totalTodayLot: source?.totalTodayLot ?? null,
      avgWinRate: source?.avgWinRate ?? null,
      dailyGrowthPct: growth.dailyGrowthPct ?? null,
      monthlyGrowthPct: growth.monthlyGrowthPct ?? null,
      yearlyGrowthPct: growth.yearlyGrowthPct ?? null,
      accountsOnline: source?.accountsOnline ?? null,
      accountsOffline: source?.accountsOffline ?? null,
      // BARU (13 Jul 2026): tandai baris ini punya breakdown zona/broker
      // asli atau tidak (penting kalau zone/broker filter aktif tapi
      // snapshot ini snapshot LAMA sebelum fitur breakdown ada).
      hasBreakdown: (zone && zone !== 'ALL') || (broker && broker !== 'ALL') ? Boolean(source) : true,
    };
  });

  return NextResponse.json({
    series,
    availableSymbols,
    // BARU (13 Jul 2026): tanggal mulai tersedianya breakdown Zona/Broker,
    // dipakai UI Laporan untuk kasih catatan transparan soal data lama.
    breakdownAvailableSince: getBreakdownAvailableSince(),
  });
}
