import { generateCaptcha } from '@/lib/captcha';

// FIX (11 Agu 2026, audit tambahan): route GET captcha WAJIB dynamic.
// Tanpa `force-dynamic`, Next.js meng-cache route handler GET statis saat
// build → SEMUA user dapat token captcha yang SAMA → captcha bisa
// di-bypass (jawaban sama untuk semua). Dengan dynamic, generateCaptcha()
// jalan tiap request → token unik per user + secret file dibuat di volume.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { token, question } = generateCaptcha();
  return Response.json({ token, question, loadedAt: Date.now() });
}
