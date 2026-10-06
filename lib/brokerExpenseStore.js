/**
 * lib/brokerExpenseStore.js
 * BROKER EXPENSE HISTORIS (A4, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Tabel Broker Expense saat ini hanya snapshot hari ini. Modul ini
 * REKAM biaya per broker setiap EOD reconciliation (pola sama seperti
 * swap tracker) ke data/broker_expense_log.json:
 *
 * { entries: [ { date, byBroker: [{broker, accounts, grossPnl,
 *               slippageCost, swapCost, spreadCost, commissionCost,
 *               frictionTotal, trueNetProfit}] } ] }
 *
 * Lalu agregasi per bulan: sum friction per broker.
 * Keterkaitan: frictionStore.getFrictionReport → buildBrokerExpense.
 */

import fs from "fs";
import path from "path";
import { getFrictionReport } from "./frictionStore";

const STORE_PATH = process.env.BROKER_EXPENSE_STORE_PATH || path.join(process.cwd(), "data", "broker_expense_log.json");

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
    console.error("[brokerExpense] Gagal baca:", e.message);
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
    console.error("[brokerExpense] GAGAL simpan:", e.message);
  }
}

/** Rekam biaya per broker utk satu tanggal (panggil saat EOD reconcile). */
export function recordDailyBrokerExpense(accounts, date) {
  const target = date || new Date().toISOString().slice(0, 10);
  const cfg = load();
  if (cfg.entries.some((e) => e.date === target)) {
    return { ok: false, message: `Broker expense ${target} sudah tercatat` };
  }
  const report = getFrictionReport(accounts || [], null);
  const byBroker = (report.brokerExpense || []).map((b) => ({ ...b }));
  const totalFriction = report.totals?.frictionTotal || 0;
  const entry = { date: target, byBroker, totalFriction, recordedAt: new Date().toISOString() };
  cfg.entries.push(entry);
  cfg.entries.sort((a, b) => a.date.localeCompare(b.date));
  persist();
  console.log(`[brokerExpense] ${target}: ${byBroker.length} broker, total friction $${totalFriction}`);
  return { ok: true, entry };
}

/** Agregasi per bulan: sum friction per broker. month = 'YYYY-MM'. */
export function getMonthlyBrokerExpense(month) {
  const target = month || new Date().toISOString().slice(0, 7);
  const entries = load().entries.filter((e) => e.date.startsWith(target));
  const byBroker = {};
  for (const e of entries) {
    for (const b of e.byBroker || []) {
      if (!byBroker[b.broker]) {
        byBroker[b.broker] = { broker: b.broker, days: 0, accountsMax: 0, grossPnl: 0, slippageCost: 0, swapCost: 0, spreadCost: 0, commissionCost: 0, frictionTotal: 0, trueNetProfit: 0 };
      }
      const x = byBroker[b.broker];
      x.days++;
      x.accountsMax = Math.max(x.accountsMax, b.accounts || 0);
      x.grossPnl += b.grossPnl || 0;
      x.slippageCost += b.slippageCost || 0;
      x.swapCost += b.swapCost || 0;
      x.spreadCost += b.spreadCost || 0;
      x.commissionCost += b.commissionCost || 0;
      x.frictionTotal += b.frictionTotal || 0;
      x.trueNetProfit += b.trueNetProfit || 0;
    }
  }
  const brokers = Object.values(byBroker)
    .map((x) => ({ ...x, frictionTotal: Math.round(x.frictionTotal), trueNetProfit: Math.round(x.trueNetProfit) }))
    .sort((a, b) => b.frictionTotal - a.frictionTotal);
  return {
    month: target,
    daysRecorded: entries.length,
    brokers,
    totalFriction: Math.round(brokers.reduce((s, b) => s + b.frictionTotal, 0)),
  };
}
