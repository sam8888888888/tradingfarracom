import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';

/**
 * GET /api/auth/me — FIX (11 Agu 2026, gabung User+SuperAdmin).
 * Return username + role dari session aktif — dipakai SuperAdminTab
 * untuk tahu user login saat ini (supaya tidak bisa hapus/suspend
 * diri sendiri — anti lockout).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json({ username: session.username, role: session.role });
}
