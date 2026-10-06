/**
 * lib/investorReport.js
 * GENERATE LAPORAN INVESTOR PDF (25 Agu 2026, #4) — dipakai oleh
 * scheduler laporan terjadwal & route /api/investors/pdf.
 * Memisahkan logika dari route supaya bisa dipakai otomatis (cron).
 */
import PDFDocument from "pdfkit";
import { getLedger, computeNav } from "@/lib/investorLedgerStore";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getDemoPerformance, getEffectiveAllocations } from "@/lib/investorStore";
import fs from "fs";
import path from "path";

function fmt(n) {
  return Math.round(Number(n) || 0);
}
function money(n) {
  return "$" + fmt(n).toLocaleString("en-US");
}
export function readBranding() {
  try {
    const settingsPath = process.env.SETTINGS_DATA_PATH || path.join(process.cwd(), "data", "settings.json");
    return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  } catch {
    return {};
  }
}

export function buildInvestorReportData(investor) {
  const eqMap = {};
  try {
    const live = getAllAccountsWithId() || [];
    for (const acc of live) {
      const id = String(acc.accountId ?? acc.id ?? "");
      eqMap[id] = { balance: fmt(acc.bal ?? acc.balance ?? 0), equity: fmt((acc.bal ?? 0) + (acc.flt ?? 0)), floating: fmt(acc.flt ?? acc.floating ?? 0), live: true };
    }
  } catch {}
  // FIX (25 Agu 2026, #8 multi-LP): alokasi efektif + pro-rata persen.
  const allocs = getEffectiveAllocations(investor);
  const accounts = allocs.map(({ accountId, pct }) => {
    const factor = pct / 100;
    const live = eqMap[String(accountId)];
    if (live && live.live) {
      return { accountId: String(accountId), pct, balance: fmt(live.balance * factor), equity: fmt(live.equity * factor), floating: fmt(live.floating * factor), demo: false };
    }
    const demo = getDemoPerformance(investor.id, String(accountId));
    return {
      accountId: String(accountId),
      pct,
      balance: fmt(demo.balance * factor),
      equity: fmt(demo.equity * factor),
      floating: fmt(demo.todayPnl * factor),
      demo: true,
      series: demo.series.map((p) => ({ date: p.date, balance: fmt(p.balance * factor), equity: fmt(p.equity * factor) })),
    };
  });
  const accountEquities = {};
  accounts.forEach((a) => (accountEquities[a.accountId] = a.equity));
  const nav = computeNav(investor, accountEquities);
  const ledger = getLedger(investor.id);
  return { accounts, nav, ledger };
}

