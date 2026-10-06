/**
 * /api/journal — Trade Journal manual (poin #8 audit).
 * GET    → list entri (filter ?date=&accountId=&tag=)
 * POST   → tambah entri { date, accountId, tag, note }
 * DELETE ?id= → hapus entri
 * Admin + sekretaris boleh tulis; guest read-only via verifyStaffSession.
 */
import { NextResponse } from 'next/server';
import { verifyStaffSession } from '@/lib/auth';
import {
  listJournalEntries,
  addJournalEntry,
  deleteJournalEntry,
} from '@/lib/tradeJournalStore';

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  }
  const url = new URL(req.url);
  const entries = listJournalEntries({
    date: url.searchParams.get('date') || undefined,
    accountId: url.searchParams.get('accountId') || undefined,
    tag: url.searchParams.get('tag') || undefined,
  });
  return NextResponse.json({ ok: true, count: entries.length, entries });
}

export async function POST(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok || !['admin', 'sekretaris'].includes(session.role)) {
    return NextResponse.json({ ok: false, message: 'Forbidden' }, { status: 403 });
  }
  try {
    const body = await req.json();
    if (!body.note || !String(body.note).trim()) {
      return NextResponse.json({ ok: false, message: 'Note wajib diisi' }, { status: 400 });
    }
    const entry = addJournalEntry({
      date: body.date,
      accountId: body.accountId,
      tag: body.tag,
      note: body.note,
      createdBy: session.username || session.role || 'unknown',
    });
    return NextResponse.json({ ok: true, entry });
  } catch (e) {
    return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
  }
}

export async function DELETE(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok || session.role !== 'admin') {
    return NextResponse.json({ ok: false, message: 'Admin only' }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ ok: false, message: 'id wajib' }, { status: 400 });
  const removed = deleteJournalEntry(id);
  return NextResponse.json({ ok: removed });
}
