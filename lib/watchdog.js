/**
 * lib/watchdog.js
 * WATCHDOG ENGINE (22 Agu 2026 — whitelabel-friendly)
 * ===================================================
 * Mesin monitoring otomatis yang JALAN DI DALAM CC (tanpa cron server):
 *  - Cek tiap N detik apakah akun EA masih kirim data (lastUpdate).
 *  - Kalau lewat ambang staleMinutes → kirim alert Telegram.
 *  - Kalau kembali online → kirim notif pulih (opsional).
 *  - Cooldown re-alert supaya tidak spam.
 *  - Semua config dari data/watchdog_config.json (dashboard /monitoring).
 *
 * Scheduler dipasang di instrumentation.js (register saat server start)
 * — TIDAK numpang route /api/ingest, jadi tetap hidup walau EA diam.
 */
import fs from "fs";
import path from "path";
import { getWatchdogConfigFresh } from "./watchdogStore";
import { getAllAccountsWithId } from "./accountStore";
import { sendTelegramAlert } from "./telegramAlert";

const LOG_PATH =
  process.env.WATCHDOG_LOG_PATH ||
  path.join(process.cwd(), "data", "watchdog_log.jsonl");

// State in-memory per akun: { wasStale, lastAlertAt }
const _state = new Map();

// ─── Logging ────────────────────────────────────────────────────────────

function appendLog(entry) {
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry });
    fs.appendFileSync(LOG_PATH, line + "\n", "utf-8");
    // Rotasi sederhana: kalau > 2000 baris, sisakan 1000 terakhir.
    try {
      const stat = fs.statSync(LOG_PATH);
      if (stat.size > 1_500_000) {
        const lines = fs.readFileSync(LOG_PATH, "utf-8").split("\n").filter(Boolean);
        if (lines.length > 2000) {
          fs.writeFileSync(LOG_PATH, lines.slice(-1000).join("\n") + "\n", "utf-8");
        }
      }
    } catch (_) { /* abaikan */ }
  } catch (e) {
    console.error("[watchdog] Gagal tulis log:", e.message);
  }
}

export function getWatchdogLog(limit = 50) {
  try {
    if (!fs.existsSync(LOG_PATH)) return [];
    const lines = fs.readFileSync(LOG_PATH, "utf-8").split("\n").filter(Boolean);
    return lines.slice(-limit).map((l) => {
      try { return JSON.parse(l); } catch { return { raw: l }; }
    });
  } catch (e) {
    console.error("[watchdog] Gagal baca log:", e.message);
    return [];
  }
}

// ─── Utilitas ───────────────────────────────────────────────────────────

function fmtDur(ms) {
  if (ms == null || Number.isNaN(ms)) return "?";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1 menit";
  if (m < 60) return `${m} menit`;
  return `${Math.floor(m / 60)} jam ${m % 60} mnt`;
}

