import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getSettings, updateSettings } from '@/lib/settingsStore';

async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return await verifySessionToken(token);
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // FIX (25 Agu 2026, privasi — permintaan Boss): pengaturan internal
  // (nama perusahaan, directorName, zona, homebase) HANYA untuk
  // admin/sekretaris. Investor/guest tidak boleh membacanya.
  if (session.role !== 'admin' && session.role !== 'sekretaris') {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }
  return Response.json({ settings: getSettings() });
}

export async function PATCH(req) {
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
    const updated = updateSettings(body);
    return Response.json({ status: 'ok', settings: updated });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
