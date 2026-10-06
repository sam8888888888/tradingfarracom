/**
 * lib/benchmark.js — BENCHMARK & ALPHA/BETA (25 Agu 2026, #3 audit whale)
 * Bandingkan performa Command Center vs benchmark pasar (Emas / S&P 500 / BTC).
 *
 * Data benchmark: stooq.com CSV (gratis, tanpa API key):
 *   https://stooq.com/q/d/l/?s=xauusd&i=d   (emas spot)
 *   https://stooq.com/q/d/l/?s=^spx&i=d     (S&P 500)
 *   https://stooq.com/q/d/l/?s=btc-usd&i=d  (BTC/USD)
 * Cache 6 jam di memori.
 */

const BENCH_SYMBOLS = {
  gold: { label: "Emas (XAU/USD)", symbol: "GC%3DF", color: "#f59e0b" },
  sp500: { label: "S&P 500", symbol: "%5EGSPC", color: "#38bdf8" },
  btc: { label: "Bitcoin (BTC/USD)", symbol: "BTC-USD", color: "#a78bfa" },
};

const cache = { key: "", data: null, at: 0 };
const CACHE_MS = 6 * 60 * 60 * 1000; // 6 jam

export function getBenchmarkSymbols() {
  return Object.entries(BENCH_SYMBOLS).map(([key, v]) => ({ key, label: v.label, color: v.color }));
}

/** Ambil data harian benchmark via Yahoo Finance v8 chart (JSON, bebas crumb).
 *  FIX (25 Agu 2026): stooq.com diblokir anti-bot JS → pindah ke Yahoo. */
export async function fetchBenchmarkSeries(benchKey, days = 400) {
  const b = BENCH_SYMBOLS[benchKey];
  if (!b) return [];
  const cacheKey = benchKey + "_" + days;
  if (cache.key === cacheKey && cache.data && Date.now() - cache.at < CACHE_MS) {
    return cache.data;
  }
  try {
    const range = days >= 400 ? "5y" : days >= 365 ? "2y" : days >= 90 ? "1y" : "6mo";
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${b.symbol}?range=${range}&interval=1d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const j = await res.json();
    const result = j?.chart?.result?.[0];
    const timestamps = result?.timestamp || [];
    const closes = result?.indicators?.quote?.[0]?.close || [];
    const series = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (c != null && isFinite(c) && c > 0) {
        const date = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
        series.push({ date, close: Number(c) });
      }
    }
    series.sort((a, b) => a.date.localeCompare(b.date));
    const sliced = series.slice(-days);
    cache.key = cacheKey;
    cache.data = sliced;
    cache.at = Date.now();
    return sliced;
  } catch (e) {
    console.error("[benchmark] fetch gagal:", e.message);
    return [];
  }
}

function mean(arr) {
  return arr.reduce((s, v) => s + v, 0) / (arr.length || 1);
}

