/**
 * lib/smtpConfigStore.js
 * SETUP SMTP via UI (24 Agu 2026, permintaan Boss — "semua diatur dari
 * Pengaturan utama, jangan edit .env manual").
 *
 * Konfigurasi AWS SES SMTP disimpan di data/smtp_config.json (volume
 * Docker — persist lintas rebuild), bisa di-update dari halaman
 * Pengaturan tanpa SSH/restart.
 *
 * KEAMANAN: password TIDAK pernah dikembalikan ke UI — status publik
 * hanya memberitahu "sudah diisi / belum".
 */

import fs from "fs";
import path from "path";

const CONFIG_PATH =
  process.env.SMTP_CONFIG_PATH ||
  path.join(process.cwd(), "data", "smtp_config.json");

const DEFAULTS = {
  host: "email-smtp.us-east-1.amazonaws.com",
  port: 587,
  user: "",
  pass: "",
  fromEmail: "",
  fromName: "",
  updatedAt: null,
  updatedBy: null,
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
    console.error("[smtpConfigStore] Gagal baca config:", e.message);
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
    console.error("[smtpConfigStore] GAGAL simpan:", e.message);
  }
}

/** Full config (internal — jangan pernah kirim ke client). */
export function getSmtpConfig() {
  return load();
}

/** Status publik untuk UI — tanpa password. */
export function getSmtpPublicStatus() {
  const c = load();
  const configured = !!(c.user && c.pass && c.fromEmail);
  return {
    configured,
    hasUser: !!c.user,
    hasPass: !!c.pass,
    host: c.host || DEFAULTS.host,
    port: c.port || DEFAULTS.port,
    fromEmail: c.fromEmail || null,
    fromName: c.fromName || null,
    updatedAt: c.updatedAt,
    updatedBy: c.updatedBy,
  };
}

/**
 * Update parsial dari form Pengaturan.
 * pass: string baru → ganti; string kosong/undefined → pertahankan lama.
 * Return { ok, status?, error? }
 */
export function updateSmtpConfig(partial, updatedBy) {
  const current = load();
  const next = { ...current };

  if (partial.host !== undefined) {
    const host = String(partial.host || "").trim();
    if (!host.includes(".") || !host.includes("smtp")) {
      return { ok: false, error: "Host SMTP tidak valid (contoh: email-smtp.us-east-1.amazonaws.com)" };
    }
    next.host = host;
  }
  if (partial.port !== undefined) {
    const port = parseInt(partial.port, 10);
    if (!port || port < 1 || port > 65535) return { ok: false, error: "Port tidak valid (587 atau 465)" };
    next.port = port;
  }
  if (partial.user !== undefined) next.user = String(partial.user || "").trim();
  if (partial.pass !== undefined && String(partial.pass).length > 0) next.pass = String(partial.pass);
  if (partial.fromEmail !== undefined) next.fromEmail = String(partial.fromEmail || "").trim();
  if (partial.fromName !== undefined) next.fromName = String(partial.fromName || "").trim();

  if (next.user && next.pass && !next.fromEmail.includes("@")) {
    return { ok: false, error: "From Email harus alamat valid (terverifikasi di AWS SES)" };
  }

  next.updatedAt = new Date().toISOString();
  next.updatedBy = updatedBy || "admin";
  _cache = next; // FIX (24 Agu 2026): update cache in-memory — tanpa ini
                 // status tetap "belum diisi" walau sudah tersimpan di disk.
  persist(next);
  return { ok: true, status: getSmtpPublicStatus() };
}

/** Hapus semua kredensial (tombol reset). */
export function resetSmtpConfig() {
  _cache = { ...DEFAULTS, updatedAt: new Date().toISOString(), updatedBy: "admin" };
  persist(_cache);
  return getSmtpPublicStatus();
}
