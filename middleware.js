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
  // FIX (audit login 5 Des 2026): /insight tadinya tidak ada di sini & tidak
  // ada di matcher → halaman bisa dibuka tanpa login (data API-nya tetap 401).
  '/insight',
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
  if (pathname.startsWith('/insight')) return ['admin', 'sekretaris']; // Insight: staff saja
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

  // PENCABUTAN SESI (audit login 5 Des 2026): Edge tidak punya akses fs,
  // jadi tanya Node lewat API internal. Coba loopback dulu (server mendengar
  // di 127.0.0.1:PORT — tidak muter lewat Cloudflare), kalau gagal pakai
  // APP_ORIGIN.
  let checkOk = false;
  let revoked = false;
  const port = process.env.PORT || 3001;
  const checkUrls = [
    `http://127.0.0.1:${port}/api/auth/session-revoked`,
    buildAbsoluteUrl(req, '/api/auth/session-revoked').href,
  ];
  for (const url of checkUrls) {
    try {
      const chk = await fetch(url, {
        headers: { 'x-session-token': token || '' },
        cache: 'no-store',
      });
      const data = await chk.json();
      revoked = !!(data && data.revoked);
      checkOk = true;
      break;
    } catch (e) {
      // coba URL berikutnya
    }
  }
  // Fail-closed: pengecekan gagal total ATAU token dicabut → tolak (login ulang)
  if (!checkOk || revoked) {
    return NextResponse.redirect(buildAbsoluteUrl(req, '/login'));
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
    '/insight/:path*',
  ],
};
