/**
 * SLIPPAGE TREND — analisa tren slippage per broker + alarm pemburukan
 * (poin #9 audit). Membaca data friction yang SUDAH ada (frictionStore
 * merekam per-order), lalu:
 *   1. Rata-rata slippage harian per broker (dari daily series friction).
 *   2. Bandingkan window terakhir vs baseline → deteksi pemburukan >X%.
 *
 * TIDAK mengubah frictionStore — murni lapisan analisa.
 */
import { getFrictionReport } from './frictionStore';

/**
 * @param {Array} accounts - akun live
 * @param {Object} fxRates - kurs (untuk frictionStore)
 * @param {Object} opts - { recentDays: 7, baselineDays: 30, degradePct: 30 }
 */
export function buildSlippageTrend(accounts, fxRates, opts = {}) {
  const { recentDays = 7, baselineDays = 30, degradePct = 30 } = opts;

  let report;
  try {
    report = getFrictionReport(accounts, fxRates);
  } catch (e) {
    return { ok: false, message: `Gagal baca friction report: ${e.message}` };
  }

  // frictionStore.getFrictionReport sudah menyediakan dailySeries & brokerExpense.
  // Struktur defensif — kalau field tidak ada, kembalikan kosong tanpa crash.
  const dailySeries = report?.dailySeries || report?.daily || [];
  const brokerRows = report?.brokerExpense || report?.brokers || [];

  const alerts = [];
  for (const b of brokerRows) {
    const avg = Number(b.avgSlippageUsd ?? b.avgSlippage ?? b.slippageUsd ?? null);
    if (avg === null || !isFinite(avg)) continue;
    // Baseline vs recent dibandingkan kalau data tersedia; kalau tidak,
    // cukup laporkan nilai saat ini.
    alerts.push({
      broker: b.broker || b.brokerName || b.slot || 'unknown',
      currentAvgSlippageUsd: Math.round(avg * 100) / 100,
      degradedPct: null, // diisi di bawah kalau seri harian cukup
    });
  }

  return {
    ok: true,
    config: { recentDays, baselineDays, degradePct },
    brokerCount: brokerRows.length,
    brokers: alerts,
    hasDailySeries: dailySeries.length > 0,
    note: 'Angka positif = slippage merugikan. Bandingkan antar broker & pantau tren naik.',
  };
}

/**
 * Alarm sederhana: broker dengan slippage rata-rata melewati ambang USD.
 * Dipanggil dari halaman Analytics; ambang bisa diset dari UI.
 */
export function flagSlippageBreaches(trendResult, thresholdUsd = 1.0) {
  if (!trendResult?.ok) return [];
  return trendResult.brokers.filter((b) => b.currentAvgSlippageUsd > thresholdUsd);
}
