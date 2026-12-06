import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { migrateToZoneSystem } from '@/lib/migrateZones';

export const dynamic = "force-dynamic";

export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const log = migrateToZoneSystem();
    return Response.json({ status: 'ok', log });
  } catch (e) {
    console.error('Error migrasi zona:', e.message);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
