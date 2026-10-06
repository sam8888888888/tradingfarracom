/**
 * lib/reconciliationStore.js
 * EOD RECONCILIATION (FITUR B, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Pencocokan otomatis antar data broker/MT5 vs database Command Center:
 *
 *   balanceHariIni = balanceKemarin + P&L hari ini + deposit − withdraw
 *   discrepancy    = balanceHariIni − expected
 *
 * Data sumber:
 *   - balanceKemarin: dari daily_snapshots.jsonl (snapshot terakhir)
 *   - balanceHariIni: dari latest_state (accounts)
 *   - P&L hari ini  : sum tpl dari accounts
 *   - deposit/withdraw: dari withdrawStore ledger kas (hari ini)
 *
 * Kalau |discrepancy| > threshold ($1 default) → status DISCREPANCY →
 * alert Telegram. Hasil reconcile juga jadi dasar "Immutable Daily Lock"
 * (FITUR E): tanggal yang sudah di-reconcile terkunci read-only.
 *
 * Data persist: data/reconcile_log.json
 * { entries: [ { date, balanceStart, balanceEnd, pnl, deposit, withdraw,
 *                expected, discrepancy, status, checkedAt, note } ] }
 */

import fs from "fs";
import path from "path";
// ITEM 1 (5 Agu 2026): saat EOD reconcile sukses, rekam swap harian
// (biaya inap posisi overnight) ke swap tracker.
import { recordDailySwap } from "./swapStore";
// A4 (5 Agu 2026): rekam biaya per broker (historis bulanan).
import { recordDailyBrokerExpense } from "./brokerExpenseStore";

const STORE_PATH = process.env.RECONCILE_STORE_PATH || path.join(process.cwd(), "data", "reconcile_log.json");
const DISCREPANCY_THRESHOLD_USD = 1.0;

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
    console.error("[reconcile] Gagal baca:", e.message);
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
    console.error("[reconcile] GAGAL simpan:", e.message);
  }
}

export function getReconcileLog() {
  return load().entries;
}

export function isDayLocked(dateStr) {
  return load().entries.some((e) => e.date === dateStr && e.status === "OK");
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Jalankan reconcile untuk hari kemarin (EOD) ATAU tanggal eksplisit.
 * Mengembalikan { ok, entry, alert } — alert utk Telegram kalau discrepancy.
 */
export function runReconciliation({ accounts, snapshots, ledger, date }) {
  const target = date || todayStr();
  const cfg = load();
  if (cfg.entries.some((e) => e.date === target)) {
    return { ok: false, message: `Tanggal ${target} sudah di-reconcile`, entry: cfg.entries.find((e) => e.date === target) };
  }

  // balance kemarin: snapshot terakhir sebelum target
  const prevSnap = (snapshots || [])
    .filter((s) => s.date < target && s.overall && s.overall.totalAccounts > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const balanceStart = prevSnap ? (prevSnap.overall.totalBalance || 0) : 0;

  // balance hari ini dari accounts (semua, termasuk offline = state terakhir)
  const balanceEnd = (accounts || []).reduce((s, a) => s + (a.bal ?? 0), 0);
  const pnl = (accounts || []).reduce((s, a) => s + (a.tpl ?? 0), 0);

  // deposit & withdraw pada tanggal target
  let deposit = 0, withdraw = 0;
  for (const e of ledger || []) {
    if ((e.tanggal || "").slice(0, 10) !== target) continue;
    if (e.kind === "deposit") deposit += e.jumlahUsd;
    else if (e.kind === "withdraw") withdraw += e.jumlahUsd;
  }

  const expected = balanceStart + pnl + deposit - withdraw;
  const discrepancy = balanceEnd - expected;
  const status = Math.abs(discrepancy) <= DISCREPANCY_THRESHOLD_USD ? "OK" : "DISCREPANCY";

  const entry = {
    date: target,
    balanceStart: Math.round(balanceStart),
    balanceEnd: Math.round(balanceEnd),
    pnl: Math.round(pnl),
    deposit: Math.round(deposit),
    withdraw: Math.round(withdraw),
    expected: Math.round(expected),
    discrepancy: Math.round(discrepancy * 100) / 100,
    status,
    checkedAt: new Date().toISOString(),
    note: status === "OK" ? "Balance cocok dengan database" : "SELISIH — perlu audit manual (koreksi saldo/dividend adjustment?)",
  };
  cfg.entries.push(entry);
  cfg.entries.sort((a, b) => a.date.localeCompare(b.date));
  persist();

  // ITEM 1 (5 Agu 2026): rekam swap harian saat EOD reconcile berjalan
  try {
    recordDailySwap(accounts || [], target);
  } catch (e) {
    console.error('[reconcile] Gagal rekam swap:', e.message);
  }
  // A4 (5 Agu 2026): rekam biaya per broker utk historis bulanan
  try {
    recordDailyBrokerExpense(accounts || [], target);
  } catch (e) {
    console.error('[reconcile] Gagal rekam broker expense:', e.message);
  }

  const alert = status === "DISCREPANCY" ? {
    type: "reconcile_discrepancy",
    date: target,
    discrepancy: entry.discrepancy,
    balanceEnd: entry.balanceEnd,
    expected: entry.expected,
  } : null;

  console.log(`[reconcile] ${target}: start=${balanceStart} end=${balanceEnd} pnl=${pnl} dep=${deposit} wd=${withdraw} expected=${expected} selisih=${discrepancy} → ${status}`);
  return { ok: true, entry, alert };
}
