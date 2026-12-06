/**
 * /api/benchmark — BENCHMARK & ALPHA/BETA (25 Agu 2026, #3 audit whale)
 * GET ?bench=gold|sp500|btc&period=30d|90d|1y|all
 * Akses: SEMUA role login (admin/sekretaris/guest/investor) — fitur wajib
 * tampil di Summary untuk semua.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";
import { fetchBenchmarkSeries, computeBenchmarkMetrics, getBenchmarkSymbols } from "@/lib/benchmark";
import { getAllBrokersInternal } from "@/lib/accountMapping";

export const runtime = "nodejs";
// PENTING (25 Agu 2026): GET tanpa request/headers dianggap STATIC oleh
// Next.js → dirender saat build & di-cache selamanya. Wajib dynamic.
export const dynamic = "force-dynamic";

// ── Generator DEMO lokal (deterministik per akun) — FIX (25 Agu 2026):
//    di-embed di route supaya TIDAK bergantung pada import investorStore
//    yang bermasalah di bundling; logika sama dengan getDemoPerformance.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s % 100000) / 100000;
  };
}
function localDemoSeries(accountId, days) {
  const seedBase = ("bench|" + accountId).split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = seededRandom(seedBase + 11);
  const baseBalance = 50000 + Math.floor(rnd() * 40000);
  const monthlyGain = 0.015 + rnd() * 0.03;
  const dailyVol = 0.006 + rnd() * 0.006;
  const eq = [];
  let bal = baseBalance;
  for (let i = 0; i < days; i++) {
    const shock = rnd() < 0.18 ? -(0.004 + rnd() * 0.012) : monthlyGain / 22 + (rnd() - 0.5) * dailyVol;
    bal = bal * (1 + shock);
    eq.push({ date: new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10), equity: Math.round(bal) });
  }
  return eq;
}

const PERIODS = {
  "30d": 30,
  "90d": 90,
  "1y": 365,
  all: 2000,
};

/** Ambil kurva ekuitas CC: snapshot live kalau ada, fallback demo. */
function buildCcSeries(days) {
  const until = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - (days + 5) * 86400000).toISOString().slice(0, 10);
  const snaps = getSnapshotsInRange(from, until);
  if (snaps.length >= 2) {
    // snapshot live — field ada di "overall" (FIX 25 Agu 2026).
    const parsed = snaps.map((s) => ({
      date: s.date,
      equity: Number(s.overall?.totalEquity ?? s.overall?.totalBalance ?? s.totalEquity ?? s.totalBalance ?? 0),
    }));
    // Hanya pakai snapshot kalau ada equity nyata (>0); kalau isEmpty
    // (EA off / data kosong) → jatuh ke fallback demo supaya fitur tetap
    // hidup untuk demo. Filter tanggal dengan equity 0 (belum ada data).
    const valid = parsed.filter((p) => p.equity > 0);
    if (valid.length >= 2) return { points: valid, dbg: { brokers: 0, snapshots: parsed.length } };
  }
  // ── FALLBACK DEMO (EA off / data kosong): aggregate semua broker ──
  let brokers = [];
  try {
    brokers = getAllBrokersInternal() || [];
  } catch {}
  if (!brokers.length) return { points: [], dbg: { brokers: 0, errors: ["getAllBrokersInternal kosong"] } };
  const daysN = Math.min(days || 120, 400);
  const accByDate = new Map();
  const dbg = { brokers: brokers.length, errors: [], firstAcc: null, firstDemo: null };
  for (const b of brokers) {
    const accId = String(b.accountId ?? b.id ?? "");
    if (!accId) continue;
    const series = localDemoSeries(accId, daysN);
    if (!dbg.firstDemo) {
      dbg.firstAcc = accId;
      dbg.firstDemo = { equity: series[series.length - 1]?.equity, len: series.length };
    }
    for (const p of series) {
      const cur = accByDate.get(p.date) || 0;
      accByDate.set(p.date, cur + p.equity);
    }
  }
  const out = Array.from(accByDate.entries())
    .map(([date, equity]) => ({ date, equity }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-daysN);
  return { points: out, dbg };
}

export async function GET(req) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const bench = url.searchParams.get("bench") || "gold";
  const period = url.searchParams.get("period") || "90d";
  const days = PERIODS[period] || 90;

  const ccBuild = buildCcSeries(days);
  const ccSeries = ccBuild.points || ccBuild;
  const benchSeries = await fetchBenchmarkSeries(bench, days);
  const metrics = computeBenchmarkMetrics(ccSeries, benchSeries);

  // Seri pertumbuhan untuk grafik (indeks 100 di tanggal pertama)
  const graph = { dates: [], cc: [], bench: [] };
  if (metrics.ok && ccSeries.length && benchSeries.length) {
    const benchByDate = new Map(benchSeries.map((p) => [p.date, p.close]));
    const startCc = ccSeries[0].equity || 1;
    const firstDate = ccSeries.find((p) => benchByDate.has(p.date))?.date;
    const startBench = firstDate ? benchByDate.get(firstDate) : 1;
    const lastDates = metrics.dates.slice(-90);
    for (const d of lastDates) {
      const cp = ccSeries.find((p) => p.date === d);
      const bp = benchByDate.get(d);
      if (cp && bp && startCc > 0 && startBench > 0) {
        graph.dates.push(d);
        graph.cc.push((cp.equity / startCc) * 100);
        graph.bench.push((bp / startBench) * 100);
      }
    }
    // FIX (25 Agu 2026): fallback index-alignment (data demo vs data nyata
    // tidak overlap tanggal) — bandingkan hari ke-i dari akhir.
    if (graph.dates.length < 2) {
      const n = Math.min(ccSeries.length, benchSeries.length);
      if (n >= 2) {
        const ccTail = ccSeries.slice(-n);
        const benchTail = benchSeries.slice(-n);
        const sCc = ccTail[0].equity || 1;
        const sB = benchTail[0].close || 1;
        for (let i = 0; i < Math.min(n, 90); i++) {
          const idx = n - Math.min(n, 90) + i;
          graph.dates.push(ccTail[idx].date);
          graph.cc.push((ccTail[idx].equity / sCc) * 100);
          graph.bench.push((benchTail[idx].close / sB) * 100);
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    bench,
    benchLabel: getBenchmarkSymbols().find((b) => b.key === bench)?.label || bench,
    period,
    ccSeries,
    metrics,
    graph,
  });
}
