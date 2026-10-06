/**
 * lib/swapStore.js
 * SWAP BLEEDING TRACKER (ITEM 1, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Mencatat biaya "bunga inap" (swap/rollover) HARIAN — posisi yang
 * dibiarkan overnight terus menggerus ekuitas. Setiap EOD reconciliation
 * berhasil, swap hari itu direkam ke data/swap_tracker.json:
 *
 * { entries: [ { date, totalSwapUsd, byAccount: [{accountId,label,swapUsd}] } ] }
 *
 * Sumber swap: data RIIL dari EA v6.11 (a.sw) kalau ada; fallback
 * ESTIMASI via frictionStore (swapPerLot × lot). Keterkaitan:
 *   - frictionStore.getFrictionReport → swapCost per akun
 *   - reconciliationStore.runReconciliation → panggil recordDailySwap
 */

import fs from "fs";
import path from "path";
import { getFrictionReport } from "./frictionStore";

const STORE_PATH = process.env.SWAP_STORE_PATH || path.join(process.cwd(), "data", "swap_tracker.json");

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      _cache = JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"));
      if (!Array.isArray(_cache.entries)) _cache.entries = [];
      return _cache;
    }
  } catch (e) {
    console.error("[swapStore] Gagal baca:", e.message);
  }
  _cache = { entries: [] };
  persist();
  return _cache;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[swapStore] GAGAL simpan:", e.message);
  }
}

/**
 * Rekam swap harian dari daftar akun (panggil saat EOD reconcile).
 * Duplikat tanggal → tolak (sama seperti reconcile).
 */
export function recordDailySwap(accounts, date) {
  const target = date || new Date().toISOString().slice(0, 10);
  const cfg = load();
  if (cfg.entries.some((e) => e.date === target)) {
    return { ok: false, message: `Swap ${target} sudah tercatat`, entry: cfg.entries.find((e) => e.date === target) };
  }
  const report = getFrictionReport(accounts || [], null);
  const byAccount = report.rows
    .filter((r) => r.swapCost !== 0)
    .map((r) => ({ accountId: r.accountId, label: r.label, swapUsd: r.swapCost }))
    .sort((a, b) => b.swapUsd - a.swapUsd);
  // total presisi (sum byAccount, bukan report.totals yang Math.round)
  const totalSwapUsd = Number(byAccount.reduce((s, a) => s + a.swapUsd, 0).toFixed(2));
  const entry = { date: target, totalSwapUsd, byAccount, recordedAt: new Date().toISOString() };
  cfg.entries.push(entry);
  cfg.entries.sort((a, b) => a.date.localeCompare(b.date));
  persist();
  console.log(`[swapStore] ${target}: total swap $${totalSwapUsd} (${byAccount.length} akun)`);
  return { ok: true, entry };
}

/** Riwayat N hari + akumulasi (total & rata-rata). */
export function getSwapHistory(days = 30) {
  const entries = load().entries.slice(-days);
  const total = entries.reduce((s, e) => s + e.totalSwapUsd, 0);
  const daysCount = entries.length;
  return {
    entries,
    totalSwapUsd: Number(total.toFixed(2)),
    avgPerDayUsd: daysCount > 0 ? Number((total / daysCount).toFixed(2)) : 0,
    daysCount,
    // proyeksi 30 hari kalau rata-rata berlanjut (konteks "bleeding")
    projected30dUsd: daysCount > 0 ? Number((total / daysCount * 30).toFixed(2)) : 0,
  };
}
