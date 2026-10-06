/**
 * lib/portfolioStore.js
 * PORTFOLIO GROUPING / SUB-LEDGER (FITUR A, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Mengelompokkan 58 akun ke folder akuntansi:
 *   - Folder A: Dana Sendiri
 *   - Folder B: Investor X
 *   - Folder C: Akun Prop Firm
 *
 * Data persist di data/portfolios.json:
 * {
 *   folders: [ { id, name, description, createdAt } ],
 *   accountFolder: { "<accountId atau slot:NN>": "<folderId>" }
 * }
 *
 * Fungsi NAV per folder: hitung dari accounts + withdraw ledger (via
 * getWithdrawEntries — withdraw punya slot, bisa dipetakan ke folder).
 */

import fs from "fs";
import path from "path";

const STORE_PATH = process.env.PORTFOLIO_STORE_PATH || path.join(process.cwd(), "data", "portfolios.json");

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      _cache = JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"));
      if (!Array.isArray(_cache.folders)) _cache.folders = [];
      if (!_cache.accountFolder) _cache.accountFolder = {};
      return _cache;
    }
  } catch (e) {
    console.error("[portfolioStore] Gagal baca:", e.message);
  }
  _cache = { folders: [], accountFolder: {} };
  persist();
  return _cache;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[portfolioStore] GAGAL simpan:", e.message);
  }
}

