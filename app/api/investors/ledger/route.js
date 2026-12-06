/**
 * /api/investors/ledger — AKUNTANSI DANA INVESTOR (25 Agu 2026)
 * GET  → ledger per investor
 * POST → { action: deposit | withdraw | mark_done | revert, investorId, amount, note, wdId }
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getLedger, addDeposit, addWithdrawal, markWithdrawalDone, revertWithdrawal } from "@/lib/investorLedgerStore";

// FIX (25 Agu 2026, privasi): akuntansi dana investor hanya admin/sekretaris.
async function requireManager() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== "admin" && session.role !== "sekretaris")) return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await requireManager();
  if (!session) return NextResponse.json({ ok: false, error: "Akses khusus pengelola" }, { status: 403 });
  const url = new URL(req.url);
  const investorId = url.searchParams.get("investorId");
  if (!investorId) return NextResponse.json({ ok: false, error: "investorId wajib" }, { status: 400 });
  return NextResponse.json({ ok: true, ledger: getLedger(investorId) });
}

export async function POST(req) {
  // FIX (8 Sep 2026, audit real-money Aaron): mutasi ledger dana investor
  // (deposit/withdraw/mark_done/revert) HANYA admin — sekretaris read-only
  // (kebijakan lib/auth.js: mutasi wajib verifyAdminSession).
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Khusus admin" }, { status: 403 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Body tidak valid" }, { status: 400 });
  }
  const { action, investorId, amount, note, wdId } = body || {};
  if (!investorId) return NextResponse.json({ ok: false, error: "investorId wajib" }, { status: 400 });

  // FIX (8 Sep 2026, audit real-money Aaron): validasi angka ketat — string
  // non-numerik ("abc") lolos cek lama (`"abc" <= 0` false) → NaN meracuni NAV.
  const amountNum = Number(amount);
  if (action === "deposit" || action === "withdraw") {
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return NextResponse.json({ ok: false, error: "Jumlah tidak valid" }, { status: 400 });
    }
  }

  if (action === "deposit") {
    addDeposit(investorId, { amount: amountNum, note });
    return NextResponse.json({ ok: true });
  }
  if (action === "withdraw") {
    addWithdrawal(investorId, { amount: amountNum, note });
    return NextResponse.json({ ok: true });
  }
  if (action === "mark_done") {
    const r = markWithdrawalDone(investorId, wdId);
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }
  if (action === "revert") {
    const r = revertWithdrawal(investorId, wdId);
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }
  return NextResponse.json({ ok: false, error: "Aksi tidak dikenal" }, { status: 400 });
}
