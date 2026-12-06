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
import { verifyUserCredentials, readUsers } from './userStore';
// PENCABUTAN SESI (audit login 5 Des 2026): pasang pemeriksa token yang sudah
// di-logout ke globalThis supaya SEMUA pemanggil verifySessionToken (31 route
// API + halaman server) ikut menolak. Dipasang juga dari instrumentation.js.
import { installRevocation } from './revokedStore';
import fs from 'fs';
import path from 'path';
installRevocation();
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
  verifySessionToken as verifySessionTokenCore,
} from './session';

export { SESSION_MAX_AGE_SEC, SESSION_COOKIE_NAME, createSessionToken };

/**
 * FIX (audit Aaron 5 Des 2026, #1 — penutup jalur API):
 * verifySessionToken versi Node = core (HMAC + daftar logout) DITAMBAH
 * validasi sessionVersion user di userStore. Suspend / turun role / ganti
 * password / ganti 2FA menaikkan sv user → SEMUA token sesi lama otomatis
 * ditolak, baik lewat halaman (middleware Edge → /api/auth/session-revoked)
 * maupun lewat panggilan API langsung dengan cookie lama (jalur ini).
 *
 * Edge runtime TIDAK memakai fungsi ini — middleware.js tetap import
 * langsung dari lib/session.js (tanpa fs), lihat header file ini.
 * Kalau users.json tak terbaca, readUsers() → {} → user tak dikenal →
 * ditolak; verifikasi login memakai file yang sama, jadi keadaannya
 * konsisten (login baru pun akan gagal, bukan sesi mati sepihak).
 */
export async function verifySessionToken(token) {
  const session = await verifySessionTokenCore(token);
  if (!session) return null;
  const users = readUsers() || {};
  const user = users[session.username];
  if (!user) return null; // akun dihapus / file tak terbaca
  const current = user.sessionVersion || 0;
  const tokenSv = typeof session.sv === 'number' ? session.sv : 0;
  if (tokenSv !== current) return null; // sesi lama setelah perubahan kritis
  return session;
}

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

// ── Anti-bruteforce login (PERSISTEN — fix audit 5 Des 2026: dulu Map di
//    memori, hilang saat restart/deploy. Sekarang disimpan di
//    data/login_attempts.json, dibersihkan otomatis >24 jam.) ──
const LOCKOUT_FILE = path.join(process.cwd(), 'data', 'login_attempts.json');
const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 20 * 60 * 1000;
const STALE_MS = 24 * 60 * 60 * 1000;
function saveAttempts(m) {
  try {
    fs.mkdirSync(path.dirname(LOCKOUT_FILE), { recursive: true });
    fs.writeFileSync(LOCKOUT_FILE, JSON.stringify(m));
  } catch (e) {
    console.error('[auth] gagal simpan login_attempts:', e.message);
  }
}
function loadAttempts() {
  try {
    const m = JSON.parse(fs.readFileSync(LOCKOUT_FILE, 'utf8')) || {};
    const now = Date.now();
    let dirty = false;
    for (const k of Object.keys(m)) {
      const r = m[k];
      const active = r && r.lockedUntil && r.lockedUntil > now;
      const stale = !r || (now - (r.lastTs || 0) > STALE_MS && !active);
      if (stale) { delete m[k]; dirty = true; }
    }
    if (dirty) saveAttempts(m);
    return m;
  } catch {
    return {};
  }
}
export function checkLockout(ip, username) {
  const record = loadAttempts()[`${ip}:${username}`];
  if (record?.lockedUntil && Date.now() < record.lockedUntil) {
    return { locked: true, remainingSec: Math.ceil((record.lockedUntil - Date.now()) / 1000) };
  }
  return { locked: false };
}
export function recordFailedAttempt(ip, username) {
  const key = `${ip}:${username}`;
  const m = loadAttempts();
  const record = m[key] || { count: 0, lastTs: 0 };
  record.count += 1;
  record.lastTs = Date.now();
  if (record.count >= MAX_ATTEMPTS) {
    record.lockedUntil = Date.now() + LOCKOUT_MS;
    record.count = 0;
  }
  m[key] = record;
  saveAttempts(m);
}
export function clearAttempts(ip, username) {
  const m = loadAttempts();
  const key = `${ip}:${username}`;
  if (m[key]) {
    delete m[key];
    saveAttempts(m);
  }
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
