/**
 * lib/positionLimitStore.js
 * POSITION LIMIT (4 Agu 2026) — batas lot terbuka per akun/broker.
 * Compliance: PROPFIRM punya daily loss limit, tapi belum ada batas
 * lot yang terlihat. Config tersimpan di data/position_limits.json
 * (volume Docker — persist lintas rebuild).
 *
 * Format:
 * {
 *   "limits": {
 *     "109881663": { "maxLot": 5.0 },   // per accountId asli
 *     "slot:12":   { "maxLot": 3.0 }    // atau per slot (prefix "slot:")
 *   },
 *   "defaultMaxLot": null   // null = tanpa batas default
 * }
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.POSITION_LIMIT_CONFIG_PATH ||
  path.join(process.cwd(), "data", "position_limits.json");

const DEFAULTS = {
  limits: {},
  defaultMaxLot: null,
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      _cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) };
      if (!_cache.limits) _cache.limits = {};
      return _cache;
    }
  } catch (e) {
    console.error("[positionLimit] Gagal baca config:", e.message);
  }
  _cache = { ...DEFAULTS, limits: {} };
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[positionLimit] GAGAL simpan:", e.message);
  }
}

export function getPositionLimits() {
  return load();
}

/**
 * Cari limit untuk satu akun. Kunci: accountId asli, atau slot:NN.
 * Return { maxLot: number|null, source: 'account'|'slot'|'default'|null }
 */
export function getLimitForAccount(acc) {
  const cfg = load();
  const accountId = String(acc.accountId ?? acc.acc ?? "");
  const slotKey = (acc.accSlot ?? acc.slot) != null ? `slot:${acc.accSlot ?? acc.slot}` : null;  // FIX: slot= sell lot

  if (cfg.limits[accountId]?.maxLot != null) {
    return { maxLot: cfg.limits[accountId].maxLot, source: "account" };
  }
  if (slotKey && cfg.limits[slotKey]?.maxLot != null) {
    return { maxLot: cfg.limits[slotKey].maxLot, source: "slot" };
  }
  if (cfg.defaultMaxLot != null) {
    return { maxLot: cfg.defaultMaxLot, source: "default" };
  }
  return { maxLot: null, source: null };
}

/** Update limit. key bisa accountId atau "slot:NN". maxLot null = hapus batas. */
export function updatePositionLimit(key, maxLot, updatedBy) {
  const cfg = load();
  if (maxLot == null) {
    delete cfg.limits[key];
  } else {
    const v = Number(maxLot);
    if (!Number.isFinite(v) || v <= 0) return { ok: false, error: "maxLot wajib angka > 0" };
    cfg.limits[key] = { maxLot: v, updatedAt: new Date().toISOString(), updatedBy: updatedBy || "admin" };
  }
  _cache = cfg;
  persist(cfg);
  console.log(`[positionLimit] ${updatedBy} set limit ${key} = ${maxLot}`);
  return { ok: true, config: cfg };
}

/** Set default global (null = tanpa batas). */
export function setDefaultMaxLot(maxLot, updatedBy) {
  const cfg = load();
  cfg.defaultMaxLot = maxLot == null ? null : Number(maxLot);
  cfg.defaultUpdatedAt = new Date().toISOString();
  cfg.defaultUpdatedBy = updatedBy || "admin";
  _cache = cfg;
  persist(cfg);
  return { ok: true, config: cfg };
}
