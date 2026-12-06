import { cookies } from 'next/headers';
import {
  verifyCredentials,
  createSessionToken,
  createTwoFactorTempToken,
  checkLockout,
  recordFailedAttempt,
  clearAttempts,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
} from '@/lib/auth';
import { ensureBootstrapSuperUser } from '@/lib/userStore';
import { getClientIp } from '@/lib/clientIp';

export async function POST(req) {
  // Migrasi otomatis Super User pertama dari .env kalau users.json
  // masih kosong (aman dipanggil berkali-kali, cuma jalan sekali beneran).
  await ensureBootstrapSuperUser();

  const ip = getClientIp(req);
  const ua = req.headers.get('user-agent') || '';

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { username, password } = body;
  if (typeof username !== 'string' || typeof password !== 'string') {
    return Response.json({ error: 'Username/password is required' }, { status: 400 });
  }

  // FIX (25 Agu 2026, #9 audit whale): IP whitelist — kalau aktif & IP
  // tidak terdaftar → tolak sebelum verifikasi apa pun.
  const { isIpAllowed } = await import('@/lib/securityStore');
  if (!isIpAllowed(ip)) {
    const { appendLoginAudit } = await import('@/lib/loginAuditStore');
    appendLoginAudit({ username, ip, ua, success: false, reason: 'IP_NOT_WHITELISTED' });
    return Response.json({ error: 'IP Anda tidak terdaftar pada whitelist keamanan.' }, { status: 403 });
  }

  const lockCheck = checkLockout(ip, username);
  if (lockCheck.locked) {
    const { appendLoginAudit } = await import('@/lib/loginAuditStore');
    appendLoginAudit({ username, ip, ua, success: false, reason: 'LOCKED', detail: `coba lagi ${lockCheck.remainingSec}s` });
    return Response.json(
      { error: `Terlalu banyak percobaan gagal. Coba lagi ${lockCheck.remainingSec} detik lagi.` },
      { status: 429 }
    );
  }

  // FIX (25 Agu 2026, audit #5): captcha PROGRESSIVE — setelah 2 percobaan
  // gagal dari IP yang sama dalam 15 menit, login wajib captcha. Login
  // normal (tanpa percobaan gagal) tetap TIDAK terganggu.
  const { getLoginAudit, appendLoginAudit: auditLoginAudit } = await import('@/lib/loginAuditStore');
  const recentFails = getLoginAudit({ limit: 500 }).filter(
    (l) => l.ip === ip && l.success === false && Date.now() - new Date(l.ts).getTime() < 15 * 60 * 1000
  ).length;
  if (recentFails >= 2) {
    const { verifyCaptcha } = await import('@/lib/captcha');
    const cap = verifyCaptcha({ token: body.captchaToken, userAnswer: body.captchaAnswer, honeypot: body.honeypot, formLoadedAt: body.formLoadedAt });
    if (!cap.ok) {
      auditLoginAudit({ username, ip, ua, success: false, reason: 'CAPTCHA_FAIL' });
      return Response.json({ error: 'Captcha validation failed. Silakan isi captcha dengan benar.' }, { status: 400 });
    }
  }

  const result = await verifyCredentials(username, password);
  if (!result) {
    recordFailedAttempt(ip, username);
    const { appendLoginAudit } = await import('@/lib/loginAuditStore');
    appendLoginAudit({ username, ip, ua, success: false, reason: 'BAD_CREDENTIALS' });
    return Response.json({ error: 'Invalid username or password' }, { status: 401 });
  }

  clearAttempts(ip, username);

  // FIX (25 Agu 2026, #9 2FA): kalau user aktif 2FA → minta kode dulu,
  // jangan langsung buat session penuh.
  const { readUsers } = await import('@/lib/userStore');
  const users = readUsers() || {};
  const user = users[result.username];
  if (user && user.twoFactorEnabled) {
    const tempToken = await createTwoFactorTempToken(result.username);
    return Response.json({ status: 'two_factor_required', twoFactorRequired: true, tempToken, username: result.username });
  }

  const token = await createSessionToken(result.role, result.username, result.sessionVersion || 0);
  (await cookies()).set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_MAX_AGE_SEC,
    path: '/',
  });
  // FIX (25 Agu 2026, #9 audit whale): catat login SUKSES (setelah 2FA lolos
  // juga dicatat di route 2fa verify — dua langkah = dua log: password ok + masuk).
  const { appendLoginAudit } = await import('@/lib/loginAuditStore');
  appendLoginAudit({ username: result.username, ip, ua, success: true, reason: 'PASSWORD_OK' });
  return Response.json({ status: 'ok', role: result.role });
}