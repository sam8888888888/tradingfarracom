/**
 * lib/walletTrackerStore.js
 * CRYPTO WALLET TRACKER (24 Agu 2026, permintaan Boss — pantau 58+
 * wallet penarikan crypto langsung dari Vault, tanpa buka blockchain
 * tracker). Data persist di data/wallet_tracker.json.
 *
 * Tiap wallet: { id, label, chain, address, note, createdAt }
 * Balances (hasil fetch): { balNative, balNativeUsd, balUsdt, usdTotal,
 *   lastOkAt, error }
 * chain: eth | bsc | polygon | arbitrum | optimism | avax | tron | btc | solana
 *
 * DETEKSI OTOMATIS dari format alamat:
 *   T + base58 34     → tron
 *   bc1 / 1 / 3 ...   → btc
 *   0x + 40 hex       → EVM (default eth; subchain bisa di-override)
 *   base58 32-44      → solana
 */

import fs from "fs";
import path from "path";

const STORE_PATH =
  process.env.WALLET_TRACKER_PATH ||
  path.join(process.cwd(), "data", "wallet_tracker.json");

const EMPTY = { wallets: [], lastRefreshAt: null, refreshStatus: "idle" };

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      _cache = { ...EMPTY, ...JSON.parse(fs.readFileSync(STORE_PATH, "utf-8")) };
      if (!Array.isArray(_cache.wallets)) _cache.wallets = [];
      return _cache;
    }
  } catch (e) {
    console.error("[walletTracker] Gagal baca:", e.message);
  }
  _cache = { ...EMPTY, wallets: [] };
  persist();
  return _cache;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(_cache, null, 2), "utf-8");
  } catch (e) {
    console.error("[walletTracker] Gagal simpan:", e.message);
  }
}

function newId() {
  return "w_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Deteksi chain dari format alamat. */
export function detectChain(address) {
  const a = String(address || "").trim();
  if (!a) return null;
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) return "tron";
  if (/^(bc1[a-z0-9]{25,59}|1[1-9A-HJ-NP-Za-km-z]{25,34}|3[1-9A-HJ-NP-Za-km-z]{25,34}|tb1[a-z0-9]{25,59})$/.test(a)) return "btc";
  if (/^0x[a-fA-F0-9]{40}$/.test(a)) return "eth"; // EVM default ETH; subchain override di UI
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return "solana";
  return null;
}

export const CHAIN_LABELS = {
  eth: "ETH · Ethereum",
  bsc: "BSC · BNB Chain",
  polygon: "POLY · Polygon",
  arbitrum: "ARB · Arbitrum",
  optimism: "OP · Optimism",
  avax: "AVAX · Avalanche",
  tron: "TRON",
  btc: "BTC · Bitcoin",
  solana: "SOL · Solana",
};

export const CHAIN_SYMBOLS = {
  eth: "ETH", bsc: "BNB", polygon: "MATIC", arbitrum: "ETH",
  optimism: "ETH", avax: "AVAX", tron: "TRX", btc: "BTC", solana: "SOL",
};

/** Normalisasi address → lower-case untuk EVM, trim semuanya. */
export function normalizeAddress(address) {
  const a = String(address || "").trim();
  if (/^0x/i.test(a)) return a.toLowerCase();
  return a;
}

/** Validasi minimal + deteksi chain. Return { ok, chain, address, error }. */
export function validateAddress(address, preferChain) {
  const addr = normalizeAddress(address);
  const auto = detectChain(addr);
  if (!addr) return { ok: false, error: "Alamat kosong" };
  if (!auto && !preferChain) return { ok: false, error: "Format alamat tidak dikenali" };
  // EVM 0x bisa di-override ke subchain lain
  let chain = auto;
  if (preferChain && CHAIN_LABELS[preferChain]) {
    chain = /^0x/i.test(addr) && ["bsc", "polygon", "arbitrum", "optimism", "avax", "eth"].includes(preferChain)
      ? preferChain
      : auto;
  }
  if (!chain) return { ok: false, error: "Alamat tidak cocok dengan chain mana pun" };
  return { ok: true, chain, address: addr };
}

