/**
 * lib/investorStore.js
 * MODUL INVESTOR (25 Agu 2026, permintaan Boss — dana investor TERPISAH
 * dari uang perusahaan).
 *
 * Data disimpan di data/investors.json (terpisah dari Vault/finance).
 * Setiap investor memiliki: profil + daftar akun trading yang di-assign.
 *
 * Karena tahap develop (EA sengaja off, data live kosong), sistem
 * menyediakan AKUN DEMO yang berfungsi penuh seperti asli:
 *  - Demo investor di-seed (demo:true)
 *  - Perfoma demo = deret waktu deterministik (seed dari id investor+akun)
 *    sehingga konsisten antar request dan realistis (tumbuh 1–4%/bln,
 *    drawdown wajar, P/L harian fluktuatif).
 *  - Saat akun live sudah mengirim data (EA nyala), akun itu otomatis
 *    memakai data live (data demo TIDAK menimpa data asli).
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const INVESTORS_PATH = process.env.INVESTORS_PATH || path.join(DATA_DIR, "investors.json");

const EMPTY = { investors: [] };

function read() {
  try {
    return JSON.parse(fs.readFileSync(INVESTORS_PATH, "utf-8"));
  } catch {
    return { ...EMPTY, investors: [] };
  }
}
function write(data) {
  fs.mkdirSync(path.dirname(INVESTORS_PATH), { recursive: true });
  safeWriteFile(INVESTORS_PATH, JSON.stringify(data, null, 2), "utf-8");
}

// ── Seed akun demo (25 Agu 2026) — berfungsi penuh seperti asli ──
function seedDemoInvestors() {
  const data = read();
  if (data.investors.length > 0) return;
  const now = new Date().toISOString();
  data.investors = [
    {
      id: "inv_demo_budi",
      name: "Budi Santoso",
      email: "budi@investor.demo",
      username: "budi",
      accounts: ["1002001", "1002002"],
      active: true,
      demo: true,
      createdAt: now,
    },
    {
      id: "inv_demo_sari",
      name: "Sari Wijaya",
      email: "sari@investor.demo",
      username: "sari",
      accounts: ["1003001"],
      active: true,
      demo: true,
      createdAt: now,
    },
    {
      id: "inv_demo_lim",
      name: "Tuan Lim",
      email: "lim@investor.demo",
      username: "lim",
      accounts: ["1004001", "1004002"],
      active: true,
      demo: true,
      createdAt: now,
    },
  ];
  write(data);
}
// FIX (8 Sep 2026, audit real-money Aaron): seed demo TIDAK boleh jalan
// otomatis di produksi — data uang fiktif tidak boleh masuk investors.json
// (dulu ikut terjumlah di wealth/export/risk). Aktifkan HANYA eksplisit:
//   ENABLE_DEMO_DATA=true
if (process.env.ENABLE_DEMO_DATA === "true") {
  seedDemoInvestors();
}

export function getInvestors() {
  const data = read();
  return data.investors;
}

export function getInvestor(id) {
  return read().investors.find((x) => x.id === id) || null;
}

export function getInvestorByUsername(username) {
  return read().investors.find((x) => x.username === username) || null;
}

export function createInvestor({ name, email, username, accounts = [], currency = "USD", entity = "" }) {
  const data = read();
  const id = "inv_" + (username || "x") + "_" + Date.now().toString(36);
  const inv = {
    id,
    name: name || username,
    email: email || "",
    username,
    accounts: Array.isArray(accounts) ? accounts : [],
    // FIX (25 Agu 2026, #6 multi-currency & multi-entity):
    currency: currency || "USD",
    entity: entity || "",
    active: true,
    demo: false,
    createdAt: new Date().toISOString(),
  };
  data.investors.push(inv);
  write(data);
  return inv;
}

export function updateInvestor(id, updates) {
  const data = read();
  const inv = data.investors.find((x) => x.id === id);
  if (!inv) return null;
  if (updates.name !== undefined) inv.name = updates.name;
  if (updates.email !== undefined) inv.email = updates.email;
  if (updates.username !== undefined) inv.username = updates.username;
  if (updates.active !== undefined) inv.active = !!updates.active;
  // FIX (25 Agu 2026, #6): currency & entity bisa diubah.
  if (updates.currency !== undefined) inv.currency = updates.currency || "USD";
  if (updates.entity !== undefined) inv.entity = updates.entity || "";
  write(data);
  return inv;
}

export function deleteInvestor(id) {
  const data = read();
  data.investors = data.investors.filter((x) => x.id !== id);
  write(data);
  return true;
}

export function assignAccount(id, accountId, pct = 100) {
  const data = read();
  const inv = data.investors.find((x) => x.id === id);
  if (!inv) return { ok: false, error: "Investor tidak ditemukan" };
  if (!accountId) return { ok: false, error: "Account ID wajib" };
  const p = Math.min(100, Math.max(1, Number(pct) || 100));
  // FIX (25 Agu 2026, #8 multi-LP): simpan alokasi dengan persen.
  if (!Array.isArray(inv.allocations)) inv.allocations = [];
  const accStr = String(accountId);
  const existing = inv.allocations.find((a) => a.accountId === accStr);
  if (existing) {
    existing.pct = p;
  } else {
    inv.allocations.push({ accountId: accStr, pct: p });
  }
  // legacy: lepaskan dari accounts supaya tidak dobel
  if (Array.isArray(inv.accounts)) inv.accounts = inv.accounts.filter((a) => a !== accStr);
  write(data);
  return { ok: true, allocations: inv.allocations };
}

export function updateAllocation(id, accountId, pct) {
  const data = read();
  const inv = data.investors.find((x) => x.id === id);
  if (!inv) return { ok: false, error: "Investor tidak ditemukan" };
  if (!Array.isArray(inv.allocations)) inv.allocations = [];
  // FIX (25 Agu 2026, #8): migrasi otomatis investor lama (accounts → allocations).
  if (inv.allocations.length === 0 && Array.isArray(inv.accounts) && inv.accounts.length > 0) {
    inv.allocations = inv.accounts.map((a) => ({ accountId: String(a), pct: 100 }));
  }
  const accStr = String(accountId);
  const alloc = inv.allocations.find((a) => a.accountId === accStr);
  if (!alloc) return { ok: false, error: "Alokasi tidak ditemukan" };
  alloc.pct = Math.min(100, Math.max(1, Number(pct) || 100));
  write(data);
  return { ok: true, allocations: inv.allocations };
}

export function unassignAccount(id, accountId) {
  const data = read();
  const inv = data.investors.find((x) => x.id === id);
  if (!inv) return { ok: false, error: "Investor tidak ditemukan" };
  const accStr = String(accountId);
  if (Array.isArray(inv.accounts)) inv.accounts = inv.accounts.filter((a) => a !== accStr);
  if (Array.isArray(inv.allocations)) inv.allocations = inv.allocations.filter((a) => a.accountId !== accStr);
  write(data);
  return { ok: true, allocations: inv.allocations || [] };
}

/**
 * FIX (25 Agu 2026, #8 multi-LP): daftar alokasi efektif investor.
 * Investor lama pakai accounts[] → otomatis dianggap alokasi 100%.
 * Hasil: [{ accountId, pct }]
 */
