/**
 * ANALYTICS METRICS — Metrik risiko institusional dari snapshot harian.
 * Dibuat (23 Agu 2026, permintaan Boss): Sharpe, Sortino, Profit Factor
 * agregat, Expectancy, Max Drawdown, VaR & Expected Shortfall (historical,
 * confidence 95%).
 *
 * SUMBER DATA: daily_snapshots.jsonl via getSnapshotsInRange() — TIDAK ada
 * perubahan skema data lama. Semua fungsi MURNH (input snapshots array,
 * output angka) supaya gampang ditest.
 *
 * Catatan metode (jujur ke user UI):
 * - Daily returns dihitung dari totalBalance antar hari berturut-turut.
 *   Hari dengan isEmpty=true atau balance<=0 dilewati (bukan dianggap 0%
 *   return) supaya gap EA mati tidak merusak statistik.
 * - VaR/ES historis: kuantil empiris distribusi return harian.
 * - Annualization: sqrt(252) (hari trading standar).
 */

const TRADING_DAYS_PER_YEAR = 252;
const SQRT_252 = Math.sqrt(TRADING_DAYS_PER_YEAR);

function roundN(n, digits = 2) {
  const f = Math.pow(10, digits);
  return Math.round((Number(n) || 0) * f) / f;
}

/**
 * Ekstrak seri return harian (%) dari daftar snapshot terurut naik by date.
 * Return item: { date, balance, dailyPL, returnPct }.
 */
export function buildDailyReturnSeries(snapshots) {
  const valid = (snapshots || [])
    // Snapshot tersimpan sebagai {date, overall:{totalBalance,...}, ...}
    // (lihat lib/dailySnapshot.js persistToDisk). Terima juga bentuk flat
    // buat kompatibilitas white-label kalau user generate snapshot sendiri.
    .map((s) => ({ ...s, totalBalance: Number(s.totalBalance ?? s.overall?.totalBalance) }))
    .filter((s) => s && Number.isFinite(s.totalBalance) && s.totalBalance > 0)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const series = [];
  let prevBalance = null;
  for (const s of valid) {
    const bal = Number(s.totalBalance);
    let retPct = null;
    if (prevBalance !== null && prevBalance > 0) {
      retPct = ((bal - prevBalance) / prevBalance) * 100;
    }
    series.push({
      date: s.date,
      balance: roundN(bal),
      dailyPL: roundN(s.totalTodayPL ?? 0),
      returnPct: retPct === null ? null : roundN(retPct, 4),
    });
    prevBalance = bal;
  }
  return series;
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((acc, v) => acc + (v - m) * (v - m), 0) / (arr.length - 1));
}

/** Kuantil empiris (linear interpolation) dari array terurut naik. */
function quantile(sortedAsc, q) {
  if (!sortedAsc.length) return null;
  const pos = (sortedAsc.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (pos - lo);
}

/**
 * Hitung semua metrik dari snapshots. Confidence default 95%.
 * Semua hasil bisa null kalau data kurang (< minDays hari return).
 */
export function computeRiskMetrics(snapshots, { confidence = 0.95, rfAnnualPct = 4.5, minDays = 5 } = {}) {
  const series = buildDailyReturnSeries(snapshots);
  // Return pertama selalu null (tidak ada basis) → buang untuk statistik.
  const rets = series.map((r) => r.returnPct).filter((v) => v !== null && isFinite(v));

  const out = {
    daysObserved: rets.length,
    enoughData: rets.length >= minDays,
    confidence,
  };

  if (!out.enoughData) {
    return { ...out, message: `Data kurang: butuh >= ${minDays} hari return, ada ${rets.length}.` };
  }

  const meanDaily = mean(rets);
  const sdDaily = stdev(rets);
  const rfDaily = rfAnnualPct / TRADING_DAYS_PER_YEAR;

  // Sharpe (annualized): (mean(r) - rf) / sd(r) * sqrt(252)
  const sharpe = sdDaily > 0 ? ((meanDaily - rfDaily) / sdDaily) * SQRT_252 : null;

  // Sortino: downside deviation hanya dari return < rf
  const downside = rets.filter((r) => r < rfDaily);
  const dd = downside.length > 0
    ? Math.sqrt(downside.reduce((acc, r) => acc + (r - rfDaily) ** 2, 0) / rets.length)
    : 0;
  const sortino = dd > 0 ? ((meanDaily - rfDaily) / dd) * SQRT_252 : null;

  // Max drawdown dari equity curve (balance)
  let peak = -Infinity;
  let maxDD = 0;
  for (const r of series) {
    if (r.balance > peak) peak = r.balance;
    if (peak > 0) {
      const ddPct = ((peak - r.balance) / peak) * 100;
      if (ddPct > maxDD) maxDD = ddPct;
    }
  }

  // VaR / ES historis pada return harian (%)
  const sortedAsc = [...rets].sort((a, b) => a - b);
  const varPct = quantile(sortedAsc, 1 - confidence); // ekor kiri
  const tail = sortedAsc.filter((r) => r <= varPct);
  const esPct = tail.length ? mean(tail) : varPct;

  // Profit factor agregat & expectancy dari P/L harian
  const wins = series.filter((r) => r.dailyPL > 0);
  const losses = series.filter((r) => r.dailyPL < 0);
  const grossProfit = wins.reduce((a, r) => a + r.dailyPL, 0);
  const grossLoss = Math.abs(losses.reduce((a, r) => a + r.dailyPL, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? Infinity : null);

  const winDays = wins.length;
  const loseDays = losses.length;
  const winRate = winDays + loseDays > 0 ? (winDays / (winDays + loseDays)) * 100 : null;
  const avgWin = winDays ? grossProfit / winDays : 0;
  const avgLoss = loseDays ? grossLoss / loseDays : 0;
  // Expectancy per hari ($): (winrate×avgWin) − (lossrate×avgLoss)
  const expectancy = winRate !== null
    ? (winDays / (winDays + loseDays)) * avgWin - (loseDays / (winDays + loseDays)) * avgLoss
    : null;

  return {
    ...out,
    meanDailyReturnPct: roundN(meanDaily, 3),
    stdevDailyPct: roundN(sdDaily, 3),
    sharpe: sharpe === null ? null : roundN(sharpe),
    sortino: sortino === null ? null : roundN(sortino),
    maxDrawdownPct: roundN(maxDD),
    varDailyPct: roundN(varPct, 3),
    esDailyPct: roundN(esPct, 3),
    profitFactor: profitFactor === null ? null : (profitFactor === Infinity ? '∞' : roundN(profitFactor)),
    winRatePct: winRate === null ? null : roundN(winRate),
    expectancyPerDayUsd: expectancy === null ? null : roundN(expectancy),
    bestDayPct: roundN(Math.max(...rets), 3),
    worstDayPct: roundN(Math.min(...rets), 3),
  };
}
