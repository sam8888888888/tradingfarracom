/**
 * lib/roadmapStore.js
 * ROADMAP TRADING — "How to Be Billionaire" (2 Sep 2026, permintaan Boss)
 * Konfigurasi skenario global yang BISA diubah dari UI (admin/sekretaris),
 * tersimpan di data/roadmap_config.json (volume Docker — persist lintas rebuild).
 *
 * Fase 1 (GOLD) = 55 akun x $100, profit/hari 30%, alokasi
 *   Compound 35 / WD Pribadi 50 / WD Ops 5 / WD Darurat 5 / Treasury 5.
 * Fase 2 (TITAN CLUSTER) = 10 akun x $957.61 (modal akhir F1), profit/hari 60%,
 *   alokasi sama (35/50/5/5/5), mulai Rabu 30 Sep 2026.
 * Semua angka default diambil PERSIS dari file Excel Boss
 * (ROADMAP_HOW_TO_BE_BILLIONAIRE_COMPLETE.xlsx).
 *
 * Nilai desimal di sini = PROSENTASE (0.30 = 30%). UI menampilkan bentuk %.
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.ROADMAP_CONFIG_PATH ||
  path.join(process.cwd(), "data", "roadmap_config.json");

const DEFAULTS = {
  // ── Parameter Fase 1 (GOLD) ──
  f1: {
    accounts: 55,                 // Jumlah Akun
    capitalPerAccount: 100,       // Modal/Akun ($)
    profitRate: 0.30,             // Profit/Hari (30%)
    idrRate: 18000,               // Rate IDR
    startDate: "2026-09-01",      // Tanggal mulai (Selasa, 1 Sep 2026)
    tradingDays: 20,              // 20 hari trading + 1 hari panen
    alloc: {                      // Alokasi profit (total = 1.00)
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    // ── Akun Anak Fase 1 (lahir dari Treasury saat >= threshold) ──
    child: {
      mode: "born",               // lahir dari treasury akumulasi, main sisa fase, tanpa panen terpisah
      asset: "BTC",               // Aset Akun Anak
      profitRate: 0.20,           // Profit/Hari Akun Anak (20%)
      treasuryThreshold: 100,     // Treasury Threshold ($)
      alloc: {                    // Alokasi akun anak (total = 1.00)
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  // ── Parameter Fase 2 (TITAN CLUSTER) ──
  f2titan: {
    accounts: 10,                 // Jumlah Akun
    capitalPerAccount: 957.61,    // Modal/Akun ($) = modal akhir F1
    profitRate: 0.60,             // Profit/Hari (60%)
    idrRate: 18000,               // Rate IDR
    startDate: "2026-09-30",      // Tanggal mulai (Rabu, 30 Sep 2026)
    tradingDays: 20,              // 20 hari trading + 1 hari panen
    alloc: {                      // Alokasi profit (total = 1.00)
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    child: {
      mode: "fixed",              // modal tetap (Excel F2_AKUN_ANAK: $100), main penuh + panen
      asset: "BTC",
      profitRate: 0.20,
      modalAwal: 100,             // Modal Awal Akun Anak ($) — Excel E6
      treasuryThreshold: 100,
      alloc: {
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  // ── Parameter Fase 2 (STANDARD CLUSTER) ──
  f2std: {
    accounts: 10,
    capitalPerAccount: 957.61,
    profitRate: 0.50,             // Profit/Hari (50%)
    idrRate: 18000,
    startDate: "2026-09-30",
    tradingDays: 20,
    alloc: {
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    child: {
      mode: "fixed",
      asset: "BTC",
      profitRate: 0.20,
      modalAwal: 100,
      treasuryThreshold: 100,
      alloc: {
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  // ── Parameter Fase 2 (SAFE CLUSTER) ──
  f2safe: {
    accounts: 10,
    capitalPerAccount: 957.61,
    profitRate: 0.40,             // Profit/Hari (40%)
    idrRate: 18000,
    startDate: "2026-09-30",
    tradingDays: 20,
    alloc: {
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    child: {
      mode: "fixed",
      asset: "BTC",
      profitRate: 0.20,
      modalAwal: 100,
      treasuryThreshold: 100,
      alloc: {
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  // ── Parameter Fase 3 (TITAN CLUSTER — FINAL PUSH) ──
  f3titan: {
    accounts: 10,
    capitalPerAccount: 5000,      // Modal/Akun ($) — fresh capital F3
    profitRate: 0.30,             // Profit/Hari (30%)
    idrRate: 18000,
    startDate: "2026-10-29",      // Tanggal mulai (Kamis, 29 Okt 2026)
    tradingDays: 20,
    alloc: {
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    child: {
      mode: "fixed",
      asset: "BTC",
      profitRate: 0.20,
      modalAwal: 100,
      treasuryThreshold: 100,
      alloc: {
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  // ── Parameter Fase 3 (SAFE CLUSTER — FINAL PUSH) ──
  f3safe: {
    accounts: 10,
    capitalPerAccount: 5000,
    profitRate: 0.30,
    idrRate: 18000,
    startDate: "2026-10-29",
    tradingDays: 20,
    alloc: {
      compound: 0.35,
      wdPribadi: 0.50,
      wdOps: 0.05,
      wdDarurat: 0.05,
      treasury: 0.05,
    },
    child: {
      mode: "fixed",
      asset: "BTC",
      profitRate: 0.20,
      modalAwal: 100,
      treasuryThreshold: 100,
      alloc: {
        compound: 0.35,
        wdPribadi: 0.50,
        wdOps: 0.05,
        wdDarurat: 0.05,
        treasury: 0.05,
      },
    },
  },
  updatedAt: null,
  updatedBy: null,
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
      // deep merge default biar field baru tetap ada walau config lama
      _cache = mergeDeep(structuredClone(DEFAULTS), raw);
      return _cache;
    }
  } catch (e) {
    console.error("[roadmapStore] Gagal baca config:", e.message);
  }
  _cache = structuredClone(DEFAULTS);
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[roadmapStore] GAGAL simpan:", e.message);
  }
}

function mergeDeep(base, extra) {
  const out = { ...base };
  for (const k of Object.keys(extra || {})) {
    if (
      extra[k] &&
      typeof extra[k] === "object" &&
      !Array.isArray(extra[k]) &&
      base[k] &&
      typeof base[k] === "object" &&
      !Array.isArray(base[k])
    ) {
      out[k] = mergeDeep(base[k], extra[k]);
    } else {
      out[k] = extra[k];
    }
  }
  return out;
}

export function getRoadmapConfig() {
  return load();
}

/** Fase yang didukung untuk update parsial. */
export const ROADMAP_PHASES = ["f1", "f2titan", "f2std", "f2safe", "f3titan", "f3safe"];

