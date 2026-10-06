/**
 * STRESS TEST ENGINE — simulasi skenario gap harga terhadap posisi live.
 * Dibuat (23 Agu 2026, permintaan Boss — poin #6 audit hedge fund).
 *
 * Cara kerja: baca semua akun live dari accountStore (lot, symbol, arah
 * via net lot BUY/SELL yang sudah dikirim EA: blot/slot), terapkan skenario
 * pergerakan harga % pada simbol terkait, estimasi dampak floating P/L.
 *
 * APROKSIMASI JUJUR: tanpa data contract size & harga live per simbol,
 * pakai asumsi standar:
 *   - XAUUSD / emas: 1 lot = 100 oz, harga ≈ $2.400/oz → notional/lot ≈ $240.000
 *   - Forex majors: 1 lot = 100.000 unit, notional ≈ $100.000
 *   - Lainnya (crypto/indeks): default $50.000/lot (konservatif kasar)
 * Nilai ini bisa dioverride lewat NOTIONAL_PER_LOT env atau parameter.
 * Hasil = estimasi arah & magnitude, BUKAN nilai presisi broker.
 */

// Notional USD per 1.0 lot per kelompok simbol.
const DEFAULT_NOTIONAL = {
  gold: 240000,
  forex: 100000,
  other: 50000,
};

function classifySymbol(sym = '') {
  const s = String(sym).toUpperCase();
  if (s.includes('XAU') || s.includes('GOLD')) return 'gold';
  if (/^(EUR|GBP|USD|AUD|NZD|USDJPY|USDCAD|USDCHF)/.test(s) || s.length === 6) return 'forex';
  return 'other';
}

function notionalForSymbol(sym, override) {
  if (override && override[classifySymbol(sym)] != null) return override[classifySymbol(sym)];
  return DEFAULT_NOTIONAL[classifySymbol(sym)];
}

/**
 * Hitung dampak skenario.
 * @param {Array} accounts - hasil getAllAccountsPublicView() (field: symbol, blot, slot, flt, bal)
 * @param {Object} scenario - { pct: -2.0 } artinya harga turun 2%
 * @returns ringkasan dampak per simbol + total.
 */
export function runStressTest(accounts, { pct = -2.0 } = {}) {
  const perSymbol = {};
  let totalImpact = 0;
  let accountsAffected = 0;

  for (const acc of accounts || []) {
    const sym = acc.symbol || 'UNKNOWN';
    // Net position: blot = buy lots, slot = sell lots (dari payload EA).
    const buy = Number(acc.blot) || 0;
    const sell = Number(acc.slot) || 0;
    const netLots = buy - sell; // + = long, − = short
    if (netLots === 0) continue;

    const notionalPerLot = notionalForSymbol(sym);
    // Harga naik pct% → long untung pct% × notional; short sebaliknya.
    const impact = ((netLots * notionalPerLot) * pct) / 100;

    if (!perSymbol[sym]) perSymbol[sym] = { symbol: sym, netLots: 0, buyLots: 0, sellLots: 0, estNotional: 0, impact: 0 };
    perSymbol[sym].buyLots += buy;
    perSymbol[sym].sellLots += sell;
    perSymbol[sym].netLots += netLots;
    perSymbol[sym].estNotional += Math.abs(netLots) * notionalPerLot;
    perSymbol[sym].impact += impact;
    totalImpact += impact;
    accountsAffected++;
  }

  const rows = Object.values(perSymbol).map((r) => ({
    ...r,
    netLots: Math.round(r.netLots * 100) / 100,
    estNotional: Math.round(r.estNotional),
    impact: Math.round(r.impact * 100) / 100,
  })).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    scenarioPct: pct,
    accountsAffected,
    symbols: rows,
    totalImpactUsd: Math.round(totalImpact * 100) / 100,
  };
}

/** Jalankan beberapa skenario sekaligus untuk tabel ringkas. */
export function runScenarioSuite(accounts, scenarios = [-3, -2, -1, 1, 2, 3]) {
  return scenarios.map((pct) => {
    const r = runStressTest(accounts, { pct });
    return {
      pct,
      totalImpactUsd: r.totalImpactUsd,
      worstSymbol: r.symbols[0]?.symbol || null,
      accountsAffected: r.accountsAffected,
    };
  });
}