export async function generateInvestorReportPDF(investor, branding) {
  const { accounts, nav, ledger } = buildInvestorReportData(investor);
  const doc = new PDFDocument({ size: "A4", margin: 46 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const GOLD = "#8B6914";
  const GREY = "#666666";

  doc.fontSize(18).fillColor("#0F1220").text(branding.companyName || "Command Center", { align: "center" });
  doc.fontSize(12).fillColor(GOLD).text("LAPORAN INVESTOR", { align: "center" });
  doc.moveDown(0.4);
  doc.fontSize(10).fillColor(GREY).text("Nama Investor: " + (investor.name || investor.username), { align: "center" });
  doc.fontSize(9).fillColor(GREY).text("Tanggal: " + new Date().toLocaleDateString("id-ID", { dateStyle: "long" }), { align: "center" });
  doc.moveDown(0.6);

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

  doc.fontSize(10).fillColor("#0F1220").text("TRANSAKSI INVESTOR", { underline: true });
  doc.moveDown(0.2);
  doc.fontSize(8.5).fillColor(GREY).text("Deposit: " + (ledger.deposits || []).length + " transaksi (" + money((ledger.deposits || []).reduce((s, x) => s + x.amount, 0)) + ")");
  doc.fontSize(8.5).fillColor(GREY).text("Withdrawal: " + (ledger.withdrawals || []).length + " transaksi (" + money((ledger.withdrawals || []).reduce((s, x) => s + x.amount, 0)) + ")");
  doc.moveDown(1.2);

  doc.fontSize(8).fillColor(GREY).text("Disusun oleh " + (branding.directorName || ""), { align: "center" });
  doc.fontSize(7).fillColor("#999999").text("Laporan ini hanya mencakup akun milik investor yang bersangkutan dan bersifat rahasia.", { align: "center" });
  doc.moveDown(0.3);
  doc.fontSize(7).fillColor("#AAAAAA").text(
    "DISCLAIMER: Dokumen ini disusun untuk tujuan informasi, bukan nasihat keuangan atau jaminan hasil. Data dapat berubah sewaktu-waktu.",
    { align: "center", width: 460 }
  );

  doc.end();
  return await done;
}

// ── FACT SHEET INVESTOR (25 Agu 2026, #5 laporan investor-grade) ──
// PDF 1 halaman: KPI + grafik + net-of-fee (estimasi management & performance fee).
export function generateFactSheetPDF(investor, { accounts, nav, ledger }, branding) {
  const doc = new PDFDocument({ size: "A4", margin: 42 });
  const money = (v) =>
    (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const GREY = "#3A3F4B";

  // Net-of-fee (estimasi sederhana):
  const mgmtPct = 2; // management fee tahunan (contoh)
  const perfPct = 20; // performance fee dari profit positif (contoh)
  const equity = Number(nav?.totalEquity || 0);
  const profit = Number(nav?.profit || 0);
  const mgmtFee = equity * (mgmtPct / 100) * (1 / 12);
  const perfFee = profit > 0 ? profit * (perfPct / 100) : 0;
  const netProfit = profit - perfFee;

  doc.fontSize(15).fillColor("#0F1220").font("Helvetica-Bold").text("FACT SHEET INVESTOR", { align: "center" });
  doc.moveDown(0.15);
  doc.fontSize(9).fillColor(GREY).font("Helvetica").text("Ringkasan Kinerja — 1 halaman", { align: "center" });
  doc.moveDown(0.8);

  // Identitas
  doc.fontSize(10).fillColor("#0F1220").font("Helvetica-Bold").text("Investor: " + (investor.name || "—"));
  doc.fontSize(8.5).fillColor(GREY).font("Helvetica").text(
    (investor.entity ? "Entity: " + investor.entity + "   ·   " : "") +
      "Mata uang laporan: " + ((investor.currency || "USD").toUpperCase()) +
      "   ·   " + new Date().toLocaleDateString("en-CA")
  );
  doc.moveDown(0.6);

  // KPI 2 baris x 3 kolom
  const kpis = [
    ["Total Equity", money(nav?.totalEquity || 0)],
    ["NAV", money(nav?.nav || 0)],
    ["Deposit", money(nav?.deposit || 0)],
    ["Withdrawal", money(nav?.withdrawal || 0)],
    ["Profit (gross)", (profit >= 0 ? "+" : "") + money(profit)],
    ["Net (after fee)", (netProfit >= 0 ? "+" : "") + money(netProfit)],
  ];
  const colW = 150;
  const startX = 42;
  kpis.forEach((k, i) => {
    const x = startX + (i % 3) * colW;
    const y = doc.y + Math.floor(i / 3) * 46;
    doc.rect(x, y, colW - 12, 40).fillAndStroke("#F4F6FA", "#DCE2EC");
    doc.fontSize(7).fillColor(GREY).font("Helvetica-Bold").text(k[0].toUpperCase(), x + 8, y + 6, { width: colW - 26 });
    doc.fontSize(13).fillColor("#0F1220").font("Helvetica-Bold").text(k[1], x + 8, y + 18, { width: colW - 26 });
  });
  doc.moveDown(2.5);

  // Biaya
  doc.fontSize(9).fillColor("#0F1220").font("Helvetica-Bold").text("RINCIAN BIAYA (ESTIMASI)");
  doc.moveDown(0.15);
  doc.fontSize(8).fillColor(GREY).font("Helvetica").text(
    "Management fee (" + mgmtPct + "% per tahun, prorata 1 bulan): " + money(mgmtFee) +
      "      Performance fee (" + perfPct + "% dari profit): " + money(perfFee)
  );
  doc.moveDown(0.5);

  // Grafik equity (garis manual)
  const series = accounts?.[0]?.series || [];
  if (series.length >= 2) {
    const vals = series.map((p) => Number(p.equity) || 0);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;
    doc.fontSize(9).fillColor("#0F1220").font("Helvetica-Bold").text("KURVA EKUITAS (30 HARI)");
    doc.moveDown(0.4);
    const W = 480;
    const H = 70;
    const x0 = 42;
    const y0 = doc.y + H;
    doc.moveDown(H - 8);
    doc.strokeColor(vals[vals.length - 1] >= vals[0] ? "#1E7B34" : "#C0392B").lineWidth(1.6);
    vals.forEach((v, i) => {
      const x = x0 + (i / (vals.length - 1)) * W;
      const y = y0 - ((v - min) / range) * (H - 8) - 4;
      if (i === 0) doc.moveTo(x, y);
      else doc.lineTo(x, y);
    });
    doc.stroke();
    doc.moveDown(0.8);
  }

  doc.moveDown(0.8);
  doc.fontSize(8).fillColor(GREY).font("Helvetica").text("Disusun oleh " + (branding.directorName || ""), { align: "center" });
  doc.fontSize(7).fillColor("#999999").text("Faktur ini bersifat rahasia — hanya untuk investor yang bersangkutan.", { align: "center" });
  doc.moveDown(0.2);
  doc.fontSize(7).fillColor("#AAAAAA").text(
    "DISCLAIMER: Dokumen ini disusun untuk tujuan informasi, bukan nasihat keuangan atau jaminan hasil. Data dapat berubah sewaktu-waktu.",
    { align: "center", width: 460 }
  );
  return doc;
}
