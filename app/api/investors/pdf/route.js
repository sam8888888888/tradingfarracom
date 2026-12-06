/**
 * /api/investors/pdf — LAPORAN INVESTOR PDF (25 Agu 2026, #2)
 * GET ?investorId=xxx → PDF laporan per investor (pdfkit).
 * - Pengelola (admin/sekretaris): PDF untuk investor mana pun.
 * - Investor: hanya PDF untuk dirinya sendiri (isolasi).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import PDFDocument from "pdfkit";
import { getInvestor, getInvestorByUsername, getEffectiveAllocations } from "@/lib/investorStore";
import { getLedger, computeNav } from "@/lib/investorLedgerStore";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getDemoPerformance } from "@/lib/investorStore";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export const runtime = "nodejs";

function fmt(n) {
  return Math.round(Number(n) || 0);
}
function money(n) {
  return "$" + fmt(n).toLocaleString("en-US");
}
function readBranding() {
  try {
    const settingsPath = process.env.SETTINGS_DATA_PATH || path.join(process.cwd(), "data", "settings.json");
    return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  } catch {
    return {};
  }
}

async function buildData(investor) {
  const eqMap = {};
  try {
    const live = getAllAccountsWithId() || [];
    for (const acc of live) {
      const id = String(acc.accountId ?? acc.id ?? "");
      eqMap[id] = { balance: fmt(acc.bal ?? acc.balance ?? 0), equity: fmt((acc.bal ?? 0) + (acc.flt ?? 0)), floating: fmt(acc.flt ?? acc.floating ?? 0), live: true };
    }
  } catch {}
  // FIX (8 Sep 2026, audit real-money Aaron): daftar akun pakai alokasi
  // EFEKTIF (allocations), bukan `investor.accounts` yang dikosongkan
  // assignAccount — kalau tidak, PDF investor real tanpa akun.
  const allocs = getEffectiveAllocations(investor);
  const accounts = allocs.map(({ accountId, pct }) => {
    const factor = pct / 100;
    const live = eqMap[String(accountId)];
    if (live && live.live) return { accountId: String(accountId), balance: Math.round(live.balance * factor), equity: Math.round(live.equity * factor), floating: Math.round(live.floating * factor), demo: false };
    const demo = getDemoPerformance(investor.id, String(accountId));
    return { accountId: String(accountId), balance: Math.round(demo.balance * factor), equity: Math.round(demo.equity * factor), floating: Math.round(demo.todayPnl * factor), demo: true, series: demo.series };
  });
  const accountEquities = {};
  accounts.forEach((a) => (accountEquities[a.accountId] = a.equity));
  const nav = computeNav(investor, accountEquities);
  const ledger = getLedger(investor.id);
  return { accounts, nav, ledger };
}

export async function GET(req) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const isManager = session.role === "admin" || session.role === "sekretaris";
  if (!isManager && session.role !== "investor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const requestedId = url.searchParams.get("investorId") || "";

  // Investor hanya boleh PDF untuk dirinya sendiri
  let investor = null;
  if (isManager) {
    investor = getInvestor(requestedId);
    if (!investor) return NextResponse.json({ error: "Investor tidak ditemukan" }, { status: 404 });
  } else {
    investor = getInvestorByUsername(session.username);
    if (!investor) return NextResponse.json({ error: "Profil investor tidak ditemukan" }, { status: 404 });
    // FIX (25 Agu 2026, privasi): investor TIDAK boleh meminta PDF
    // investor lain — kalau mencoba, tolak eksplisit.
    if (requestedId && requestedId !== investor.id) {
      return NextResponse.json({ error: "Forbidden — Anda hanya bisa mengunduh laporan Anda sendiri" }, { status: 403 });
    }
  }

  let data;
  try {
    data = await buildData(investor);
  } catch (e) {
    console.error("[investors/pdf] buildData error:", e);
    return NextResponse.json({ error: "buildData: " + e.message }, { status: 500 });
  }
  const { accounts, nav, ledger } = data || {};
  if (!nav) {
    console.error("[investors/pdf] nav undefined, data keys:", Object.keys(data || {}));
    return NextResponse.json({ error: "nav undefined" }, { status: 500 });
  }
  const branding = readBranding();

  // ── Generate PDF ──
  const doc = new PDFDocument({ size: "A4", margin: 46 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const GOLD = "#8B6914";
  const GREY = "#666666";

  // Header
  doc.fontSize(18).fillColor("#0F1220").text(branding.companyName || "Command Center", { align: "center" });
  doc.fontSize(12).fillColor(GOLD).text("LAPORAN INVESTOR", { align: "center" });
  doc.moveDown(0.4);
  doc.fontSize(10).fillColor(GREY).text("Nama Investor: " + (investor.name || investor.username), { align: "center" });
  doc.fontSize(9).fillColor(GREY).text("Tanggal: " + new Date().toLocaleDateString("id-ID", { dateStyle: "long" }), { align: "center" });
  doc.moveDown(0.6);

  // KPI
  doc.fontSize(10).fillColor("#0F1220").text("RINGKASAN KINERJA", { underline: true });
  doc.moveDown(0.2);
  const kpis = [
    ["Total Equity", money(nav.totalEquity)],
    ["NAV", money(nav.nav)],
    ["Modal Masuk", money(nav.totalDeposit)],
    ["Total Penarikan", money(nav.totalWithdrawal)],
    ["Profit / Rugi", (nav.pnl >= 0 ? "+" : "") + money(nav.pnl)],
  ];
  kpis.forEach(([label, value]) => {
    doc.fontSize(9.5).fillColor(GREY).text(label, { continued: true, width: 180 });
    doc.fillColor("#0F1220").text(": " + value, { align: "right" });
  });
  doc.moveDown(0.5);

  // Tabel akun
  doc.fontSize(10).fillColor("#0F1220").text("RINCIAN AKUN", { underline: true });
  doc.moveDown(0.2);
  const head = ["Akun", "Balance", "Equity", "P/L Hari Ini"];
  const colX = [46, 220, 300, 380];
  doc.fontSize(9).fillColor(GOLD);
  head.forEach((h, i) => doc.text(h, colX[i], doc.y, { width: 130 }));
  doc.moveDown(0.2);
  accounts.forEach((a) => {
    const rowY = doc.y;
    doc.fontSize(9).fillColor("#0F1220");
    doc.text("#" + a.accountId + (a.demo ? " (demo)" : ""), colX[0], rowY, { width: 130 });
    doc.text(money(a.balance), colX[1], rowY, { width: 130 });
    doc.text(money(a.equity), colX[2], rowY, { width: 130 });
    doc.fillColor(a.floating >= 0 ? "#1E7B34" : "#C0392B").text((a.floating >= 0 ? "+" : "") + money(a.floating), colX[3], rowY, { width: 130 });
    doc.moveDown(0.3);
  });
  doc.moveDown(0.5);

  // Equity curve (garis manual)
  const firstAcc = accounts.find((a) => a.series && a.series.length > 1);
  if (firstAcc) {
    doc.fontSize(10).fillColor("#0F1220").text("KURVA EKUITAS — Akun #" + firstAcc.accountId, { underline: true });
    doc.moveDown(0.3);
    const vals = firstAcc.series.map((p) => Number(p.equity || p.balance || 0));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;
    const W = 500;
    const H = 90;
    const x0 = 46;
    const y0 = doc.y + H;
    const up = vals[vals.length - 1] >= vals[0];
    doc.moveDown(H - 8);
    doc.strokeColor(up ? "#1E7B34" : "#C0392B").lineWidth(1.6);
    vals.forEach((v, i) => {
      const x = x0 + (i / (vals.length - 1)) * W;
      const y = y0 - ((v - min) / range) * (H - 10) - 4;
      if (i === 0) doc.moveTo(x, y);
      else doc.lineTo(x, y);
    });
    doc.stroke();
    doc.moveDown(0.5);
  }

  // Riwayat deposit/withdraw ringkas
  doc.fontSize(10).fillColor("#0F1220").text("TRANSAKSI INVESTOR", { underline: true });
  doc.moveDown(0.2);
  doc.fontSize(8.5).fillColor(GREY).text("Deposit: " + (ledger.deposits || []).length + " transaksi (" + money((ledger.deposits || []).reduce((s, x) => s + x.amount, 0)) + ")");
  doc.fontSize(8.5).fillColor(GREY).text("Withdrawal: " + (ledger.withdrawals || []).length + " transaksi (" + money((ledger.withdrawals || []).reduce((s, x) => s + x.amount, 0)) + ")");
  doc.moveDown(1.2);

  // Footer
  doc.fontSize(8).fillColor(GREY).text("Disusun oleh " + (branding.directorName || ""), { align: "center" });
  doc.fontSize(7).fillColor("#999999").text("Laporan ini hanya mencakup akun milik investor yang bersangkutan dan bersifat rahasia.", { align: "center" });
  doc.moveDown(0.3);
  doc.fontSize(7).fillColor("#AAAAAA").text(
    "DISCLAIMER: Dokumen ini disusun untuk tujuan informasi, bukan nasihat keuangan atau jaminan hasil. Data dapat berubah sewaktu-waktu.",
    { align: "center", width: 460 }
  );

  doc.end();
  const pdf = await done;
  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="laporan_investor_${(investor.username || "x").toLowerCase()}.pdf"`,
    },
  });
}
