/**
 * /api/investors/me — data investor untuk yang LOGIN sebagai investor
 * (25 Agu 2026). Hanya mengembalikan data investor itu sendiri — isolasi total.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestorByUsername } from "@/lib/investorStore";
import { getLedger, computeNav } from "@/lib/investorLedgerStore";
import { getAllAccountsWithId } from "@/lib/accountStore";

function fmt(n) {
  return Math.round(Number(n) || 0);
}

export const dynamic = "force-dynamic";

export async function GET() {
  // FIX (25 Agu 2026): middleware tidak menjangkau /api/* — verifikasi
  // session langsung dari cookie (pola yang sama dengan route admin).
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== "investor") {
    return NextResponse.json({ ok: false, error: "Akses khusus investor" }, { status: 403 });
  }
  const username = session.username;
  const investor = getInvestorByUsername(username);
  if (!investor) {
    return NextResponse.json({ ok: false, error: "Profil investor tidak ditemukan — hubungi pengelola" }, { status: 404 });
  }
  if (!investor.active) {
    return NextResponse.json({ ok: false, error: "Akun investor nonaktif" }, { status: 403 });
  }

  const eqMap = {};
  try {
    const live = getAllAccountsWithId() || [];
    for (const acc of live) {
      const id = String(acc.accountId ?? acc.id ?? "");
      eqMap[id] = { balance: fmt(acc.bal ?? acc.balance ?? 0), equity: fmt((acc.bal ?? 0) + (acc.flt ?? 0)), floating: fmt(acc.flt ?? acc.floating ?? 0), live: true };
    }
  } catch {}

  // FIX (25 Agu 2026, #8 multi-LP): alokasi efektif + pro-rata persen.
  const { getEffectiveAllocations, getDemoPerformance } = await import("@/lib/investorStore");
  const allocs = getEffectiveAllocations(investor);
  const accounts = allocs.map(({ accountId, pct }) => {
    const factor = pct / 100;
    const live = eqMap[String(accountId)];
    if (live && live.live) {
      return { accountId: String(accountId), pct, balance: Math.round(live.balance * factor), equity: Math.round(live.equity * factor), floating: Math.round(live.floating * factor), demo: false };
    }
    const demo = getDemoPerformance(investor.id, String(accountId));
    return {
      accountId: String(accountId),
      pct,
      balance: Math.round(demo.balance * factor),
      equity: Math.round(demo.equity * factor),
      floating: Math.round(demo.todayPnl * factor),
      demo: true,
      series: demo.series.map((p) => ({ date: p.date, balance: Math.round(p.balance * factor), equity: Math.round(p.equity * factor) })),
    };
  });

  const accountEquities = {};
  accounts.forEach((a) => (accountEquities[a.accountId] = a.equity));
  const nav = computeNav(investor, accountEquities);
  const ledger = getLedger(investor.id);

  return NextResponse.json({
    ok: true,
    investor: {
      id: investor.id,
      name: investor.name,
      email: investor.email,
      username: investor.username,
      accounts,
      active: investor.active,
      nav,
      ledger,
    },
  });
}
