/**
 * lib/withdrawStore.js
 * PEMBUKUAN WITHDRAW / PROFIT VAULT — v2 (5 Agu 2026, permintaan Boss)
 * =================================================================
 * Halaman pembukuan penarikan profit per akun:
 *  - ATAS   : akun yang profit-nya BELUM ditarik (harus di-withdraw)
 *  - BAWAH  : akun yang SUDAH di-withdraw (centang → pindah, catat
 *             metode + alamat tujuan + siapa + kapan)
 *
 * v2 menambah:
 *  - Master metode penarikan (default + custom): USDT TRC20/BEP20/ERC20,
 *    BTC, QRIS, BANK LOKAL, Skrill, Neteller, Credit Card, dll — bisa
 *    ditambah sendiri dari UI.
 *  - Per entri: method, address (wallet/rekening), currency (USD/IDR),
 *    amountIdr, brokerName, accountNo.
 *  - Kalkulasi: total WD per entri, total WD per HARI (withdrawn),
 *    breakdown per metode.
 *  - Laporan: daftar lengkap penarikan (broker, no account, jumlah,
 *    mata uang, via, alamat, tanggal).
 *
 * Data persist di data/withdraw_log.json:
 * {
 *   methods: [ { id, name, type, addressLabel, addressPlaceholder, default } ],
 *   entries: [ { id, accountId, slot, label, brokerName, accountNo,
 *               profitUsd, method, address, currency, amountIdr,
 *               source, status, createdAt, withdrawnAt, withdrawnBy,
 *               destination, note } ]
 * }
 */

import fs from "fs";
import path from "path";

const STORE_PATH =
  process.env.WITHDRAW_STORE_PATH ||
  path.join(process.cwd(), "data", "withdraw_log.json");
// FITUR E (5 Agu 2026): Immutable Daily Lock — tanggal yang sudah
// di-reconcile (status OK) terkunci read-only.
import { isDayLocked } from "./reconciliationStore";

function lockedErr(entry) {
  const d = (entry?.createdAt || entry?.withdrawnAt || "").slice(0, 10);
  if (d && isDayLocked(d)) {
    return `Tanggal ${d} sudah terkunci (EOD reconciliation) — data read-only, tidak bisa diubah`;
  }
  return null;
}

// ── Master metode DEFAULT (bisa ditambah/kustom dari UI) ──────────
const DEFAULT_METHODS = [
  { id: "usdt_trc20", name: "USDT TRC20",   type: "crypto", addressLabel: "Wallet Address (TRC20)", addressPlaceholder: "T... (alamat TRC20)", default: true },
  { id: "usdt_bep20", name: "USDT BEP20",   type: "crypto", addressLabel: "Wallet Address (BEP20)", addressPlaceholder: "0x... (alamat BEP20)", default: true },
  { id: "usdt_erc20", name: "USDT ERC20",   type: "crypto", addressLabel: "Wallet Address (ERC20)", addressPlaceholder: "0x... (alamat ERC20)", default: true },
  { id: "btc",        name: "BTC",           type: "crypto", addressLabel: "BTC Address",            addressPlaceholder: "bc1... / 1... / 3...", default: true },
  { id: "qris",       name: "QRIS",          type: "qris",   addressLabel: "Penyedia QRIS",          addressPlaceholder: "mis. SeaBank, ShopeePay, BCA", default: true },
  { id: "bank",       name: "BANK LOKAL",    type: "bank",   addressLabel: "Nama Bank",              addressPlaceholder: "mis. BCA, BNI, MANDIRI", default: true },
  { id: "skrill",     name: "Skrill",        type: "ewallet", addressLabel: "Skrill Email/ID",        addressPlaceholder: "email@contoh.com", default: true },
  { id: "neteller",   name: "Neteller",      type: "ewallet", addressLabel: "Neteller Email/ID",      addressPlaceholder: "email@contoh.com", default: true },
  { id: "card",       name: "Credit Card",   type: "card",   addressLabel: "Nomor Kartu",            addressPlaceholder: "XXXX XXXX XXXX XXXX", default: true },
];

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      _cache = JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"));
      if (!Array.isArray(_cache.entries)) _cache.entries = [];
      if (!Array.isArray(_cache.methods)) _cache.methods = [];
    } else {
      _cache = { entries: [], methods: [] };
    }
  } catch (e) {
    console.error("[withdrawStore] Gagal baca:", e.message);
    _cache = { entries: [], methods: [] };
  }
  // Pastikan metode default selalu ada (idempotent)
  const haveIds = new Set(_cache.methods.map((m) => m.id));
  for (const dm of DEFAULT_METHODS) {
    if (!haveIds.has(dm.id)) _cache.methods.push(dm);
  }
  return _cache;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[withdrawStore] GAGAL simpan:", e.message);
  }
}

