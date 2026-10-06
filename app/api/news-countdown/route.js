/**
 * /api/news-countdown — NEWS COUNTDOWN (Point 1, 5 Agu 2026)
 * GET → { ok, news } — admin + sekretaris
 * ?impact=HIGH (default) | ALL — filter impact
 */
import { NextResponse } from "next/server";
import { verifyStaffSession } from "@/lib/auth";
import { getUpcomingNews } from "@/lib/calendarStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const impact = (url.searchParams.get("impact") || "HIGH").toUpperCase();
  const news = getUpcomingNews({ impactFilter: impact === "ALL" ? null : impact });
  return NextResponse.json({ ok: true, news });
}
