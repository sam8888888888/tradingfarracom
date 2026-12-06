/**
 * /api/export/webhooks — MANAJEMEN WEBHOOK (25 Agu 2026, #4)
 * GET  → daftar webhook (admin/sekretaris)
 * POST → { action: "add"|"update"|"delete"|"test", ... } (admin)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getWebhooks, addWebhook, updateWebhook, deleteWebhook, sendWebhookTest } from "@/lib/webhookStore";

export const dynamic = "force-dynamic";

async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value || "";
  if (!token) return null;
  return await verifySessionToken(token);
}

export async function GET() {
  const session = await getSession();
  if (!session || !["admin", "sekretaris"].includes(session.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, webhooks: getWebhooks() });
}

export async function POST(request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }

  const { action } = body;
  if (action === "add") {
    const url = String(body.url || "").trim();
    if (!/^https?:\/\//.test(url)) return NextResponse.json({ error: "url_invalid" }, { status: 400 });
    const w = addWebhook({ url, label: String(body.label || "") });
    return NextResponse.json({ ok: true, webhook: w }, { status: 201 });
  }
  if (action === "update") {
    const w = updateWebhook(body.id, { enabled: body.enabled, label: body.label, url: body.url });
    if (!w) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, webhook: w });
  }
  if (action === "delete") {
    deleteWebhook(body.id);
    return NextResponse.json({ ok: true });
  }
  if (action === "test") {
    const url = String(body.url || "");
    try {
      const res = await sendWebhookTest(url);
      return NextResponse.json({ ok: true, status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 502 });
    }
  }
  return NextResponse.json({ error: "invalid_action" }, { status: 400 });
}
