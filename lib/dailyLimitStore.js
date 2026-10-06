/**
 * lib/dailyLimitStore.js
 * DAILY LOSS LIMIT (24 Agu 2026, permintaan Boss — Arm Risk Engine):
 * Batas rugi harian yang bisa di-set dari UI (tanpa edit env/rebuild).
 * Tersimpan di data/daily_limit_config.json (volume Docker).
 *
 * Fields:
 *   enabled   : boolean — master switch (default true)
 *   usdLimit  : number  — ambang rugi harian per akun (default 5000)
 *   resetPct  : number  — persen pulih utk reset alert (default 0.6)
 *   updatedAt : string  — timestamp perubahan terakhir
 *   updatedBy : string  — siapa yang set (dari session)
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.DAILY_LIMIT_CONFIG_PATH ||
  path.join(process.cwd(), "data", "daily_limit_config.json");

const DEFAULTS = {
  enabled:   true,
  usdLimit:  5000,
  resetPct:  0.6,
  updatedAt: null,
  updatedBy: null,
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      _cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) };
      return _cache;
    }
  } catch (e) {
    console.error("[dailyLimitStore] Gagal baca config:", e.message);
  }
  _cache = { ...DEFAULTS };
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[dailyLimitStore] GAGAL simpan:", e.message);
  }
}

export function getDailyLimitConfig() {
  return load();
}

/** Update parsial + validasi. Return { ok, config?, error? } */
export function updateDailyLimitConfig(partial, updatedBy) {
  const current = load();

  const next = { ...current, ...partial, updatedAt: new Date().toISOString(), updatedBy: updatedBy || "admin" };

  if (typeof next.enabled !== "boolean") {
    next.enabled = current.enabled !== false;
  }
  if (typeof next.usdLimit !== "number" || !Number.isFinite(next.usdLimit) || next.usdLimit < 50) {
    return { ok: false, error: "usdLimit harus angka >= 50" };
  }
  if (typeof next.resetPct !== "number" || next.resetPct <= 0 || next.resetPct > 1) {
    next.resetPct = DEFAULTS.resetPct;
  }

  persist(next);
  return { ok: true, config: next };
}

export function resetDailyLimitConfig() {
  const def = { ...DEFAULTS, updatedAt: new Date().toISOString(), updatedBy: "admin" };
  persist(def);
  return def;
}
