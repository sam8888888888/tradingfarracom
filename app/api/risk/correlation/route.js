/**
 * GET /api/risk/correlation
 * Prioritas 4 (4 Agu 2026): Correlation Matrix antar akun/broker.
 * Baca dari snapshot harian (deret floating) → hitung korelasi Pearson.
 * Query: ?from=YYYY-MM-DD&until=YYYY-MM-DD&minDays=N
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { computeCorrelationMatrix } from "@/lib/dailySnapshot";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const from = url.searchParams.get("from") || undefined;
  const until = url.searchParams.get("until") || undefined;
  const minDays = parseInt(url.searchParams.get("minDays") || "5", 10);

  const result = computeCorrelationMatrix({ from, until, minDays });
  return NextResponse.json({ ok: true, ...result });
}
