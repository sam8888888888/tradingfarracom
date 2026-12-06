import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { updateSettings } from '@/lib/settingsStore';

const UPLOAD_DIR = process.env.UPLOADS_DIR || path.join(process.cwd(), 'data', 'uploads');
// FIX (11 Agu 2026, audit lanjutan Aaron — temuan M9): HAPUS SVG dari
// allowed types — SVG bisa membawa script JS (stored XSS). Hanya raster
// aman (PNG/JPG/WEBP) yang diizinkan.
const ALLOWED_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB — cukup untuk logo, cegah upload file raksasa

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function POST(req) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('logo');

    if (!file || typeof file === 'string') {
      return Response.json({ error: 'Logo file is required' }, { status: 400 });
    }
    if (!ALLOWED_TYPES[file.type]) {
      return Response.json({ error: 'Unsupported file format (must be PNG/JPG/WEBP)' }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return Response.json({ error: 'Ukuran file maksimal 2MB' }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    const filename = `logo-${Date.now()}.${ext}`;

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);

    const logoUrl = `/api/settings/logo/${filename}`;
    updateSettings({ logoUrl });

    return Response.json({ status: 'ok', logoUrl });
  } catch (e) {
    // FIX (11 Agu 2026, audit lanjutan Aaron — temuan M10): JANGAN
    // bocorkan detail error (path internal, stack) ke client. Log detail
    // ke server, kirim pesan generik.
    console.error('Error upload logo:', e);
    return Response.json({ error: 'Gagal upload logo. Coba lagi atau hubungi admin.' }, { status: 500 });
  }
}
