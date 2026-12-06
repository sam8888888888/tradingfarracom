/**
 * /api/investors/factsheet — FACT SHEET INVESTOR PDF 1 HALAMAN (25 Agu 2026, #5)
 * GET ?investorId=xxx → PDF ringkas (KPI + grafik + net-of-fee).
 * - Pengelola (admin/sekretaris): investor mana pun.
 * - Investor: HANYA dirinya sendiri (isolasi).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestor, getInvestorByUsername } from "@/lib/investorStore";
import { buildInvestorReportData, generateFactSheetPDF, readBranding } from "@/lib/investorReport";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const requestedId = url.searchParams.get("investorId") || "";

  let investor;
  if (["admin", "sekretaris"].includes(session.role)) {
    investor = getInvestor(requestedId);
    if (!investor) return NextResponse.json({ error: "Investor tidak ditemukan" }, { status: 404 });
  } else if (session.role === "investor") {
    investor = getInvestorByUsername(session.username);
    if (!investor) return NextResponse.json({ error: "Profil investor tidak ditemukan" }, { status: 404 });
    if (requestedId && requestedId !== investor.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let data;
  try {
    data = await buildInvestorReportData(investor);
  } catch (e) {
    return NextResponse.json({ error: "buildData: " + e.message }, { status: 500 });
  }
  const { accounts, nav, ledger } = data || {};

  const branding = readBranding();
  const doc = generateFactSheetPDF(investor, { accounts, nav, ledger }, branding);

  const done = new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.end();
  const pdf = await done;
  const slug = (investor.name || "investor").replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="factsheet_${slug}.pdf"`,
    },
  });
}
