/**
 * /api/fees — FEE ACCRUAL (FITUR C, 5 Agu 2026)
 * GET  → { ok, accrual } (admin + sekretaris)
 * POST → { managementFeePct?, performanceFeePct? } (admin)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession, verifyAnySession, verifyAdminSession } from "@/lib/auth";
import { getAllAccountsPublicView } from "@/lib/accountStore";
import { getWithdrawEntries } from "@/lib/withdrawStore";
import { getFolderSummary } from "@/lib/portfolioStore";
import { getFeeAccrual, setFeeConfig } from "@/lib/feeStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const accounts = getAllAccountsPublicView();
  const { entries } = getWithdrawEntries();
  const portfolioSummary = getFolderSummary(accounts, entries);
  return NextResponse.json({ ok: true, accrual: getFeeAccrual(accounts, entries, portfolioSummary) });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }
  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }
  const r = setFeeConfig(
    { managementFeePct: body.managementFeePct, performanceFeePct: body.performanceFeePct },
    session.user ?? "admin"
  );
  return NextResponse.json({ ok: true, message: "Fee configuration saved", config: r.config });
}
