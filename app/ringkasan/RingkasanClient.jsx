"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  BarChart3, Users, WifiOff, Zap, Pause, Lock, Wallet, Activity,
  TrendingUp, TrendingDown, Percent, Target, ShieldCheck, Trophy, AlertTriangle,
} from "lucide-react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";
import AppShell from "@/components/AppShell";
import BenchmarkSection from "@/components/BenchmarkSection";
import {
  ComposedChart, Area, Line, AreaChart,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";

// ────────────────────────────────────────────────────────────────
// EXECUTIVE SUMMARY — gabungan Summary + Cockpit (24 Agu 2026,
// permintaan Boss: "menu summary dan cockpit dijadikan satu, disusun
// rapi & informatif"). Satu halaman scroll, urutan alur CEO:
//   1. Status Akun + KPI Eksekutif
//   2. Equity Curve Historis (snapshot harian 23:55)
//   3. Live Chart (rolling 5 menit)
//   4. Portfolio Growth (harian/bulanan/tahunan)
//   5. Detail Today & Month
//   6. Account Groups (Standard/PropFirm/Cent)
//   7. Leaderboard EA
//   8. Margin Threat & Akun Berisiko
// ────────────────────────────────────────────────────────────────

function fmtUsd(v) {
  if (v === null || v === undefined) return "***";
  return `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function fmtPct(v, digits = 2) {
  if (v === null || v === undefined) return "—";
  return `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(digits)}%`;
}
function moneyColor(v) {
  if (v === null || v === undefined) return "text-white/50";
  return v >= 0 ? "text-emerald-400" : "text-red-500";
}
function growthColor(g) {
  if (g === null) return "text-white";
  return g >= 0 ? "text-emerald-400" : "text-red-500";
}

function MetricCard({ label, value, valueColor = "text-white", sub, icon: Icon, iconClass = "text-sky-400 bg-sky-500/10 border-sky-500/20" }) {
  return (
    <div className="group relative bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 md:p-5 transition-all duration-200 hover:border-white/20 hover:-translate-y-0.5">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="text-[10px] md:text-[11px] text-white/60 uppercase tracking-wider font-mono">{label}</div>
        {Icon && (
          <span className={`flex items-center justify-center w-6 h-6 rounded-md border shrink-0 ${iconClass}`}>
            <Icon size={12} strokeWidth={2.2} />
          </span>
        )}
      </div>
      <div className={`text-xl md:text-2xl font-bold font-mono tabular-nums ${valueColor}`}>{value}</div>
      {sub && <div className="text-[10px] text-white/50 mt-1.5 font-mono">{sub}</div>}
    </div>
  );
}

function SectionTitle({ num, title, accent = "bg-sky-500/80", extra }) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2 mb-3 mt-8 first:mt-0">
      <h3 className="text-white text-xs uppercase tracking-widest font-mono flex items-center gap-2">
        <span className={`w-1 h-4 ${accent} rounded-full`}></span>
        <span className="text-white/50">{num}.</span> {title}
      </h3>
      {extra}
    </div>
  );
}

// ── 1. STATUS + KPI EKSEKUTIF ────────────────────────────────────
function StatusChip({ icon: Icon, label, value, cls = "text-white", iconCls = "text-slate-300 bg-slate-400/10 border-slate-400/20" }) {
  return (
    <div className="group bg-[#0A0F1A] border border-[#1a2332] rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 transition-all duration-200 hover:border-white/25 hover:-translate-y-0.5">
      <span className={`flex items-center justify-center w-7 h-7 rounded-lg border shrink-0 ${iconCls}`}>
        <Icon size={14} strokeWidth={2.2} />
      </span>
      <div className="leading-tight">
        <div className="text-[10px] uppercase tracking-wider text-white/45 font-mono">{label}</div>
        <div className={`text-base font-bold font-mono tabular-nums ${cls}`}>{value}</div>
      </div>
    </div>
  );
}

function StatusPills({ health }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 mb-5">
      <StatusChip icon={Users} label="Total" value={health.total} iconCls="text-emerald-400 bg-emerald-500/10 border-emerald-500/20" />
      <StatusChip icon={Zap} label="Active" value={health.activeCount} cls="text-emerald-400" iconCls="text-emerald-400 bg-emerald-500/10 border-emerald-500/20" />
      <StatusChip icon={Pause} label="Standby" value={health.standbyCount} iconCls="text-sky-400 bg-sky-500/10 border-sky-500/20" />
      <StatusChip icon={Lock} label="Locked" value={health.freezeCount} cls="text-red-400" iconCls="text-red-400 bg-red-500/10 border-red-500/20" />
      <StatusChip icon={WifiOff} label="Offline" value={health.offlineCount} cls={health.offlineCount > 0 ? "text-red-400" : "text-white/60"} iconCls={health.offlineCount > 0 ? "text-red-400 bg-red-500/10 border-red-500/20" : "text-slate-500 bg-white/5 border-white/10"} />
    </div>
  );
}

function ExecutiveKpi({ kpi }) {
  if (!kpi) return null;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <MetricCard
        icon={Wallet}
        iconClass="text-amber-400 bg-amber-500/10 border-amber-500/20"
        label="Total Equity (AUM)"
        value={fmtUsd(kpi.totalEquity)}
        valueColor={kpi.totalEquity >= 0 ? "text-white" : "text-red-400"}
        sub={`Balance ${fmtUsd(kpi.totalBalance)} · Float ${fmtUsd(kpi.totalFloating)}`}
      />
      <MetricCard icon={Activity} label="Today P/L" value={fmtUsd(kpi.todayPL)} valueColor={moneyColor(kpi.todayPL)} sub="Sejak tengah malam" />
      <MetricCard icon={TrendingUp} iconClass="text-white/70 bg-white/5 border-white/10" label="Month P/L" value={fmtUsd(kpi.monthPL)} valueColor={moneyColor(kpi.monthPL)} sub={`WD ${fmtUsd(kpi.monthWD)} · Lot ${(kpi.monthLot || 0).toFixed(1)}`} />
      <MetricCard icon={Percent} label="Month Growth" value={fmtPct(kpi.monthlyGrowthPct)} valueColor={moneyColor(kpi.monthlyGrowthPct)} sub={`Year ${fmtPct(kpi.yearlyGrowthPct)}`} />
      <MetricCard
        icon={TrendingDown}
        iconClass="text-red-400 bg-red-500/10 border-red-500/20"
        label="Max Drawdown (Historis)"
        value={kpi.maxDrawdownPct != null ? `-${kpi.maxDrawdownPct.toFixed(2)}%` : "—"}
        valueColor={kpi.maxDrawdownPct != null && kpi.maxDrawdownPct > 10 ? "text-red-500" : "text-amber-400"}
        sub={`Snapshot: ${kpi.lastSnapshotDate || "—"}`}
      />
      <MetricCard icon={Target} iconClass="text-sky-400 bg-sky-500/10 border-sky-500/20" label="Avg Win Rate" value={kpi.avgWR != null ? `${kpi.avgWR.toFixed(1)}%` : "—"} sub="Monthly avg" />
      <MetricCard icon={ShieldCheck} iconClass="text-emerald-400 bg-emerald-500/10 border-emerald-500/20" label="Avg Profit Factor" value={kpi.avgPF != null ? kpi.avgPF.toFixed(2) : "—"} valueColor={kpi.avgPF != null && kpi.avgPF > 1.5 ? "text-emerald-400" : "text-white"} sub="Monthly avg" />
      <MetricCard icon={Users} label="Accounts" value={kpi.totalAccounts} sub={`${kpi.onlineCount} online · ${kpi.freezeCount} locked`} />
    </div>
  );
}

// ── 2. EQUITY CURVE HISTORIS ─────────────────────────────────────
function EquityCurveChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-8 text-center">
        <div className="text-white/50 text-sm font-mono">Belum ada snapshot harian — kurva muncul setelah jam 23:55 pertama.</div>
      </div>
    );
  }
  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4" style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="eqGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1a2332" />
          <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} tickFormatter={(d) => d.slice(5)} />
          <YAxis stroke="#3b82f6" fontSize={10} domain={["auto", "auto"]} tickFormatter={(v) => `$${Number(v) >= 1000 ? (v / 1000).toFixed(0) + "k" : v}`} />
          <Tooltip
            contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }}
            formatter={(value) => [`$${Number(value).toLocaleString()}`, "Equity"]}
          />
          <Area type="monotone" dataKey="equity" name="Equity" stroke="#3b82f6" strokeWidth={2} fill="url(#eqGradient)" dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── 3. LIVE CHART (rolling 5 menit) ──────────────────────────────
function LiveTrendChart({ accounts, isMasked }) {
  const [history, setHistory] = useState([]);
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  useEffect(() => {
    if (isMasked) return;
    const id = setInterval(() => {
      const accs = accountsRef.current;
      const fresh = accs.filter((a) => a.netStatus !== "offline");
      const totalBalance = fresh.reduce((s, a) => s + (a.bal || 0), 0);
      const totalTodayPL = fresh.reduce((s, a) => s + (a.tpl || 0), 0);
      const label = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setHistory((prev) => [...prev, { time: label, totalBalance, totalTodayPL }].slice(-60));
    }, 5000);
    return () => clearInterval(id);
  }, [isMasked]);

  if (isMasked) {
    return (
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-8 text-center">
        <div className="text-white/50 text-sm font-mono">🔒 Live chart is hidden for Guest role.</div>
      </div>
    );
  }

  const lastPL = history.length ? history[history.length - 1].totalTodayPL : 0;
  const plColor = lastPL >= 0 ? "#22c55e" : "#ef4444";

  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4" style={{ height: 260 }}>
      {history.length < 2 ? (
        <div className="h-full flex items-center justify-center text-white/50 text-xs font-mono text-center px-4">
          Collecting live data... chart will start moving in a few seconds.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="liveBalGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1a2332" />
            <XAxis dataKey="time" stroke="#64748b" fontSize={10} minTickGap={40} />
            <YAxis yAxisId="left" stroke="#3b82f6" fontSize={10} tickFormatter={(v) => `$${(Number(v) / 1000).toFixed(0)}k`} />
            <YAxis yAxisId="right" orientation="right" stroke={plColor} fontSize={10} />
            <Tooltip
              contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }}
              formatter={(value, name) => [`$${Number(value).toLocaleString()}`, name === "totalBalance" ? "Total Balance" : "Today P/L"]}
            />
            <Legend />
            <Area yAxisId="left" type="monotone" dataKey="totalBalance" name="Total Balance" stroke="#3b82f6" fill="url(#liveBalGradient)" strokeWidth={2} dot={false} />
            <Line yAxisId="right" type="monotone" dataKey="totalTodayPL" name="Today P/L" stroke={plColor} strokeWidth={2} dot={{ r: 2 }} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ── 4. PORTFOLIO GROWTH ──────────────────────────────────────────
function GrowthTierSection({ accounts, isMasked, yearBaseline }) {
  const fresh = accounts.filter((a) => a.netStatus !== "offline");
  const totalBalanceNow = fresh.reduce((s, a) => s + (a.bal || 0), 0);
  const totalTodayPL = fresh.reduce((s, a) => s + (a.tpl || 0), 0);
  const totalMonthPL = fresh.reduce((s, a) => s + (a.mtpl || 0), 0);

  const dailyStartBal = totalBalanceNow - totalTodayPL;
  const dailyGrowthPct = dailyStartBal !== 0 ? (totalTodayPL / dailyStartBal) * 100 : null;
  const monthStartBal = totalBalanceNow - totalMonthPL;
  const monthlyGrowthPct = monthStartBal !== 0 ? (totalMonthPL / monthStartBal) * 100 : null;
  const yearlyGrowthPct =
    yearBaseline?.baselineBalance && yearBaseline.baselineBalance !== 0
      ? ((totalBalanceNow - yearBaseline.baselineBalance) / yearBaseline.baselineBalance) * 100
      : null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <MetricCard label="Daily Growth (Today)" value={isMasked ? "***" : fmtPct(dailyGrowthPct)} valueColor={isMasked ? "text-white" : growthColor(dailyGrowthPct)} />
      <MetricCard label="Monthly Growth (Since 1st)" value={isMasked ? "***" : fmtPct(monthlyGrowthPct)} valueColor={isMasked ? "text-white" : growthColor(monthlyGrowthPct)} />
      <MetricCard
        label="Yearly Growth (Since Jan 1)"
        value={isMasked ? "***" : yearlyGrowthPct !== null ? fmtPct(yearlyGrowthPct) : "Not enough data yet"}
        valueColor={isMasked ? "text-white" : growthColor(yearlyGrowthPct)}
        sub={yearBaseline?.baselineDate ? `Baseline: ${yearBaseline.baselineDate}` : null}
      />
    </div>
  );
}

// ── 5. PERIOD DETAIL (Today & Month) ─────────────────────────────
function PeriodSection({ title, accounts, isMasked, getBal, getPL, getWD, getPF, getWR, getLot }) {
  const fresh = accounts.filter((a) => a.netStatus !== "offline");
  const total = fresh.length;
  const totalBalance = isMasked ? null : fresh.reduce((s, a) => s + (getBal(a) || 0), 0);
  const totalPL = isMasked ? null : fresh.reduce((s, a) => s + (getPL(a) || 0), 0);
  const totalWD = isMasked ? null : fresh.reduce((s, a) => s + (getWD(a) || 0), 0);
  const avgPF = total > 0 ? fresh.reduce((s, a) => s + (getPF(a) || 0), 0) / total : 0;
  const avgWR = total > 0 ? fresh.reduce((s, a) => s + (getWR(a) || 0), 0) / total : 0;
  const totalLot = fresh.reduce((s, a) => s + (getLot(a) || 0), 0);

  return (
    <div>
      <div className="text-white/50 text-[11px] uppercase tracking-wider font-mono mb-2">{title}</div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <MetricCard label="Total Balance" value={fmtUsd(totalBalance)} />
        <MetricCard label="Net Profit" value={fmtUsd(totalPL)} valueColor={totalPL === null ? "text-white" : totalPL >= 0 ? "text-emerald-400" : "text-red-500"} />
        <MetricCard label="Secured Cash (WD)" value={fmtUsd(totalWD)} valueColor="text-amber-400" />
        <MetricCard label="Avg Profit Factor" value={avgPF.toFixed(2)} valueColor={avgPF > 1.5 ? "text-emerald-400" : "text-white"} />
        <MetricCard label="Avg Win Rate" value={`${avgWR.toFixed(1)}%`} />
        <MetricCard label="Total Lots" value={`${totalLot.toFixed(2)} lot`} valueColor="text-sky-400" />
      </div>
    </div>
  );
}

// ── 6. ACCOUNT GROUPS ────────────────────────────────────────────
function groupOf(a) {
  if (a.isPropFirm === true) return "propfirm";
  if (a.isCent === true) return "cent";
  return "standard";
}
function isGroupActive(a) {
  return a.netStatus === "online" || (a.flt !== null && a.flt !== undefined && a.flt !== 0) || (a.tpl !== null && a.tpl !== undefined && a.tpl !== 0);
}
const GROUP_META = {
  standard: { label: "STANDARD", icon: "🏦", color: "text-emerald-400", ring: "border-emerald-500/30" },
  propfirm: { label: "PROPFIRM", icon: "🟣", color: "text-purple-400", ring: "border-purple-500/30" },
  cent: { label: "CENT", icon: "🟡", color: "text-amber-400", ring: "border-amber-500/30" },
};
const GROUP_ORDER = ["standard", "propfirm", "cent"];

function GroupedSummary({ accounts, isMasked }) {
  const byGroup = { standard: [], propfirm: [], cent: [] };
  for (const a of accounts) byGroup[groupOf(a)].push(a);

  const order = [...GROUP_ORDER].sort((a, b) => {
    const aActive = byGroup[a].some(isGroupActive);
    const bActive = byGroup[b].some(isGroupActive);
    if (aActive !== bActive) return aActive ? -1 : 1;
    return 0;
  });

  return (
    <div className="space-y-3">
      {order.map((key) => {
        const list = byGroup[key];
        const meta = GROUP_META[key];
        const freshList = list.filter((a) => a.netStatus !== "offline");
        const staleN = list.length - freshList.length;
        const totalBal = freshList.reduce((s, a) => s + (a.bal || 0), 0);
        const totalPL = freshList.reduce((s, a) => s + (a.tpl || 0), 0);
        const activeN = list.filter(isGroupActive).length;
        return (
          <div key={key} className={`bg-[#0A0F1A] border ${meta.ring} rounded-xl p-4`}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm">{meta.icon}</span>
                <span className={`text-sm font-bold tracking-widest font-mono ${meta.color}`}>{meta.label}</span>
                <span className="text-white/50 text-[11px] font-mono">({list.length} accounts · {activeN} active)</span>
                {staleN > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/40 text-amber-400 font-mono" title="Accounts whose EA is not sending data — balance below excludes them">
                    ⚠ {staleN} STALE
                  </span>
                )}
              </div>
              <div className="flex gap-4 text-xs font-mono">
                <span className="text-white/60">Balance <span className="text-white font-semibold">{fmtUsd(isMasked ? null : totalBal)}</span></span>
                <span className={totalPL >= 0 ? "text-emerald-400" : "text-red-400"}>Today P/L {fmtUsd(isMasked ? null : totalPL)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── 7. LEADERBOARD ───────────────────────────────────────────────
function LeaderboardTable({ title, icon: Icon, iconClass = "text-amber-400", rows, fmt, colorFn, empty }) {
  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden transition-colors hover:border-white/20">
      <div className="px-4 py-2.5 border-b border-[#1a2332] flex items-center gap-2">
        {Icon && <Icon size={13} strokeWidth={2.2} className={iconClass} />}
        <div className="text-[11px] uppercase tracking-widest font-mono text-white/60">{title}</div>
      </div>
      {rows && rows.length > 0 ? (
        <table className="w-full text-sm font-mono">
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.slot ?? i} className="border-b border-[#0d1420] last:border-0">
                <td className="px-4 py-2 text-white/50 text-xs w-6">{i + 1}</td>
                <td className="px-1 py-2 text-white font-medium">{r.label}</td>
                <td className="px-4 py-2 text-right text-xs tabular-nums">{colorFn ? colorFn(r.value) : "text-white"} {fmt(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="px-4 py-6 text-center text-white/50 text-xs font-mono">{empty || "Belum ada data."}</div>
      )}
    </div>
  );
}

// ── 8. MARGIN THREAT ─────────────────────────────────────────────
function RiskThreatSection({ accounts, execRisk }) {
  const threats = accounts
    .filter((a) => {
      const tierLevel = parseInt(String(a.tier || "").replace("L", ""), 10);
      return (a.mgn !== null && a.mgn < 200) || tierLevel >= 6 || a.state === "freeze";
    })
    .sort((a, b) => (a.mgn ?? 9999) - (b.mgn ?? 9999));

  const combined = [];
  const seen = new Set();
  for (const t of threats) { combined.push(t); seen.add(String(t.accSlot ?? t.slot)); }
  for (const r of (execRisk || [])) { if (!seen.has(String(r.slot))) combined.push(r); }

  if (combined.length === 0) {
    return (
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-6 text-center">
        <div className="text-white/60 text-sm font-mono">✅ Tidak ada akun dengan kondisi kritis saat ini.</div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {combined.map((a, i) => {
        const mgn = a.mgn ?? a.margin;
        const tier = a.tier;
        const state = a.state;
        const label = a.label;
        return (
          <div key={String(a.accSlot ?? a.slot ?? a.label) + i} className="bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-3">
            <div className="text-white font-medium text-sm font-mono">{label}</div>
            <div className="text-red-400 text-xs mt-1 font-mono">
              Margin: {mgn != null ? mgn.toFixed(0) + "%" : "-"} · Tier: {tier || "-"}
              {state === "freeze" ? " · LOCKED" : ""}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
// MAIN
// ════════════════════════════════════════════════════════════════
export default function RingkasanClient({ role, embedded = false }) {
  const [accounts, setAccounts] = useState([]);
  const [connState, setConnState] = useState("connecting");
  const [yearBaseline, setYearBaseline] = useState(null);
  const [execData, setExecData] = useState(null);
  const [execState, setExecState] = useState("loading");
  // Metrik Institusional (24 Agu 2026 — dari Analytics yang dirapikan):
  // Sharpe/Sortino/VaR/ES melengkapi KPI eksekutif di halaman ini.
  const [institutional, setInstitutional] = useState(null);
  const reconnectAttempt = useRef(0);

  useEffect(() => {
    fetch("/api/analytics?section=metrics")
      .then((res) => res.json())
      .then((d) => setInstitutional(d.metrics || null))
      .catch(() => {});
  }, []);

  // Data eksekutif (equity curve + leaderboard + KPI snapshot) — refresh 60s
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch("/api/executive")
        .then((res) => res.json())
        .then((d) => {
          if (alive && d.ok) { setExecData(d); setExecState("connected"); }
          else if (alive) setExecState("error");
        })
        .catch(() => alive && setExecState("error"));
    };
    load();
    const iv = setInterval(load, 60000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  useEffect(() => {
    fetch("/api/growth/yearly-baseline")
      .then((res) => res.json())
      .then(setYearBaseline)
      .catch(() => setYearBaseline(null));
  }, []);

  const handleMessage = useCallback((event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === "full_refresh") {
      setAccounts(payload.accounts);
    } else if (payload.type === "update") {
      setAccounts((prev) => {
        const idx = prev.findIndex((a) => a.slot === payload.account.slot);
        if (idx === -1) return [...prev, payload.account].sort((a, b) => (a.accSlot ?? a.slot) - (b.accSlot ?? b.slot));
        const next = [...prev];
        next[idx] = payload.account;
        return next;
      });
    } else if (payload.type === "remove") {
      setAccounts((prev) => prev.filter((a) => (a.accSlot ?? a.slot) !== payload.slot));
    }
  }, []);

  useEffect(() => {
    let es;
    let reconnectTimer;
    function connect() {
      es = new EventSource("/api/stream");
      es.onopen = () => { setConnState("connected"); reconnectAttempt.current = 0; };
      es.onmessage = handleMessage;
      es.onerror = () => {
        setConnState("disconnected");
        es.close();
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempt.current);
        reconnectAttempt.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    }
    connect();
    return () => { es?.close(); clearTimeout(reconnectTimer); };
  }, [handleMessage]);

  const isMasked = role !== "admin" && role !== "sekretaris";

  const health = useMemo(() => {
    const offline = (a) => a.netStatus === "offline";
    const activeCount = accounts.filter((a) => a.state === "active" && !offline(a)).length;
    const freezeCount = accounts.filter((a) => a.state === "freeze" && !offline(a)).length;
    const standbyCount = accounts.filter((a) => a.state === "standby" && !offline(a)).length;
    const offlineCount = accounts.filter(offline).length;
    return { activeCount, freezeCount, standbyCount, offlineCount, total: accounts.length };
  }, [accounts]);

  const liveHasData = execData?.dataState?.liveHasData;
  const snapHasData = execData?.dataState?.snapshotHasData;

  // FIX (7 Okt 2026) — /reporting 500 "ReferenceError: AppShell is not defined":
  // wrapper dulu diubah paksa jadi <AppShell> tapi import-nya tidak pernah
  // ditambah + atribut role dobel. Sekarang:
  //   embedded (dipakai tab Summary di /reporting) → kontainer <div> polos,
  //   tanpa sidebar/footer tambahan karena induknya sudah punya.
  //   non-embedded (/ringkasan mandiri) → AppShell penuh (sidebar + footer).
  const ShellTag = embedded ? "div" : AppShell;

  return (
    <ShellTag {...(embedded ? { className: "w-full" } : { role })}>
      {!embedded && <GlobalHeader role={role} />}
      <div className="px-4 md:px-6 py-4 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
          <h2 className="text-white font-semibold text-sm uppercase tracking-wide font-mono flex items-center gap-2">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400">
              <BarChart3 size={14} strokeWidth={2.2} />
            </span>
            Global Executive Summary
          </h2>
          <div className={`flex items-center gap-1.5 text-xs font-mono ${connState === "connected" ? "text-emerald-400" : "text-amber-500"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${connState === "connected" ? "bg-emerald-400" : "bg-amber-500 animate-pulse"}`} />
            {connState === "connected" ? "LIVE" : "CONNECTING..."}
          </div>
        </div>
        <p className="text-white/50 text-[11px] font-mono mb-4">
          Ringkasan eksekutif satu layar: status akun, KPI, equity curve historis, live chart, growth, detail, grup, leaderboard & risiko.
        </p>

        {!liveHasData && snapHasData && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-2.5 text-xs font-mono text-amber-300">
            ⚠️ Data EA live belum masuk (mode develop) — KPI memakai snapshot harian terakhir. Angka live akan mengisi otomatis begitu EA mengirim data.
          </div>
        )}

        {/* ── 1. STATUS + KPI ── */}
        <StatusPills health={health} />
        {/* FIX (24 Agu 2026, optimasi menu — permintaan Boss): duplikat
            Margin Threat dihapus dari Summary — detail lengkap ada di
            Risk Center. Di sini cukup badge ringkas sebagai pengingat. */}
        {(execData?.riskAccounts?.length || 0) > 0 && (
          <a href="/risk" className="inline-flex items-center gap-2 mb-3 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2 text-xs font-mono text-red-300 hover:bg-red-500/20 transition-colors">
            ⚠ <b>{execData.riskAccounts.length} akun berisiko</b> (margin &lt;200% / tier tinggi / freeze) — <u>cek Risk Center</u> →
          </a>
        )}
        <SectionTitle num={1} title="Executive KPI" accent="bg-sky-500/80" extra={execState === "connected" ? <span className="text-[10px] font-mono text-emerald-400">● refresh 60s</span> : null} />
        <ExecutiveKpi kpi={execData?.kpi} />

        {/* ── 2. EQUITY CURVE ── */}
        <SectionTitle num={2} title="Equity Curve — Snapshot Harian (23:55)" accent="bg-blue-500/80" />
        <EquityCurveChart data={execData?.equityCurve} />

        {/* ── 3. LIVE CHART ── */}
        <SectionTitle num={3} title="Live Chart — Total Balance & Today's P/L" accent="bg-cyan-500/80" extra={<span className="text-[10px] font-mono text-white/50">Update tiap 5 detik · rolling 5 menit</span>} />
        <LiveTrendChart accounts={accounts} isMasked={isMasked} />

        {/* ── 4. GROWTH ── */}
        <SectionTitle num={4} title="Portfolio Growth (Capital-Weighted)" accent="bg-emerald-500/80" />
        <GrowthTierSection accounts={accounts} isMasked={isMasked} yearBaseline={yearBaseline} />

        {/* ── 5. DETAIL PERIODE ── */}
        <SectionTitle num={5} title="Detail Periode" accent="bg-amber-500/80" />
        <div className="space-y-4">
          <PeriodSection
            title="Today (since midnight)"
            accounts={accounts} isMasked={isMasked}
            getBal={(a) => a.bal} getPL={(a) => a.tpl} getWD={(a) => a.wd}
            getPF={(a) => a.dpf} getWR={(a) => a.dwr} getLot={(a) => a.dlot}
          />
          <PeriodSection
            title="This Month (since 1st)"
            accounts={accounts} isMasked={isMasked}
            getBal={(a) => a.bal} getPL={(a) => a.mtpl} getWD={(a) => a.mwd}
            getPF={(a) => a.mpf} getWR={(a) => a.mwr} getLot={(a) => a.mlot}
          />
        </div>

        {/* ── 6. ACCOUNT GROUPS ── */}
        <SectionTitle num={6} title="Account Groups — Standard · PropFirm · Cent" accent="bg-purple-500/80" />
        <GroupedSummary accounts={accounts} isMasked={isMasked} />

        {/* ── 7. LEADERBOARD ── */}
        <SectionTitle num={7} title="Leaderboard EA — Attribution Bulan Berjalan" accent="bg-emerald-500/80" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <LeaderboardTable title="Top Month P/L" icon={Trophy} iconClass="text-amber-400" rows={execData?.leaderboard?.topByMonthPL} fmt={(v) => fmtUsd(v)} colorFn={(v) => moneyColor(v)} empty="Belum ada akun dengan data bulanan." />
          <LeaderboardTable title="Top Win Rate" icon={Target} iconClass="text-sky-400" rows={execData?.leaderboard?.topByWinRate} fmt={(v) => `${Number(v).toFixed(1)}%`} empty="Belum ada data." />
          <LeaderboardTable title="Bottom Month Growth" icon={TrendingDown} iconClass="text-red-400" rows={execData?.leaderboard?.bottomByMonthGrowth} fmt={(v) => fmtPct(v)} colorFn={() => "text-red-400"} empty="Belum ada data." />
          <LeaderboardTable title="Top Drawdown" icon={AlertTriangle} iconClass="text-amber-400" rows={execData?.leaderboard?.topDrawdown} fmt={(v) => `-${Number(v).toFixed(2)}%`} colorFn={(v) => (v > 10 ? "text-red-500" : "text-amber-400")} empty="Belum ada data." />
        </div>

        {/* ── 8. METRIK INSTITUSIONAL (dari Analytics — 24 Agu 2026) ── */}
        <SectionTitle num={8} title="Metrik Institusional (Risk-Adjusted)" accent="bg-violet-500/80" extra={<a href="/analytics" className="inline-flex items-center text-[10px] font-mono text-white/50 hover:text-white/70">📓 Journal & lainnya →</a>} />
        {!institutional ? (
          <p className="text-sm text-white/50">Memuat…</p>
        ) : !institutional.enoughData ? (
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 text-sm text-amber-300 font-mono">
            ⏳ Data belum cukup — {institutional.message || "butuh ≥5 hari return."} Snapshot harian terus terkumpul otomatis.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricCard label={`Sharpe (${institutional.confidence * 100}%)`} value={institutional.sharpe ?? "-"} sub="annualized, rf=4.5%" />
            <MetricCard label="Sortino" value={institutional.sortino ?? "-"} sub="downside risk" />
            <MetricCard label="Profit Factor" value={institutional.profitFactor ?? "-"} sub="gross win / gross loss" />
            <MetricCard label="Expectancy" value={fmtUsd(institutional.expectancyPerDayUsd)} sub="per hari trading" />
            <MetricCard label="Max Drawdown" value={`${institutional.maxDrawdownPct}%`} sub="dari equity curve" />
            <MetricCard label="VaR Harian" value={`${institutional.varDailyPct}%`} sub={`ekor kiri ${(institutional.confidence * 100).toFixed(0)}%`} />
            <MetricCard label="Expected Shortfall" value={`${institutional.esDailyPct}%`} sub="rata-rata hari terburuk" />
            <MetricCard label="Best / Worst Day" value={`${institutional.bestDayPct}% / ${institutional.worstDayPct}%`} sub={`${institutional.daysObserved} hari observasi`} />
          </div>
        )}
        <p className="text-white/50 text-[10px] font-mono mt-2">Metode: return harian dari balance snapshot; VaR/ES historis; annualisasi √252.</p>

        {/* ── 9. BENCHMARK & ALPHA (25 Agu 2026, #3 audit whale) ── */}
        <SectionTitle num={9} title="Benchmark & Alpha — EA vs Pasar" accent="bg-amber-500/80" />
        <BenchmarkSection />
      </div>
        {/* footer: disediakan AppShell saat non-embedded; embedded tanpa footer */}
    </ShellTag>
  );
}
