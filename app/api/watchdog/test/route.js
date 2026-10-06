/**
 * POST /api/watchdog/test — Kirim notifikasi uji ke Telegram (admin only)
 * (22 Agu 2026, whitelabel) — dipakai tombol "Kirim Notifikasi Uji"
 * di halaman /monitoring. Memakai chat IDs dari config watchdog.
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { sendWatchdogTest, runWatchdogCheck, getWatchdogLog, getLastCheckAt } from "@/lib/watchdog";

export const dynamic = "force-dynamic";

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await sendWatchdogTest();
    const check = runWatchdogCheck();
    return NextResponse.json({
      ok: true,
      message: result.sentTo.length > 0
        ? `Notifikasi uji terkirim ke ${result.sentTo.length} chat`
        : "Tidak ada chat ID tujuan — isi Chat ID Telegram di halaman ini.",
      sentTo: result.sentTo,
      chatIds: result.chatIds,
      check,
      lastCheckAt: getLastCheckAt(),
      logCount: getWatchdogLog(50).length,
    });
  } catch (e) {
    console.error("[watchdog] Test error:", e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 500 });
  }
}
