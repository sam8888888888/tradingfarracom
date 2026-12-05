/**
 * USER STORE — database user dinamis (admin/sekretaris/guest), disk-backed
 * =====================================================================
 * Dibuat (12 Jul 2026, atas permintaan Boss): sebelumnya cuma 2 akun
 * statis dari .env.local. Sekarang Boss (Super User) bisa tambah/ubah/
 * hapus user kapan saja dari halaman Admin — penting untuk skenario
 * karyawan resign/dipecat, aksesnya bisa langsung dicabut tanpa perlu
 * SSH ke server.
 *
 * KEAMANAN: password di-hash pakai PBKDF2 (100.000 iterasi, salt acak
 * per-user) via Web Crypto API — BUKAN SHA-256 polos (rentan rainbow
 * table) dan BUKAN modul `crypto` Node (supaya konsisten jalan di Edge
 * Runtime maupun Node, sama seperti lib/auth.js).
 *
 * Super User pertama (isProtected: true) di-migrasi OTOMATIS dari
 * ADMIN_USERNAME/ADMIN_PASSWORD di .env.local saat pertama kali sistem
 * ini jalan — supaya Boss tidak pernah bisa terkunci dari akun sendiri.
 * User dengan isProtected: true TIDAK BISA dihapus atau diturunkan
 * role-nya dari admin.
 */
import fs from 'fs';
import path from 'path';
import { safeWriteFile } from "./atomicWrite";

const USERS_PATH = process.env.USERS_DATA_PATH || path.join(process.cwd(), 'data', 'users.json');
const VALID_ROLES = ['admin', 'sekretaris', 'guest', 'investor'];

function ensureDir() {
  const dir = path.dirname(USERS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  return bytes;
}

function randomSaltHex() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return bufferToHex(arr);
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = hexToBytes(saltHex);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bufferToHex(bits);
}

