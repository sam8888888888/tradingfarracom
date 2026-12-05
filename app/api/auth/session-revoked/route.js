/**
 * GET /api/auth/session-revoked — pengecekan pencabutan sesi (5 Des 2026)
 * =======================================================================
 * Dipanggil middleware.js (Edge Runtime — tidak punya akses fs) untuk
 * menolak token yang sudah di-logout sebelum halaman dirender.
 * Hanya mengembalikan { revoked: bool } untuk token yang DIBERIKAN — tidak
 * membocorkan isi daftar.
 */
import { NextResponse } from 'next/server';
import { isRevoked } from '@/lib/revokedStore';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const token = req.headers.get('x-session-token') || '';
  return NextResponse.json({ revoked: token ? isRevoked(token) : false });
}
