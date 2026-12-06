/**
 * API KEYS ENDPOINT
 * =====================================================================
 * GET    /api/settings/api-keys         → list semua key (masked)
 * POST   /api/settings/api-keys         → generate key baru
 * DELETE /api/settings/api-keys?id=xxx  → hapus key
 * PATCH  /api/settings/api-keys?id=xxx  → toggle aktif/nonaktif
 * 
 * Admin-only — semua endpoint butuh session valid dengan role admin.
 */

import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import {
  generateApiKey,
  listApiKeys,
  deleteApiKey,
  toggleApiKey,
  setExportEnabled,
} from '@/lib/apiKeyStore';

async function getAdminSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

// GET — list semua key (masked)
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const keys = listApiKeys();
    return Response.json({ keys });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// POST — generate key baru
export async function POST(req) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body = {};
  try { body = await req.json(); } catch {}

  const name = (body.name || 'API Key').slice(0, 100);

  try {
    // FIX (8 Sep 2026, audit real-money Aaron): key baru di UI = key EA
    // (ingest). Izin Export API TIDAK default — harus eksplisit
    // (exportEnabled: true) supaya key yang beredar di VPS broker tidak
    // bisa menarik seluruh data via /api/export/v1.
    const entry = generateApiKey(name, 'manager', '', body.exportEnabled === true);
    // Return full key HANYA sekali saat generate
    return Response.json({
      status: 'ok',
      message: 'API key berhasil dibuat. Salin key sekarang — tidak akan ditampilkan lagi.',
      key: entry,
    });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// DELETE — hapus key
export async function DELETE(req) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return Response.json({ error: 'id diperlukan' }, { status: 400 });

  try {
    deleteApiKey(id);
    return Response.json({ status: 'ok', message: 'API key dihapus.' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 404 });
  }
}

// PATCH — toggle aktif/nonaktif
export async function PATCH(req) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return Response.json({ error: 'id diperlukan' }, { status: 400 });

  let body = {};
  try { body = await req.json(); } catch {}

  try {
    // FIX (8 Sep 2026): PATCH bisa toggle isActive DAN/ATAU izin export.
    let updated;
    if (body.exportEnabled !== undefined) {
      updated = setExportEnabled(id, body.exportEnabled);
    } else {
      updated = toggleApiKey(id, body.isActive);
    }
    return Response.json({ status: 'ok', key: updated });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 404 });
  }
}
