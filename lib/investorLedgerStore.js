/**
 * lib/investorLedgerStore.js
 * AKUNTANSI DANA INVESTOR (25 Agu 2026) — pembukuan TERPISAH dari Vault
 * (uang perusahaan). Data: data/investor_ledger.json
 *
 * Struktur: { [investorId]: { deposits: [...], withdrawals: [...] } }
 * deposit:   { id, date, amount, note }
 * withdraw:  { id, date, amount, note, status: "pending"|"done", doneAt }
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const LEDGER_PATH = process.env.INVESTOR_LEDGER_PATH || path.join(DATA_DIR, "investor_ledger.json");

function read() {
  try {
    return JSON.parse(fs.readFileSync(LEDGER_PATH, "utf-8"));
  } catch {
    return {};
  }
}
function write(data) {
  fs.mkdirSync(path.dirname(LEDGER_PATH), { recursive: true });
  safeWriteFile(LEDGER_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export function getLedger(investorId) {
  const data = read();
  return (
    data[investorId] || {
      deposits: [],
      withdrawals: [],
    }
  );
}

export function addDeposit(investorId, { amount, note = "" }) {
  const data = read();
  if (!data[investorId]) data[investorId] = { deposits: [], withdrawals: [] };
  data[investorId].deposits.push({
    id: "dep_" + Date.now().toString(36),
    date: new Date().toISOString(),
    amount: Number(amount),
    note: note || "",
  });
  write(data);
  return { ok: true };
}

export function addWithdrawal(investorId, { amount, note = "" }) {
  const data = read();
  if (!data[investorId]) data[investorId] = { deposits: [], withdrawals: [] };
  data[investorId].withdrawals.push({
    id: "wd_" + Date.now().toString(36),
    date: new Date().toISOString(),
    amount: Number(amount),
    note: note || "",
    status: "pending",
  });
  write(data);
  return { ok: true };
}

export function markWithdrawalDone(investorId, wdId) {
  const data = read();
  const wd = (data[investorId]?.withdrawals || []).find((x) => x.id === wdId);
  if (!wd) return { ok: false, error: "Penarikan tidak ditemukan" };
  wd.status = "done";
  wd.doneAt = new Date().toISOString();
  write(data);
  return { ok: true };
}

export function revertWithdrawal(investorId, wdId) {
  const data = read();
  const wd = (data[investorId]?.withdrawals || []).find((x) => x.id === wdId);
  if (!wd) return { ok: false, error: "Penarikan tidak ditemukan" };
  wd.status = "pending";
  delete wd.doneAt;
  write(data);
  return { ok: true };
}

/**
 * NAV per investor = (total equity akun yang di-assign) + total deposit − total withdrawal.
 * accountEquities: { accountId: equity } — dari data live/demo.
 */
export function computeNav(investor, accountEquities) {
  const ledger = getLedger(investor.id);
  // FIX (8 Sep 2026, audit real-money Aaron): NAV harus dihitung dari
  // alokasi EFEKTIF. `assignAccount` memindahkan akun ke `allocations`
  // dan MENGOSONGKAN `investor.accounts` — baca accounts lama membuat
  // totalEquity = 0 → NAV = −modal. Fallback ke accounts (legacy).
  const allocAccountIds = (Array.isArray(investor.allocations) && investor.allocations.length > 0)
    ? investor.allocations.map((a) => String(a.accountId))
    : (Array.isArray(investor.accounts) ? investor.accounts.map(String) : []);
  const totalEquity = allocAccountIds.reduce((sum, acc) => sum + (accountEquities[acc] || 0), 0);
  const totalDeposit = (ledger.deposits || []).reduce((s, x) => s + x.amount, 0);
  const totalWithdrawal = (ledger.withdrawals || []).reduce((s, x) => s + x.amount, 0);
  const pendingWithdrawal = (ledger.withdrawals || []).filter((x) => x.status === "pending").reduce((s, x) => s + x.amount, 0);
  return {
    totalEquity,
    totalDeposit,
    totalWithdrawal,
    pendingWithdrawal,
    nav: Math.round(totalEquity + totalDeposit - totalWithdrawal),
    pnl: Math.round(totalEquity - totalDeposit), // profit = equity − modal masuk
  };
}
