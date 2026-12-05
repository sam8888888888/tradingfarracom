/**
 * REVOCATION STORE — pencabutan sesi (audit login 5 Des 2026)
 * ============================================================
 * Masalah yang diperbaiki: logout dulu hanya menghapus cookie di browser.
 * Token yang sudah "dicuri" (mis. dari mesin publik) tetap SAH sampai
 * kadaluarsa 12 jam. Sekarang logout menyimpan hash SHA-256 token + exp ke
 * data/revoked_sessions.json, dan verifySessionToken menolaknya.
 *
 * Pemasangan checker:
 *   - instrumentation.js (register) & lib/auth.js → globalThis.__CC_REVOKED__
 *     (runtime Node — semua route API & halaman server ikut menolak)
 *   - middleware.js (Edge, tanpa fs) → GET /api/auth/session-revoked
 *
 * File ini NODE-ONLY (fs/crypto) — JANGAN di-import dari middleware.js.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const FILE = path.join(process.cwd(), 'data', 'revoked_sessions.json');
const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000; // sama dengan masa berlaku sesi

let cache = null;
let cacheMtime = -1;

function load() {
  try {
    const st = fs.statSync(FILE);
    if (cache && st.mtimeMs === cacheMtime) return cache;
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
    cache = raw;
    cacheMtime = st.mtimeMs;
    return raw;
  } catch {
    cache = null;
    cacheMtime = -1;
    return {};
  }
}

function save(obj) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(obj));
    cache = obj;
    try { cacheMtime = fs.statSync(FILE).mtimeMs; } catch { cacheMtime = -1; }
  } catch (e) {
    console.error('[revokedStore] gagal simpan:', e.message);
  }
}

function prune(obj) {
  const now = Date.now();
  for (const k of Object.keys(obj)) {
    if (!obj[k] || obj[k] < now) delete obj[k];
  }
  return obj;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/** Cabut token (dipanggil saat logout). expMs = kadaluarsa asli token. */
export function revokeToken(token, expMs) {
  if (!token || typeof token !== 'string') return;
  const obj = prune(load());
  const exp = Number(expMs);
  obj[hashToken(token)] = exp > Date.now() ? exp : Date.now() + DEFAULT_TTL_MS;
  save(obj);
}

/** true kalau token sudah pernah di-logout. */
export function isRevoked(token) {
  if (!token || typeof token !== 'string') return false;
  const obj = load();
  const exp = obj[hashToken(token)];
  if (!exp) return false;
  if (exp < Date.now()) {
    delete obj[hashToken(token)];
    save(obj);
    return false;
  }
  return true;
}

/** Pasang pemeriksa ke globalThis (dipanggil instrumentation.js & lib/auth.js). */
export function installRevocation() {
  globalThis.__CC_REVOKED__ = isRevoked;
}
