/**
 * /api/investors — MODUL INVESTOR (25 Agu 2026)
 * GET  → list investor + performa (live/demo) + ringkasan ledger
 * POST → { action: create | update | delete | assign | unassign }
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getInvestors, getInvestor, createInvestor, updateInvestor, deleteInvestor, assignAccount, unassignAccount, getDemoPerformance, getEffectiveAllocations } from "@/lib/investorStore";
import { getLedger, computeNav } from "@/lib/investorLedgerStore";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { usdTo, CURRENCY_LABELS } from "@/lib/fxRate";
import { createUser } from "@/lib/userStore";

// FIX (25 Agu 2026, privasi — permintaan Boss): daftar semua investor
// HANYA untuk admin/sekretaris. Investor login memakai /api/investors/me.
async function requireManager() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== "admin" && session.role !== "sekretaris")) return null;
  return session;
}

function fmt(n) {
  return Math.round(Number(n) || 0);
}

function buildAccountEquities() {
  const map = {};
  try {
    const live = getAllAccountsWithId() || [];
    for (const acc of live) {
      const id = String(acc.accountId ?? acc.id ?? "");
      if (!id) continue;
      map[id] = { balance: fmt(acc.bal ?? acc.balance ?? 0), equity: fmt((acc.bal ?? 0) + (acc.flt ?? 0)), floating: fmt(acc.flt ?? acc.floating ?? 0), live: true };
    }
  } catch {
    // data live tidak tersedia → semua demo
  }
  return map;
}

async function enrich(investor) {
  const eqMap = buildAccountEquities();
  const ledger = getLedger(investor.id);
  // FIX (25 Agu 2026, #8 multi-LP): alokasi efektif (accounts lama → 100%).
  const allocs = getEffectiveAllocations(investor);
  const accounts = allocs.map(({ accountId, pct }) => {
    const raw = (() => {
      const live = eqMap[String(accountId)];
      if (live && live.live) return { balance: live.balance, equity: live.equity, floating: live.floating, live: true, series: null };
      const demo = getDemoPerformance(investor.id, String(accountId));
      return { balance: demo.balance, equity: demo.equity, floating: demo.todayPnl, demo: true, series: demo.series };
    })();
    // pro-rata sesuai persen kepemilikan investor atas akun
    const factor = pct / 100;
    return {
      accountId: String(accountId),
      pct,
      balance: Math.round(raw.balance * factor),
      equity: Math.round(raw.equity * factor),
      floating: Math.round(raw.floating * factor),
      demo: !!raw.demo,
      series: raw.series ? raw.series.map((p) => ({ date: p.date, balance: Math.round(p.balance * factor), equity: Math.round(p.equity * factor) })) : undefined,
    };
  });
  const accountEquities = {};
  accounts.forEach((a) => (accountEquities[a.accountId] = a.equity));
  const nav = computeNav(investor, accountEquities);
  // FIX (25 Agu 2026, #6 multi-currency & multi-entity):
  const currency = (investor.currency || "USD").toUpperCase();
  const fx = await usdTo(1, currency);
  const convert = (v) => Math.round((v || 0) * fx * 100) / 100;
  return {
    id: investor.id,
    name: investor.name,
    email: investor.email,
    username: investor.username,
    currency,
    currencyLabel: CURRENCY_LABELS[currency] || currency,
    entity: investor.entity || "",
    accounts: accounts.map((a) => ({ ...a, balance: convert(a.balance), equity: convert(a.equity), floating: convert(a.floating), series: a.series ? a.series.map((p) => ({ ...p, balance: convert(p.balance), equity: convert(p.equity) })) : undefined })),
    allocations: allocs.map((a) => ({ accountId: a.accountId, pct: a.pct })),
    active: investor.active,
    demo: !!investor.demo,
    createdAt: investor.createdAt,
    ledger: {
      deposits: ledger.deposits || [],
      withdrawals: ledger.withdrawals || [],
    },
    nav: {
      ...nav,
      totalEquity: convert(nav.totalEquity),
      nav: convert(nav.nav),
      deposit: convert(nav.deposit),
      withdrawal: convert(nav.withdrawal),
      profit: convert(nav.profit),
    },
  };
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireManager();
  if (!session) return NextResponse.json({ ok: false, error: "Akses khusus pengelola (admin/sekretaris)" }, { status: 403 });
  const investors = await Promise.all(getInvestors().map((inv) => enrich(inv)));
  return NextResponse.json({ ok: true, investors });
}

export async function POST(req) {
  const session = await requireManager();
  if (!session) return NextResponse.json({ ok: false, error: "Akses khusus pengelola (admin/sekretaris)" }, { status: 403 });
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Body tidak valid" }, { status: 400 });
  }
  const { action, id, name, email, username, password, accountId } = body || {};

  if (action === "create") {
    if (!username) return NextResponse.json({ ok: false, error: "Username wajib" }, { status: 400 });
    // FIX (25 Agu 2026, #3 — integrasi user login): tambah investor
    // SEKALIGUS membuat akun login role investor (dari menu Manajemen).
    if (!password || password.length < 8) {
      return NextResponse.json({ ok: false, error: "Password minimal 8 karakter (untuk akun login investor)" }, { status: 400 });
    }
    try {
      // FIX (25 Agu 2026, #6): currency & entity ikut tersimpan.
      const inv = createInvestor({ name, email, username, currency: body.currency, entity: body.entity });
      await createUser({ username, email, fullName: name || username, role: "investor", password });
      return NextResponse.json({ ok: true, investor: inv, loginCreated: true });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    }
  }
  if (action === "update") {
    const inv = updateInvestor(id, { name, email, username, active: body.active, currency: body.currency, entity: body.entity });
    return inv ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: "Tidak ditemukan" }, { status: 404 });
  }
  if (action === "delete") {
    deleteInvestor(id);
    return NextResponse.json({ ok: true });
  }
  if (action === "assign") {
    // FIX (25 Agu 2026, #8 multi-LP): alokasi bisa dengan persen (default 100).
    const r = assignAccount(id, accountId, body.pct !== undefined ? body.pct : 100);
    return r.ok ? NextResponse.json({ ok: true, allocations: r.allocations }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }
  if (action === "update-allocation") {
    const { updateAllocation } = await import("@/lib/investorStore");
    const r = updateAllocation(id, accountId, body.pct);
    return r.ok ? NextResponse.json({ ok: true, allocations: r.allocations }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }
  if (action === "unassign") {
    const r = unassignAccount(id, accountId);
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }
  return NextResponse.json({ ok: false, error: "Aksi tidak dikenal" }, { status: 400 });
}