function fmtUsd(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const n = Number(v);
  return `${n >= 0 ? "+" : "-"}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function resolveChatIds(cfg) {
  const fromCfg = (cfg.chatIds || [])
    .map((s) => String(s).trim())
    .filter(Boolean);
  if (fromCfg.length > 0) return fromCfg;
  // Fallback ke env TELEGRAM_CHAT_IDS (setting lama dari server)
  const fromEnv = (process.env.TELEGRAM_CHAT_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return fromEnv;
}

// ─── Satu siklus cek ────────────────────────────────────────────────────

let _lastCheckAt = null;

export function getLastCheckAt() {
  return _lastCheckAt;
}

export function runWatchdogCheck() {
  const cfg = getWatchdogConfigFresh();
  _lastCheckAt = new Date().toISOString();

  if (!cfg.enabled) {
    return { enabled: false, checked: 0, stale: 0, alerts: 0 };
  }

  const accounts = getAllAccountsWithId();
  const now = Date.now();
  const staleMs = (cfg.staleMinutes || 5) * 60 * 1000;
  const reAlertMs = (cfg.reAlertMinutes || 60) * 60 * 1000;
  let staleCount = 0;
  let alerts = 0;

  for (const acc of accounts) {
    // FIX (22 Agu 2026): getAllAccountsWithId() bisa mengembalikan accountId
    // kosong (publicView menimpa) — pakai fallback supaya akun tetap terdeteksi.
    const id = String(acc.accountId || acc.accSlot || acc.label || "");
    if (!id) continue;

    const lastUpdate = acc.lastUpdate;
    const hasData = typeof lastUpdate === "number" && lastUpdate > 0;
    const isStale = hasData && (now - lastUpdate) > staleMs;
    const prev = _state.get(id) || { wasStale: false, lastAlertAt: 0 };

    if (!hasData) {
      // Akun terdaftar tapi belum pernah kirim — diam, bukan stale.
      continue;
    }

    if (isStale) {
      staleCount++;
      const shouldAlert =
        cfg.alertOnStale &&
        (!prev.wasStale || now - prev.lastAlertAt > reAlertMs);

      if (shouldAlert) {
        const minutes = Math.floor((now - lastUpdate) / 60000);
        const label = acc.label || acc.accountId || id;
        const msg =
          `🔴 <b>EA BERHENTI LAPOR</b>\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `Akun: <b>${label}</b>\n` +
          `ID: <code>${id}</code>\n` +
          `Terakhir kirim data: <b>${fmtDur(now - lastUpdate)} lalu</b>\n` +
          `Ambang: ${cfg.staleMinutes} menit\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `💡 Cek: MT5 masih terbuka? EA masih di chart? Koneksi internet?\n` +
          `📅 ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB`;
        try {
          sendTelegramAlert(msg, resolveChatIds(cfg));
          appendLog({
            type: "stale",
            accountId: id,
            label,
            minutes,
            message: msg,
          });
          alerts++;
        } catch (e) {
          console.error("[watchdog] Gagal kirim alert stale:", e.message);
        }
        prev.lastAlertAt = now;
      }
      prev.wasStale = true;
    } else {
      // Kembali online — notif pulih kalau sebelumnya stale
      if (prev.wasStale && cfg.alertOnRecover) {
        const label = acc.label || acc.accountId || id;
        const msg =
          `🟢 <b>EA KEMBALI ONLINE</b>\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `Akun: <b>${label}</b>\n` +
          `ID: <code>${id}</code>\n` +
          `Bal: ${fmtUsd(acc.bal)} · Floating: ${fmtUsd(acc.flt)}\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `✅ Data masuk kembali.\n` +
          `📅 ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB`;
        try {
          sendTelegramAlert(msg, resolveChatIds(cfg));
          appendLog({ type: "recover", accountId: id, label, message: msg });
          alerts++;
        } catch (e) {
          console.error("[watchdog] Gagal kirim alert recover:", e.message);
        }
      }
      prev.wasStale = false;
    }

    _state.set(id, prev);
  }

  return { enabled: true, checked: accounts.length, stale: staleCount, alerts };
}

// ─── Kirim notifikasi uji (dari dashboard) ──────────────────────────────

export async function sendWatchdogTest() {
  const cfg = getWatchdogConfigFresh();
  const chatIds = resolveChatIds(cfg);
  const msg =
    `✅ <b>NOTIFIKASI BERHASIL!</b>\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `Command Center berhasil mengirim pesan ke Telegram.\n` +
    `Monitoring aktif — EA yang berhenti lapor akan di-notifikasi di sini.\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `🕐 ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB`;
  const sentTo = await sendTelegramAlert(msg, chatIds);
  appendLog({ type: "test", chatIds, message: msg });
  return { sentTo, chatIds };
}

// ─── Scheduler (dipanggil instrumentation.js) ───────────────────────────

let _timerStarted = false;

export function startWatchdogScheduler() {
  if (_timerStarted) return;
  _timerStarted = true;
  setInterval(() => {
    try {
      runWatchdogCheck();
    } catch (e) {
      console.error("[watchdog] Error siklus cek:", e.message);
    }
  }, 60 * 1000);
  console.error("[watchdog] ✅ Scheduler monitoring AKTIF (independen dari EA).");
}
