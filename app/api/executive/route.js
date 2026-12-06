import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllAccountsWithId } from '@/lib/accountStore';
import { computeExecutiveMetrics } from '@/lib/executiveMetrics';

/**
 * GET /api/executive — CEO COCKPIT (24 Agu 2026)
 * KPI besar + equity curve historis + leaderboard EA + akun berisiko.
 * Admin & sekretaris.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const accounts = getAllAccountsWithId();
  const metrics = computeExecutiveMetrics(accounts);
  return NextResponse.json({ ok: true, ...metrics });
}
