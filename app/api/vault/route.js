/**
 * /api/vault — PEMBUKUAN WITHDRAW v2 (5 Agu 2026, permintaan Boss)
 * GET  → { ok, entries, pending, withdrawn, methods, stats, today, byMethod, report }
 *       ?status=pending|withdrawn&from=YYYY-MM-DD&to=YYYY-MM-DD (filter laporan)
 * POST → action:
 *   { action: "add",        ...manual entry fields }                     (admin)
 *   { action: "mark",       id, method?, address?, currency?, amountIdr?, note? } (admin)
 *   { action: "revert",     id }                                         (admin)
 *   { action: "delete",     id }                                         (admin)
 *   { action: "method_add", name, type, addressLabel?, addressPlaceholder? } (admin)
 *   { action: "method_del", id }                                         (admin)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession, verifyAdminSession } from "@/lib/auth";
// FITUR 2 (5 Agu 2026): NAV engine butuh total equity dari semua akun.
import { getAllAccountsPublicView } from "@/lib/accountStore";
// FITUR 4 (5 Agu 2026): multi-currency — kurs harian USD/IDR/MYR.
import { getFxRates } from "@/lib/fxStore";
import {
  getWithdrawEntries, getVaultStats, getTodayWithdrawnTotal, getMethodBreakdown, getWithdrawReport,
  getPaymentMethods, addPaymentMethod, updatePaymentMethod, deletePaymentMethod,
  addManualEntry, markWithdrawn, revertToPending, deleteEntry,
  addDepositEntry, getCashLedger, getCashStats, getNavInfo, getHarvestInfo,
} from "@/lib/withdrawStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const data = getWithdrawEntries();
  // FITUR 2: total equity semua akun untuk NAV
  const accounts = getAllAccountsPublicView();
  const totalEquity = accounts.reduce((s, a) => s + (a.bal ?? 0) + (a.flt ?? 0), 0);
  // FITUR 4: kurs harian utk toggle mata uang
  const fx = await getFxRates();
  return NextResponse.json({
    ok: true,
    ...data,
    methods: getPaymentMethods(),
    stats: getVaultStats(),
    today: getTodayWithdrawnTotal(),
    byMethod: getMethodBreakdown(),
    ledger: getCashLedger({
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    }),
    cashStats: getCashStats(),
    nav: getNavInfo(totalEquity),
    harvest: getHarvestInfo(accounts, parseInt(url.searchParams.get("targetMargin") || "300", 10)),
    fx,
    report: getWithdrawReport({
      status: url.searchParams.get("status") || undefined,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    }),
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

  const by = session.user ?? "admin";
  const { action } = body;

  if (action === "deposit") {
    const r = addDepositEntry({
      slot: body.slot, label: body.label,
      brokerName: body.brokerName, accountNo: body.accountNo,
      amountUsd: body.amountUsd, currency: body.currency, amountIdr: body.amountIdr,
      method: body.method, address: body.address,
      investor: body.investor, note: body.note,
    });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, entry: r.entry, message: "Deposit (capital top-up) recorded" });
  }

  if (action === "add") {
    const r = addManualEntry({
      accountId: body.accountId, slot: body.slot, label: body.label,
      brokerName: body.brokerName, accountNo: body.accountNo,
      profitUsd: body.profitUsd, method: body.method, address: body.address,
      currency: body.currency, amountIdr: body.amountIdr, note: body.note,
    });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, entry: r.entry, message: "Withdrawal entry added" });
  }

  if (action === "mark") {
    const r = markWithdrawn(body.id, {
      method: body.method, address: body.address,
      currency: body.currency, amountIdr: body.amountIdr,
      note: body.note, withdrawnBy: by,
    });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, entry: r.entry, message: "Marked as WITHDRAWN" });
  }

  if (action === "revert") {
    const r = revertToPending(body.id, by);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, entry: r.entry, message: "Dikembalikan ke pending" });
  }

  if (action === "delete") {
    const r = deleteEntry(body.id);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Entry deleted" });
  }

  if (action === "method_add") {
    const r = addPaymentMethod({
      name: body.name, type: body.type,
      addressLabel: body.addressLabel, addressPlaceholder: body.addressPlaceholder,
    });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, method: r.method, message: `Metode "${r.method.name}" ditambahkan` });
  }

  if (action === "method_edit") {
    const r = updatePaymentMethod(body.id, {
      name: body.name, type: body.type,
      addressLabel: body.addressLabel, addressPlaceholder: body.addressPlaceholder,
    });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, method: r.method, message: `Metode "${r.method.name}" diperbarui` });
  }

  if (action === "method_del") {
    const r = deletePaymentMethod(body.id);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Method deleted" });
  }

  return NextResponse.json({ ok: false, message: "action tidak dikenal" }, { status: 400 });
}