function genId() {
  return "pf_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

/** Kunci akun: accountId asli, atau accSlot:N kalau tidak punya accountId. */
export function accountKey(acc) {
  const accountId = String(acc?.accountId ?? acc?.acc ?? "");
  if (accountId && accountId !== "undefined" && accountId !== "null") return accountId;
  // FIX (5 Agu 2026): `slot` di publicView = SELL LOT (bukan nomor slot) —
  // nomor slot akun ada di `accSlot` (lihat accountStore.upsertAccount).
  const n = acc?.accSlot ?? acc?.slot;
  if (n != null && n !== "") return `slot:${n}`;
  return String(acc?.accSlot ?? acc?.slot ?? "");
}

export function getPortfolios() {
  return load();
}

/** Folder utk satu akun (null kalau belum di-assign). */
export function getFolderForAccount(acc) {
  const key = accountKey(acc);
  return load().accountFolder[key] || null;
}

/** Buat folder baru. */
export function addFolder({ name, description }) {
  const nameClean = String(name || "").trim();
  if (!nameClean) return { ok: false, error: "Nama folder wajib diisi" };
  const folder = { id: genId(), name: nameClean, description: description || "", createdAt: new Date().toISOString() };
  load().folders.push(folder);
  persist();
  return { ok: true, folder };
}

/** Rename folder. */
export function renameFolder(id, name) {
  const { folders } = load();
  const f = folders.find((x) => x.id === id);
  if (!f) return { ok: false, error: "Folder tidak ditemukan" };
  f.name = String(name || "").trim() || f.name;
  persist();
  return { ok: true, folder: f };
}

/** Hapus folder (akun di dalamnya otomatis lepas mapping). */
export function deleteFolder(id) {
  const { folders, accountFolder } = load();
  const idx = folders.findIndex((x) => x.id === id);
  if (idx === -1) return { ok: false, error: "Folder tidak ditemukan" };
  folders.splice(idx, 1);
  for (const [k, v] of Object.entries(accountFolder)) {
    if (v === id) delete accountFolder[k];
  }
  persist();
  return { ok: true };
}

/** Assign akun (key) ke folder; folderId null = lepas. */
export function assignAccountToFolder(key, folderId, assigner) {
  const { folders, accountFolder } = load();
  if (folderId && !folders.some((f) => f.id === folderId)) {
    return { ok: false, error: "Folder tujuan tidak ditemukan" };
  }
  if (folderId) accountFolder[String(key)] = folderId;
  else delete accountFolder[String(key)];
  // audit ringan
  console.log(`[portfolioStore] ${assigner || "admin"} assign ${key} → ${folderId || "(lepas)"}`);
  persist();
  return { ok: true };
}

/**
 * Ringkasan per folder: NAV, equity, jumlah akun, P&L hari ini.
 * accounts: getAllAccountsPublicView(); withdrawEntries utk kas keluar folder.
 */
export function getFolderSummary(accounts, withdrawEntries) {
  const cfg = load();
  const accountKeyMap = new Map();
  for (const a of accounts || []) {
    const key = accountKey(a);
    accountKeyMap.set(key, a);
    // FIX (5 Agu 2026): fallback pakai accSlot (nomor slot akun), bukan slot
    // yang sekarang = sell lot.
    if (a.accSlot != null) accountKeyMap.set(`slot:${a.accSlot}`, a);
  }
  // kas per folder: resolve slot withdraw → accountId → folder (sinkron dgn assign)
  const slotToAccountId = new Map();
  for (const a of accounts || []) {
    if (a.accSlot != null && a.accountId) slotToAccountId.set(`slot:${a.accSlot}`, String(a.accountId));
  }
  const withdrawByFolder = {};
  // FIX (8 Sep 2026, audit real-money Aaron): kas keluar folder HANYA
  // entri yang benar-benar WITHDRAWN & bukan deposit (deposit = modal masuk,
  // tidak menambah NAV folder; entri pending masih di akun → dobel).
  for (const e of withdrawEntries || []) {
    if (e.status !== "withdrawn" || e.kind === "deposit") continue;
    let folderId = null;
    const accId = e.accountId || slotToAccountId.get(e.slot != null ? `slot:${e.slot}` : null);
    if (accId) folderId = cfg.accountFolder[String(accId)];
    if (!folderId && e.slot != null) folderId = cfg.accountFolder[`slot:${e.slot}`];
    if (folderId) {
      if (!withdrawByFolder[folderId]) withdrawByFolder[folderId] = { usd: 0, count: 0 };
      withdrawByFolder[folderId].usd += e.profitUsd || 0;
      withdrawByFolder[folderId].count++;
    }
  }

  const folders = cfg.folders.map((f) => {
    let equity = 0, balance = 0, floating = 0, todayPnl = 0, accountCount = 0;
    for (const [key, a] of accountKeyMap.entries()) {
      if (cfg.accountFolder[key] !== f.id) continue;
      equity += (a.bal ?? 0) + (a.flt ?? 0);
      balance += a.bal ?? 0;
      floating += a.flt ?? 0;
      todayPnl += a.tpl ?? 0;
      accountCount++;
    }
    const wd = withdrawByFolder[f.id] || { usd: 0, count: 0 };
    return {
      id: f.id,
      name: f.name,
      description: f.description || "",
      accountCount,
      balance: Math.round(balance),
      floating: Math.round(floating),
      equity: Math.round(equity),
      todayPnl: Math.round(todayPnl),
      withdrawUsd: Math.round(wd.usd),
      navPortfolio: Math.round(equity + wd.usd), // NAV folder = equity + kas ditarik
    };
  });

  // Akun tanpa folder (unassigned)
  let unassigned = { accountCount: 0, equity: 0, balance: 0, floating: 0, todayPnl: 0, withdrawUsd: 0, navPortfolio: 0 };
  for (const [key, a] of accountKeyMap.entries()) {
    if (cfg.accountFolder[key]) continue;
    // Hindari double count (accountId + slot:N point ke akun sama)
    if (key.startsWith("slot:") && accountKeyMap.has(a.accountId ?? "")) continue;
    unassigned.accountCount++;
    unassigned.equity += (a.bal ?? 0) + (a.flt ?? 0);
    unassigned.balance += a.bal ?? 0;
    unassigned.floating += a.flt ?? 0;
    unassigned.todayPnl += a.tpl ?? 0;
  }
  unassigned.navPortfolio = Math.round(unassigned.equity);
  unassigned.equity = Math.round(unassigned.equity);
  unassigned.balance = Math.round(unassigned.balance);
  unassigned.floating = Math.round(unassigned.floating);
  unassigned.todayPnl = Math.round(unassigned.todayPnl);

  return { folders, unassigned };
}
