/**
 * /api/export/v1/[resource] — EXPORT API (25 Agu 2026, #4 audit whale)
 * REST API key-based untuk integrasi Excel/ERP/akuntan.
 *
 * KEAMANAN (berlapis — prioritas #1):
 * 1. Wajib header `x-api-key` — validateExportKey (HANYA key store AKTIF;
 *    INGEST_SHARED_SECRET EA TIDAK diterima).
 * 2. Role: key "manager" → semua resource; key "investor" → HANYA resource
 *    `investors` dan HANYA datanya sendiri (ownerUsername).
 * 3. Rate limit 300 req/jam/key → 429.
 * 4. Setiap request dicatat di export audit log (siapa/kapan/apa/IP).
 * 5. Data sensitif (password, hash, salt, key asli, email investor lain)
 *    TIDAK PERNAH disertakan.
 *
 * Resource: accounts | trades | vault | investors | audit-log | usage
 * Format:   ?format=json (default) | csv
 */
import { NextResponse } from "next/server";
import { validateExportKey } from "@/lib/apiKeyStore";
import { checkExportRateLimit } from "@/lib/exportRateLimit";
import { appendExportAudit } from "@/lib/exportAuditStore";
import { getAllAccountsWithId } from "@/lib/accountStore";
import { getBrokers } from "@/lib/brokerStore";
import { queryEaAudit } from "@/lib/eaAuditStore";
import { getWithdrawEntries } from "@/lib/withdrawStore";
import { getBalanceSheet } from "@/lib/financeStore";
import { getInvestors, getDemoPerformance, getEffectiveAllocations } from "@/lib/investorStore";
import { getLoginAudit } from "@/lib/loginAuditStore";
import { getExportAudit, getExportAuditStats } from "@/lib/exportAuditStore";

export const dynamic = "force-dynamic";

const MANAGER_RESOURCES = ["accounts", "trades", "vault", "investors", "audit-log", "usage"];
const INVESTOR_RESOURCES = ["investors"];

function csvEscape(v) {
  let s = String(v ?? "");
  // FIX (25 Agu 2026, audit #2): CSV formula injection — netralkan sel yang
  // diawali karakter berbahaya supaya TIDAK dieksekusi Excel (OWASP).
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv(headers, rows) {
  return [headers.join(","), ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(","))].join("\n");
}

