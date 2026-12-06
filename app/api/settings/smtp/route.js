/**
 * GET/POST /api/settings/smtp
 * SETUP SMTP via UI (24 Agu 2026, permintaan Boss — semua diatur dari
 * menu Pengaturan utama, tanpa edit .env manual).
 *
 * GET  → { ok, smtp: status publik }         (admin/sekretaris, TANPA password)
 * POST → { host?, port?, user?, pass?, fromEmail?, fromName?, action? }
 *        action "test-email" { email } → kirim test
 *        action "reset"                → hapus kredensial
 *        else update config (admin)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getSmtpPublicStatus, updateSmtpConfig, resetSmtpConfig } from "@/lib/smtpConfigStore";
import { sendTestEmail } from "@/lib/emailSender";

async function requireAccess(adminOnly = false) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;
  if (adminOnly && session.role !== "admin") return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAccess(false);
  if (!session) return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, smtp: getSmtpPublicStatus() });
}

export async function POST(req) {
  const session = await requireAccess(true);
  if (!session) return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  // ── Test email ──
  if (body.action === "test-email") {
    const email = String(body.email || "").trim();
    if (!email.includes("@")) {
      return NextResponse.json({ ok: false, message: "Email tujuan tidak valid" }, { status: 400 });
    }
    const result = await sendTestEmail(email);
    if (result.sent) {
      return NextResponse.json({ ok: true, message: `✅ Test email terkirim ke ${email}` });
    }
    return NextResponse.json({ ok: false, message: `❌ Gagal kirim: ${result.reason}` }, { status: 400 });
  }

  // ── Reset ──
  if (body.action === "reset") {
    return NextResponse.json({ ok: true, smtp: resetSmtpConfig(), message: "Kredensial SMTP dihapus" });
  }

  // ── Update config ──
  const partial = {};
  if (body.host !== undefined) partial.host = body.host;
  if (body.port !== undefined) partial.port = body.port;
  if (body.user !== undefined) partial.user = body.user;
  if (body.pass !== undefined) partial.pass = body.pass; // kosong = pertahankan lama
  if (body.fromEmail !== undefined) partial.fromEmail = body.fromEmail;
  if (body.fromName !== undefined) partial.fromName = body.fromName;

  const result = updateSmtpConfig(partial, session.user ?? "admin");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, smtp: result.status, message: "Konfigurasi SMTP tersimpan" });
}
