import { cookies } from 'next/headers';
import { verifyCaptcha } from '@/lib/captcha';
import { checkRateLimit, createResetToken } from '@/lib/passwordReset';
import { readUsers } from '@/lib/userStore';
import { sendTelegramAlert } from '@/lib/telegramAlert';
import { getClientIp } from '@/lib/clientIp';

/**
 * FORGOT PASSWORD / USERNAME — FIX (3 Agu 2026, atas permintaan Boss)
 * Endpoint publik (tidak butuh login) tapi dilindungi:
 *  - Captcha 3 lapis (soal matematika + honeypot + time-check)
 *  - Rate limit 5x/jam per IP (anti bot spammer)
 *  - Mode: "password" (default) / "username"
 *
 * CATATAN PENTING: Command Center belum punya SMTP, jadi reset token
 * dikirim ke ADMIN via Telegram (bukan email user). Alur:
 *   1. User lupa password -> isi username + captcha
 *   2. Server buat reset token + Telegram ke admin
 *   3. Admin reset password user (via Settings > Users)
 */
export const dynamic = "force-dynamic";

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { mode, identifier, captchaToken, captchaAnswer, honeypot, formLoadedAt } = body;
  const ip = getClientIp(req);

  // 1. Rate limit per IP
  const rate = checkRateLimit(ip);
  if (!rate.ok) {
    return Response.json(
      { error: `Too many attempts. Try again in ${rate.retryInMin} minute(s).` },
      { status: 429 }
    );
  }

  // 2. Validasi input
  if (typeof identifier !== 'string' || !identifier.trim()) {
    return Response.json({ error: 'Username/email is required.' }, { status: 400 });
  }

  // 3. Captcha wajib
  const cap = verifyCaptcha({ token: captchaToken, userAnswer: captchaAnswer, honeypot, formLoadedAt });
  if (!cap.ok) {
    return Response.json({ error: 'Captcha validation failed. Please try again.' }, { status: 400 });
  }

  // 4. Cari user (username ATAU email)
  const users = readUsers();
  const target = Object.values(users).find(
    (u) => u.username === identifier.trim() || (u.email && u.email.toLowerCase() === identifier.trim().toLowerCase())
  );

  // JANGAN bocorkan apakah user ada — selalu balas "ok" (anti user enumeration).
  if (target) {
    try {
      if (mode === 'username') {
        await sendTelegramAlert(
          `🔑 <b>Forgot Username Request</b>\n\n` +
          `Request from IP: ${ip}\n` +
          `Matched user: <b>${target.username}</b>\n` +
          `Email: ${target.email || '-'}`
        );
      } else {
        const token = createResetToken(target.username);
        await sendTelegramAlert(
          `🔐 <b>Forgot Password Request</b>\n\n` +
          `User: <b>${target.username}</b>\n` +
          `Reset token: <code>${token}</code>\n` +
          `Valid 30 minutes. Use at /reset (or Settings > Users to set manually).`
        );
      }
    } catch (e) {
      console.error('[forgot] Failed to send Telegram:', e.message);
    }
  }

  return Response.json({
    status: 'ok',
    message:
      'If the account exists, the administrator has been notified. Please contact your admin to reset access.',
  });
}
