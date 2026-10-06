/**
 * /api/reconcile — EOD RECONCILIATION (FITUR B, 5 Agu 2026)
 * GET  → { ok, entries } (admin + sekretaris)
 * POST → { action: "run", date? } (admin) — jalankan reconcile manual
 */
import { NextResponse } from "next/server";
import { verifyStaffSession, verifyAnySession, verifyAdminSession } from "@/lib/auth";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";
import { getCashLedger } from "@/lib/withdrawStore";
import { getReconcileLog, runReconciliation, isDayLocked } from "@/lib/reconciliationStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const date = url.searchParams.get("date") || null;
  const entries = getReconcileLog().reverse();
  return NextResponse.json({
    ok: true,
    entries: date ? entries.filter((e) => e.date === date) : entries,
    locked: date ? isDayLocked(date) : false,
  });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }
  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  if (body.action === "run") {
    const accounts = getAllAccountsWithId();
    const snapshots = getSnapshotsInRange("2000-01-01", "2100-12-31");
    const ledger = getCashLedger();
    const r = runReconciliation({ accounts, snapshots, ledger, date: body.date });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.message || "Gagal" }, { status: 400 });
    return NextResponse.json({
      ok: true,
      message: r.entry.status === "OK" ? `Rekonsiliasi ${r.entry.date}: BALANCE COCOK (selisih $${r.entry.discrepancy})` : `DISCREPANCY ${r.entry.date}: selisih $${r.entry.discrepancy} — perlu audit`,
      entry: r.entry,
    });
  }
  return NextResponse.json({ ok: false, message: "action tidak dikenal" }, { status: 400 });
}
