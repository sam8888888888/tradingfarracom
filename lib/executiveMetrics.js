/**
 * lib/executiveMetrics.js — CEO COCKPIT (24 Agu 2026, permintaan Boss)
 * =====================================================================
 * Satu sumber data untuk halaman /cockpit: KPI besar, equity curve
 * historis (dari daily snapshot 23:55), dan leaderboard EA.
 *
 * Data LIVE (accounts) diprioritaskan; snapshot harian jadi sumber
 * historis & fallback kalau live kosong (masa develop).
 */
import { getSnapshotsInRange, getYearStartBaseline } from './dailySnapshot';

const OFFLINE_MS = 5 * 60 * 1000;

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgoStr(n) {
  const d = new Date(Date.now() - n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isFresh(a) {
  if (!a) return false;
  if (a.netStatus === 'offline') return false;
  if (a.ageMs != null && a.ageMs > OFFLINE_MS) return false;
  return true;
}

function snapEquity(snap) {
  const o = snap?.overall;
  if (!o) return null;
  if (o.isEmpty === true || (o.totalAccounts || 0) === 0) return null;
  return (o.totalBalance || 0) + (o.totalFloating || 0);
}

function calcMaxDrawdown(series) {
  let peak = null;
  let maxDd = 0;
  for (const pt of series) {
    if (pt.equity == null) continue;
    if (peak === null || pt.equity > peak) peak = pt.equity;
    if (peak > 0) {
      const dd = ((peak - pt.equity) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

/**
 * Hitung seluruh data cockpit.
 * accounts: hasil getAllAccountsWithId() (live, dari ingest EA).
 */
export function computeExecutiveMetrics(accounts = []) {
  const now = Date.now();
  const today = todayStr();

  // ── KPI LIVE ──
  const fresh = accounts.filter(isFresh);
  const totalAccounts = accounts.length;
  const onlineCount = fresh.length;
  const offlineCount = accounts.length - fresh.length;
  const activeCount = accounts.filter((a) => a.state === 'active' && isFresh(a)).length;
  const freezeCount = accounts.filter((a) => a.state === 'freeze' && isFresh(a)).length;
  const standbyCount = accounts.filter((a) => a.state === 'standby' && isFresh(a)).length;

  const totalBalance = fresh.reduce((s, a) => s + (a.bal || 0), 0);
  const totalFloating = fresh.reduce((s, a) => s + (a.flt || 0), 0);
  const totalEquity = totalBalance + totalFloating;
  const todayPL = fresh.reduce((s, a) => s + (a.tpl || 0), 0);
  const monthPL = fresh.reduce((s, a) => s + (a.mtpl || 0), 0);
  const monthWD = fresh.reduce((s, a) => s + (a.mwd || 0), 0);
  const monthLot = fresh.reduce((s, a) => s + (a.mlot || 0), 0);
  const avgPF =
    fresh.length > 0 ? fresh.reduce((s, a) => s + (a.mpf || 0), 0) / fresh.length : null;
  const avgWR =
    fresh.length > 0 ? fresh.reduce((s, a) => s + (a.mwr || 0), 0) / fresh.length : null;

  // Akun berisiko — prioritas perhatian
  const riskAccounts = accounts
    .filter((a) => {
      const tierLevel = parseInt(String(a.tier || '').replace('L', ''), 10);
      return (a.mgn !== null && a.mgn !== undefined && a.mgn < 200) || tierLevel >= 6 || a.state === 'freeze';
    })
    .map((a) => ({
      label: a.label,
      slot: a.accSlot ?? a.slot,
      margin: a.mgn,
      tier: a.tier,
      state: a.state,
      balance: a.bal,
      todayPL: a.tpl,
    }))
    .sort((x, y) => (x.margin ?? 9999) - (y.margin ?? 9999));

  // ── EQUITY CURVE (90 hari dari snapshot harian) ──
  const snapshots = getSnapshotsInRange(daysAgoStr(120), today);
  const equityCurve = snapshots
    .map((s) => {
      const eq = snapEquity(s);
      return {
        date: s.date,
        balance: s?.overall?.totalBalance ?? null,
        floating: s?.overall?.totalFloating ?? null,
        equity: eq,
      };
    })
    .filter((p) => p.equity !== null);

  const maxDrawdownPct = calcMaxDrawdown(equityCurve);

  // Growth dari snapshot (bulan berjalan & tahun berjalan)
  const monthPrefix = today.slice(0, 7);
  const monthStartSnap = snapshots.find((s) => s.date.startsWith(monthPrefix) && snapEquity(s) !== null);
  const monthStartEquity = monthStartSnap ? snapEquity(monthStartSnap) : null;
  const lastSnap = snapshots[snapshots.length - 1];
  const lastSnapEquity = lastSnap ? snapEquity(lastSnap) : null;

  const yearBase = getYearStartBaseline();
  const yearStartEquity = yearBase?.baselineBalance || null;

  const monthlyGrowthPct =
    monthStartEquity && totalEquity !== 0
      ? ((totalEquity - monthStartEquity) / monthStartEquity) * 100
      : null;
  const yearlyGrowthPct =
    yearStartEquity && totalEquity !== 0
      ? ((totalEquity - yearStartEquity) / yearStartEquity) * 100
      : null;

  // ── LEADERBOARD (dari akun yang pernah kirim data) ──
  const withData = accounts.filter((a) => a.bal != null);
  const leaderboard = {
    topByMonthPL: withData
      .filter((a) => a.mtpl != null)
      .sort((a, b) => (b.mtpl || 0) - (a.mtpl || 0))
      .slice(0, 8)
      .map((a) => ({ label: a.label, slot: a.accSlot ?? a.slot, value: a.mtpl, lot: a.mlot, wr: a.mwr, dd: a.dd })),
    bottomByMonthGrowth: withData
      .filter((a) => a.mgrw != null)
      .sort((a, b) => (a.mgrw || 0) - (b.mgrw || 0))
      .slice(0, 5)
      .map((a) => ({ label: a.label, slot: a.accSlot ?? a.slot, value: a.mgrw })),
    topDrawdown: withData
      .filter((a) => a.dd != null)
      .sort((a, b) => (b.dd || 0) - (a.dd || 0))
      .slice(0, 5)
      .map((a) => ({ label: a.label, slot: a.accSlot ?? a.slot, value: a.dd })),
    topByWinRate: withData
      .filter((a) => a.mwr != null)
      .sort((a, b) => (b.mwr || 0) - (a.mwr || 0))
      .slice(0, 5)
      .map((a) => ({ label: a.label, slot: a.accSlot ?? a.slot, value: a.mwr })),
  };

  // ── OPEN EXPOSURE (24 Agu 2026, permintaan Boss) ─────────────
  // EA mengirim agregat posisi terbuka per akun: ops (jumlah posisi),
  // blot (total lot BUY), slot (total lot SELL), net (net exposure),
  // flt (floating P/L). Detail per-order (entry/SL/TP) tidak dikirim
  // EA — panel ini menampilkan eksposur nyata yang tersedia.
  const exposureRows = accounts
    .filter((a) => a.bal != null && ((a.ops || 0) > 0 || (a.blot || 0) !== 0 || (a.slot || 0) !== 0 || (a.net || 0) !== 0 || (a.flt || 0) !== 0))
    .map((a) => ({
      label: a.label,
      slot: a.accSlot ?? a.slot,
      symbol: a.symbol,
      region: a.region,
      broker: a.broker,
      ops: a.ops || 0,
      blot: a.blot || 0,
      slot: a.slot || 0,
      net: a.net || 0,
      flt: a.flt || 0,
      bal: a.bal || 0,
      mgn: a.mgn,
      state: a.state,
      netStatus: a.netStatus,
    }))
    .sort((a, b) => Math.abs(b.net || 0) - Math.abs(a.net || 0));

  const exposure = {
    rows: exposureRows,
    summary: {
      accountsWithPositions: exposureRows.length,
      totalNet: exposureRows.reduce((s, r) => s + (r.net || 0), 0),
      totalLotBuy: exposureRows.reduce((s, r) => s + (r.blot || 0), 0),
      totalLotSell: exposureRows.reduce((s, r) => s + (r.slot || 0), 0),
      totalFloating: exposureRows.reduce((s, r) => s + (r.flt || 0), 0),
      totalOpenPositions: exposureRows.reduce((s, r) => s + (r.ops || 0), 0),
    },
  };

  return {
    generatedAt: now,
    kpi: {
      totalAccounts,
      onlineCount,
      offlineCount,
      activeCount,
      freezeCount,
      standbyCount,
      totalBalance,
      totalFloating,
      totalEquity,
      todayPL,
      monthPL,
      monthWD,
      monthLot,
      avgPF,
      avgWR,
      monthlyGrowthPct,
      yearlyGrowthPct,
      maxDrawdownPct,
      lastSnapshotDate: lastSnap?.date || null,
    },
    equityCurve,
    riskAccounts,
    leaderboard,
    exposure,
    dataState: {
      liveHasData: fresh.length > 0,
      snapshotHasData: equityCurve.length > 0,
      lastUpdateTs: accounts.reduce((m, a) => Math.max(m, a.lastUpdate || 0), 0) || null,
    },
  };
}
