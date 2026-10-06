/**
 * lib/financeStore.js
 * LAPORAN KEUANGAN (FITUR 5, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * 1. Balance Sheet (Posisi Keuangan):
 *    - ASET: Total Balance, Total Equity (bal + flt)
 *    - LIABILITAS: Margin Terpakai, Floating negatif (konservatif)
 *    - EKUITAS: NAV / Total Equity
 * 2. P&L Bulanan: dari snapshot harian (sum totalTodayPL per bulan)
 * 3. Export CSV / PDF (pdfkit sudah terinstall)
 */

import { getWithdrawEntries, getCashStats } from "./withdrawStore";

/** Balance Sheet dari daftar akun. */
export function getBalanceSheet(accounts) {
  let totalBalance = 0, totalFloating = 0, totalEquity = 0, totalMarginUsed = 0, marginLevelSum = 0, marginLevelCount = 0;
  for (const a of accounts || []) {
    const bal = a.bal ?? 0;
    const flt = a.flt ?? 0;
    totalBalance += bal;
    totalFloating += flt;
    totalEquity += bal + flt;
    const mgn = Number(a.mgn);
    if (a.netStatus === "online" && mgn > 0 && bal + flt > 0) {
      totalMarginUsed += ((bal + flt) * 100) / mgn;
      marginLevelSum += mgn;
      marginLevelCount++;
    }
  }
  const cash = getCashStats();
  return {
    aset: {
      totalBalance: Math.round(totalBalance),
      totalFloating: Math.round(totalFloating),
      totalEquity: Math.round(totalEquity),
      kasTerWithdraw: Math.round(cash.withdrawUsd),
      totalDeposit: Math.round(cash.depositUsd),
    },
    liabilitas: {
      marginTerpakai: Math.round(totalMarginUsed),
      avgMarginLevel: marginLevelCount > 0 ? Math.round(marginLevelSum / marginLevelCount) : null,
    },
    ekuitas: {
      navPortofolio: Math.round(totalEquity + cash.withdrawUsd),
      totalUnit: Math.round(cash.depositUsd),
    },
  };
}

/**
 * P&L bulanan dari snapshot harian.
 * month: "YYYY-MM" → rentang [YYYY-MM-01, YYYY-MM-31].
 */
export function getMonthlyPnL(snapshots, month) {
  if (!month) return { month: null, days: [], totalPnL: 0, avgWinRate: null };
  const from = month + "-01";
  const until = month + "-31";
  const days = snapshots
    .filter((s) => s.date >= from && s.date <= until && s.overall && s.overall.totalAccounts > 0)
    .map((s) => ({
      date: s.date,
      totalPnL: Math.round(s.overall.totalTodayPL || 0),
      // A3 (5 Agu 2026): pisah realized vs unrealized (null kalau belum ada data tplc)
      realizedPnL: s.overall.totalRealizedPL != null ? Math.round(s.overall.totalRealizedPL) : null,
      unrealizedPnL: s.overall.totalUnrealizedPL != null ? Math.round(s.overall.totalUnrealizedPL) : null,
      totalBalance: Math.round(s.overall.totalBalance || 0),
      winRate: s.overall.avgWinRate != null ? Math.round(s.overall.avgWinRate) : null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const totalPnL = days.reduce((s, d) => s + d.totalPnL, 0);
  const validRealized = days.filter((d) => d.realizedPnL != null);
  const totalRealized = validRealized.reduce((s, d) => s + d.realizedPnL, 0);
  const validWr = days.filter((d) => d.winRate != null);
  const avgWinRate = validWr.length > 0 ? Math.round(validWr.reduce((s, d) => s + d.winRate, 0) / validWr.length) : null;
  return {
    month,
    days,
    totalPnL,
    // A3: realized bulanan kalau minimal 1 hari punya data tplc; null kalau belum
    totalRealizedPnL: validRealized.length > 0 ? totalRealized : null,
    totalUnrealizedPnL: validRealized.length > 0 ? totalPnL - totalRealized : null,
    avgWinRate,
  };
}

/** Format CSV laporan keuangan (header + baris). */
export function financeToCsv(balanceSheet, pnl, month, company = {}) {
  const lines = [];
  // FIX (5 Agu 2026, keputusan Boss — white label): sebelum laporan,
  // tampilkan header perusahaan pengguna (nama, alamat, kontak) supaya
  // export bisa langsung dikasih ke klien.
  const cName = company.companyName || "Command Center";
  lines.push(cName.toUpperCase());
  if (company.companyAddress) lines.push(company.companyAddress);
  if (company.companyCity) lines.push(`${company.companyCity}${company.companyCountry ? ", " + company.companyCountry : ""}`);
  if (company.website) lines.push(company.website);
  if (company.email) lines.push(company.email);
  if (company.phone) lines.push(company.phone);
  lines.push("");
  lines.push(`Financial Report - ${month || "All"}`);
  lines.push("");
  lines.push("=== BALANCE SHEET ===");
  lines.push("Category,Item,Value (USD)");
  lines.push(`ASSETS,Total Balance,${balanceSheet.aset.totalBalance}`);
  lines.push(`ASSETS,Total Floating,${balanceSheet.aset.totalFloating}`);
  lines.push(`ASSETS,Total Equity,${balanceSheet.aset.totalEquity}`);
  lines.push(`ASSETS,Cash Already Withdrawn,${balanceSheet.aset.kasTerWithdraw}`);
  lines.push(`LIABILITIES,Margin Used,${balanceSheet.liabilitas.marginTerpakai}`);
  lines.push(`EQUITY,Portfolio NAV,${balanceSheet.ekuitas.navPortofolio}`);
  lines.push("");
  lines.push("=== MONTHLY P&L ===");
  lines.push("Date,Total P&L (USD),Realized (USD),Unrealized (USD),Total Balance,Win Rate (%)");
  for (const d of pnl.days) {
    lines.push(`${d.date},${d.totalPnL},${d.realizedPnL ?? ""},${d.unrealizedPnL ?? ""},${d.totalBalance},${d.winRate ?? ""}`);
  }
  lines.push(`TOTAL,${pnl.totalPnL},${pnl.totalRealizedPnL ?? ""},${pnl.totalUnrealizedPnL ?? ""},,${pnl.avgWinRate ?? ""}`);
  return lines.join("\n");
}
