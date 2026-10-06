import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const SETTINGS_PATH =
  process.env.SETTINGS_DATA_PATH ||
  path.join(process.cwd(), "data", "settings.json");

const DEFAULTS = {
  // ── BRANDING ──────────────────────────────────────────────
  companyName:    "SAM Capital Group",
  companyAddress: "",          // alamat lengkap — muncul di header tengah
  companyCity:    "Kuala Lumpur",
  companyCountry: "Malaysia",
  footerYear:     new Date().getFullYear(),
  logoUrl:        "",          // URL logo — kalau kosong pakai icon ⚡
  headerTitle:    "SAM CAPITAL GROUP COMMAND CENTER",  // legacy — masih dipakai di beberapa tempat
  // WHITE LABEL (5 Agu 2026, permintaan Boss — dijual white label):
  // nama direktur — dipakai footer laporan "Disusun oleh {directorName}".
  // Bisa diisi sendiri oleh user/pembeli. Default = pemilik.
  directorName:   "Dato' Dr. Haji Sami'an, M.B.A",

  // ── HOME BASE (5 Agu 2026, permintaan Boss — header jam) ─────
  // Kota pertama di World Clock = home base user/pembeli. Bisa
  // diganti sesuai lokasi & timezone dia (mis. India → Asia/Kolkata,
  // Fiji → Pacific/Fiji, Afrika → Africa/Johannesburg, dst).
  homebaseLabel: "Jakarta",
  homebaseTz:    "Asia/Jakarta",

  // ── LANDING PAGE AFFILIATE (11 Agu 2026, permintaan Boss) ────
  // Link affiliate pemilik CC (contoh: https://thedonlabs.com/go/NAMA?next=/produk).
  // Dimasukkan dari Settings (admin) → tombol Order Now kanan atas
  // & CTA Buy Now di landing page memakai link ini → pembeli lewat
  // link itu = komisi untuk pemilik. Kosong = fallback ke thedonlabs.com/produk.
  affiliateLink: "",

  // ── ZONA / REGION ─────────────────────────────────────────
  zones: ["LD4", "LD6", "AMS", "FRA", "NY4", "SIN", "HKG", "TYO"],

  // ── SNAPSHOT ──────────────────────────────────────────────
  snapshotRetentionDays: 30,

  // ── PDF LAPORAN ───────────────────────────────────────────
  reportLogoUrl: "",   // URL logo untuk PDF — terpisah supaya bisa pakai versi dengan background
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      _cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf-8")) };
      return _cache;
    }
  } catch (e) {
    console.error("[settingsStore] Gagal baca settings.json:", e.message);
  }
  _cache = { ...DEFAULTS };
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
    safeWriteFile(SETTINGS_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[settingsStore] GAGAL simpan:", e.message);
  }
}

export function getSettings() {
  return load();
}

// FIX (11 Agu 2026, audit landing): Next.js standalone punya instance
// module TERPISAH per route bundle — _cache di sini tidak sinkron antar
// route (pola sama seperti bug captcha K2). Untuk API yang butuh nilai
// PALING BARU (mis. /api/public/affiliate yang dibaca landing page),
// baca file langsung tanpa cache supaya update dari /api/settings
// langsung terlihat. Dipakai HANYA di route yang butuh freshness.
export function getSettingsFresh() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf-8"));
      return { ...DEFAULTS, ...raw };
    }
  } catch (e) {
    console.error("[settingsStore] Gagal baca settings.json (fresh):", e.message);
  }
  return { ...DEFAULTS };
}

export function updateSettings(partial) {
  const current = load();
  _cache = { ...current, ...partial };
  persist(_cache);
  return _cache;
}
