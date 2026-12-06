/**
 * /api/security — AUDIT LOGIN & IP WHITELIST (25 Agu 2026, #9 audit whale)
 * GET  → { logs, stats, config } (admin/sekretaris)
 * POST → { action: "save-whitelist", ipWhitelistEnabled, ipWhitelist } | { action: "clear-logs" } (admin)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getLoginAudit, getLoginAuditStats, clearLoginAudit } from "@/lib/loginAuditStore";
import { getSecurityConfig, updateSecurityConfig } from "@/lib/securityStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireStaff() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;
  return session;
}

export async function GET() {
  const session = await requireStaff();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!["admin", "sekretaris"].includes(session.role)) {
    return NextResponse.json({ ok: false, error: "Akses khusus pengelola" }, { status: 403 });
  }
  const logs = getLoginAudit(150);
  const stats = getLoginAuditStats(1000);
  const config = getSecurityConfig();
  return NextResponse.json({ ok: true, logs, stats, config });
}

export async function POST(req) {
  const session = await requireStaff();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Khusus admin" }, { status: 403 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (body?.action === "save-whitelist") {
    const updated = updateSecurityConfig({
      ipWhitelistEnabled: body.ipWhitelistEnabled,
      ipWhitelist: body.ipWhitelist,
    });
    return updated
      ? NextResponse.json({ ok: true, config: updated })
      : NextResponse.json({ ok: false, error: "Gagal menyimpan" }, { status: 500 });
  }
  if (body?.action === "clear-logs") {
    const ok = clearLoginAudit();
    return NextResponse.json({ ok });
  }
  return NextResponse.json({ ok: false, error: "Aksi tidak dikenal" }, { status: 400 });
}
