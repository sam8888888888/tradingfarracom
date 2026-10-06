import { verifyCaptcha } from '@/lib/captcha';
import { checkRateLimit, verifyResetToken, consumeResetToken } from '@/lib/passwordReset';
import { readUsers, updateUser } from '@/lib/userStore';
import { getClientIp } from '@/lib/clientIp';

/**
 * RESET PASSWORD dengan token — FIX (3 Agu 2026, atas permintaan Boss)
 * Dipakai setelah admin menerima reset token via Telegram.
 * Juga dilindungi captcha + rate limit.
 */
export const dynamic = "force-dynamic";

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { token, newPassword, captchaToken, captchaAnswer, honeypot, formLoadedAt } = body;
  const ip = getClientIp(req);

  const rate = checkRateLimit(ip);
  if (!rate.ok) {
    return Response.json(
      { error: `Too many attempts. Try again in ${rate.retryInMin} minute(s).` },
      { status: 429 }
    );
  }

  if (typeof token !== 'string' || !token) {
    return Response.json({ error: 'Reset token is required.' }, { status: 400 });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return Response.json({ error: 'New password must be at least 8 characters.' }, { status: 400 });
  }

  const cap = verifyCaptcha({ token: captchaToken, userAnswer: captchaAnswer, honeypot, formLoadedAt });
  if (!cap.ok) {
    return Response.json({ error: 'Captcha validation failed. Please try again.' }, { status: 400 });
  }

  const username = verifyResetToken(token);
  if (!username) {
    return Response.json({ error: 'Reset token invalid or expired.' }, { status: 400 });
  }

  const users = readUsers();
  if (!users[username]) {
    return Response.json({ error: 'User not found.' }, { status: 400 });
  }

  await updateUser(username, { password: newPassword });
  consumeResetToken(token);

  return Response.json({ status: 'ok', message: 'Password updated. You can now sign in.' });
}
