import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { editZoneLabel, deleteZone } from '@/lib/zoneStore';
import { getRegionsByZone } from '@/lib/regionStore';

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function PATCH(req, { params }) {
  if (!(await requireAdmin())) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const record = editZoneLabel((await params).value, body.label);
    return Response.json({ status: 'ok', zone: record });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE(req, { params }) {
  if (!(await requireAdmin())) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const stillUsed = getRegionsByZone((await params).value);
  if (stillUsed.length > 0) {
    return Response.json(
      { error: `Zona ini masih dipakai ${stillUsed.length} region (${stillUsed.map((r) => r.label).join(', ')}). Pindahkan region itu dulu.` },
      { status: 409 }
    );
  }

  try {
    deleteZone((await params).value);
    return Response.json({ status: 'ok' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