function genId(prefix) {
  return (prefix || "w") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

// ── METODE ─────────────────────────────────────────────────────────
export function getPaymentMethods() {
  return load().methods;
}

/** Tambah metode custom (nama bebas: "QRIS SeaBank", "USDT SOL", dll). */
export function addPaymentMethod({ name, type, addressLabel, addressPlaceholder }) {
  const nameClean = String(name || "").trim();
  if (!nameClean) return { ok: false, error: "Nama metode wajib diisi" };
  const validTypes = ["crypto", "qris", "bank", "ewallet", "card"];
  const t = validTypes.includes(type) ? type : "ewallet";
  const method = {
    id: genId("m"),
    name: nameClean,
    type: t,
    addressLabel: addressLabel || "Alamat / ID Tujuan",
    addressPlaceholder: addressPlaceholder || "",
    default: false,
  };
  load().methods.push(method);
  persist();
  return { ok: true, method };
}

/** Edit metode (nama/jenis/label bebas — berlaku untuk SEMUA metode). */
export function updatePaymentMethod(id, { name, type, addressLabel, addressPlaceholder }) {
  const { methods } = load();
  const idx = methods.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: "Metode tidak ditemukan" };
  const nameClean = String(name || "").trim();
  if (!nameClean) return { ok: false, error: "Nama metode wajib diisi" };
  const validTypes = ["crypto", "qris", "bank", "ewallet", "card"];
  methods[idx].name = nameClean;
  methods[idx].type = validTypes.includes(type) ? type : methods[idx].type;
  methods[idx].addressLabel = addressLabel || methods[idx].addressLabel;
  methods[idx].addressPlaceholder = addressPlaceholder ?? methods[idx].addressPlaceholder;
  persist();
  return { ok: true, method: methods[idx] };
}

/** Hapus metode custom (default tidak bisa dihapus). */
export function deletePaymentMethod(id) {
  const { methods } = load();
  const idx = methods.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: "Metode tidak ditemukan" };
  // FIX (5 Agu 2026, keputusan Boss): SEMUA metode (termasuk default)
  // boleh dihapus — tiap broker beda metode deposit/penarikan. Kalau
  // entri lama masih memakai metode yang dihapus, tampil fallback id.
  methods.splice(idx, 1);
  persist();
  return { ok: true };
}

// ── ENTRI ──────────────────────────────────────────────────────────
export function getWithdrawEntries() {
  const { entries } = load();
  // FIX (8 Sep 2026, audit real-money Aaron): entri DEPOSIT (top-up modal)
  // tidak boleh masuk bucket pending/withdrawn penarikan — deposit dicatat
  // dgn status "withdrawn" (kas masuk, by design) tapi bukan penarikan.
  const pending = entries.filter((e) => e.status === "pending" && e.kind !== "deposit")
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const withdrawn = entries.filter((e) => e.status === "withdrawn" && e.kind !== "deposit")
    .sort((a, b) => (b.withdrawnAt || "").localeCompare(a.withdrawnAt || ""));
  return { entries, pending, withdrawn };
}