function getClientIp(request) {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function GET(request, { params }) {
  const resource = params?.resource;
  if (!MANAGER_RESOURCES.includes(resource) && !INVESTOR_RESOURCES.includes(resource)) {
    return NextResponse.json({ error: "resource_not_found" }, { status: 404 });
  }

  // 1) API key
  const apiKey = request.headers.get("x-api-key") || "";
  const auth = validateExportKey(apiKey);
  if (!auth.valid) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // 2) Role & scope
  const isManager = auth.role === "manager";
  if (!isManager && !INVESTOR_RESOURCES.includes(resource)) {
    appendExportAudit({ keyId: auth.keyId, keyName: auth.keyName, role: auth.role, ownerUsername: auth.ownerUsername, resource, format: "json", ip: getClientIp(request), status: 403, reason: "role_forbidden" });
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // 3) Rate limit
  const rl = checkExportRateLimit(auth.keyId);
  if (!rl.ok) {
    appendExportAudit({ keyId: auth.keyId, keyName: auth.keyName, role: auth.role, ownerUsername: auth.ownerUsername, resource, format: "json", ip: getClientIp(request), status: 429, reason: "rate_limited" });
    return NextResponse.json({ error: "rate_limited", resetInSec: rl.resetInSec }, { status: 429 });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
  const from = url.searchParams.get("from") || undefined;
  const until = url.searchParams.get("until") || undefined;
  const limit = Math.min(Number(url.searchParams.get("limit") || 500), 5000);

  try {
    let headers = [], rows = [];

    if (resource === "accounts") {
      const accounts = getAllAccountsWithId();
      const brokers = getBrokers();
      const brokerMap = Object.fromEntries(brokers.map((b) => [b.id, b]));
      headers = ["accountId", "broker", "region", "zone", "status", "balance", "equity", "floating", "todayPnl", "state", "updatedAt"];
      rows = accounts.map((a) => {
        const br = brokerMap[a.brokerId] || {};
        return {
          accountId: a.acc ?? a.accountId ?? "",
          broker: a.brokerName ?? br.name ?? "",
          region: a.region ?? br.region ?? "",
          zone: a.zone ?? br.zone ?? "",
          status: a.netStatus ?? "unknown",
          balance: Math.round(Number(a.bal ?? a.balance ?? 0)),
          equity: Math.round(Number(a.bal ?? 0) + Number(a.flt ?? 0)),
          floating: Math.round(Number(a.flt ?? 0)),
          todayPnl: Math.round(Number(a.tpl ?? 0)),
          state: a.state ?? "",
          updatedAt: a.lastUpdate ?? a.updatedAt ?? "",
        };
      });
    } else if (resource === "trades") {
      const entries = queryEaAudit({ from, until, limit });
      headers = ["ticket", "time", "symbol", "type", "account", "broker", "lot", "price", "slippage", "profit", "reason", "session"];
      rows = entries.map((t) => ({
        ticket: t.ticket ?? "",
        time: t.time ?? t.ts ?? "",
        symbol: t.symbol ?? "",
        type: t.type ?? t.eventType ?? "",
        account: t.accountId ?? t.account ?? "",
        broker: t.broker ?? "",
        lot: t.lot ?? 0,
        price: t.price ?? 0,
        slippage: t.slippage ?? 0,
        profit: t.profit ?? t.pl ?? 0,
        reason: t.reason ?? "",
        session: t.session ?? "",
      }));
    } else if (resource === "vault") {
      const { entries } = getWithdrawEntries();
      headers = ["id", "accountId", "slot", "label", "profitUsd", "status", "method", "address", "currency", "amountIdr", "createdAt", "withdrawnAt"];
      rows = entries.map((e) => ({
        id: e.id ?? "",
        accountId: e.accountId ?? "",
        slot: e.slot ?? "",
        label: e.label ?? "",
        profitUsd: Math.round(Number(e.profitUsd ?? 0)),
        status: e.status ?? "",
        method: e.method ?? "",
        address: e.address ?? "",
        currency: e.currency ?? "",
        amountIdr: Math.round(Number(e.amountIdr ?? 0)),
        createdAt: e.createdAt ?? "",
        withdrawnAt: e.withdrawnAt ?? "",
      }));
    } else if (resource === "investors") {
      // PRIVASI #1: key investor hanya melihat datanya sendiri.
      // FIX (8 Sep 2026, audit real-money Aaron): export manajer TIDAK
      // menyertakan investor DEMO (uang fiktif) — hanya data riil.
      const investors = getInvestors().filter((inv) => (isManager ? inv.demo !== true : inv.username === auth.ownerUsername));
      const accounts = getAllAccountsWithId();
      headers = ["username", "name", "currency", "entity", "nav", "initialNav", "returnPct", "maxDrawdownPct", "floatingPct", "status", "allocatedPct", "updatedAt"];
      rows = [];
      for (const inv of investors) {
        const eff = getEffectiveAllocations(inv);
        let nav = 0, floating = 0, allocatedPct = 0;
        for (const acc of accounts) {
          const alloc = eff.find((e) => e.accountId === acc.accountId);
          if (alloc && alloc.pct > 0) {
            const pct = alloc.pct / 100;
            const eq = Number(acc.bal || 0) + Number(acc.flt || 0);
            nav += eq * pct;
            floating += Number(acc.flt || 0) * pct;
            allocatedPct += pct;
          }
        }
        const demo = getDemoPerformance(inv.id, "bench_1009001", 90);
        const series = demo?.series || [];
        let initialNav = series.length ? Number(series[0].equity || 0) : 0;
        let maxDd = 0, peak = null;
        for (const pt of series) {
          const eq = Number(pt.equity || 0);
          if (eq <= 0) continue;
          if (peak === null || eq > peak) peak = eq;
          if (peak > 0) maxDd = Math.max(maxDd, ((peak - eq) / peak) * 100);
        }
        if (nav === 0 && inv.demo && series.length) nav = Number(series[series.length - 1].equity || 0);
        const returnPct = initialNav > 0 ? Math.round(((nav - initialNav) / initialNav) * 1000) / 10 : 0;
        const floatingPct = nav > 0 ? Math.round((floating / nav) * 1000) / 10 : 0;
        rows.push({
          username: inv.username,
          name: inv.name,
          currency: inv.currency || "USD",
          entity: inv.entity || "",
          nav: Math.round(nav),
          initialNav: Math.round(initialNav),
          returnPct,
          maxDrawdownPct: Math.round(maxDd * 10) / 10,
          floatingPct,
          status: maxDd >= 25 || floatingPct <= -20 ? "KRITIS" : maxDd >= 10 || floatingPct <= -8 ? "PERHATIAN" : "AMAN",
          allocatedPct: Math.round(allocatedPct * 100),
          updatedAt: new Date().toISOString(),
        });
      }
    } else if (resource === "audit-log") {
      const logs = getLoginAudit(limit);
      headers = ["ts", "username", "ip", "success", "reason"];
      rows = logs.map((l) => ({
        ts: l.ts ?? "",
        username: l.username ?? "",
        ip: l.ip ?? "",
        success: l.success ? "true" : "false",
        reason: l.reason ?? "",
      }));
    } else if (resource === "usage") {
      const stats = getExportAuditStats();
      const logs = getExportAudit(limit);
      headers = ["ts", "keyName", "role", "resource", "status", "ip"];
      rows = logs.map((l) => ({
        ts: l.ts ?? "",
        keyName: l.keyName ?? "",
        role: l.role ?? "",
        resource: l.resource ?? "",
        status: l.status ?? "",
        ip: l.ip ?? "",
      }));
      rows.unshift({ ts: "STATS", keyName: `total=${stats.total}`, role: `lastHour=${stats.lastHour}`, resource: `lastDay=${stats.lastDay}`, status: "", ip: "" });
    }

    // 4) Log pemakaian
    appendExportAudit({ keyId: auth.keyId, keyName: auth.keyName, role: auth.role, ownerUsername: auth.ownerUsername || null, resource, format, ip: getClientIp(request), status: 200, count: rows.length });

    if (format === "csv") {
      const csv = toCsv(headers, rows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="export_${resource}_${Date.now()}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.json({ ok: true, resource, count: rows.length, data: rows, rateLimit: { remaining: rl.remaining, resetInSec: rl.resetInSec } });
  } catch (e) {
    console.error("[export] error:", e.message);
    appendExportAudit({ keyId: auth.keyId, keyName: auth.keyName, role: auth.role, resource, format, ip: getClientIp(request), status: 500, reason: e.message });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
