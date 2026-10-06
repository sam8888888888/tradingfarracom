/**
 * /api/broker-expense — BROKER EXPENSE HISTORIS (A4, 5 Agu 2026)
 * GET ?month=YYYY-MM → { ok, monthly } (admin + sekretaris)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession } from "@/lib/auth";
import { getMonthlyBrokerExpense } from "@/lib/brokerExpenseStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
  return NextResponse.json({ ok: true, monthly: getMonthlyBrokerExpense(month) });
}
