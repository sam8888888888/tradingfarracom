/**
 * POST /api/analytics/test-email — kirim test email via SES SMTP.
 * Body: { to: "investor@email.com" }
 * Admin only. Boss bisa tes kredensial SES langsung dari sini.
 */
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { verifyAnySession } from '@/lib/auth';
import { sendTestEmail } from '@/lib/emailSender';

export const dynamic = "force-dynamic";

export async function POST(req) {
  const session = await verifyAnySession(req);
  if (!session.ok || session.role !== 'admin') {
    return NextResponse.json({ ok: false, message: 'Admin only' }, { status: 403 });
  }
  try {
    const body = await req.json();
    const to = String(body.to || '').trim();
    if (!to || !to.includes('@')) {
      return NextResponse.json({ ok: false, message: 'Email tujuan tidak valid' }, { status: 400 });
    }
    const res = await sendTestEmail(to);
    return NextResponse.json({ ok: res.sent, ...res });
  } catch (e) {
    return NextResponse.json({ ok: false, message: e.message }, { status: 500 });
  }
}