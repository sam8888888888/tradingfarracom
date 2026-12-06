/**
 * GET/POST /api/wallets — Crypto Wallet Tracker (24 Agu 2026).
 * GET  → { ok, wallets, totals, lastRefreshAt, refreshStatus }
 * POST → action: "add" | "update" | "remove" | "import" | "refresh"
 * Admin only (pantau wallet penarikan = data sensitif).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import {
  listWallets, addWallet, updateWallet, removeWallet, importWallets,
  saveBalances, detectChain, CHAIN_LABELS,
} from "@/lib/walletTrackerStore";
import { refreshAll } from "@/lib/walletBalanceFetcher";

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== "admin") return null;
  return session;
}

function withTotals(data) {
  const wallets = data.wallets.map((w) => ({
    id: w.id,
    label: w.label,
    chain: w.chain,
    address: w.address,
    note: w.note || "",
    createdAt: w.createdAt,
    balNative: w.balNative ?? null,
    balNativeUsd: w.balNativeUsd ?? null,
    balUsdt: w.balUsdt ?? null,
    usdTotal: w.usdTotal ?? null,
    lastOkAt: w.lastOkAt || null,
    error: w.error || null,
  }));
  const totals = {
    count: wallets.length,
    usdTotal: wallets.reduce((s, w) => s + (w.usdTotal || 0), 0),
    usdt: wallets.reduce((s, w) => s + (w.balUsdt || 0), 0),
    nativeUsd: wallets.reduce((s, w) => s + (w.balNativeUsd || 0), 0),
    withBalance: wallets.filter((w) => w.usdTotal != null).length,
    errorCount: wallets.filter((w) => w.error).length,
  };
  return { ok: true, wallets, totals, lastRefreshAt: data.lastRefreshAt, refreshStatus: data.refreshStatus, chainLabels: CHAIN_LABELS };
}

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  return NextResponse.json(withTotals(listWallets()));
}

export async function POST(req) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  const { action } = body;

  if (action === "add") {
    const r = addWallet({ label: body.label, address: body.address, chain: body.chain, note: body.note });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, wallet: r.wallet, message: "Wallet ditambahkan" });
  }

  if (action === "update") {
    const r = updateWallet(body.id, { label: body.label, note: body.note, chain: body.chain });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, wallet: r.wallet, message: "Wallet diperbarui" });
  }

  if (action === "remove") {
    const r = removeWallet(body.id);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Wallet dihapus" });
  }

  if (action === "import") {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return NextResponse.json({ ok: false, message: "Tidak ada data untuk diimpor" }, { status: 400 });
    const r = importWallets(items);
    return NextResponse.json({ ok: true, ...r, message: `Ditambahkan ${r.added}, dilewati ${r.skipped}` });
  }

  if (action === "refresh") {
    const { wallets } = listWallets();
    if (!wallets.length) return NextResponse.json({ ok: false, message: "Belum ada wallet" }, { status: 400 });
    const results = await refreshAll(wallets);
    saveBalances(results, "ok");
    return NextResponse.json(withTotals(listWallets()));
  }

  return NextResponse.json({ ok: false, message: `Action tidak dikenal: ${action}` }, { status: 400 });
}