function safeCompare(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

export function readUsers() {
  try {
    if (!fs.existsSync(USERS_PATH)) return {};
    return JSON.parse(fs.readFileSync(USERS_PATH, 'utf-8'));
  } catch (e) {
    console.error('[userStore] Gagal baca users.json:', e.message);
    return {};
  }
}

function writeUsers(users) {
  ensureDir();
  try {
    if (fs.existsSync(USERS_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(USERS_PATH, USERS_PATH.replace('.json', `_backup_${ts}.json`));
    }
  } catch (e) {
    console.error('[userStore] Gagal backup users.json:', e.message);
  }
  safeWriteFile(USERS_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

/**
 * Dipanggil di tiap percobaan login (murah — cuma cek Object.keys.length
 * kalau sudah ada user, langsung skip). Kalau users.json masih kosong/
 * belum ada, migrasi Super User pertama dari .env.local.
 */
export async function ensureBootstrapSuperUser() {
  const users = readUsers();
  if (Object.keys(users).length > 0) return;

  const adminUser = process.env.ADMIN_USERNAME;
  const adminPass = process.env.ADMIN_PASSWORD;
  if (!adminUser || !adminPass) {
    console.warn('[userStore] users.json kosong & ADMIN_USERNAME/PASSWORD tidak ada di .env — login tidak akan bisa dipakai!');
    return;
  }

  const salt = randomSaltHex();
  const passwordHash = await hashPassword(adminPass, salt);
  users[adminUser] = {
    username: adminUser,
    email: process.env.ADMIN_EMAIL || '',
    fullName: 'Super User (Boss)',
    role: 'admin',
    passwordHash,
    salt,
    isProtected: true,
    createdAt: new Date().toISOString(),
  };
  writeUsers(users);
  console.log(`[userStore] Bootstrap Super User "${adminUser}" berhasil dibuat dari .env.local.`);
}

export function getAllUsersPublicView() {
  const users = readUsers();
  return Object.values(users)
    .map(({ passwordHash, salt, ...rest }) => rest)
    .sort((a, b) => a.username.localeCompare(b.username));
}

const DUMMY_SALT_HEX = 'a1f3c7e9b5d2'.repeat(6).slice(0, 64); // 64 hex, tetap
export async function verifyUserCredentials(username, password) {
  const users = readUsers();
  const user = users[username];
  if (!user) {
    // FIX (audit login 5 Des 2026): hitung PBKDF2 dengan salt tetap supaya
    // WAKTU BALAS user tak dikenal sama dengan user ada (anti enumeration
    // lewat timing). Hasil tetap null — tidak ada perubahan perilaku login.
    await hashPassword(password, DUMMY_SALT_HEX);
    return null;
  }
  // FIX (11 Agu 2026, gabung User+SuperAdmin — fitur SUSPEND): user yang
  // di-suspend TIDAK bisa login — verifikasi dijalankan dulu supaya tidak
  // membocorkan status suspend ke attacker (pesan error tetap "Invalid").
  const computedHash = await hashPassword(password, user.salt);
  if (!safeCompare(computedHash, user.passwordHash)) return null;
  if (user.suspended) return null;
  return { username: user.username, role: user.role, sessionVersion: user.sessionVersion || 0 };
}

export async function createUser({ username, email, fullName, role, password }) {
  if (!username || !password) throw new Error('Username dan password wajib diisi');
  // FIX (audit Aaron 5 Des 2026, #10): kebijakan password terpusat —
  // sebelumnya createUser hanya cek keberadaan (bisa 1 karakter),
  // sementara updateUser & wizard mewajibkan panjang berbeda.
  if (password.length < 8) throw new Error('Password minimal 8 karakter');
  if (!VALID_ROLES.includes(role)) throw new Error('Role tidak valid');

  const users = readUsers();
  if (users[username]) throw new Error('Username sudah dipakai');

  const salt = randomSaltHex();
  const passwordHash = await hashPassword(password, salt);
  users[username] = {
    username,
    email: email || '',
    fullName: fullName || '',
    role,
    passwordHash,
    salt,
    isProtected: false,
    // FIX (11 Agu 2026, gabung User+SuperAdmin): field suspend —
    // user di-suspend TIDAK bisa login (cek di auth).
    suspended: false,
    // FIX (audit Aaron #1): versi sesi — dinaikkan tiap perubahan kritis
    // (role/password/suspend/2FA) supaya semua sesi lama otomatis dicabut.
    sessionVersion: 0,
    createdAt: new Date().toISOString(),
  };
  writeUsers(users);
  return { username, email, fullName, role };
}

export async function updateUser(username, updates) {
  const users = readUsers();
  const user = users[username];
  if (!user) throw new Error('User tidak ditemukan');

  if (updates.email !== undefined) user.email = updates.email;
  if (updates.fullName !== undefined) user.fullName = updates.fullName;

  if (updates.role !== undefined) {
    if (!VALID_ROLES.includes(updates.role)) throw new Error('Role tidak valid');
    if (user.isProtected && updates.role !== 'admin') {
      throw new Error('Tidak bisa turunkan role Super User utama (proteksi anti-terkunci)');
    }
    user.role = updates.role;
  }

  if (updates.password) {
    if (updates.password.length < 8) throw new Error('Password minimal 8 karakter');
    const salt = randomSaltHex();
    user.passwordHash = await hashPassword(updates.password, salt);
    user.salt = salt;
  }

  // FIX (11 Agu 2026, gabung User+SuperAdmin): suspend/unsuspend.
  // Super User utama (isProtected) TIDAK bisa di-suspend (anti lockout).
  if (updates.suspended !== undefined) {
    if (user.isProtected && updates.suspended === true) {
      throw new Error('Super User utama tidak bisa di-suspend (proteksi anti-terkunci)');
    }
    user.suspended = updates.suspended === true;
  }

  // FIX (25 Agu 2026, #9 2FA): simpan secret & status 2FA.
  if (updates.twoFactorSecret !== undefined) user.twoFactorSecret = updates.twoFactorSecret;
  if (updates.twoFactorEnabled !== undefined) user.twoFactorEnabled = updates.twoFactorEnabled === true;

  // FIX (audit Aaron #8): catat counter TOTP terbesar yang sudah dipakai
  // (anti-replay) — BUKAN perubahan kritis, sesi tidak dicabut.
  if (updates.lastTotpCounter !== undefined) {
    user.lastTotpCounter = Math.max(user.lastTotpCounter || 0, updates.lastTotpCounter);
  }

  // FIX (audit Aaron 5 Des 2026, #1): perubahan kritis menaikkan
  // sessionVersion → SEMUA token sesi lama user ini jadi tidak sah
  // (dicek di /api/auth/session-revoked tiap request halaman).
  const kritis =
    updates.role !== undefined ||
    updates.password !== undefined ||
    updates.suspended !== undefined ||
    updates.twoFactorSecret !== undefined ||
    updates.twoFactorEnabled !== undefined;
  if (kritis) user.sessionVersion = (user.sessionVersion || 0) + 1;

  writeUsers(users);
  const { passwordHash, salt, ...publicView } = user;
  return publicView;
}

export function deleteUser(username) {
  const users = readUsers();
  const user = users[username];
  if (!user) throw new Error('User tidak ditemukan');
  if (user.isProtected) throw new Error('Super User utama tidak bisa dihapus (proteksi anti-terkunci)');
  delete users[username];
  writeUsers(users);
}

// Tambahan untuk SuperAdminTab — 28 Jul 2026
export function getAllUsers() {
  const users = readUsers();
  return Object.values(users).map(({ passwordHash, salt, ...u }) => u);
}