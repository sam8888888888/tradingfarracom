/**
 * /api/swap-tracker — SWAP BLEEDING TRACKER (ITEM 1, 5 Agu 2026)
 * GET ?days=30 → { ok, history } (admin + sekretaris)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession } from "@/lib/auth";
import { getSwapHistory } from "@/lib/swapStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const days = Math.min(parseInt(url.searchParams.get("days") || "30", 10), 365);
  return NextResponse.json({ ok: true, history: getSwapHistory(days) });
}
