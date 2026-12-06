/**
 * /api/investors/schedule — JADWAL LAPORAN INVESTOR (25 Agu 2026, #4)
 * GET  → config jadwal
 * POST → { action: "save", enabled, dayOfMonth, hourMyt } (admin/sekretaris)
 * POST → { action: "send-now" }  → kirim semua laporan investor SEKARANG
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestorSchedule, updateInvestorSchedule, markInvestorReportSent } from "@/lib/investorScheduleStore";
import { getInvestors } from "@/lib/investorStore";
import { generateInvestorReportPDF, readBranding } from "@/lib/investorReport";
import { sendReportEmail } from "@/lib/emailSender";

async function requireManager() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== "admin" && session.role !== "sekretaris")) return null;
  return session;
}

export const dynamic = "force-dynamic";

export const runtime = "nodejs";

async function sendAllInvestorReports() {
  const investors = getInvestors().filter((i) => i.active && i.email);
  const branding = readBranding();
  const results = [];
  let sent = 0;
  let skipped = 0;
  for (const inv of investors) {
    try {
      const pdf = await generateInvestorReportPDF(inv, branding);
      const res = await sendReportEmail({
        to: inv.email,
        subject: `Laporan Investor — ${inv.name || inv.username} (${new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" })})`,
        text: `Halo ${inv.name || inv.username},\n\nTerlampir laporan performa akun Anda. Laporan ini hanya mencakup akun milik Anda.\n\nHormat kami,\n${branding.directorName || "Pengelola"}`,
        pdfBuffer: pdf,
        pdfName: `laporan_investor_${(inv.username || "x").toLowerCase()}.pdf`,
      });
      if (res && res.sent) {
        sent++;
        results.push({ username: inv.username, sent: true });
      } else {
        skipped++;
        results.push({ username: inv.username, sent: false, reason: res?.reason || "SMTP belum dikonfigurasi / gagal" });
      }
    } catch (e) {
      skipped++;
      results.push({ username: inv.username, sent: false, reason: e.message });
    }
  }
  const myt = new Date(Date.now() + 8 * 3600000);
  const monthLabel = myt.toISOString().slice(0, 7);
  if (sent > 0) markInvestorReportSent(monthLabel);
  return { sent, skipped, results, monthLabel };
}

export async function GET() {
  const session = await requireManager();
  if (!session) return NextResponse.json({ ok: false, error: "Akses khusus pengelola" }, { status: 403 });
  return NextResponse.json({ ok: true, schedule: getInvestorSchedule() });
}

export async function POST(req) {
  // FIX (8 Sep 2026, audit real-money Aaron): aksi kirim massal laporan
  // (send-now) & ubah jadwal HANYA admin — sekretaris read-only. Laporan
  // berisi data finansial pribadi investor yang dikirim ke email eksternal.
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Khusus admin" }, { status: 403 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Body tidak valid" }, { status: 400 });
  }
  if (body?.action === "send-now") {
    const r = await sendAllInvestorReports();
    return NextResponse.json({ ok: true, ...r });
  }
  if (body?.action === "save") {
    const { enabled, dayOfMonth, hourMyt } = body;
    const updates = {};
    if (typeof enabled === "boolean") updates.enabled = enabled;
    if (dayOfMonth) updates.dayOfMonth = Math.min(28, Math.max(1, Number(dayOfMonth) || 1));
    if (hourMyt !== undefined) updates.hourMyt = Math.min(23, Math.max(0, Number(hourMyt) || 0));
    const sched = updateInvestorSchedule(updates);
    return NextResponse.json({ ok: true, schedule: sched });
  }
  return NextResponse.json({ ok: false, error: "Aksi tidak dikenal" }, { status: 400 });
}
