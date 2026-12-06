import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = process.env.UPLOADS_DIR || path.join(process.cwd(), 'data', 'uploads');

const CONTENT_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  // FIX (11 Agu 2026, M9): svg dihapus dari serve — SVG tidak lagi
  // diizinkan upload (stored XSS risk). Konten lama .svg tetap 404.
};

/**
 * Serve file logo dari disk. Endpoint PUBLIK (tidak perlu login) —
 * logo memang harus tampil di halaman login juga (sebelum user
 * masuk), jadi sengaja tidak ada requireAdmin/requireAuth di sini.
 * FIX (11 Agu 2026, M9): tambah X-Content-Type-Options: nosniff —
 * browser tidak akan menebak MIME (mencegah SVG/script di-render
 * sebagai HTML oleh browser lama).
 */
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const filename = (await params).filename;

  // Cegah path traversal — cuma boleh nama file polos, tanpa slash/titik-titik
  // FIX (11 Agu 2026, M9): ekstensi svg dihapus dari whitelist.
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(filename)) {
    return new Response('Invalid filename', { status: 400 });
  }

  const filePath = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return new Response('Not found', { status: 404 });
  }

  const ext = filename.split('.').pop();
  const buffer = fs.readFileSync(filePath);

  return new Response(buffer, {
    status: 200,
    headers: {
      'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
