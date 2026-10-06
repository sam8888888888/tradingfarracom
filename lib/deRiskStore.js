/**
 * lib/deRiskStore.js
 * Fitur 5a lanjutan (4 Agu 2026, permintaan Boss):
 * Konfigurasi Auto De-risking yang BISA DI-SET SENDIRI lewat UI
 * (tidak perlu edit env/rebuild). Tersimpan di data/de_risk_config.json
 * (volume Docker — persist lintas rebuild).
 *
 * Fields:
 *   enabled      : boolean  — master switch (default true)
 *   usdThreshold : number   — ambang total floating loss (default 20000)
 *   resetPct     : number   — persen pulih utk reset (default 0.6)
 *   updatedAt    : string   — timestamp perubahan terakhir
 *   updatedBy    : string   — siapa yang set (dari session)
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.DE_RISK_CONFIG_PATH ||
  path.join(process.cwd(), "data", "de_risk_config.json");

const DEFAULTS = {
  enabled:      true,
  usdThreshold: 20000,
  resetPct:     0.6,
  updatedAt:    null,
  updatedBy:    null,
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
    console.error("[deRiskStore] Gagal baca config:", e.message);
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
    console.error("[deRiskStore] GAGAL simpan:", e.message);
  }
}

export function getDeRiskConfig() {
  return load();
}

/** Update parsial + validasi. Return { ok, config?, error? } */
export function updateDeRiskConfig(partial, updatedBy) {
  const current = load();

  const next = { ...current, ...partial, updatedAt: new Date().toISOString(), updatedBy: updatedBy || "admin" };

  if (typeof next.enabled !== "boolean") {
    next.enabled = current.enabled !== false;   // fallback true
  }
  if (typeof next.usdThreshold !== "number" || !Number.isFinite(next.usdThreshold) || next.usdThreshold < 100) {
    return { ok: false, error: "usdThreshold wajib angka minimal 100" };
  }
  if (typeof next.resetPct !== "number" || !Number.isFinite(next.resetPct) || next.resetPct < 0.1 || next.resetPct > 0.95) {
    return { ok: false, error: "resetPct wajib antara 0.1 - 0.95" };
  }

  _cache = next;
  persist(next);
  console.log(`[deRiskStore] Konfigurasi diubah oleh ${next.updatedBy}: enabled=${next.enabled}, threshold=$${next.usdThreshold}, resetPct=${next.resetPct}`);
  return { ok: true, config: next };
}

/** Reset ke default (dipakai kalau ada yang salah set) */
export function resetDeRiskConfig() {
  _cache = { ...DEFAULTS, updatedAt: new Date().toISOString(), updatedBy: "system" };
  persist(_cache);
  return _cache;
}
