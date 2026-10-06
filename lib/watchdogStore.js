/**
 * lib/watchdogStore.js
 * WATCHDOG CONFIG STORE (22 Agu 2026 — whitelabel-friendly)
 * =========================================================
 * Config monitoring & notifikasi tersimpan di data/watchdog_config.json
 * (volume Docker → ikut backup/restore). Semua bisa diatur dari halaman
 * dashboard /monitoring — user whitelabel TIDAK perlu sentuh server/cron.
 *
 * DEFAULTS ramah awam: monitoring nyala otomatis, chat ID fallback ke env
 * TELEGRAM_CHAT_IDS (kalau user belum isi), ambang stale 5 menit.
 */
import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.WATCHDOG_CONFIG_PATH ||
  path.join(process.cwd(), "data", "watchdog_config.json");

const DEFAULTS = {
  // ── MASTER SWITCH ────────────────────────────────────────
  // true = monitoring aktif (default). User bisa matikan dari dashboard.
  enabled: true,

  // ── TUJUAN NOTIFIKASI TELEGRAM ───────────────────────────
  // Daftar chat ID, pisah koma. KOSONG = pakai env TELEGRAM_CHAT_IDS.
  // Contoh: -1004367839725 (grup) atau 857988821 (DM pribadi).
  chatIds: [],

  // ── AMBANG "EA BERHENTI LAPOR" ───────────────────────────
  // Menit tanpa data sebelum sebuah akun dianggap BERHENTI.
  staleMinutes: 5,

  // ── INTERVAL CEK (detik) ─────────────────────────────────
  checkIntervalSec: 60,

  // ── JENIS ALERT ──────────────────────────────────────────
  alertOnStale: true,      // alert saat EA berhenti lapor
  alertOnRecover: true,    // alert saat EA kembali online
  alertOnBalanceChange: true, // alert saat balance/floating berubah signifikan (future)

  // ── POST-MORTEM HARIAN (05:00) ───────────────────────────
  dailyPostMortem: true,   // kirim ringkasan harian (independen dari EA)
  postMortemHour: 5,
  postMortemMinute: 0,

  // ── RE-ALERT COOLDOWN ────────────────────────────────────
  // Kalau EA sudah stale, berapa menit sekali alert diulang?
  // 0 = sekali saja sampai pulih.
  reAlertMinutes: 60,
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      _cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) };
      return _cache;
    }
  } catch (e) {
    console.error("[watchdogStore] Gagal baca watchdog_config.json:", e.message);
  }
  _cache = { ...DEFAULTS };
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[watchdogStore] GAGAL simpan:", e.message);
  }
}

export function getWatchdogConfig() {
  return load();
}

// Baca langsung dari disk (tanpa cache) — dipakai watchdog loop & API
// supaya perubahan dari dashboard langsung berlaku tanpa restart.
export function getWatchdogConfigFresh() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
      return { ...DEFAULTS, ...raw };
    }
  } catch (e) {
    console.error("[watchdogStore] Gagal baca (fresh):", e.message);
  }
  return { ...DEFAULTS };
}

export function updateWatchdogConfig(partial) {
  const current = load();
  _cache = { ...current, ...partial };
  persist(_cache);
  return _cache;
}