// ── CRUD ─────────────────────────────────────────────────────────
export function listWallets() {
  const c = load();
  return {
    wallets: c.wallets,
    lastRefreshAt: c.lastRefreshAt,
    refreshStatus: c.refreshStatus,
  };
}

export function addWallet({ label, address, chain, note }) {
  const c = load();
  const v = validateAddress(address, chain);
  if (!v.ok) return { ok: false, error: v.error };
  const dup = c.wallets.find((w) => w.address === v.address && w.chain === v.chain);
  if (dup) return { ok: false, error: `Alamat sudah ada: ${dup.label || dup.address}` };

  const wallet = {
    id: newId(),
    label: String(label || "").trim() || v.address.slice(0, 8) + "…",
    chain: v.chain,
    address: v.address,
    note: String(note || "").trim(),
    createdAt: new Date().toISOString(),
  };
  c.wallets.push(wallet);
  persist();
  return { ok: true, wallet };
}

export function updateWallet(id, patch) {
  const c = load();
  const w = c.wallets.find((x) => x.id === id);
  if (!w) return { ok: false, error: "Wallet tidak ditemukan" };
  if (patch.label !== undefined) w.label = String(patch.label || "").trim();
  if (patch.note !== undefined) w.note = String(patch.note || "").trim();
  if (patch.chain !== undefined && CHAIN_LABELS[patch.chain] && /^0x/i.test(w.address)) {
    w.chain = patch.chain; // EVM boleh ganti subchain
  }
  persist();
  return { ok: true, wallet: w };
}

export function removeWallet(id) {
  const c = load();
  const before = c.wallets.length;
  c.wallets = c.wallets.filter((x) => x.id !== id);
  if (c.wallets.length === before) return { ok: false, error: "Wallet tidak ditemukan" };
  persist();
  return { ok: true };
}

/**
 * Import batch (dari CSV/JSON). items: [ { label, address, chain?, note? } ].
 * Return { ok, added, skipped, errors }.
 */
export function importWallets(items) {
  const c = load();
  let added = 0;
  const errors = [];
  for (const raw of items) {
    const label = String(raw.label || "").trim();
    const address = String(raw.address || "").trim();
    const chain = String(raw.chain || "").trim().toLowerCase() || undefined;
    const note = String(raw.note || "").trim();
    if (!address) { errors.push({ label, error: "alamat kosong" }); continue; }
    const v = validateAddress(address, chain);
    if (!v.ok) { errors.push({ label: label || address, error: v.error }); continue; }
    if (c.wallets.some((w) => w.address === v.address && w.chain === v.chain)) {
      errors.push({ label: label || address, error: "duplikat" });
      continue;
    }
    c.wallets.push({
      id: newId(),
      label: label || v.address.slice(0, 8) + "…",
      chain: v.chain,
      address: v.address,
      note,
      createdAt: new Date().toISOString(),
    });
    added++;
  }
  persist();
  return { ok: true, added, skipped: errors.length, errors };
}

/** Simpan hasil balance refresh per wallet. */
export function saveBalances(results, status = "ok") {
  const c = load();
  for (const r of results) {
    const w = c.wallets.find((x) => x.id === r.id);
    if (!w) continue;
    w.balNative = r.balNative;
    w.balNativeUsd = r.balNativeUsd;
    w.balUsdt = r.balUsdt;
    w.usdTotal = r.usdTotal;
    w.lastOkAt = r.ok ? new Date().toISOString() : w.lastOkAt || null;
    w.error = r.ok ? undefined : r.error;
  }
  c.lastRefreshAt = new Date().toISOString();
  c.refreshStatus = status;
  persist();
}

export function clearWallets() {
  _cache = { ...EMPTY, wallets: [] };
  persist();
  return { ok: true };
}
