/**
 * ADMIN — kelola daftar VPS (Tambah/Edit/Hapus)
 * =====================================================================
 * FIX (10 Jul 2026): endpoint ini HANYA boleh diakses role "admin".
 * FIX (12 Jul 2026, atas permintaan Boss): tambah PATCH untuk edit
 * nama VPS — sebelumnya cuma bisa tambah/hapus.
 */
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllVps, addVps, editVps, deleteVps } from '@/lib/vpsRegistry';
import { getAllBrokersInternal } from '@/lib/accountMapping';

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return Response.json({ vps: getAllVps() });
}

export async function POST(req) {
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
    const record = addVps(body.name);
    return Response.json({ status: 'ok', vps: record });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

export async function PATCH(req) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { id, name } = body;
  if (!id || !name) {
    return Response.json({ error: 'id dan name wajib diisi' }, { status: 400 });
  }
  try {
    const record = editVps(id, name);
    return Response.json({ status: 'ok', vps: record });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE(req) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { id, confirmName } = body;
  if (!id || !confirmName) {
    return Response.json({ error: 'id dan confirmName wajib diisi' }, { status: 400 });
  }

  const current = getAllVps().find((v) => v.id === id);
  if (!current) {
    return Response.json({ error: 'VPS tidak ditemukan' }, { status: 404 });
  }
  if (current.name !== confirmName.trim()) {
    return Response.json({ error: 'Konfirmasi nama VPS tidak cocok — penghapusan dibatalkan' }, { status: 400 });
  }

  const stillUsed = getAllBrokersInternal().filter((b) => b.vpsId === id);
  if (stillUsed.length > 0) {
    return Response.json(
      {
        error: `VPS ini masih dipakai ${stillUsed.length} broker (${stillUsed.map((b) => b.label).join(', ')}). Lepas assignment-nya dulu sebelum hapus VPS.`,
      },
      { status: 409 }
    );
  }

  try {
    deleteVps(id);
    return Response.json({ status: 'ok' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