export function getEffectiveAllocations(investor) {
  if (!investor) return [];
  if (Array.isArray(investor.allocations) && investor.allocations.length > 0) {
    return investor.allocations.map((a) => ({ accountId: String(a.accountId), pct: Math.min(100, Math.max(1, Number(a.pct) || 100)) }));
  }
  if (Array.isArray(investor.accounts) && investor.accounts.length > 0) {
    return investor.accounts.map((a) => ({ accountId: String(a), pct: 100 }));
  }
  return [];
}

// ── Demo performance (deterministik, realistis) ──
function seededRandom(seed) {
  // xorshift sederhana — deterministik per seed
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s % 100000) / 100000;
  };
}

/**
 * Generate performa DEMO untuk akun yang tidak punya data live.
 * Konsisten: seed dari (investorId + accountId) → deret sama setiap request.
 */
export function getDemoPerformance(investorId, accountId, days = 30) {
  const seedBase = (investorId + "|" + accountId).split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = seededRandom(seedBase + 7);
  const baseBalance = 50000 + Math.floor(rnd() * 40000); // 50k–90k
  const monthlyGain = 0.015 + rnd() * 0.03; // 1.5%–4.5%/bln
  const dailyVol = 0.006 + rnd() * 0.006; // volatilitas harian
  const eq = [];
  let bal = baseBalance;
  let peak = baseBalance;
  let maxDd = 0;
  for (let i = 0; i < days; i++) {
    // kadang drawdown 1-2 hari
    const shock = rnd() < 0.18 ? -(0.004 + rnd() * 0.012) : (monthlyGain / 22) + (rnd() - 0.5) * dailyVol;
    bal = bal * (1 + shock);
    if (bal > peak) peak = bal;
    const dd = ((bal - peak) / peak) * 100;
    if (dd < maxDd) maxDd = dd;
    eq.push({ date: new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10), balance: Math.round(bal), equity: Math.round(bal) });
  }
  const todayPnl = eq.length >= 2 ? eq[eq.length - 1].equity - eq[eq.length - 2].equity : 0;
  const monthStart = eq[0].balance;
  const monthPnl = eq[eq.length - 1].equity - monthStart;
  return {
    balance: Math.round(bal),
    equity: eq[eq.length - 1].equity,
    floating: Math.round(todayPnl),
    todayPnl: Math.round(todayPnl),
    monthPnl: Math.round(monthPnl),
    maxDrawdownPct: Math.abs(maxDd),
    demo: true,
    series: eq,
  };
}
