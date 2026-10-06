/**
 * BROKER HEALTH SCORE — skor komposit kesehatan broker (poin #5 audit).
 * Komponen (0-100, bobot total 100):
 *   1. Uptime/heartbeat (40): persentase akun broker yang online.
 *   2. Slippage (30): makin kecil slippage relatif, makin tinggi skor.
 *   3. Konsentrasi dana (20): share balance broker vs total — makin besar
 *      share, makin tinggi risiko counterparty (skor turun).
 *   4. Stabilitas koneksi (10): akun dengan lastUpdate stale < 10 menit.
 *
 * Skor komposit = weighted average. Label: >=80 SEHAT, 60-79 WASPADA,
 * <60 KRITIS. Ini heuristik transparan, bukan hitungan ajaib.
 */
import { getFrictionReport } from './frictionStore';

const STALE_MS = 10 * 60 * 1000;

function clamp(n, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * @param {Array} accounts - akun live (field: slot/brokerName, netStatus,
 *                           bal, lastUpdate, symbol)
 * @param {Array} fxRates
 */
export function computeBrokerHealth(accounts, fxRates) {
  // Kelompokkan akun per broker (pakai nama broker kalau ada, fallback slot).
  const groups = {};
  let totalBalanceAll = 0;
  for (const acc of accounts || []) {
    const key = String(acc.brokerName || acc.brk || acc.slot || 'unknown');
    if (!groups[key]) groups[key] = [];
    groups[key].push(acc);
    totalBalanceAll += Number(acc.bal) || 0;
  }

  // Slippage rata-rata per broker dari friction report (kalau tersedia).
  const slipByBroker = {};
  try {
    const fr = getFrictionReport(accounts, fxRates);
    for (const b of fr?.brokerExpense || []) {
      const k = String(b.broker || b.brokerName || b.slot || 'unknown');
      const v = Number(b.avgSlippageUsd ?? b.avgSlippage ?? NaN);
      if (isFinite(v)) slipByBroker[k] = v;
    }
  } catch { /* friction opsional — skor tetap jalan tanpa slippage */ }

  const results = [];
  for (const [broker, accs] of Object.entries(groups)) {
    const online = accs.filter((a) => a.netStatus === 'online').length;
    const uptimePct = accs.length ? (online / accs.length) * 100 : 0;
    const scoreUptime = clamp(uptimePct); // 0-40 → skala penuh lalu dibobot

    const stale = accs.filter((a) => {
      const t = Number(a.lastUpdate) || 0;
      return t > 0 && (Date.now() - t) > STALE_MS;
    }).length;
    const freshPct = accs.length ? ((accs.length - stale) / accs.length) * 100 : 0;

    const slip = slipByBroker[broker];
    // Skor slippage: $0 → 100; tiap $1 slippage potong 20 poin (min 0).
    const scoreSlippage = slip === undefined ? null : clamp(100 - slip * 20);

    const balShare = totalBalanceAll > 0
      ? (accs.reduce((s, a) => s + (Number(a.bal) || 0), 0) / totalBalanceAll) * 100
      : 0;
    // Konsentrasi: share <=10% → 100; naik linear turun sampai 50% share → 0.
    const scoreConcentration = clamp(100 - Math.max(0, balShare - 10) * 2.5);

    const composite = Math.round(
      (scoreUptime * 0.4)
      + ((scoreSlippage ?? 70) * 0.3)
      + (scoreConcentration * 0.2)
      + (freshPct * 0.1)
    );
    const label = composite >= 80 ? 'SEHAT' : composite >= 60 ? 'WASPADA' : 'KRITIS';

    results.push({
      broker,
      accounts: accs.length,
      online,
      balance: Math.round(accs.reduce((s, a) => s + (Number(a.bal) || 0), 0)),
      balanceSharePct: Math.round(balShare * 10) / 10,
      avgSlippageUsd: slip === undefined ? null : Math.round(slip * 100) / 100,
      staleAccounts: stale,
      scores: {
        uptime: Math.round(scoreUptime),
        slippage: scoreSlippage === null ? null : Math.round(scoreSlippage),
        concentration: Math.round(scoreConcentration),
        freshness: Math.round(freshPct),
      },
      compositeScore: composite,
      label,
    });
  }

  return results.sort((a, b) => a.compositeScore - b.compositeScore);
}
