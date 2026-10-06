/**
 * /api/finance/pdf — FINANCIAL REPORT PDF (FITUR 5, 5 Agu 2026)
 * GET ?month=YYYY-MM → PDF via pdfkit.
 * Admin + sekretaris.
 */
import { verifyStaffSession } from "@/lib/auth";
import { getAllAccountsPublicView } from "@/lib/accountStore";
import { getBalanceSheet, getMonthlyPnL } from "@/lib/financeStore";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";
// WHITE LABEL (5 Agu 2026): branding dinamis dari settings — logo, nama
// perusahaan, alamat, website/email/phone, nama direktur (footer).
// PENTING: baca settings.json LANGSUNG (bukan getSettings() yang pakai
// cache module) — Next.js standalone memecah bundle per route, cache
// settingsStore di instance route ini TIDAK sinkron dgn PATCH /api/settings.
import fs from "fs";
import path from "path";

const UPLOAD_DIR = process.env.UPLOADS_DIR || path.join(process.cwd(), "data", "uploads");

function readBranding() {
  try {
    const settingsPath = process.env.SETTINGS_DATA_PATH || path.join(process.cwd(), "data", "settings.json");
    return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  } catch {
    return {};
  }
}

// route handler butuh Node runtime (pdfkit bukan edge)
export const dynamic = "force-dynamic";

export const runtime = "nodejs";

