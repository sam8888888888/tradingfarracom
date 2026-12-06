/**
 * /api/auth/2fa — TWO-FACTOR AUTHENTICATION (25 Agu 2026, #9)
 * GET  → { enabled } status 2FA user yang login
 * POST action "setup"  → buat secret baru + otpauth URL (belum aktif)
 * POST action "enable" → { code } verifikasi → aktifkan 2FA
 * POST action "disable"→ { code } verifikasi → nonaktifkan 2FA
 * POST action "verify" → { tempToken, code } → set session penuh (login step 2)
 * POST action "admin-reset" → admin reset 2FA user lain (tanpa kode)
 */
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME, createSessionToken, createTwoFactorTempToken, verifyTwoFactorTempToken, SESSION_MAX_AGE_SEC } from "@/lib/auth";
import { getAllUsers, readUsers, updateUser, verifyUserCredentials } from "@/lib/userStore";
import { generateSecret, verifyTotp, verifyTotpCount, otpauthUri } from "@/lib/totp";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export const runtime = "nodejs";

// ── FIX (8 Sep 2026, audit real-money Aaron): rate limit percobaan kode
//    TOTP. Sebelumnya kode 6 digit bisa ditebak tanpa batas dalam jendela
//    tempToken 5 menit (verify) / bebas (enable/disable). 5 gagal → lock 15 mnt.
// FIX (audit Aaron 5 Des 2026, #7): percobaan kode 2FA disimpan di FILE —
// sebelumnya Map in-memory hilang saat restart/deploy (lockout jadi reset
// sendiri). Pola sama dengan data/login_attempts.json.
const TFA_PATH = process.env.TFA_ATTEMPTS_PATH || path.join(process.cwd(), 'data', 'tfa_attempts.json');
const TFA_MAX_ATTEMPTS = 5;
const TFA_LOCK_MS = 15 * 60 * 1000;

function tfaLoad() {
  try {
    if (!fs.existsSync(TFA_PATH)) return {};
    const data = JSON.parse(fs.readFileSync(TFA_PATH, 'utf-8'));
    const now = Date.now();
    for (const [u, rec] of Object.entries(data)) {
      if (!rec || typeof rec.updatedAt !== 'number' || now - rec.updatedAt > 24 * 60 * 60 * 1000) delete data[u];
    }
    return data;
  } catch { return {}; }
}
function tfaSave(data) {
  try {
    fs.mkdirSync(path.dirname(TFA_PATH), { recursive: true });
    fs.writeFileSync(TFA_PATH, JSON.stringify(data), 'utf-8');
  } catch { /* gagal simpan = lockout gagal-terbuka, jangan blokir login */ }
}
function tfaLockCheck(username) {
  const rec = tfaLoad()[username];
  if (rec?.lockedUntil && Date.now() < rec.lockedUntil) {
    return { locked: true, remainingSec: Math.ceil((rec.lockedUntil - Date.now()) / 1000) };
  }
  return { locked: false };
}
function tfaRecordFail(username) {
  const data = tfaLoad();
  const rec = data[username] || { count: 0 };
  rec.count += 1;
  if (rec.count >= TFA_MAX_ATTEMPTS) {
    rec.lockedUntil = Date.now() + TFA_LOCK_MS;
    rec.count = 0;
  }
  rec.updatedAt = Date.now();
  data[username] = rec;
  tfaSave(data);
}
function tfaClear(username) {
  const data = tfaLoad();
  if (data[username]) {
    delete data[username];
    tfaSave(data);
  }
}

