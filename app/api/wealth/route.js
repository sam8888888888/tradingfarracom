/**
 * /api/wealth — TOTAL WEALTH DASHBOARD (25 Agu 2026, #11 audit whale)
 * Rekapitulasi seluruh aset dalam 1 layar: kas vault + portfolio broker +
 * dana investor (terpisah). Admin/sekretaris ONLY.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getBrokers } from "@/lib/brokerStore";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getBalanceSheet } from "@/lib/financeStore";
import { computeExecutiveMetrics } from "@/lib/executiveMetrics";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestors, getDemoPerformance, getEffectiveAllocations } from "@/lib/investorStore";
import { getCashStats } from "@/lib/withdrawStore";
import { getSnapshotsInRange } from "@/lib/dailySnapshot";

export const dynamic = "force-dynamic";

async function roleFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value || "";
  if (!token) return null;
  const s = await verifySessionToken(token);
  return s?.role || null;
}

export async function GET() {
  const role = await roleFromRequest();
  if (!role || !["admin", "sekretaris"].includes(role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const accounts = getAllAccountsWithId();
  const brokers = getBrokers();
  const bs = getBalanceSheet(accounts);
  const em = computeExecutiveMetrics(accounts);
  const cash = getCashStats();

  // Investor: NAV per investor (dari alokasi + demo performance)
  const investors = getInvestors();
  let totalNav = 0;
  const investorList = [];
  for (const inv of investors) {
    const eff = getEffectiveAllocations(inv);
    const eqMap = {};
    let nav = 0;
    for (const acc of accounts) {
      const alloc = eff.find((e) => e.accountId === acc.accountId);
      if (alloc && alloc.pct > 0) {
        const eq = Number(acc.bal || 0) + Number(acc.flt || 0);
        const share = eq * (alloc.pct / 100);
        eqMap[acc.accountId] = share;
        nav += share;
      }
    }
    // NAV minimal 0 (kalau belum ada alokasi, pakai demo series)
    if (nav === 0 && inv.demo) {
      const demo = getDemoPerformance(inv.id, "bench_1009001", 30);
      if (demo && demo.series && demo.series.length) {
        nav = demo.series[demo.series.length - 1]?.equity || 0;
      }
    }
    totalNav += nav;
    investorList.push({ id: inv.id, name: inv.name, currency: inv.currency || "USD", nav: Math.round(nav) });
  }

  // Series 30 hari: equity broker (dari snapshot harian)
  const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);
  let series = [];
  try {
    const snaps = getSnapshotsInRange(from, until);
    series = (snaps || []).map((s) => ({
      date: s.date,
      equity: Number(s.overall?.totalEquity ?? s.overall?.totalBalance ?? 0),
    })).filter((p) => p.equity > 0);
  } catch (e) {
    series = [];
  }

  const wealthPerusahaan = Math.round(Number(cash.withdrawUsd || 0) + (em.totalEquity || 0));
  const wealthTotal = wealthPerusahaan + Math.round(totalNav);

  return NextResponse.json({
    ok: true,
    wealth: {
      perusahaan: wealthPerusahaan,
      investor: Math.round(totalNav),
      total: wealthTotal,
    },
    vault: {
      kas: Math.round(cash.withdrawUsd || 0),
      deposit: Math.round(cash.depositUsd || 0),
    },
    brokers: {
      totalBalance: Math.round(em.totalBalance || 0),
      totalEquity: Math.round(em.totalEquity || 0),
      totalFloating: Math.round(em.totalFloating || 0),
      onlineCount: em.onlineCount || 0,
      totalAccounts: em.totalAccounts || 0,
      brokerCount: brokers.length,
    },
    investors: {
      count: investors.length,
      totalNav: Math.round(totalNav),
      list: investorList,
    },
    balanceSheet: {
      aset: bs.aset,
      liabilitas: bs.liabilitas,
      ekuitas: bs.ekuitas,
    },
    series,
  });
}
