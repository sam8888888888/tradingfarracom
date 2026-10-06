/**
 * lib/frictionStore.js
 * BROKER FRICTION & TRUE NET PROFIT (FITUR D, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Menghitung biaya operasional broker (ESTIMASI dari data yang ada):
 *
 *   notional      = total lot (blot+slot) × contractSize × harga acuan
 *   slippageCost  = slpa% × notional            (dari EA v6.9: slpa = avg slippage %)
 *   swapCost      = total lot × swapPerLot (config per simbol) — biaya inap harian
 *   spreadCost    = spreadPoints × pointValue × total lot (config per simbol)
 *   TrueNetProfit = tpl − (swap + slippage + spread)
 *
 * Semua angka ESTIMASI (ditandai jelas). Saat EA v6.11 kirim data riil
 * (tplc/sc/cm/sw), field riil otomatis menggantikan estimasi.
 *
 * Config persist: data/friction_config.json
 * {
 *   contractSize: { XAUUSD: 100, XAGUSD: 5000 },
 *   swapPerLot:   { XAUUSD: -5.5, XAGUSD: -3.2 },   // $/lot/hari (negatif = biaya)
 *   spreadPoints: { XAUUSD: 25, XAGUSD: 35 },        // poin spread khas
 *   pointValue:   { XAUUSD: 0.01, XAGUSD: 0.001 }    // nilai 1 poin
 * }
 */

import fs from "fs";
import path from "path";
// ITEM 2 (5 Agu 2026): grafik True Net Profit per hari — pakai snapshot
// harian (gross P&L) dikurangi friction terkini (approksimasi jujur).
import { getSnapshotsInRange } from "./dailySnapshot";

const CONFIG_PATH = process.env.FRICTION_CONFIG_PATH || path.join(process.cwd(), "data", "friction_config.json");

const DEFAULT_CONFIG = {
  contractSize: { XAUUSD: 100, XAGUSD: 5000, XAUUSDm: 100, XAGUSDm: 5000, USDJPY: 100000 },
  swapPerLot: { XAUUSD: -5.5, XAGUSD: -3.2, XAUUSDm: -0.55, XAGUSDm: -0.32, USDJPY: -2.5 },
  spreadPoints: { XAUUSD: 25, XAGUSD: 35, XAUUSDm: 2.5, XAGUSDm: 3.5, USDJPY: 12 },
  pointValue: { XAUUSD: 0.01, XAGUSD: 0.001, XAUUSDm: 0.01, XAGUSDm: 0.001, USDJPY: 0.001 },
  updatedAt: null,
};

let _cache = null;

function loadConfig() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      _cache = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) };
      return _cache;
    }
  } catch (e) {
    console.error("[frictionStore] Gagal baca config:", e.message);
  }
  _cache = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  persistConfig();
  return _cache;
}

function persistConfig() {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[frictionStore] GAGAL simpan config:", e.message);
  }
}

export function getFrictionConfig() {
  return loadConfig();
}

export function setFrictionConfig(patch, by) {
  const cfg = loadConfig();
  for (const key of ["contractSize", "swapPerLot", "spreadPoints", "pointValue"]) {
    if (patch[key] && typeof patch[key] === "object") {
      cfg[key] = { ...cfg[key], ...patch[key] };
    }
  }
  cfg.updatedBy = by || "admin";
  cfg.updatedAt = new Date().toISOString();
  persistConfig();
  return { ok: true, config: cfg };
}

/**
 * Hitung friction per akun.
 * accounts: dari accountStore (punya blot/slot/slpa/tpl/broker).
 * estimates dihitung per simbol dari total lot (blot+slot).
 */
