/**
 * /api/uptime — UPTIME & SLA REPORTING (25 Agu 2026, #10)
 * GET → { ok, stats } (admin/sekretaris)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getUptimeStats } from "@/lib/uptimeStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!["admin", "sekretaris"].includes(session.role)) {
    return NextResponse.json({ ok: false, error: "Akses khusus pengelola" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, stats: getUptimeStats() });
}
