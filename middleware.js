import { NextResponse } from 'next/server';
// EDGE-SAFE (13 Okt 2026): import dari lib/session.js, BUKAN '@/lib/auth'.
// '@/lib/auth' → './userStore' → `fs`/`path` (Node-only) bikin bundel Edge
// middleware gagal dimuat: TypeError "Cannot redefine property:
// __import_unsupported" → ERR_HTTP_HEADERS_SENT → semua rute dalam 500.
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/session';

// ============================================================
// MIDDLEWARE COMMAND CENTER — route aktif per 12 Okt 2026
// (pembersihan halaman lama: /admin*, /cockpit, /exposure,
//  /calendar, /kinerja, /summary, /ringkasan, /laporan, /kontrol,
//  /pengaturan, /kontak DIHAPUS. CATATAN: /reports DIAKTIFKAN ULANG
//  12 Okt 2026 sebagai halaman mandiri — dulu tab di /reporting,
//  sekarang menu sendiri sejajar dengan Summary. Lihat
//  references/menu-roadmap-2026-09-02.md)
// ============================================================
const PROTECTED_PATHS = [
  '/home',
  '/performance',
  '/control',
  '/risk',
  '/settings',
  '/connections',
  '/vault',
  '/audit-trading',
  '/monitoring',
  '/analytics',
  '/investor',
  '/roadmap',
  '/reporting',
  '/reports',
  '/wealth',
  '/presentasi',
];

function firstValue(v) {
  return v ? v.split(',')[0].trim() : null;
}

function buildAbsoluteUrl(req, pathname) {
  if (process.env.APP_ORIGIN) {
    return new URL(pathname, process.env.APP_ORIGIN);
  }
  const host =
    firstValue(req.headers.get('x-forwarded-host')) ||
    firstValue(req.headers.get('host')) ||
    req.nextUrl.host;
  const proto = firstValue(req.headers.get('x-forwarded-proto')) || req.nextUrl.protocol.replace(':', '');
  return new URL(pathname, `${proto}://${host}`);
}

// Tentukan role yang diizinkan untuk sebuah path. Return null berarti
// "siapa saja yang login boleh masuk" (tidak ada pembatasan role lebih lanjut).
function getAllowedRoles(pathname) {
  if (pathname.startsWith('/monitoring')) return ['admin'];
  if (pathname.startsWith('/reporting')) return null; // semua role login (Summary)
  if (pathname.startsWith('/reports')) return ['admin', 'sekretaris']; // Reports: staff saja
  if (pathname.startsWith('/roadmap')) return ['admin', 'sekretaris', 'investor'];
  if (pathname.startsWith('/investor')) return ['admin', 'sekretaris', 'investor'];
  if (pathname.startsWith('/settings')) return ['admin'];
  if (pathname.startsWith('/control')) return ['admin', 'sekretaris'];
  if (pathname.startsWith('/risk') || pathname.startsWith('/analytics') || pathname.startsWith('/connections') || pathname.startsWith('/vault') || pathname.startsWith('/audit-trading') || pathname.startsWith('/wealth') || pathname.startsWith('/presentasi')) return ['admin', 'sekretaris'];
  return null;
}

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  const isProtected = PROTECTED_PATHS.some((p) => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    return NextResponse.redirect(buildAbsoluteUrl(req, '/login'));
  }

  const allowedRoles = getAllowedRoles(pathname);
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return NextResponse.redirect(buildAbsoluteUrl(req, '/home'));
  }

  const res = NextResponse.next();
  res.headers.set('x-user-role', session.role);
  if (session.username) res.headers.set('x-user-username', session.username);
  return res;
}

export const config = {
  matcher: [
    '/home/:path*',
    '/performance/:path*',
    '/control/:path*',
    '/risk/:path*',
    '/settings/:path*',
    '/vault/:path*',
    '/investor/:path*',
    '/analytics/:path*',
    '/connections/:path*',
    '/audit-trading/:path*',
    '/monitoring/:path*',
    '/wealth/:path*',
    '/presentasi/:path*',
    '/roadmap/:path*',
    '/reporting/:path*',
    '/reports/:path*',
  ],
};
