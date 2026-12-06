import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { editRegion, deleteRegion } from '@/lib/regionStore';
import { getAllBrokersInternal } from '@/lib/accountMapping';

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function PATCH(req, { params }) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const record = editRegion((await params).value, { label: body.label, zoneValue: body.zoneValue });
    return Response.json({ status: 'ok', region: record });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE(req, { params }) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // FIX (Next 16): params = Promise — ambil di luar callback sync (.filter).
  const value = (await params).value;
  const stillUsed = getAllBrokersInternal().filter((b) => b.region === value);
  if (stillUsed.length > 0) {
    return Response.json(
      { error: `Region ini masih dipakai ${stillUsed.length} broker (${stillUsed.map((b) => b.label).join(', ')}). Pindahkan region broker itu dulu.` },
      { status: 409 }
    );
  }

  try {
    deleteRegion(value);
    return Response.json({ status: 'ok' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
