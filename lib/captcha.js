/**
 * CAPTCHA SEDERHANA BERLAPIS — TANPA API PIHAK KETIGA
 * =====================================================================
 * FIX (3 Agu 2026, atas permintaan Boss — bug forgot password):
 * SEBELUMNYA jawaban disimpan di Map dalam memori modul. Di Next.js
 * standalone, route yang berbeda bisa punya INSTANCE MODUL TERPISAH
 * (tree-shaking per route bundle) → token yang dibuat di GET /api/auth/
 * captcha TIDAK dikenal di POST /api/auth/forgot (token_invalid).
 *
 * SEKARANG: STATELESS — token berisi payload yang di-HMAC dengan
 * AUTH_SECRET (anti-tamper), jawaban TIDAK pernah dikirim ke client
 * (hanya hash-nya). Verifikasi murni dari token tanpa state server.
 *
 * 3 lapis pertahanan:
 * 1. Soal matematika acak + jawaban di-hash (SHA-256) di token
 * 2. HMAC signature (anti-tamper token)
 * 3. Time-check (submit terlalu cepat = bot) + honeypot
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const CAPTCHA_TTL_MS = 5 * 60 * 1000; // 5 menit
const MIN_SUBMIT_TIME_MS = 2000; // submit < 2 detik dari form dimuat = bot

// FIX (3 Agu 2026): JANGAN pakai process.env untuk secret lintas-route
// di Next.js standalone — env di-inline BERBEDA antar route bundle saat
// build (captcha vs forgot) → token dibuat dgn secret A diverifikasi dgn
// secret B → selalu token_tampered.
//
// FIX (11 Agu 2026, audit Aaron — temuan K2): secret TIDAK lagi
// hardcoded di source code. Dipindah ke FILE data/.captcha_secret
// (volume Docker, mode 600) — dibuat otomatis saat pertama jalan.
// File dibaca konsisten oleh semua route bundle (sama seperti master
// key apiKeyStore), jadi tidak kena bug env inline, dan tidak ada
// secret statis di kode yang bisa dibaca dari repo/backup.
const CAPTCHA_SECRET_PATH = process.env.CAPTCHA_SECRET_PATH
  || path.join(process.cwd(), 'data', '.captcha_secret');

let captchaSecretCache = null;

function secret() {
  if (captchaSecretCache) return captchaSecretCache;
  try {
    if (fs.existsSync(CAPTCHA_SECRET_PATH)) {
      const raw = fs.readFileSync(CAPTCHA_SECRET_PATH, 'utf-8').trim();
      if (raw.length >= 32) {
        captchaSecretCache = raw;
        return raw;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(CAPTCHA_SECRET_PATH), { recursive: true });
    fs.writeFileSync(CAPTCHA_SECRET_PATH, generated, { encoding: 'utf-8', mode: 0o600 });
    captchaSecretCache = generated;
    console.log('[captcha] Secret file baru dibuat:', CAPTCHA_SECRET_PATH);
    return generated;
  } catch (e) {
    // Fallback darurat — hanya kalau file tidak bisa dibuat (jarang).
    // Nilai tetap konsisten per proses, cukup untuk anti-bot ringan.
    console.error('[captcha] Gagal akses secret file:', e.message);
    return 'cc-captcha-fallback-' + crypto.createHash('sha256').update(process.cwd()).digest('hex').slice(0, 24);
  }
}

// FIX (audit Aaron 5 Des 2026, #11): perbandingan konstan-waktu.
function eqStr(a, b) {
  const ba = Buffer.from(String(a ?? ""), "utf8");
  const bb = Buffer.from(String(b ?? ""), "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function sign(data) {
  return crypto.createHmac('sha256', secret()).update(data).digest('hex');
}

function b64encode(str) {
  return Buffer.from(str, 'utf-8').toString('base64url');
}

function b64decode(str) {
  return Buffer.from(str, 'base64url').toString('utf-8');
}

/**
 * Generate soal captcha baru. Return { token, question } —
 * "question" ditampilkan ke user, "token" dikirim balik saat submit.
 * Jawaban tidak pernah dikirim ke client — hanya SHA-256 hash-nya.
 */
export function generateCaptcha() {
  const a = Math.floor(Math.random() * 20) + 1;
  const b = Math.floor(Math.random() * 20) + 1;
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];

  let answer;
  if (op === '+') answer = a + b;
  else if (op === '-') answer = a - b;
  else answer = a * b;

  const salt = crypto.randomBytes(8).toString('hex');
  const exp = Date.now() + CAPTCHA_TTL_MS;
  const payload = {
    q: `${a} ${op} ${b} = ?`,
    ah: crypto.createHash('sha256').update(`${answer}:${salt}:${exp}`).digest('hex'),
    salt,
    exp,
  };
  const payloadStr = b64encode(JSON.stringify(payload));
  const token = `${payloadStr}.${sign(payloadStr)}`;
  return { token, question: payload.q };
}

/**
 * Verifikasi jawaban captcha murni dari token (stateless).
 * Return { ok, reason } — reason untuk debug/logging.
 */
export function verifyCaptcha({ token, userAnswer, honeypot, formLoadedAt }) {
  // 1. Honeypot — kalau terisi APAPUN, itu bot
  if (honeypot && honeypot.trim() !== '') {
    return { ok: false, reason: 'honeypot_triggered' };
  }

  // 2. Time-check — submit terlalu cepat dari form dimuat
  const elapsed = Date.now() - (formLoadedAt || 0);
  if (!formLoadedAt || elapsed < MIN_SUBMIT_TIME_MS) {
    return { ok: false, reason: 'submitted_too_fast' };
  }

  // 3. Format token: payload.signature
  if (typeof token !== 'string' || !token.includes('.')) {
    return { ok: false, reason: 'token_invalid_or_expired' };
  }
  const [payloadStr, sig] = token.split('.');
  const expectedSig = sign(payloadStr);
  if (!eqStr(sig, expectedSig)) {
    return { ok: false, reason: 'token_tampered' };
  }

  // 4. Parse payload
  let payload;
  try {
    payload = JSON.parse(b64decode(payloadStr));
  } catch {
    return { ok: false, reason: 'token_invalid_or_expired' };
  }

  // 5. Expired?
  if (Date.now() > payload.exp) {
    return { ok: false, reason: 'token_expired' };
  }

  // 6. Cek jawaban (hash ulang jawaban user + salt + exp)
  const computed = crypto.createHash('sha256').update(`${parseInt(userAnswer, 10)}:${payload.salt}:${payload.exp}`).digest('hex');
  if (computed !== payload.ah) {
    return { ok: false, reason: 'wrong_answer' };
  }

  return { ok: true };
}