/**
 * Validasi SATU fase (objek { accounts, capitalPerAccount, profitRate, ... }).
 * Mengembalikan array error (kosong = valid).
 */
function validatePhase(phase) {
  const numOk = (v, min = 0, max = Infinity) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

  const errors = [];
  if (!numOk(phase?.accounts, 1, 100000)) errors.push("Jumlah akun wajib 1–100.000");
  if (!numOk(phase?.capitalPerAccount, 1, 1e9)) errors.push("Modal/akun wajib ≥ $1");
  if (!numOk(phase?.profitRate, 0, 1)) errors.push("Profit/hari wajib 0–100%");
  if (!numOk(phase?.idrRate, 1, 1e9)) errors.push("Rate IDR wajib angka positif");
  if (!numOk(phase?.tradingDays, 1, 365)) errors.push("Hari trading wajib 1–365");
  if (!phase?.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(phase.startDate)) {
    errors.push("Tanggal mulai wajib format YYYY-MM-DD");
  }

  const allocTotal =
    (phase?.alloc?.compound || 0) +
    (phase?.alloc?.wdPribadi || 0) +
    (phase?.alloc?.wdOps || 0) +
    (phase?.alloc?.wdDarurat || 0) +
    (phase?.alloc?.treasury || 0);
  if (Math.abs(allocTotal - 1) > 0.001) {
    errors.push("Total alokasi akun utama harus 100%");
  }

  const cAllocTotal =
    (phase?.child?.alloc?.compound || 0) +
    (phase?.child?.alloc?.wdPribadi || 0) +
    (phase?.child?.alloc?.wdOps || 0) +
    (phase?.child?.alloc?.wdDarurat || 0) +
    (phase?.child?.alloc?.treasury || 0);
  if (Math.abs(cAllocTotal - 1) > 0.001) {
    errors.push("Total alokasi akun anak harus 100%");
  }
  return errors;
}

/**
 * Update parsial konfigurasi roadmap (satu fase atau lebih) + validasi.
 * Body contoh: { f1: { accounts: 100 } } atau { f2titan: { profitRate: 0.5 } }.
 * Hanya kunci fase yang ADA di partial yang divalidasi & diubah.
 */
export function updateRoadmapConfig(partial, updatedBy) {
  const current = load();
  const merged = mergeDeep(structuredClone(current), partial || {});

  const errors = [];
  for (const key of ROADMAP_PHASES) {
    if (partial && partial[key]) {
      errors.push(...validatePhase(merged[key]).map((e) => `${key}: ${e}`));
    }
  }
  if (errors.length) return { ok: false, error: errors.join("; ") };

  merged.updatedAt = new Date().toISOString();
  merged.updatedBy = updatedBy || "admin";
  _cache = merged;
  persist(merged);
  const changed = ROADMAP_PHASES.filter((k) => partial && partial[k]);
  console.log(
    `[roadmapStore] Konfigurasi roadmap diubah oleh ${merged.updatedBy}: fase ${changed.join(",")}`
  );
  return { ok: true, config: merged };
}

/** Reset ke default Excel (semua fase). */
export function resetRoadmapConfig() {
  _cache = structuredClone(DEFAULTS);
  _cache.updatedAt = new Date().toISOString();
  _cache.updatedBy = "system";
  persist(_cache);
  return _cache;
}