function getUserByUsername(username) {
  // PENTING (25 Agu 2026): getAllUsers() mengembalikan ARRAY — pakai
  // readUsers() (object {username: user}) untuk lookup cepat.
  const users = readUsers() || {};
  return users[username] || null;
}

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const user = getUserByUsername(session.username);
  return Response.json({ enabled: !!(user && user.twoFactorEnabled) });
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { action, code, tempToken, username: targetUsername } = body || {};
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  // ── VERIFY (login step 2) — pakai tempToken, belum ada session ──
  if (action === "verify") {
    const temp = await verifyTwoFactorTempToken(tempToken);
    if (!temp) return Response.json({ error: "Sesi 2FA kedaluwarsa — silakan login ulang" }, { status: 401 });
    const lock = tfaLockCheck(temp.username);
    if (lock.locked) {
      return Response.json({ error: `Terlalu banyak percobaan kode salah. Coba lagi ${lock.remainingSec} detik lagi.` }, { status: 429 });
    }
    const user = getUserByUsername(temp.username);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return Response.json({ error: "2FA tidak aktif untuk akun ini" }, { status: 400 });
    }
    // FIX (audit Aaron 5 Des 2026, #8): anti-replay — counter yang cocok
    // harus LEBIH BESAR dari terakhir tersimpan; satu kode TOTP hanya
    // berlaku satu kali selama jendela 30 detiknya.
    const matchedCounter = await verifyTotpCount(user.twoFactorSecret, code);
    const okCode = matchedCounter !== null && matchedCounter > (user.lastTotpCounter || 0);
    if (!okCode) {
      tfaRecordFail(temp.username);
      return Response.json({ error: "Kode verifikasi salah" }, { status: 401 });
    }
    tfaClear(temp.username);
    await updateUser(temp.username, { lastTotpCounter: matchedCounter });
    const fullToken = await createSessionToken(user.role || "guest", temp.username, user.sessionVersion || 0);
    (await cookies()).set(SESSION_COOKIE_NAME, fullToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      // FIX (8 Sep 2026): konsisten dgn login biasa (12 jam), bukan 14 hari.
      maxAge: SESSION_MAX_AGE_SEC,
      path: "/",
    });
    return Response.json({ ok: true, role: user.role || "guest", username: temp.username });
  }

  // ── Semua action lain butuh session ──
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  if (action === "setup") {
    const secret = generateSecret();
    await updateUser(session.username, { twoFactorSecret: secret, twoFactorEnabled: false });
    return Response.json({ ok: true, secret, otpauthUrl: otpauthUri(secret, session.username) });
  }

  if (action === "enable") {
    const user = getUserByUsername(session.username);
    if (!user?.twoFactorSecret) return Response.json({ error: "Jalankan setup dulu" }, { status: 400 });
    const lock = tfaLockCheck(session.username);
    if (lock.locked) return Response.json({ error: `Terlalu banyak percobaan. Coba lagi ${lock.remainingSec} detik lagi.` }, { status: 429 });
    const okCode = await verifyTotp(user.twoFactorSecret, code);
    if (!okCode) {
      tfaRecordFail(session.username);
      return Response.json({ error: "Kode verifikasi salah" }, { status: 401 });
    }
    tfaClear(session.username);
    await updateUser(session.username, { twoFactorEnabled: true });
    return Response.json({ ok: true, enabled: true });
  }

  if (action === "disable") {
    const user = getUserByUsername(session.username);
    if (!user?.twoFactorEnabled) return Response.json({ error: "2FA belum aktif" }, { status: 400 });
    const lock = tfaLockCheck(session.username);
    if (lock.locked) return Response.json({ error: `Terlalu banyak percobaan. Coba lagi ${lock.remainingSec} detik lagi.` }, { status: 429 });
    const okCode = await verifyTotp(user.twoFactorSecret, code);
    if (!okCode) {
      tfaRecordFail(session.username);
      return Response.json({ error: "Kode verifikasi salah" }, { status: 401 });
    }
    tfaClear(session.username);
    await updateUser(session.username, { twoFactorEnabled: false, twoFactorSecret: "" });
    return Response.json({ ok: true, enabled: false });
  }

  if (action === "admin-reset") {
    if (session.role !== "admin") return Response.json({ error: "Khusus admin" }, { status: 403 });
    if (!targetUsername) return Response.json({ error: "username wajib" }, { status: 400 });
    const target = getUserByUsername(targetUsername);
    if (!target) return Response.json({ error: "User tidak ditemukan" }, { status: 404 });
    // FIX (audit Aaron 5 Des 2026, #9): 2FA Super User TIDAK bisa dicabut
    // oleh admin lain — sesi admin yang dicuri tidak bisa melepas 2FA utama.
    if (target.isProtected) return Response.json({ error: "2FA Super User tidak bisa di-reset oleh admin" }, { status: 403 });
    await updateUser(targetUsername, { twoFactorEnabled: false, twoFactorSecret: "" });
    return Response.json({ ok: true, enabled: false });
  }

  return Response.json({ error: "Aksi tidak dikenal" }, { status: 400 });
}