/** Auto-create entri pending (dipanggil Profit Target engine). No-dupe per akun pending. */
export function ensurePendingEntry({ accountId, slot, label, profitUsd, source = "auto" }) {
  const { entries } = load();
  const key = String(accountId ?? slot ?? "");
  const existing = entries.find(
    (e) => e.status === "pending" && String(e.accountId ?? e.slot ?? "") === key
  );
  if (existing) return { ok: true, created: false, entry: existing };

  const entry = {
    id: genId("w"),
    accountId: accountId != null ? String(accountId) : null,
    slot: slot != null ? slot : null,
    label: label || `Slot ${slot}`,
    brokerName: null,
    accountNo: null,
    profitUsd: Math.round(profitUsd || 0),
    method: null,
    address: "",
    currency: "USD",
    amountIdr: null,
    source,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  entries.push(entry);
  persist();
  console.log(`[withdrawStore] Auto-create pending: slot ${slot} +$${entry.profitUsd}`);
  return { ok: true, created: true, entry };
}

/** Tambah entri manual lengkap (metode + alamat + mata uang). */
export function addManualEntry({
  accountId, slot, label, brokerName, accountNo,
  profitUsd, method, address, currency, amountIdr, note,
}) {
  const v = Number(profitUsd);
  if (!Number.isFinite(v) || v <= 0) return { ok: false, error: "Jumlah WD wajib angka > 0" };
  const cur = currency === "IDR" ? "IDR" : "USD";
  const entry = {
    id: genId("w"),
    accountId: accountId != null ? String(accountId) : null,
    slot: slot != null ? slot : null,
    label: label || `Slot ${slot}`,
    brokerName: brokerName || null,
    accountNo: accountNo || null,
    profitUsd: Math.round(v),
    method: method || null,
    address: address || "",
    currency: cur,
    amountIdr: cur === "IDR" && amountIdr ? Math.round(Number(amountIdr)) : null,
    source: "manual",
    status: "pending",
    createdAt: new Date().toISOString(),
    note: note || "",
  };
  load().entries.push(entry);
  persist();
  return { ok: true, entry };
}

/** Tandai sudah ditarik → pindah ke area withdrawn. */
export function markWithdrawn(id, { method, address, currency, amountIdr, note, withdrawnBy }) {
  const { entries } = load();
  const entry = entries.find((e) => e.id === id);
  if (!entry) return { ok: false, error: "Entri tidak ditemukan" };
  const lock = lockedErr(entry);
  if (lock) return { ok: false, error: lock, locked: true };
  if (entry.status === "withdrawn") return { ok: false, error: "Sudah ditandai withdrawn" };
  entry.status = "withdrawn";
  entry.withdrawnAt = new Date().toISOString();
  entry.withdrawnBy = withdrawnBy || "admin";
  if (method) entry.method = method;
  if (address) entry.address = address;
  if (currency === "IDR" || currency === "USD") entry.currency = currency;
  if (amountIdr) entry.amountIdr = Math.round(Number(amountIdr));
  if (note) entry.note = note;
  persist();
  console.log(`[withdrawStore] ${withdrawnBy} tandai withdrawn: slot ${entry.slot} +$${entry.profitUsd} via ${entry.method || "-"}`);
  return { ok: true, entry };
}

export function revertToPending(id, revertedBy) {
  const { entries } = load();
  const entry = entries.find((e) => e.id === id);
  if (!entry) return { ok: false, error: "Entri tidak ditemukan" };
  const lock = lockedErr(entry);
  if (lock) return { ok: false, error: lock, locked: true };
  entry.status = "pending";
  entry.revertedAt = new Date().toISOString();
  entry.revertedBy = revertedBy || "admin";
  persist();
  return { ok: true, entry };
}

export function deleteEntry(id) {
  const { entries } = load();
  const idx = entries.findIndex((e) => e.id === id);
  if (idx === -1) return { ok: false, error: "Entri tidak ditemukan" };
  const lock = lockedErr(entries[idx]);
  if (lock) return { ok: false, error: lock, locked: true };
  if (entries[idx].status === "withdrawn") return { ok: false, error: "Entri withdrawn tidak bisa dihapus (riwayat)" };
  entries.splice(idx, 1);
  persist();
  return { ok: true };
}

// ── LEDGER KAS (FITUR 1, 5 Agu 2026) ─────────────────────────────
// Klasifikasi arus kas:
//   kind: "withdraw" (default) | "deposit"
//   category: "profit" | "modal"   — withdraw profit vs tarik modal
//   deposit = top-up modal (modal masuk)

/** Catat DEPOSIT (top-up modal / setoran modal masuk). */
export function addDepositEntry({
  slot, label, brokerName, accountNo,
  amountUsd, currency, amountIdr, method, address, note, investor,
}) {
  const v = Number(amountUsd);
  if (!Number.isFinite(v) || v <= 0) return { ok: false, error: "Jumlah deposit wajib angka > 0" };
  const cur = currency === "IDR" ? "IDR" : "USD";
  const entry = {
    id: genId("d"),
    kind: "deposit",
    category: "modal",
    accountId: null,
    slot: slot != null ? slot : null,
    label: label || `Slot ${slot}`,
    brokerName: brokerName || null,
    accountNo: accountNo || null,
    profitUsd: Math.round(v),          // reuse kolom jumlah (USD ekivalen)
    method: method || null,
    address: address || "",
    currency: cur,
    amountIdr: cur === "IDR" && amountIdr ? Math.round(Number(amountIdr)) : null,
    source: "manual",
    status: "withdrawn",               // deposit langsung "selesai" (kas masuk)
    withdrawnAt: new Date().toISOString(),
    withdrawnBy: "kas",
    // ITEM 4 (5 Agu 2026): investor/pemilik dana — dasar unit per investor
    investor: investor ? String(investor).trim() : null,
    note: note || "Top-up modal",
  };
  load().entries.push(entry);
  persist();
  console.log(`[withdrawStore] Deposit tercatat: slot ${slot} +${fmtUsdNum(v)}${investor ? ` (${investor})` : ""}`);
  return { ok: true, entry };
}

/** Ledger KAS — semua transaksi (deposit + withdraw) urut waktu desc. */
export function getCashLedger({ from, to } = {}) {
  const { entries } = load();
  let list = entries.filter((e) => e.kind === "deposit" || e.status === "withdrawn");
  if (from) list = list.filter((e) => (e.withdrawnAt || e.createdAt || "").slice(0, 10) >= from);
  if (to) list = list.filter((e) => (e.withdrawnAt || e.createdAt || "").slice(0, 10) <= to);
  return list
    .sort((a, b) => ((b.withdrawnAt || b.createdAt) || "").localeCompare((a.withdrawnAt || a.createdAt) || ""))
    .map((e) => ({
      id: e.id,
      tanggal: (e.withdrawnAt || e.createdAt || "").slice(0, 10),
      waktu: (e.withdrawnAt || e.createdAt || "").slice(11, 16),
      kind: e.kind || "withdraw",
      category: e.category || (e.kind === "deposit" ? "modal" : "profit"),
      label: e.label || `Slot ${e.slot}`,
      broker: e.brokerName || null,
      accountNo: e.accountNo || null,
      jumlahUsd: e.profitUsd || 0,
      currency: e.currency || "USD",
      amountIdr: e.amountIdr || null,
      via: e.method || null,
      alamat: e.address || e.destination || null,
      note: e.note || null,
      by: e.withdrawnBy || null,
    }));
}

/** Statistik KAS: total deposit, total withdraw, net arus kas. */
export function getCashStats() {
  const ledger = getCashLedger();
  let depositUsd = 0, withdrawUsd = 0, depositCount = 0, withdrawCount = 0;
  for (const e of ledger) {
    if (e.kind === "deposit") { depositUsd += e.jumlahUsd; depositCount++; }
    else { withdrawUsd += e.jumlahUsd; withdrawCount++; }
  }
  return { depositCount, depositUsd, withdrawCount, withdrawUsd, netUsd: depositUsd - withdrawUsd };
}

// ── NAV / UNITIZATION ENGINE (FITUR 2, 5 Agu 2026) ────────────────
// Konsep ala reksadana:
//   - Total Unit Beredar = total deposit USD (1 unit = $1 modal dasar)
//   - NAV Portofolio     = Total Equity (58 akun) + Withdraw kumulatif
//     (withdraw = distribusi ke investor, tetap bagian dari kinerja)
//   - NAV per Unit       = NAV Portofolio / Total Unit
//   - Return per Unit    = (NAV per unit - 1) * 100%
export function getNavInfo(totalEquityUsd) {
  const { depositUsd, withdrawUsd } = getCashStats();
  const totalUnit = depositUsd;
  const navPortfolio = (totalEquityUsd || 0) + withdrawUsd;
  const navPerUnit = totalUnit > 0 ? navPortfolio / totalUnit : null;
  const returnPct = totalUnit > 0 ? (navPerUnit - 1) * 100 : null;
  // ITEM 4 (5 Agu 2026): breakdown per investor — unit, porsi %, nilai NAV.
  // investor diisi saat catat deposit (tab Kas). Tanpa investor → "Umum".
  const investors = buildInvestorBreakdown(navPortfolio, navPerUnit);
  return {
    totalUnit,
    totalEquityUsd: Math.round(totalEquityUsd || 0),
    withdrawUsd,
    navPortfolio: Math.round(navPortfolio),
    navPerUnit: navPerUnit != null ? Number(navPerUnit.toFixed(4)) : null,
    returnPct: returnPct != null ? Number(returnPct.toFixed(2)) : null,
    investors,
  };
}

/** ITEM 4: agregasi deposit per investor → unit & nilai NAV. */
function buildInvestorBreakdown(navPortfolio, navPerUnit) {
  const { entries } = load();
  const byInvestor = {};
  for (const e of entries) {
    if (e.kind !== "deposit") continue;
    const name = (e.investor || "Umum").trim();
    if (!byInvestor[name]) byInvestor[name] = { investor: name, unit: 0 };
    byInvestor[name].unit += e.profitUsd || 0;
  }
  const totalUnit = Object.values(byInvestor).reduce((s, x) => s + x.unit, 0);
  return Object.values(byInvestor)
    .map((x) => ({
      investor: x.investor,
      unit: x.unit,
      pct: totalUnit > 0 ? Number(((x.unit / totalUnit) * 100).toFixed(2)) : 0,
      navValue: navPerUnit != null ? Math.round(x.unit * navPerUnit) : null,
    }))
    .sort((a, b) => b.unit - a.unit);
}

function fmtUsdNum(v) { return "$" + Math.round(v).toLocaleString("en-US"); }

// ── PROFIT HARVESTING CALCULATOR (FITUR 3, 5 Agu 2026) ────────────
// Berapa aman ditarik minggu ini tanpa merusak margin level 58 akun.
// Per akun (hanya yang online & punya margin level valid):
//   equity      = balance + floating
//   marginUsed  = equity * 100 / marginLevel   (dari marginLevel = eq/margin*100)
//   equityMin   = marginUsed * targetMarginPct / 100  (sisa aman utk margin)
//   room        = max(0, equity - equityMin)   (ruang tarik akun ini)
// Rekomendasi konservatif = 50% dari total ruang tarik (buffer).
export function getHarvestInfo(accounts, targetMarginPct = 300) {
  const target = Number(targetMarginPct) > 0 ? Number(targetMarginPct) : 300;
  let totalEquity = 0, totalMargin = 0, harvestable = 0;
  const details = [];
  for (const a of accounts || []) {
    const eq = (a.bal ?? 0) + (a.flt ?? 0);
    totalEquity += eq;
    const mgn = Number(a.mgn);
    if (a.netStatus === "online" && mgn > 0 && eq > 0) {
      const marginUsed = (eq * 100) / mgn;
      totalMargin += marginUsed;
      const equityMin = (marginUsed * target) / 100;
      const room = Math.max(0, eq - equityMin);
      harvestable += room;
      details.push({
        slot: a.accSlot ?? a.slot, label: a.label, broker: a.broker || null,  // FIX: slot= sell lot
        equity: Math.round(eq), marginUsed: Math.round(marginUsed),
        marginLevel: Math.round(mgn), room: Math.round(room),
      });
    }
  }
  const sorted = details.filter((d) => d.room > 0).sort((a, b) => b.room - a.room);
  return {
    totalEquity: Math.round(totalEquity),
    totalMargin: Math.round(totalMargin),
    targetMarginPct: target,
    harvestableUsd: Math.round(harvestable),
    recommendedUsd: Math.round(harvestable * 0.5),
    topRooms: sorted.slice(0, 10),
  };
}

// ── KALKULASI & LAPORAN ───────────────────────────────────────────
export function getVaultStats() {
  const { pending, withdrawn } = getWithdrawEntries();
  return {
    pendingCount: pending.length,
    pendingUsd: pending.reduce((s, e) => s + (e.profitUsd || 0), 0),
    withdrawnCount: withdrawn.length,
    withdrawnUsd: withdrawn.reduce((s, e) => s + (e.profitUsd || 0), 0),
  };
}

/** Total WD HARI INI (entri withdrawn hari ini, dari withdrawnAt). */
export function getTodayWithdrawnTotal() {
  const { withdrawn } = getWithdrawEntries();
  const todayKey = new Date().toISOString().slice(0, 10);
  const today = withdrawn.filter((e) => (e.withdrawnAt || "").slice(0, 10) === todayKey);
  return {
    count: today.length,
    usd: today.reduce((s, e) => s + (e.profitUsd || 0), 0),
    entries: today,
  };
}

/** Breakdown per metode (all withdrawn). */
export function getMethodBreakdown() {
  const { withdrawn } = getWithdrawEntries();
  const byMethod = {};
  for (const e of withdrawn) {
    const key = e.method || "Tanpa Metode";
    if (!byMethod[key]) byMethod[key] = { count: 0, usd: 0 };
    byMethod[key].count++;
    byMethod[key].usd += e.profitUsd || 0;
  }
  return Object.entries(byMethod)
    .map(([method, v]) => ({ method, ...v }))
    .sort((a, b) => b.usd - a.usd);
}

/**
 * LAPORAN PENARIKAN — daftar lengkap utk laporan.
 * Filter opsional: { from, to, status } (YYYY-MM-DD).
 */
export function getWithdrawReport({ from, to, status } = {}) {
  const { entries, pending, withdrawn } = getWithdrawEntries();
  // FIX (8 Sep 2026): laporan PENARIKAN tidak pernah memuat deposit.
  let list = status === "pending" ? pending : status === "withdrawn" ? withdrawn : entries.filter((e) => e.kind !== "deposit");
  if (from) list = list.filter((e) => (e.withdrawnAt || e.createdAt || "").slice(0, 10) >= from);
  if (to) list = list.filter((e) => (e.withdrawnAt || e.createdAt || "").slice(0, 10) <= to);
  return list
    .sort((a, b) => ((b.withdrawnAt || b.createdAt) || "").localeCompare((a.withdrawnAt || a.createdAt) || ""))
    .map((e) => ({
      tanggal: (e.withdrawnAt || e.createdAt || "").slice(0, 10),
      broker: e.brokerName || e.label || `Slot ${e.slot}`,
      accountNo: e.accountNo || e.accountId || e.slot || "-",
      jumlah: e.profitUsd || 0,
      mataUang: e.currency || "USD",
      via: e.method || "-",
      alamat: e.address || e.destination || "-",
      status: e.status,
    }));
}
