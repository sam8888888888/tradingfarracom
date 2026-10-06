/**
 * GET/POST /api/risk/daily-limit
 * DAILY LOSS LIMIT (24 Agu 2026, permintaan Boss — Arm Risk Engine):
 * Batas rugi harian per akun. Baca & ubah dari UI tanpa edit env/rebuild.
 *
 * GET  → { ok, config }            (admin/sekretaris)
 * POST → { enabled?, usdLimit?, resetPct? } → { ok, config } (admin)
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getDailyLimitConfig, updateDailyLimitConfig, resetDailyLimitConfig } from "@/lib/dailyLimitStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, config: getDailyLimitConfig() });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  if (body.reset === true) {
    return NextResponse.json({ ok: true, config: resetDailyLimitConfig(), message: "Reset ke default" });
  }

  const partial = {};
  if (body.enabled !== undefined) partial.enabled = Boolean(body.enabled);
  if (body.usdLimit !== undefined) partial.usdLimit = Number(body.usdLimit);
  if (body.resetPct !== undefined) partial.resetPct = Number(body.resetPct);

  const result = updateDailyLimitConfig(partial, session.user ?? "admin");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, config: result.config, message: "Daily loss limit tersimpan" });
}
