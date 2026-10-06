/**
 * GET/POST /api/risk/derisk
 * Fitur 5a lanjutan (4 Agu 2026, permintaan Boss):
 * Baca & ubah konfigurasi Auto De-risking dari UI — Boss bisa set
 * sendiri ambang & on/off tanpa edit file/rebuild.
 *
 * GET  → { ok, config }            (admin/sekretaris)
 * POST → { enabled?, usdThreshold?, resetPct? } → { ok, config } (admin)
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getDeRiskConfig, updateDeRiskConfig, resetDeRiskConfig } from "@/lib/deRiskStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, config: getDeRiskConfig() });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  // Tombol "Reset ke default"
  if (body.reset === true) {
    return NextResponse.json({ ok: true, config: resetDeRiskConfig(), message: "Reset ke default" });
  }

  const partial = {};
  if (body.enabled !== undefined) partial.enabled = Boolean(body.enabled);
  if (body.usdThreshold !== undefined) partial.usdThreshold = Number(body.usdThreshold);
  if (body.resetPct !== undefined) partial.resetPct = Number(body.resetPct);

  const result = updateDeRiskConfig(partial, session.user ?? "admin");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, config: result.config, message: "Auto De-risking config tersimpan" });
}