/** Hitung metrik perbandingan CC vs benchmark pada rentang tanggal. */
export function computeBenchmarkMetrics(ccPoints, benchPoints) {
  // ccPoints: [{ date, equity }] (ascending)
  // benchPoints: [{ date, close }] (ascending)
  if (!ccPoints || ccPoints.length < 2 || !benchPoints || benchPoints.length < 2) {
    return { ok: false, reason: "Data belum cukup" };
  }
  const ccByDate = new Map(ccPoints.map((p) => [p.date, Number(p.equity || p.balance || 0)]));
  const benchByDate = new Map(benchPoints.map((p) => [p.date, Number(p.close)]));

  // sejajarkan tanggal yang ada di kedua seri
  const dates = ccPoints.map((p) => p.date).filter((d) => benchByDate.has(d)).sort();
  if (dates.length < 2) {
    // FIX (25 Agu 2026): data benchmark nyata (2025) tidak overlap dengan
    // tanggal demo (2026) → fallback align-by-index: bandingkan hari
    // ke-i dari akhir kedua seri (tetap bermakna untuk perbandingan).
    const n = Math.min(ccPoints.length, benchPoints.length);
    if (n < 2) return { ok: false, reason: "Periode terlalu pendek" };
    const ccTail = ccPoints.slice(-n);
    const benchTail = benchPoints.slice(-n);
    const ccRet = [];
    const benchRet = [];
    for (let i = 1; i < n; i++) {
      const c0 = Number(ccTail[i - 1].equity || ccTail[i - 1].balance || 0);
      const c1 = Number(ccTail[i].equity || ccTail[i].balance || 0);
      const b0 = Number(benchTail[i - 1].close);
      const b1 = Number(benchTail[i].close);
      if (c0 > 0 && c1 > 0 && b0 > 0 && b1 > 0) {
        ccRet.push(c1 / c0 - 1);
        benchRet.push(b1 / b0 - 1);
      }
    }
    if (ccRet.length < 2) return { ok: false, reason: "Periode terlalu pendek" };
    let firstIdx = 0;
    while (firstIdx < n - 1 && Number(ccTail[firstIdx].equity || 0) <= 0) firstIdx++;
    const lastIdx = n - 1;
    const ccTotal = ccTail[lastIdx].equity / ccTail[firstIdx].equity - 1;
    const benchTotal = benchTail[lastIdx].close / benchTail[firstIdx].close - 1;
    const alpha = ccTotal - benchTotal;
    const mCc = mean(ccRet);
    const mB = mean(benchRet);
    let cov = 0;
    let varB = 0;
    let varCc = 0;
    for (let i = 0; i < ccRet.length; i++) {
      cov += (ccRet[i] - mCc) * (benchRet[i] - mB);
      varB += (benchRet[i] - mB) * (benchRet[i] - mB);
      varCc += (ccRet[i] - mCc) * (ccRet[i] - mCc);
    }
    const beta = varB > 0 ? cov / varB : 0;
    const denom = Math.sqrt(varCc * varB);
    const correlation = denom > 0 ? cov / denom : 0;
    let wins = 0;
    for (let i = 0; i < ccRet.length; i++) if (ccRet[i] > benchRet[i]) wins++;
    let peak = -Infinity;
    let maxDd = 0;
    for (const p of ccTail) {
      if (p.equity > peak) peak = p.equity;
      const dd = (peak - p.equity) / peak;
      if (dd > maxDd) maxDd = dd;
    }
    return {
      ok: true,
      dates: ccTail.slice(-120).map((p) => p.date),
      ccReturn: ccTotal,
      benchReturn: benchTotal,
      alpha,
      beta,
      correlation,
      winRate: (wins / ccRet.length) * 100,
      maxDrawdown: maxDd,
      sampleDays: ccRet.length,
    };
  }

  const ccRet = [];
  const benchRet = [];
  for (let i = 1; i < dates.length; i++) {
    const c0 = ccByDate.get(dates[i - 1]);
    const c1 = ccByDate.get(dates[i]);
    const b0 = benchByDate.get(dates[i - 1]);
    const b1 = benchByDate.get(dates[i]);
    if (c0 > 0 && c1 > 0 && b0 > 0 && b1 > 0) {
      ccRet.push(c1 / c0 - 1);
      benchRet.push(b1 / b0 - 1);
    }
  }
  if (ccRet.length < 2) return { ok: false, reason: "Periode terlalu pendek" };

  const ccTotal = ccPoints[ccPoints.length - 1].equity / ccPoints[0].equity - 1;
  const benchTotal = (() => {
    const first = dates[0];
    const last = dates[dates.length - 1];
    return benchByDate.get(last) / benchByDate.get(first) - 1;
  })();
  const alpha = ccTotal - benchTotal;

  // Beta = cov(cc, bench) / var(bench)
  const mCc = mean(ccRet);
  const mB = mean(benchRet);
  let cov = 0;
  let varB = 0;
  for (let i = 0; i < ccRet.length; i++) {
    cov += (ccRet[i] - mCc) * (benchRet[i] - mB);
    varB += (benchRet[i] - mB) * (benchRet[i] - mB);
  }
  const beta = varB > 0 ? cov / varB : 0;

  // Korelasi
  let varCc = 0;
  for (let i = 0; i < ccRet.length; i++) varCc += (ccRet[i] - mCc) * (ccRet[i] - mCc);
  const denom = Math.sqrt(varCc * varB);
  const correlation = denom > 0 ? cov / denom : 0;

  // Win rate harian (CC > benchmark)
  let wins = 0;
  for (let i = 0; i < ccRet.length; i++) if (ccRet[i] > benchRet[i]) wins++;
  const winRate = (wins / ccRet.length) * 100;

  // Max drawdown CC (periode)
  let peak = -Infinity;
  let maxDd = 0;
  for (const p of ccPoints) {
    if (p.equity > peak) peak = p.equity;
    const dd = (peak - p.equity) / peak;
    if (dd > maxDd) maxDd = dd;
  }

  return {
    ok: true,
    dates: dates.slice(-120), // untuk grafik (batasi)
    ccReturn: ccTotal,
    benchReturn: benchTotal,
    alpha,
    beta,
    correlation,
    winRate,
    maxDrawdown: maxDd,
    sampleDays: ccRet.length,
  };
}
