/**
 * ADMIN — kelola daftar broker (Tambah/Edit/Hapus/Assign VPS)
 * =====================================================================
 * FIX (10 Jul 2026): endpoint ini HANYA boleh diakses role "admin".
 * FIX (12 Jul 2026, atas permintaan Boss): PATCH sekarang mendukung
 * edit penuh (label/serverLocation/region), bukan cuma assign VPS.
 * Dibedakan lewat isi body: kalau ada field 'vpsId' SAJA -> assign VPS
 * (perilaku lama, dipakai dropdown per baris). Kalau ada field lain
 * (label/serverLocation/region) -> edit penuh (dipakai modal Edit baru).
 */
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import {
  getAllBrokersForAdmin,
  addBroker,
  updateBroker,
  deleteBrokerBySlot,
  updateBrokerVps,
} from '@/lib/accountMapping';
import { removeAccount } from '@/lib/accountStore';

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
  return Response.json({ brokers: getAllBrokersForAdmin() });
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
    const record = addBroker(body);
    return Response.json({ status: 'ok', broker: record });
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
  const { slot, vpsId, label, serverLocation, region, isCent, isPropFirm } = body;
  if (typeof slot !== 'number') {
    return Response.json({ error: 'slot wajib diisi (angka)' }, { status: 400 });
  }

  try {
    // Kalau cuma vpsId yang dikirim (dan tidak ada field edit lain) ->
    // ini dari dropdown assign VPS per baris (perilaku lama).
    const isVpsOnlyUpdate = label === undefined && serverLocation === undefined && region === undefined
      && isCent === undefined && isPropFirm === undefined;

    if (isVpsOnlyUpdate) {
      const record = updateBrokerVps(slot, vpsId);
      return Response.json({ status: 'ok', broker: record });
    }

    const record = updateBroker(slot, { label, serverLocation, region, isCent, isPropFirm });
    return Response.json({ status: 'ok', broker: record });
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
  const { slot, confirmLabel } = body;
  if (typeof slot !== 'number' || !confirmLabel) {
    return Response.json({ error: 'slot dan confirmLabel wajib diisi' }, { status: 400 });
  }
  try {
    const accountId = deleteBrokerBySlot(slot, confirmLabel);
    removeAccount(accountId);
    return Response.json({ status: 'ok' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
