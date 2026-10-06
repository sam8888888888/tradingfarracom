/**
 * lib/feeStore.js
 * FEE ACCRUAL (FITUR C, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Management Fee + Performance Fee berbasis HWM, per folder/akun.
 * - Management Fee: % per tahun, dihitung harian (NAV × pct / 365)
 * - Performance Fee: % dari gain di atas HWM (high-water mark)
 * - Unbilled fee: tampilan real-time TANPA mengubah saldo broker
 *
 * Config persist: data/fee_config.json
 * { managementFeePct: 2, performanceFeePct: 20, updatedBy, updatedAt }
 *
 * HWM diambil dari accountStore (field hwm, monotonic).
 * Keterkaitan: folder summary (portfolioStore) → fee per folder.
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH = process.env.FEE_CONFIG_PATH || path.join(process.cwd(), "data", "fee_config.json");

const DEFAULT_CONFIG = {
  managementFeePct: 2,       // 2% per tahun
  performanceFeePct: 20,     // 20% dari gain di atas HWM
  updatedBy: null,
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
    console.error("[feeStore] Gagal baca config:", e.message);
  }
  _cache = { ...DEFAULT_CONFIG };
  persistConfig();
  return _cache;
}

function persistConfig() {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[feeStore] GAGAL simpan config:", e.message);
  }
}

export function getFeeConfig() {
  return loadConfig();
}

export function setFeeConfig({ managementFeePct, performanceFeePct }, by) {
  const cfg = loadConfig();
  if (managementFeePct != null) {
    const v = Number(managementFeePct);
    if (Number.isFinite(v) && v >= 0 && v <= 20) cfg.managementFeePct = v;
  }
  if (performanceFeePct != null) {
    const v = Number(performanceFeePct);
    if (Number.isFinite(v) && v >= 0 && v <= 50) cfg.performanceFeePct = v;
  }
  cfg.updatedBy = by || "admin";
  cfg.updatedAt = new Date().toISOString();
  persistConfig();
  return { ok: true, config: cfg };
}

/**
 * Hitung fee accrual per akun.
 * NAV akun = equity + withdraw kumulatif akun.
 * Management harian = NAV × (mgmt%/100) / 365.
 * Performance = max(0, equity − hwm) × (perf%/100) — hanya kalau equity > HWM.
 */
export function getFeeAccrual(accounts, withdrawEntries, portfolioSummary) {
  const cfg = loadConfig();
  const mgmtDaily = cfg.managementFeePct / 100 / 365;
  const perfPct = cfg.performanceFeePct / 100;

  // withdraw per accountId/slot untuk NAV akun
  const wdByAcc = {};
  // FIX (8 Sep 2026, audit real-money Aaron): NAV akun untuk fee HANYA
  // menghitung kas yang BENAR-BENAR keluar (withdrawn) dan BUKAN deposit —
  // entri pending masih di akun (sudah termasuk equity) dan deposit sudah
  // menaikkan balance → menambah keduanya = basis fee dobel.
  for (const e of withdrawEntries || []) {
    if (e.status !== "withdrawn" || e.kind === "deposit") continue;
    const key = e.accountId || `slot:${e.slot}`;
    wdByAcc[key] = (wdByAcc[key] || 0) + (e.profitUsd || 0);
  }

  const rows = (accounts || []).map((a) => {
    const equity = (a.bal ?? 0) + (a.flt ?? 0);
    const hwm = Number(a.hwm) || 0;
    const accKey = a.accountId || `slot:${a.accSlot ?? a.slot}`;  // FIX: slot= sell lot
    const navAcc = equity + (wdByAcc[accKey] || 0);
    const mgmtDailyUsd = navAcc * mgmtDaily;
    // Performance fee HANYA dihitung kalau HWM tercatat (hindari
    // menyesatkan: hwm 0 = data belum ada, bukan gain dari nol).
    const hwmMissing = hwm <= 0;
    const gainAboveHwm = !hwmMissing && equity > hwm ? equity - hwm : 0;
    const perfUsd = gainAboveHwm * perfPct;
    return {
      accountId: a.accountId || null,
      slot: a.accSlot ?? a.slot ?? null,  // FIX: slot= sell lot
      label: a.label || `Slot ${a.accSlot ?? a.slot}`,  // FIX 5 Agu: slot= sell lot
      equity: Math.round(equity),
      hwm: Math.round(hwm),
      hwmMissing,
      nav: Math.round(navAcc),
      mgmtDailyUsd: Number(mgmtDailyUsd.toFixed(2)),
      perfUsd: Number(perfUsd.toFixed(2)),
      totalDailyUsd: Number((mgmtDailyUsd + perfUsd).toFixed(2)),
    };
  });

  // Agregat global
  const totalMgmt = rows.reduce((s, r) => s + r.mgmtDailyUsd, 0);
  const totalPerf = rows.reduce((s, r) => s + r.perfUsd, 0);

  // Per folder (dari portfolioSummary folders + unassigned)
  const byFolder = (portfolioSummary?.folders || []).map((f) => {
    // estimasi proporsional: folder tidak punya akun list di summary,
    // jadi hitung dari total rows via slot? — gunakan NAV folder × rate
    // (approksimasi jujur: management berdasarkan NAV folder)
    const mgmtDailyUsd = f.navPortfolio * mgmtDaily;
    return {
      folderId: f.id,
      name: f.name,
      nav: f.navPortfolio,
      mgmtDailyUsd: Number(mgmtDailyUsd.toFixed(2)),
    };
  });

  return {
    config: cfg,
    rows: rows.sort((a, b) => b.totalDailyUsd - a.totalDailyUsd),
    totalMgmtDailyUsd: Number(totalMgmt.toFixed(2)),
    totalPerfUsd: Number(totalPerf.toFixed(2)),
    totalDailyUsd: Number((totalMgmt + totalPerf).toFixed(2)),
    byFolder,
  };
}