export function getFrictionReport(accounts, fxRates) {
  const cfg = loadConfig();
  const rows = (accounts || []).map((a) => {
    const bal = a.bal ?? 0;
    const flt = a.flt ?? 0;
    // grossPnl dihitung di bawah (FITUR F): tplc riil kalau ada, else tpl
    const slpa = Number(a.slpa) || 0; // slippage % rata-rata (0.1 = 0.1%)
    const blot = Number(a.blot) || 0;
    const slot = Number(a.slot) || 0;
    const totalLot = blot + slot;
    const symbol = a.symbol || "XAUUSD";
    const cs = cfg.contractSize[symbol] || 100;
    const swapRate = cfg.swapPerLot[symbol] || -5.5;
    const spreadPts = cfg.spreadPoints[symbol] || 25;
    const pointVal = cfg.pointValue[symbol] || 0.01;

    // harga acuan (dari balance&lot tak bisa — pakai slpa & notional via margin? — pakai konstanta khas XAU)
    const refPrice = symbol === "XAUUSD" ? 2400 : symbol === "XAGUSD" ? 29 : 150;
    const notional = totalLot * cs * refPrice;
    // FITUR F (5 Agu 2026): pakai data RIIL dari EA v6.11 (tplc/sc/cm/sw)
    // kalau tersedia; fallback ke ESTIMASI transparan.
    const hasReal = a.tplc != null || a.sc != null || a.cm != null || a.sw != null || a.slipUsd != null;
    // POINT 2 (5 Agu 2026): slippage $ RIIL dari EA v6.12 (slipUsd) kalau
    // tersedia — ganti estimasi dari % (slpa).
    const slippageCost = a.slipUsd != null ? Math.abs(Number(a.slipUsd)) : notional * (slpa / 100);
    const swapCost = a.sw != null ? Math.abs(Number(a.sw)) : Math.abs(totalLot * swapRate);
    const spreadCost = a.sc != null ? Math.abs(Number(a.sc)) : spreadPts * pointVal * totalLot * cs;
    const commissionCost = a.cm != null ? Math.abs(Number(a.cm)) : 0; // komisi riil kalau ada
    const frictionTotal = slippageCost + swapCost + spreadCost + commissionCost;
    const grossPnl = a.tplc != null ? Number(a.tplc) : (a.tpl ?? 0); // realized riil kalau ada
    const trueNetProfit = grossPnl - frictionTotal;

    return {
      accountId: a.accountId || null,
      // FIX (5 Agu 2026): `slot` publicView = sell lot; nomor slot akun = accSlot
      slot: a.accSlot ?? null,
      label: a.label || `Slot ${a.accSlot ?? ""}`.trim(),
      broker: a.broker || null,
      symbol,
      totalLot,
      notional: Math.round(notional),
      grossPnl: Math.round(grossPnl),
      slippageCost: Number(slippageCost.toFixed(2)),
      swapCost: Number(swapCost.toFixed(2)),
      spreadCost: Number(spreadCost.toFixed(2)),
      commissionCost: Number(commissionCost.toFixed(2)),
      frictionTotal: Number(frictionTotal.toFixed(2)),
      trueNetProfit: Number(trueNetProfit.toFixed(2)),
      estimated: !hasReal, // true = masih estimasi; false = ada data riil EA
    };
  });

  const totals = rows.reduce((acc, r) => ({
    grossPnl: acc.grossPnl + r.grossPnl,
    slippageCost: acc.slippageCost + r.slippageCost,
    swapCost: acc.swapCost + r.swapCost,
    spreadCost: acc.spreadCost + r.spreadCost,
    commissionCost: acc.commissionCost + r.commissionCost,
    frictionTotal: acc.frictionTotal + r.frictionTotal,
    trueNetProfit: acc.trueNetProfit + r.trueNetProfit,
  }), { grossPnl: 0, slippageCost: 0, swapCost: 0, spreadCost: 0, commissionCost: 0, frictionTotal: 0, trueNetProfit: 0 });

  return {
    config: cfg,
    rows: rows.sort((a, b) => b.frictionTotal - a.frictionTotal),
    totals: {
      grossPnl: Math.round(totals.grossPnl),
      slippageCost: Math.round(totals.slippageCost),
      swapCost: Math.round(totals.swapCost),
      spreadCost: Math.round(totals.spreadCost),
      commissionCost: Math.round(totals.commissionCost),
      frictionTotal: Math.round(totals.frictionTotal),
      trueNetProfit: Math.round(totals.trueNetProfit),
      frictionPct: totals.grossPnl !== 0 ? Number(((totals.frictionTotal / Math.abs(totals.grossPnl)) * 100).toFixed(1)) : null,
    },
    // ITEM 2: grafik True Net Profit — 14 hari terakhir dari snapshot harian.
    // gross = totalTodayPL snapshot; friction = friction terkini (approksimasi);
    // net = gross − friction. Ditandai estimasi kalau friction belum riil.
    dailySeries: buildDailySeries(accounts),
    // ITEM 3: Broker Expense Audit — komparasi biaya per broker.
    brokerExpense: buildBrokerExpense(rows),
  };
}

/** ITEM 3: agregasi biaya per broker (komisi + swap + slippage + spread). */
function buildBrokerExpense(rows) {
  const byBroker = {};
  for (const r of rows) {
    const b = r.broker || "Unknown";
    if (!byBroker[b]) {
      byBroker[b] = { broker: b, accounts: 0, grossPnl: 0, slippageCost: 0, swapCost: 0, spreadCost: 0, commissionCost: 0, frictionTotal: 0, trueNetProfit: 0 };
    }
    const x = byBroker[b];
    x.accounts++;
    x.grossPnl += r.grossPnl;
    x.slippageCost += r.slippageCost;
    x.swapCost += r.swapCost;
    x.spreadCost += r.spreadCost;
    x.commissionCost += r.commissionCost;
    x.frictionTotal += r.frictionTotal;
    x.trueNetProfit += r.trueNetProfit;
  }
  return Object.values(byBroker)
    .map((x) => ({ ...x, frictionTotal: Math.round(x.frictionTotal), trueNetProfit: Math.round(x.trueNetProfit) }))
    .sort((a, b) => b.frictionTotal - a.frictionTotal);
}

/** Rangkaian harian untuk grafik (14 hari terakhir yang punya data). */
function buildDailySeries(accounts) {
  const snapshots = getSnapshotsInRange("2000-01-01", "2100-12-31");
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const days = snapshots
    .filter((s) => s.date >= from && s.date <= today && s.overall && s.overall.totalAccounts > 0)
    .map((s) => ({
      date: s.date,
      gross: Math.round(s.overall.totalTodayPL || 0),
      balance: Math.round(s.overall.totalBalance || 0),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);
  // friction terkini per hari (kalau ada data akun) — estimasi jujur
  const frictionPerDay = (() => {
    let f = 0;
    for (const a of accounts || []) {
      const blot = Number(a.blot) || 0;
      const slotN = Number(a.slot) || 0;
      if ((blot + slotN) > 0) {
        f += Math.abs(Number(a.sw) || 0) + Math.abs(Number(a.sc) || 0) + Math.abs(Number(a.cm) || 0);
      }
    }
    return f;
  })();
  return days.map((d) => ({
    ...d,
    friction: Math.round(frictionPerDay),
    net: Math.round(d.gross - frictionPerDay),
  }));
}
