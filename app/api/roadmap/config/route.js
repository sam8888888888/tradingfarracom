/**
 * GET/POST /api/roadmap/config
 * ROADMAP TRADING (2 Sep 2026, permintaan Boss):
 * Baca & ubah parameter skenario global (Fase 1 GOLD + Fase 2 TITAN) dari UI.
 *
 * GET  → { ok, config }            (admin / sekretaris / investor — user lihat)
 * POST → { f1: {...} } | { f2titan: {...} } | { reset: true } → { ok, config }
 *                                   (admin & sekretaris)
 *
 * Guest TIDAK boleh akses halaman/API ini (ditangani middleware + guard di sini).
 */
import { NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import {
  getRoadmapConfig,
  updateRoadmapConfig,
  resetRoadmapConfig,
  ROADMAP_PHASES,
} from "@/lib/roadmapStore";

export const dynamic = "force-dynamic";

const VIEW_ROLES = ["admin", "sekretaris", "investor"];
const EDIT_ROLES = ["admin", "sekretaris"];

async function resolveSession(req) {
  const token = req.cookies?.get(SESSION_COOKIE_NAME)?.value;
  return await verifySessionToken(token);
}

export async function GET(req) {
  const session = await resolveSession(req);
  if (!session || !VIEW_ROLES.includes(session.role)) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, config: getRoadmapConfig() });
}

export async function POST(req) {
  const session = await resolveSession(req);
  if (!session || !EDIT_ROLES.includes(session.role)) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized — hanya admin & sekretaris" },
      { status: 401 }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 });
  }

  // Reset ke default Excel
  if (body?.reset === true) {
    return NextResponse.json({ ok: true, config: resetRoadmapConfig(), message: "Reset ke default" });
  }

  // Terima partial untuk fase mana pun yang didukung store
  const partial = {};
  let hasPhase = false;
  for (const key of ROADMAP_PHASES) {
    if (body && body[key] && typeof body[key] === "object") {
      partial[key] = body[key];
      hasPhase = true;
    }
  }
  if (!hasPhase) {
    return NextResponse.json(
      { ok: false, message: "Body wajib berisi minimal satu fase (f1 / f2titan)" },
      { status: 400 }
    );
  }

  const result = updateRoadmapConfig(partial, session.username || session.role);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, config: result.config, message: "Parameter roadmap tersimpan" });
}
