import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllZones, addZone } from '@/lib/zoneStore';

async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return await verifySessionToken(token);
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json({ zones: getAllZones() });
}

export async function POST(req) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const record = addZone(body.label);
    return Response.json({ status: 'ok', zone: record });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
