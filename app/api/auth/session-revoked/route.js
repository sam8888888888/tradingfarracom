/**
 * GET /api/auth/session-revoked — pengecekan pencabutan sesi (5 Des 2026)
 * =======================================================================
 * Dipanggil middleware.js (Edge Runtime — tidak punya akses fs) untuk
 * menolak token yang sudah di-logout sebelum halaman dirender.
 * Hanya mengembalikan { revoked: bool } untuk token yang DIBERIKAN — tidak
 * membocorkan isi daftar.
 *
 * FIX (audit Aaron 5 Des 2026, #1): selain daftar logout (revokedStore),
 * token juga divalidasi ulang terhadap sessionVersion user di userStore —
 * suspend / turun role / ganti password / ganti 2FA menaikkan sv → SEMUA
 * sesi lama user otomatis ditolak di sini (token lama tanpa sv dianggap 0,
 * jadi sesi user yang belum pernah mengalami perubahan tetap sah).
 */
import { NextResponse } from 'next/server';
import { isRevoked } from '@/lib/revokedStore';
import { verifySessionToken } from '@/lib/session';
import { readUsers } from '@/lib/userStore';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const token = req.headers.get('x-session-token') || '';
  if (!token) return NextResponse.json({ revoked: false });
  if (isRevoked(token)) return NextResponse.json({ revoked: true });
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ revoked: true });
  const users = readUsers() || {};
  const user = users[session.username];
  if (!user) return NextResponse.json({ revoked: true }); // akun dihapus
  const current = user.sessionVersion || 0;
  const tokenSv = typeof session.sv === 'number' ? session.sv : 0;
  return NextResponse.json({ revoked: tokenSv !== current });
}
