/**
 * GET/POST /api/risk/position-limits
 * Position Limit (4 Agu 2026) — kelola batas lot terbuka per akun/broker.
 * GET  → { ok, limits }                    (admin)
 * POST → { key, maxLot? } | { defaultMaxLot? } → { ok, config } (admin)
 *   key: accountId asli ("109881663") atau "slot:12"
 *   maxLot null = hapus batas; defaultMaxLot null = tanpa batas default
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getPositionLimits, updatePositionLimit, setDefaultMaxLot } from "@/lib/positionLimitStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, config: getPositionLimits() });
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

  if (body.defaultMaxLot !== undefined) {
    const r = setDefaultMaxLot(body.defaultMaxLot === null ? null : Number(body.defaultMaxLot), by);
    return NextResponse.json({ ok: true, config: r.config, message: "Default max lot saved" });
  }

  if (!body.key) {
    return NextResponse.json({ ok: false, message: "key is required (accountId or slot:N)" }, { status: 400 });
  }

  const maxLot = body.maxLot === null || body.maxLot === undefined ? null : Number(body.maxLot);
  const r = updatePositionLimit(body.key, maxLot, by);
  if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, config: r.config, message: `Limit ${body.key} tersimpan` });
}
