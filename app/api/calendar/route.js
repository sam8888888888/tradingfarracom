import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyIngestRequest } from '@/lib/ingestSecurity';
import { getClientIp } from '@/lib/clientIp';

/**
 * ECONOMIC CALENDAR API — FIX (3 Agu 2026, atas permintaan Boss)
 * =====================================================================
 * POST /api/calendar  — dari EA Tante Hedon v6.6 (CalendarValueHistory
 *                       MT5 native). Body: { events: [...] } dengan
 *                       proteksi HMAC ingest yang SAMA seperti snapshot
 *                       akun (X-Timestamp + X-Signature + X-API-Key).
 * GET  /api/calendar  — untuk halaman Calendar (admin/sekretaris).
 *
 * Catatan fase 2: data disimpan ke file data/calendar_events.json
 * (pendekatan file-based sama seperti snapshot akun — CC belum pakai DB).
 */
const DATA_DIR = process.env.SETTINGS_DATA_PATH ? path.dirname(process.env.SETTINGS_DATA_PATH) : '/app/data';
const CALENDAR_PATH = path.join(DATA_DIR, 'calendar_events.json');

// Whitelist field yang diterima dari EA feeder (anti field kotor)
const EVENT_FIELDS = ['time', 'event_id', 'currency', 'name', 'impact', 'importance', 'forecast', 'actual', 'country'];

function readEvents() {
  try {
    if (!fs.existsSync(CALENDAR_PATH)) return [];
    const raw = fs.readFileSync(CALENDAR_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeEvents(events) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(CALENDAR_PATH, JSON.stringify(events, null, 2), 'utf-8');
  } catch (e) {
    console.error('[calendar] Failed to save events:', e.message);
  }
}

async function requireViewAccess() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) return null;
  return session;
}

// ── POST: dari EA feeder (HMAC ingest) ─────────────────────────────
export const dynamic = "force-dynamic";

export async function POST(req) {
  const rawBody = await req.text();
  const timestampHeader = req.headers.get('x-timestamp');
  const signatureHeader = req.headers.get('x-signature');
  const apiKeyHeader = req.headers.get('x-api-key') || req.headers.get('authorization')?.replace('Bearer ', '');

  const verified = verifyIngestRequest(rawBody, timestampHeader, signatureHeader, apiKeyHeader);
  if (!verified.ok) {
    console.warn(`[calendar] POST ditolak (${verified.error}) dari IP ${getClientIp(req)}`);
    return Response.json({ error: 'Unauthorized' }, { status: verified.status });
  }

  const data = verified.data;
  if (!Array.isArray(data.events) || data.events.length > 500) {
    return Response.json({ error: 'events must be an array (max 500)' }, { status: 400 });
  }

  // Bersihkan field — hanya whitelist
  const cleanEvents = data.events.map((e) => {
    const clean = {};
    for (const field of EVENT_FIELDS) {
      if (e[field] !== undefined) clean[field] = e[field];
    }
    return clean;
  }).filter((e) => e.time);

  // Simpan: gabung dengan yang sudah ada, dedupe by event_id+time, sort by time
  const existing = readEvents();
  const seen = new Set();
  const merged = [...existing, ...cleanEvents]
    .filter((e) => {
      const key = `${e.event_id || ''}:${e.time}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (a.time || 0) - (b.time || 0))
    .slice(-500); // simpan 500 event terbaru

  writeEvents(merged);
  return Response.json({ status: 'ok', stored: cleanEvents.length, total: merged.length });
}

// ── GET: untuk halaman Calendar ────────────────────────────────────
export async function GET() {
  const session = await requireViewAccess();
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });

  const events = readEvents();
  const now = Math.floor(Date.now() / 1000);
  // Kirim event dari 48 jam lalu sampai 7 hari ke depan
  const filtered = events.filter((e) => e.time >= now - 48 * 3600 && e.time <= now + 7 * 24 * 3600);
  return Response.json({ events: filtered, updatedAt: Date.now() });
}
