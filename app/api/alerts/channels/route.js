/**
 * /api/alerts/channels — KONFIGURASI CHANNEL ALERT (25 Agu 2026, #8)
 * GET  → { ok, channels } (admin/sekretaris)
 * POST → { action: "save", ...cfg } | { action: "test", message } (admin)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAlertChannels, updateAlertChannels, summarizeChannels } from "@/lib/alertChannelStore";
import { sendAlert } from "@/lib/alertSender";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireStaff(adminOnly = false) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;
  if (adminOnly && session.role !== "admin") return null;
  if (!["admin", "sekretaris"].includes(session.role)) return null;
  return session;
}

export async function GET() {
  const session = await requireStaff();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, channels: summarizeChannels() });
}

export async function POST(req) {
  const session = await requireStaff(true);
  if (!session) return NextResponse.json({ ok: false, error: "Khusus admin" }, { status: 403 });
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  if (body?.action === "save") {
    const updated = updateAlertChannels(body);
    return updated
      ? NextResponse.json({ ok: true, channels: summarizeChannels() })
      : NextResponse.json({ ok: false, error: "Gagal menyimpan" }, { status: 500 });
  }

  if (body?.action === "test") {
    const results = await sendAlert(body.message || "✅ Test alert — Command Center", "TEST");
    return NextResponse.json({ ok: true, results });
  }

  return NextResponse.json({ ok: false, error: "Aksi tidak dikenal" }, { status: 400 });
}
