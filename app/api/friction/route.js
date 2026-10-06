/**
 * /api/friction — BROKER FRICTION & TRUE NET PROFIT (FITUR D, 5 Agu 2026)
 * GET  → { ok, report } (admin + sekretaris)
 * POST → { swapPerLot?, spreadPoints?, contractSize? } (admin) — konfigurasi estimasi
 */
import { NextResponse } from "next/server";
import { verifyStaffSession, verifyAnySession, verifyAdminSession } from "@/lib/auth";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getFxRates } from "@/lib/fxStore";
import { getFrictionReport, setFrictionConfig } from "@/lib/frictionStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const accounts = getAllAccountsWithId();
  const fx = await getFxRates();
  return NextResponse.json({ ok: true, report: getFrictionReport(accounts, fx) });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }
  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }
  const r = setFrictionConfig(
    {
      swapPerLot: body.swapPerLot,
      spreadPoints: body.spreadPoints,
      contractSize: body.contractSize,
    },
    session.user ?? "admin"
  );
  return NextResponse.json({ ok: true, message: "Friction configuration saved", config: r.config });
}
