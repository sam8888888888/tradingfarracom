/**
 * PASSWORD RESET — FIX (3 Agu 2026, atas permintaan Boss)
 * Fitur lupa password / lupa username dengan proteksi spam:
 * - Rate limit per IP (5 percobaan / jam)
 * - Captcha 3 lapis (sudah ada lib/captcha.js)
 * - Reset token sekali pakai (TTL 30 menit) disimpan di file
 * - Notifikasi Telegram ke admin (bukan kirim email — CC belum punya SMTP)
 *
 * Alur forgot password:
 *   1. User isi username/email + captcha di halaman login
 *   2. POST /api/auth/forgot -> buat reset token + alert Telegram admin
 *   3. Admin dapat token via Telegram, reset password user
 *
 * Alur forgot username:
 *   1. User isi email + captcha
 *   2. POST /api/auth/forgot?mode=username -> alert Telegram admin
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const RESET_PATH = process.env.RESET_TOKENS_PATH || path.join(process.cwd(), 'data', 'reset_tokens.json');
const RESET_TTL_MS = 30 * 60 * 1000; // 30 menit
const MAX_ATTEMPTS_PER_IP = 5;
const WINDOW_MS = 60 * 60 * 1000; // 1 jam

// FIX (audit Aaron 5 Des 2026, #7): rate limit disimpan di FILE supaya
// tetap berlaku setelah restart/deploy — sebelumnya Map in-memory (hilang
// saat restart), tidak konsisten dengan lockout login yang sudah file.
const ATTEMPTS_PATH = process.env.RESET_ATTEMPTS_PATH || path.join(process.cwd(), 'data', 'reset_attempts.json');

function loadAttempts() {
  try {
    if (!fs.existsSync(ATTEMPTS_PATH)) return {};
    const data = JSON.parse(fs.readFileSync(ATTEMPTS_PATH, 'utf-8'));
    const now = Date.now();
    for (const [ip, rec] of Object.entries(data)) {
      if (!rec || typeof rec.windowStart !== 'number' || now - rec.windowStart > WINDOW_MS) delete data[ip];
    }
    return data;
  } catch { return {}; }
}

function saveAttempts(data) {
  try {
    fs.mkdirSync(path.dirname(ATTEMPTS_PATH), { recursive: true });
    fs.writeFileSync(ATTEMPTS_PATH, JSON.stringify(data), 'utf-8');
  } catch { /* disk penuh/ro: rate limit gagal-terbuka, jangan blokir fitur */ }
}

export function checkRateLimit(ip) {
  const now = Date.now();
  const attempts = loadAttempts();
  const rec = attempts[ip];
  if (!rec) {
    attempts[ip] = { count: 1, windowStart: now };
    saveAttempts(attempts);
    return { ok: true, remaining: MAX_ATTEMPTS_PER_IP - 1 };
  }
  if (rec.count >= MAX_ATTEMPTS_PER_IP) {
    const resetIn = Math.ceil((rec.windowStart + WINDOW_MS - now) / 60000);
    return { ok: false, remaining: 0, retryInMin: resetIn };
  }
  rec.count += 1;
  saveAttempts(attempts);
  return { ok: true, remaining: MAX_ATTEMPTS_PER_IP - rec.count };
}

function loadTokens() {
  try {
    if (!fs.existsSync(RESET_PATH)) return {};
    return JSON.parse(fs.readFileSync(RESET_PATH, 'utf-8'));
  } catch {
    return {};
  }
}

function saveTokens(data) {
  fs.mkdirSync(path.dirname(RESET_PATH), { recursive: true });
  fs.writeFileSync(RESET_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function cleanupExpired(tokens) {
  const now = Date.now();
  for (const [token, rec] of Object.entries(tokens)) {
    if (now - rec.createdAt > RESET_TTL_MS) delete tokens[token];
  }
}

export function createResetToken(username) {
  const tokens = loadTokens();
  cleanupExpired(tokens);
  const token = crypto.randomBytes(24).toString('hex');
  tokens[token] = { username, createdAt: Date.now(), used: false };
  saveTokens(tokens);
  return token;
}

export function verifyResetToken(token) {
  const tokens = loadTokens();
  const rec = tokens[token];
  if (!rec) return null;
  if (rec.used) return null;
  if (Date.now() - rec.createdAt > RESET_TTL_MS) {
    delete tokens[token];
    saveTokens(tokens);
    return null;
  }
  return rec.username;
}

export function consumeResetToken(token) {
  const tokens = loadTokens();
  const rec = tokens[token];
  if (!rec) return false;
  rec.used = true;
  saveTokens(tokens);
  return true;
}