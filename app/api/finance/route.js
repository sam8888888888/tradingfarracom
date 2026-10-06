/**
 * /api/finance — LAPORAN KEUANGAN (FITUR 5, 5 Agu 2026)
 * GET ?month=YYYY-MM&format=csv
 *   - format json (default): { ok, balanceSheet, pnl }
 *   - format csv: text/csv laporan keuangan
 * Admin + sekretaris (read-only).
 */
import { NextResponse } from "next/server";
import { verifyStaffSession } from "@/lib/auth";
import { getAllAccountsPublicView } from "@/lib/accountStore";
import { getBalanceSheet, getMonthlyPnL, financeToCsv } from "@/lib/financeStore";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";
import fs from "fs";
import path from "path";

// FIX (5 Agu 2026, keputusan Boss — white label): header perusahaan di CSV.
function readBranding() {
  try {
    const settingsPath = process.env.SETTINGS_DATA_PATH || path.join(process.cwd(), "data", "settings.json");
    return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  } catch {
    return {};
  }
}

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
  const format = url.searchParams.get("format") || "json";

  const accounts = getAllAccountsPublicView();
  const balanceSheet = getBalanceSheet(accounts);
  const snapshots = getSnapshotsInRange("2000-01-01", "2100-12-31");
  const pnl = getMonthlyPnL(snapshots, month);

  if (format === "csv") {
    const csv = financeToCsv(balanceSheet, pnl, month, readBranding());
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv;charset=utf-8",
        "Content-Disposition": `attachment; filename="financial_report_${month}.csv"`,
      },
    });
  }

  return NextResponse.json({ ok: true, month, balanceSheet, pnl });
}