function fmtUsd(v) {
  return "$" + Math.round(v).toLocaleString("en-US");
}

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = new URL(req.url);
  const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);

  const PDFDocument = (await import("pdfkit")).default;
  const accounts = getAllAccountsPublicView();
  const balanceSheet = getBalanceSheet(accounts);
  const snapshots = getSnapshotsInRange("2000-01-01", "2100-12-31");
  const pnl = getMonthlyPnL(snapshots, month);

  const doc = new PDFDocument({ margin: 48, size: "A4" });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));

  return new Promise((resolve, reject) => {
    doc.on("end", () => {
      const buffer = Buffer.concat(chunks);
      resolve(new Response(buffer, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="financial_report_${month}.pdf"`,
        },
      }));
    });
    doc.on("error", reject);

    // ── WHITE LABEL: header branding dinamis ──
    const settings = readBranding();
    const companyName = settings.companyName || "Command Center";
    const directorName = settings.directorName || "Dato' Dr. Haji Sami'an, M.B.A";
    const logoUrl = settings.reportLogoUrl || settings.logoUrl || "";
    let logoPath = null;
    if (logoUrl && logoUrl.startsWith("/api/settings/logo/")) {
      const fn = logoUrl.split("/").pop();
      const p = path.join(UPLOAD_DIR, fn);
      if (fs.existsSync(p)) logoPath = p;
    }

    // Logo kiri atas (kalau ada) + judul laporan
    if (logoPath) {
      try {
        doc.image(logoPath, 48, 44, { width: 42, height: 42 });
        doc.fontSize(16).text("FINANCIAL REPORT", 100, 48, { align: "left" });
        doc.fontSize(9).fillColor("#333").text(companyName, 100, 66);
      } catch (e) {
        doc.fontSize(16).text("FINANCIAL REPORT", { align: "center" });
      }
    } else {
      doc.fontSize(16).text("FINANCIAL REPORT", { align: "center" });
    }
    doc.fontSize(10).fillColor("#000").text(`${companyName} — Periode: ${month}`, { align: "center" });
    if (settings.tagline) {
      doc.fontSize(8).fillColor("#666").text(settings.tagline, { align: "center" });
    }
    const contactBits = [
      settings.address, settings.website, settings.email, settings.phone,
    ].filter(Boolean);
    if (contactBits.length) {
      doc.fontSize(8).fillColor("#888").text(contactBits.join(" · "), { align: "center" });
    }
    doc.fontSize(8).fillColor("#666").text("Disusun otomatis oleh Command Center (native accounting engine)", { align: "center" });
    doc.moveDown(2);

    // ── Balance Sheet ──
    doc.fontSize(12).fillColor("#000").text("BALANCE SHEET");
    doc.moveDown(0.5);
    const bsRows = [
      ["ASET", "Total Balance (58 accounts)", fmtUsd(balanceSheet.aset.totalBalance)],
      ["ASET", "Total Floating (Unrealized)", fmtUsd(balanceSheet.aset.totalFloating)],
      ["ASET", "Total Equity", fmtUsd(balanceSheet.aset.totalEquity)],
      ["ASET", "Cash Already Withdrawn", fmtUsd(balanceSheet.aset.kasTerWithdraw)],
      ["ASET", "Total Deposit (Capital In)", fmtUsd(balanceSheet.aset.totalDeposit)],
      ["LIABILITAS", "Margin Used", fmtUsd(balanceSheet.liabilitas.marginTerpakai)],
      ["LIABILITAS", "Average Margin Level", balanceSheet.liabilitas.avgMarginLevel != null ? `${balanceSheet.liabilitas.avgMarginLevel}%` : "-"],
      ["EKUITAS", "NAV Portofolio", fmtUsd(balanceSheet.ekuitas.navPortofolio)],
      ["EKUITAS", "Total Units Outstanding", fmtUsd(balanceSheet.ekuitas.totalUnit)],
    ];
    drawTable(doc, ["Kategori", "Item", "Value (USD)"], bsRows);

    doc.moveDown(2);

    // ── P&L Bulanan ──
    doc.fontSize(12).fillColor("#000").text(`LABA RUGI BULANAN — ${month}`);
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Total P&L: ${pnl.totalPnL >= 0 ? "+" : ""}${fmtUsd(pnl.totalPnL)}  |  Rata-rata Win Rate: ${pnl.avgWinRate != null ? pnl.avgWinRate + "%" : "-"}`, { continued: false });
    doc.fontSize(9).fillColor("#444").text(
      pnl.totalRealizedPnL != null
        ? `Realized: ${pnl.totalRealizedPnL >= 0 ? "+" : ""}${fmtUsd(pnl.totalRealizedPnL)}  |  Unrealized: ${pnl.totalUnrealizedPnL >= 0 ? "+" : ""}${fmtUsd(pnl.totalUnrealizedPnL)}`
        : "Realized vs Unrealized: data tplc belum tersedia (tunggu EA v6.12 kirim realized P/L)",
      { continued: false }
    );
    doc.moveDown(0.5);
    if (pnl.days.length === 0) {
      doc.fontSize(9).fillColor("#888").text("Belum ada data snapshot harian untuk bulan ini (data EA mulai terkumpul setelah EA v6.10 deploy).");
    } else {
      const pnlRows = pnl.days.map((d) => [
        d.date,
        d.totalPnL >= 0 ? "+" + fmtUsd(d.totalPnL) : fmtUsd(d.totalPnL),
        d.realizedPnL != null ? (d.realizedPnL >= 0 ? "+" + fmtUsd(d.realizedPnL) : fmtUsd(d.realizedPnL)) : "-",
        d.unrealizedPnL != null ? (d.unrealizedPnL >= 0 ? "+" + fmtUsd(d.unrealizedPnL) : fmtUsd(d.unrealizedPnL)) : "-",
        fmtUsd(d.totalBalance),
        d.winRate != null ? d.winRate + "%" : "-",
      ]);
      drawTable(doc, ["Tanggal", "P&L", "Realized", "Unrealized", "Balance", "WR"], pnlRows);
    }

    doc.moveDown(3);
    // WHITE LABEL (5 Agu 2026): footer wajib SOP — nama direktur dari settings
    doc.fontSize(10).fillColor("#000").text(`Disusun oleh ${directorName}`, { align: "center" });
    doc.moveDown(0.5);
    // JEJAK PEMBUAT (5 Agu 2026, permintaan Boss — anti-ubah, selalu tampil)
    doc.fontSize(8).fillColor("#666").text("Designed and Developed by TheDonLabs.com · Made with Love in Surabaya, Indonesia", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(8).fillColor("#888").text("DISCLAIMER: Laporan disusun untuk tujuan pembukuan internal. Data dari sumber publik/EA dan dapat berubah. Bukan nasihat keuangan.", { align: "center" });

    doc.end();
  });
}

function drawTable(doc, headers, rows) {
  const startX = 48;
  const colWidth = [65, 85, 85, 85, 85, 60];
  let y = doc.y;
  doc.fontSize(9).fillColor("#000");
  // header
  headers.forEach((h, i) => {
    doc.rect(startX + colWidth.slice(0, i).reduce((s, w) => s + w, 0), y, colWidth[i], 18).fill("#eef2f7");
  });
  headers.forEach((h, i) => {
    doc.fillColor("#000").text(h, startX + colWidth.slice(0, i).reduce((s, w) => s + w, 0) + 4, y + 5, { width: colWidth[i] - 6 });
  });
  y += 18;
  // rows
  for (const row of rows) {
    const rowH = 16;
    doc.fontSize(8);
    row.forEach((cell, i) => {
      doc.fillColor("#333").text(String(cell), startX + colWidth.slice(0, i).reduce((s, w) => s + w, 0) + 4, y + 4, { width: colWidth[i] - 6 });
    });
    y += rowH;
    doc.moveTo(startX, y).lineTo(startX + colWidth.reduce((s, w) => s + w, 0), y).strokeColor("#ccc").lineWidth(0.5).stroke();
  }
  doc.y = y + 8;
}
