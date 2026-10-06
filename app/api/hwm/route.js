/**
 * /api/hwm — HWM MINGGUAN TRACKER (ITEM 5, 5 Agu 2026)
 * GET → { ok, hwm } (admin + sekretaris)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession } from "@/lib/auth";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";
import { getWeeklyHwm } from "@/lib/hwmStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const snapshots = getSnapshotsInRange("2000-01-01", "2100-12-31");
  const accounts = getAllAccountsWithId();
  return NextResponse.json({ ok: true, hwm: getWeeklyHwm(snapshots, accounts) });
}
