import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyIngestRequest } from '@/lib/ingestSecurity';
import { getClientIp } from '@/lib/clientIp';
import {
  appendEaAudit,
  queryEaAudit,
  getEaAuditStats,
  getEaAuditSummary,
  rotateEaAuditIfNeeded,
} from '@/lib/eaAuditStore';

/**
 * EA AUDIT TRADING API — FIX (11 Agu 2026, atas permintaan Boss)
 * =====================================================================
 * POST /api/ea-audit — dari EA Tante Hedon v6.23+ (KirimAuditLog diarahkan
 *                       ke CC). Proteksi HMAC ingest SAMA seperti snapshot
 *                       akun / calendar (X-Timestamp + X-Signature).
 *                       Body: { events: [...] } (max 50 per batch).
 * GET  /api/ea-audit  — untuk halaman Audit Trading (admin/sekretaris).
 *                       Query: from, until, accountId, broker, symbol,
 *                       eventType, limit, format=csv|json
 */

async function requireViewAccess() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function POST(req) {
  // 1. Baca raw body + header (SAMA PERSIS pola /api/calendar)
  const rawBody = await req.text();
  const timestampHeader = req.headers.get('x-timestamp');
  const signatureHeader = req.headers.get('x-signature');
  const apiKeyHeader = req.headers.get('x-api-key') || req.headers.get('authorization')?.replace('Bearer ', '');

  // 2. Verifikasi HMAC ingest
  const verified = verifyIngestRequest(rawBody, timestampHeader, signatureHeader, apiKeyHeader);
  if (!verified.ok) {
    const ip = getClientIp(req);
    console.warn(`[ea-audit] POST ditolak (${verified.error}) dari IP ${ip}`);
    return NextResponse.json({ error: 'Unauthorized' }, { status: verified.status || 401 });
  }

  // 3. Parse body + validasi
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const events = Array.isArray(body.events) ? body.events : null;
  if (!events || events.length === 0 || events.length > 50) {
    return NextResponse.json({ error: 'events must be a non-empty array (max 50)' }, { status: 400 });
  }

  // 3. Simpan append-only
  let saved = 0;
  for (const ev of events) {
    if (appendEaAudit(ev)) saved++;
  }
  rotateEaAuditIfNeeded();

  return NextResponse.json({ status: 'ok', saved });
}

export async function GET(req) {
  const session = await requireViewAccess();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const from = searchParams.get('from') || undefined;
  const until = searchParams.get('until') || undefined;
  const accountId = searchParams.get('accountId') || undefined;
  const broker = searchParams.get('broker') || undefined;
  const symbol = searchParams.get('symbol') || undefined;
  const eventType = searchParams.get('eventType') || undefined;
  const limit = Math.min(parseInt(searchParams.get('limit') || '500', 10), 2000);
  const format = searchParams.get('format') || 'json';

  const entries = queryEaAudit({ from, until, accountId, broker, symbol, eventType, limit });

  if (format === 'csv') {
    const headers = ['received_at', 'account_id', 'broker', 'server', 'symbol', 'event_type', 'ticket', 'order_type', 'lots', 'price', 'profit', 'close_reason', 'slippage_pts', 'spread_pts', 'position', 'message'];
    const esc = (v) => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = entries.map((e) => headers.map((h) => esc(e[h])).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="audit-trading-${Date.now()}.csv"`,
      },
    });
  }

  const stats = getEaAuditStats(entries);
  const summary = getEaAuditSummary();

  return NextResponse.json({
    entries,
    stats,
    summary,
    filter: { from, until, accountId, broker, symbol, eventType, limit },
  });
}
