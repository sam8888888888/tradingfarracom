/**
 * lib/fxStore.js
 * MULTI-CURRENCY (FITUR 4, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Kurs harian dari open.er-api.com (gratis, tanpa API key).
 * Cache di data/fx_rates.json — refresh tiap 6 jam (bukan tiap request).
 *
 * convert(usd, "IDR") → konversi USD ke IDR/MYR.
 * Semua angka internal disimpan dalam USD; konversi hanya saat tampil.
 */

import fs from "fs";
import path from "path";

const FX_PATH = process.env.FX_RATES_PATH || path.join(process.cwd(), "data", "fx_rates.json");
const FX_URL = "https://open.er-api.com/v6/latest/USD";
const REFRESH_MS = 6 * 60 * 60 * 1000; // 6 jam

let _cache = null;

function readCache() {
  try {
    if (fs.existsSync(FX_PATH)) {
      return JSON.parse(fs.readFileSync(FX_PATH, "utf-8"));
    }
  } catch (e) {
    console.error("[fxStore] Gagal baca cache:", e.message);
  }
  return null;
}

function writeCache(data) {
  try {
    fs.mkdirSync(path.dirname(FX_PATH), { recursive: true });
    fs.writeFileSync(FX_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[fxStore] Gagal simpan cache:", e.message);
  }
}

async function fetchRates() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(FX_URL, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.rates || !data.rates.IDR) throw new Error("Rate tidak lengkap");
    const entry = {
      USD: 1,
      IDR: data.rates.IDR,
      MYR: data.rates.MYR || 0,
      updatedAt: new Date().toISOString(),
      source: "open.er-api.com",
    };
    writeCache(entry);
    return entry;
  } catch (e) {
    console.error("[fxStore] Gagal fetch kurs:", e.message);
    return null;
  }
}

/** Ambil kurs (cache basi → refresh async, balas cache lama dulu). */
export async function getFxRates() {
  if (!_cache) {
    _cache = readCache();
    if (_cache && Date.now() - new Date(_cache.updatedAt).getTime() > REFRESH_MS) {
      // basi → refresh di background, tetap balas cache lama
      fetchRates().then((fresh) => { if (fresh) _cache = fresh; });
    }
  }
  if (_cache) return _cache;
  // tidak ada cache sama sekali → tunggu fetch
  _cache = await fetchRates();
  return _cache || { USD: 1, IDR: 0, MYR: 0, updatedAt: null, source: "fallback" };
}

/** Konversi USD ke mata uang tujuan. */
export async function convertUsd(usd, to) {
  const rates = await getFxRates();
  const r = rates && (to === "IDR" || to === "MYR") ? rates[to] : 1;
  return Number(usd || 0) * (r || 0);
}
