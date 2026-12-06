/**
 * /api/investors/risk — RISK REPORT PER INVESTOR (25 Agu 2026, #12 audit whale)
 * Drawdown, floating, return, status risk per investor.
 * - Pengelola (admin/sekretaris): SEMUA investor
 * - Role investor: hanya data dirinya sendiri (privasi #1)
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestors, getDemoPerformance, getEffectiveAllocations } from "@/lib/investorStore";
import { getAllAccountsWithId } from "@/lib/accountStore";

export const dynamic = "force-dynamic";

async function sessionInfo() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value || "";
  if (!token) return null;
  return await verifySessionToken(token);
}

function computeMaxDrawdown(series) {
  let peak = null, maxDd = 0;
  for (const pt of series || []) {
    const eq = Number(pt.equity || 0);
    if (eq <= 0) continue;
    if (peak === null || eq > peak) peak = eq;
    if (peak > 0) {
      const dd = ((peak - eq) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return Math.round(maxDd * 10) / 10;
}

function riskStatus(dd, floatingPct) {
  if (dd >= 25 || floatingPct <= -20) return { label: "KRITIS", color: "red" };
  if (dd >= 10 || floatingPct <= -8) return { label: "PERHATIAN", color: "amber" };
  return { label: "AMAN", color: "emerald" };
}

export async function GET() {
  const session = await sessionInfo();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const isManager = ["admin", "sekretaris"].includes(session.role);
  const isInvestor = session.role === "investor";

  // FIX (25 Agu 2026, #12 — privasi #1): guest TIDAK boleh lihat data risk
  // (termasuk daftar investor). Hanya pengelola & investor (datanya sendiri).
  if (!isManager && !isInvestor) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Investor hanya boleh lihat dirinya sendiri (privasi #1)
  const investors = getInvestors();
  let targetList = investors;
  if (isInvestor) {
    targetList = investors.filter((inv) => inv.username === session.username);
  }

  const accounts = getAllAccountsWithId();
  const result = [];

  for (const inv of targetList) {
    const eff = getEffectiveAllocations(inv);
    const eqMap = {};
    let nav = 0, floating = 0, allocatedPct = 0;

    for (const acc of accounts) {
      const alloc = eff.find((e) => e.accountId === acc.accountId);
      if (alloc && alloc.pct > 0) {
        const pct = alloc.pct / 100;
        const eq = Number(acc.bal || 0) + Number(acc.flt || 0);
        const share = eq * pct;
        eqMap[acc.accountId] = share;
        nav += share;
        floating += Number(acc.flt || 0) * pct;
        allocatedPct += pct;
      }
    }

    let series = [];
    let maxDd = 0;
    let initialNav = 0;

    // FIX (8 Sep 2026, audit real-money Aaron): data DEMO hanya utk
    // investor demo. Sebelumnya drawdown/return investor REAL dihitung
    // dari deret sintetis — keputusan risiko bisa keliru.
    if (inv.demo) {
      const demo = getDemoPerformance(inv.id, "bench_1009001", 90);
      series = demo?.series || [];
      maxDd = computeMaxDrawdown(series);
      initialNav = series.length ? Number(series[0].equity || 0) : 0;
      if (nav === 0 && series.length) {
        nav = Number(series[series.length - 1].equity || 0);
      }
    }

    const returnPct = initialNav > 0 ? Math.round(((nav - initialNav) / initialNav) * 1000) / 10 : 0;
    const floatingPct = nav > 0 ? Math.round((floating / nav) * 1000) / 10 : 0;
    const status = riskStatus(maxDd, floatingPct);

    result.push({
      id: inv.id,
      name: inv.name,
      currency: inv.currency || "USD",
      entity: inv.entity || "",
      nav: Math.round(nav),
      initialNav: Math.round(initialNav),
      returnPct,
      maxDrawdownPct: maxDd,
      floating,
      floatingPct,
      allocatedPct: Math.round(allocatedPct * 100),
      status,
    });
  }

  return NextResponse.json({
    ok: true,
    isManager,
    investors: result,
  });
}
