import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { b64urlDecode } from '@/lib/session';
// FIX (audit login 5 Des 2026): logout kini MENCABUT token di server —
// token yang dicuri tetap ditolak semua route sampai kadaluarsanya.
import { revokeToken } from '@/lib/revokedStore';

export const dynamic = "force-dynamic";

export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    let exp;
    try {
      const payloadB64 = String(token).split('.')[0];
      exp = JSON.parse(b64urlDecode(payloadB64)).exp;
    } catch { /* payload tidak terbaca → pakai TTL default di revokeToken */ }
    revokeToken(token, exp);
  }
  (await cookies()).delete(SESSION_COOKIE_NAME);
  return Response.json({ status: 'ok' });
}
