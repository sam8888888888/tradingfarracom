/**
 * POST /api/risk/post-mortem
 * (5 Agu 2026) — kirim Daily Post-Mortem SEKARANG secara manual.
 * Berguna untuk ujicoba tanpa menunggu jadwal 05:00.
 * Admin only. Body kosong.
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { sendDailyPostMortem } from "@/lib/dailyPostMortem";

export const dynamic = "force-dynamic";

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const stats = sendDailyPostMortem();
    return NextResponse.json({
      ok: true,
      message: "Post-Mortem sent to Telegram",
      online: stats.onlineCount,
      total: stats.totalCount,
      pnl: stats.totalTpl,
    });
  } catch (e) {
    console.error("[postMortem] Manual trigger error:", e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 500 });
  }
}
