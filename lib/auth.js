/**
 * AUTH — sistem login, 3 role: admin (Super User) / sekretaris / guest
 * =====================================================================
 * FIX (12 Jul 2026, atas permintaan Boss): user sekarang DINAMIS
 * (lib/userStore.js, users.json), bukan lagi 2 akun statis dari .env.
 * Super User pertama di-migrasi otomatis dari ADMIN_USERNAME/PASSWORD
 * lama (lihat userStore.ensureBootstrapSuperUser). Role baru
 * "sekretaris": lihat semua data (Kinerja/Ringkasan/Grafik/Laporan),
 * TIDAK bisa ubah broker/VPS/user (gerbang detail di middleware.js).
 *
 * KEAMANAN (dipertahankan dari versi sebelumnya):
 * 1. Session token = payload + signature HMAC-SHA256 — tamper terdeteksi.
 * 2. Cookie httpOnly + secure + sameSite=strict (di route login).
 * 3. Web Crypto API (bukan modul `crypto` Node) — WAJIB supaya jalan di
 *    Edge Runtime (middleware.js) maupun Node (route handler API),
 *    lihat penjelasan panjang di riwayat file ini sebelumnya soal bug
 *    500 Internal Server Error yang pernah terjadi.
 */
import { verifyUserCredentials } from './userStore';
// EDGE-SAFE (13 Okt 2026): bagian session (HMAC + token) pindah ke
// lib/session.js yang TIDAK meng-import userStore (fs/path). Middleware
// meng-import dari sana — lihat header lib/session.js untuk kronologi bug
// 500 (`__import_unsupported`) yang ditimbulkan rantai auth → userStore.
import {
  SESSION_MAX_AGE_SEC,
  SESSION_COOKIE_NAME,
  sign,
  safeCompare,
  b64urlEncode,
  b64urlDecode,
  createSessionToken,
  verifySessionToken,
} from './session';

export { SESSION_MAX_AGE_SEC, SESSION_COOKIE_NAME, createSessionToken, verifySessionToken };

const AUTH_SECRET = process.env.AUTH_SECRET || '';
if (!AUTH_SECRET) {
  console.warn('⚠️ AUTH_SECRET belum di-set — sistem login TIDAK AMAN!');
}

/** Return { username, role } atau null — sekarang baca dari userStore. */
export async function verifyCredentials(username, password) {
  return await verifyUserCredentials(username, password);
}

// createSessionToken + verifySessionToken sekarang di lib/session.js
// (edge-safe) dan di-re-export di atas.

// ── FIX (25 Agu 2026, #9 2FA): temp token "password OK, butuh kode 2FA"
//    Berlaku 5 menit, sekali pakai konsep (di route verify divalidasi + dihapus).
const TFA_TEMP_TTL_MS = 5 * 60 * 1000;
export async function createTwoFactorTempToken(username) {
  const exp = Date.now() + TFA_TEMP_TTL_MS;
  const payloadB64 = b64urlEncode(JSON.stringify({ purpose: '2fa', username, exp }));
  const signature = await sign(payloadB64);
  return `${payloadB64}.${signature}`;
}
export async function verifyTwoFactorTempToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, signature] = token.split('.');
  if (!payloadB64 || !signature) return null;
  const expectedSig = await sign(payloadB64);
  if (!safeCompare(signature, expectedSig)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(payloadB64));
    if (Date.now() > payload.exp || payload.purpose !== '2fa') return null;
    return { username: payload.username };
  } catch {
    return null;
  }
}

// ── Anti-bruteforce login (tidak berubah) ──
const attempts = new Map();
const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 20 * 60 * 1000;
export function checkLockout(ip, username) {
  const key = `${ip}:${username}`;
  const record = attempts.get(key);
  if (record?.lockedUntil && Date.now() < record.lockedUntil) {
    return { locked: true, remainingSec: Math.ceil((record.lockedUntil - Date.now()) / 1000) };
  }
  return { locked: false };
}
export function recordFailedAttempt(ip, username) {
  const key = `${ip}:${username}`;
  const record = attempts.get(key) || { count: 0 };
  record.count += 1;
  if (record.count >= MAX_ATTEMPTS) {
    record.lockedUntil = Date.now() + LOCKOUT_MS;
    record.count = 0;
  }
  attempts.set(key, record);
}
export function clearAttempts(ip, username) {
  attempts.delete(`${ip}:${username}`);
}

/**
 * Verifikasi session admin dari request object Next.js.
 * Dipakai oleh route.ts yang butuh proteksi admin.
 */
export async function verifyAdminSession(req) {
  const token = req.cookies?.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') {
    return { ok: false };
  }
  return { ok: true, user: session.username, role: session.role };
}

/**
 * FIX (5 Agu 2026, RBAC — adopsi nasehat "Analyst/Investor read-only"):
 * Verifikasi session TERLOGIN APAPUN (admin/sekretaris/guest).
 * Dipakai route READ-ONLY (audit trail, dsb) — eksekusi tetap wajib
 * verifyAdminSession.
 */
export async function verifyAnySession(req) {
  const token = req.cookies?.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return { ok: false };
  return { ok: true, user: session.username, role: session.role };
}

/**
 * FIX (11 Agu 2026, audit lanjutan Aaron — temuan H1): verifikasi session
 * STAFF (admin + sekretaris) — GUEST DITOLAK. Dipakai route yang menampilkan
 * data operasional internal (fees, hwm, friction, reconcile, portfolios,
 * broker-expense, swap-tracker, brokers/status) — guest hanya boleh lihat
 * dashboard dasar (summary/zones/settings branding), bukan data internal.
 * Mutasi (POST/PATCH/DELETE) tetap wajib verifyAdminSession.
 */
export async function verifyStaffSession(req) {
  const token = req.cookies?.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) {
    return { ok: false };
  }
  return { ok: true, user: session.username, role: session.role };
}
