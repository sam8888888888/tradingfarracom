"use client";

import { useEffect, useState } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

// ── TOTAL WEALTH DASHBOARD (25 Agu 2026, #11 audit whale) ──
// Rekapitulasi seluruh aset dalam 1 layar. Admin/sekretaris only.

const fmt = (n) => {
  if (n == null || isNaN(n)) return "0";
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
};

function CountUp({ value, prefix = "", suffix = "" }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const target = Number(value) || 0;
    const dur = 900;
    const t0 = performance.now();
    let raf;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      setV(Math.round(target * ease));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span>{prefix}{fmt(v)}{suffix}</span>;
}

function Card({ title, value, sub, color = "text-white", icon, delay = 0 }) {
  return (
    <div
      className="rounded-xl border border-[#1a2332] bg-gradient-to-b from-[#101725] to-[#0b101b] p-4 opacity-0 animate-[fadeIn_.5s_ease_forwards]"
      style={{ animationDelay: `${delay}s` }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-wider text-white/40">{icon} {title}</span>
      </div>
      <div className={`mt-2 text-2xl md:text-3xl font-bold font-mono ${color}`}>
        <CountUp value={value} prefix="$" />
      </div>
      {sub && <div className="mt-1 text-[10px] font-mono text-white/35">{sub}</div>}
    </div>
  );
}

function Donut({ perusahaan, investor }) {
  const total = perusahaan + investor;
  const pPct = total > 0 ? Math.round((perusahaan / total) * 100) : 0;
  const iPct = total > 0 ? Math.round((investor / total) * 100) : 0;
  const dash1 = pPct * 3.6, dash2 = iPct * 3.6;
  return (
    <div className="flex items-center gap-4">
      <svg width="130" height="130" viewBox="0 0 42 42" className="rotate-[-90deg]">
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#1a2332" strokeWidth="6" />
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#f59e0b" strokeWidth="6"
          strokeDasharray={`${dash1} 360`} strokeLinecap="round" />
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#38bdf8" strokeWidth="6"
          strokeDasharray={`${dash2} 360`} strokeDashoffset={-dash1} strokeLinecap="round" />
      </svg>
      <div className="space-y-1.5 text-[11px] font-mono">
        <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500" /> Dana Perusahaan <b className="text-amber-400">{pPct}%</b></div>
        <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-400" /> Dana Investor <b className="text-sky-400">{iPct}%</b></div>
      </div>
    </div>
  );
}

export default function WealthClient({ role, embedded = false }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    fetch("/api/wealth")
      .then((r) => r.json())
      .then((d) => (d.ok ? setData(d) : setErr(d.error || "Gagal")))
      .catch(() => setErr("Gagal memuat data"));
  }, []);

  const w = data?.wealth;
  const brokers = data?.brokers;
  const vault = data?.vault;
  const inv = data?.investors;

  return (
    <AppShell role={role}> className={embedded ? "w-full" : "min-h-screen bg-[#05080F] flex flex-col"}>
      {!embedded && <GlobalHeader role={role} />}
      <main className={embedded ? "w-full" : "flex-1 p-4 md:p-6 max-w-6xl mx-auto w-full"}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl md:text-2xl font-bold font-mono text-white">💰 Total Wealth</h1>
            <p className="text-[11px] font-mono text-white/40 mt-1">
              Rekapitulasi seluruh aset — kas vault, portfolio broker & dana investor (terpisah)
            </p>
          </div>
          <span className="px-2 py-1 rounded bg-emerald-900/40 border border-emerald-600/40 text-emerald-400 text-[10px] font-mono">● LIVE</span>
        </div>

        {err && <p className="font-mono text-xs text-red-400">Error: {err}</p>}
        {!data && !err && <p className="font-mono text-xs text-white/40">Memuat...</p>}

        {data && (
          <>
            {/* Hero total */}
            <div className="mb-4 rounded-2xl border border-amber-600/30 bg-gradient-to-r from-[#141b2c] via-[#1a2332] to-[#141b2c] p-6 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-500/60 to-transparent" />
              <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400/80">TOTAL KEKAYAAN KELOLAAN</div>
              <div className="mt-1 text-4xl md:text-5xl font-bold font-mono text-white">
                $<CountUp value={w?.total || 0} />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] font-mono text-white/50">
                <span>🏢 Perusahaan <b className="text-white">${fmt(w?.perusahaan)}</b></span>
                <span>👥 Investor <b className="text-white">${fmt(w?.investor)}</b></span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              <Card title="Kas Vault" value={vault?.kas || 0} sub={`Total deposit ${fmt(vault?.deposit)}`} icon="🏦" color="text-emerald-400" delay={0.05} />
              <Card title="Equity Broker" value={brokers?.totalEquity || 0} sub={`Balance ${fmt(brokers?.totalBalance)} · Floating ${fmt(brokers?.totalFloating)}`} icon="📈" color="text-sky-400" delay={0.1} />
              <Card title="Dana Investor (NAV)" value={inv?.totalNav || 0} sub={`${inv?.count || 0} investor aktif`} icon="👥" color="text-amber-400" delay={0.15} />
              <Card title="Akun Online" value={brokers?.onlineCount || 0} sub={`dari ${brokers?.totalAccounts || 0} akun · ${brokers?.brokerCount || 0} broker`} icon="🖥" color="text-violet-400" delay={0.2} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-5">
              <div className="rounded-xl border border-[#1a2332] bg-[#0b101b] p-4">
                <div className="text-[10px] font-mono uppercase tracking-wider text-white/40 mb-3">📊 Komposisi Dana</div>
                <Donut perusahaan={w?.perusahaan || 0} investor={w?.investor || 0} />
              </div>
              <div className="rounded-xl border border-[#1a2332] bg-[#0b101b] p-4">
                <div className="text-[10px] font-mono uppercase tracking-wider text-white/40 mb-3">👥 Investor (NAV)</div>
                {inv?.list?.length ? (
                  <div className="space-y-1.5">
                    {inv.list.slice(0, 8).map((x) => (
                      <div key={x.id} className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-white/60">{x.name}</span>
                        <span className="text-white">{x.currency === "USD" ? "$" : ""}{fmt(x.nav)}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-[11px] font-mono text-white/30">Belum ada investor dengan alokasi.</p>}
              </div>
            </div>

            {/* Equity curve 30d */}
            <div className="rounded-xl border border-[#1a2332] bg-[#0b101b] p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-white/40 mb-3">📉 Equity Curve Broker (30 hari)</div>
              {data.series?.length > 1 ? (
                <svg viewBox="0 0 600 160" className="w-full h-40">
                  {(() => {
                    const pts = data.series;
                    const min = Math.min(...pts.map((p) => p.equity));
                    const max = Math.max(...pts.map((p) => p.equity));
                    const range = max - min || 1;
                    const stepX = 600 / (pts.length - 1 || 1);
                    const coords = pts.map((p, i) => `${(i * stepX).toFixed(1)},${(150 - ((p.equity - min) / range) * 130).toFixed(1)}`);
                    const area = `0,160 ${coords.join(" ")} 600,160`;
                    const line = coords.join(" ");
                    return (
                      <>
                        <polygon points={area} fill="rgba(245,158,11,0.08)" />
                        <polyline points={line} fill="none" stroke="#f59e0b" strokeWidth="2" />
                        <text x="8" y="20" fill="rgba(255,255,255,0.4)" fontSize="9" fontFamily="monospace">{fmt(max)}</text>
                        <text x="8" y="155" fill="rgba(255,255,255,0.4)" fontSize="9" fontFamily="monospace">{fmt(min)}</text>
                      </>
                    );
                  })()}
                </svg>
              ) : <p className="text-[11px] font-mono text-white/30">Belum ada data snapshot cukup.</p>}
            </div>
          </>
        )}
      </main>
      {!embedded && </AppShell>}
    </div>
  );
}
