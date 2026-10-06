"use client";

import { useEffect, useRef, useState } from "react";

// ── MODE PRESENTASI (25 Agu 2026, #13 audit whale) ──
// Layar kiosk fullscreen untuk rapat/whale: slide otomatis + prev/next.

const fmt = (n) => (n == null || isNaN(n) ? "0" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 }));

const SLIDE_MS = 10000;

export default function PresentationClient({ role, embedded = false }) {
  const [wealth, setWealth] = useState(null);
  const [risk, setRisk] = useState(null);
  const [bench, setBench] = useState(null);
  const [slide, setSlide] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const load = () => {
      fetch("/api/wealth").then((r) => r.json()).then((d) => d.ok && setWealth(d)).catch(() => {});
      fetch("/api/investors/risk").then((r) => r.json()).then((d) => d.ok && setRisk(d)).catch(() => {});
      fetch("/api/benchmark?bench=gold&period=90d").then((r) => r.json()).then((d) => d.ok && setBench(d)).catch(() => {});
    };
    load();
    const iv = setInterval(load, 60000);
    return () => clearInterval(iv);
  }, []);

  const next = () => setSlide((s) => (s + 1) % 4);
  const prev = () => setSlide((s) => (s + 3) % 4);

  useEffect(() => {
    timerRef.current = setInterval(next, SLIDE_MS);
    return () => clearInterval(timerRef.current);
  }, []);

  const toggleFs = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
    setFullscreen(!fullscreen);
  };

  const slides = [
    {
      key: "wealth",
      icon: "💰",
      title: "Total Kekayaan Kelolaan",
      render: () => (
        <div className="text-center">
          <div className="text-5xl md:text-7xl font-bold font-mono text-white drop-shadow-[0_0_30px_rgba(245,158,11,0.35)]">
            ${fmt(wealth?.wealth?.total)}
          </div>
          <div className="mt-6 flex justify-center gap-8 text-sm font-mono text-white/60">
            <span>🏢 Perusahaan <b className="text-amber-400 text-xl">${fmt(wealth?.wealth?.perusahaan)}</b></span>
            <span>👥 Investor <b className="text-sky-400 text-xl">${fmt(wealth?.wealth?.investor)}</b></span>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-4 max-w-3xl mx-auto text-left">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Kas Vault</div>
              <div className="text-2xl font-mono text-emerald-400 mt-1">${fmt(wealth?.vault?.kas)}</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Equity Broker</div>
              <div className="text-2xl font-mono text-sky-400 mt-1">${fmt(wealth?.brokers?.totalEquity)}</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Akun Online</div>
              <div className="text-2xl font-mono text-violet-400 mt-1">{fmt(wealth?.brokers?.onlineCount)}/{fmt(wealth?.brokers?.totalAccounts)}</div>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "bench",
      icon: "📊",
      title: "Performa vs Pasar (90 hari)",
      render: () => {
        const b = bench?.metrics;
        return (
          <div className="text-center">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
              <div className="rounded-xl bg-white/5 border border-white/10 p-5">
                <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Alpha (Gold)</div>
                <div className={`text-3xl font-mono mt-1 ${(b?.alpha ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {(b?.alpha ?? 0) >= 0 ? "+" : ""}{(b?.alpha ?? 0).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-5">
                <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Return CC</div>
                <div className="text-3xl font-mono mt-1 text-white">{(b?.ccReturn ?? 0).toFixed(1)}%</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-5">
                <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Return Gold</div>
                <div className="text-3xl font-mono mt-1 text-amber-400">{(b?.benchReturn ?? 0).toFixed(1)}%</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-5">
                <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Win Rate</div>
                <div className="text-3xl font-mono mt-1 text-sky-400">{(b?.winRate ?? 0).toFixed(1)}%</div>
              </div>
            </div>
            {bench?.graph?.length > 1 && (
              <svg viewBox="0 0 700 180" className="w-full max-w-4xl mx-auto mt-8">
                {(() => {
                  const pts = bench.graph;
                  const max = Math.max(...pts.map((p) => p.cc ?? 0), ...pts.map((p) => p.bench ?? 0), 1);
                  const min = Math.min(...pts.map((p) => p.cc ?? 0), ...pts.map((p) => p.bench ?? 0), 0);
                  const range = max - min || 1;
                  const stepX = 700 / (pts.length - 1 || 1);
                  const cc = pts.map((p, i) => `${(i * stepX).toFixed(1)},${(170 - ((p.cc - min) / range) * 150).toFixed(1)}`).join(" ");
                  const bm = pts.map((p, i) => `${(i * stepX).toFixed(1)},${(170 - ((p.bench - min) / range) * 150).toFixed(1)}`).join(" ");
                  return (
                    <>
                      <polyline points={cc} fill="none" stroke="#f59e0b" strokeWidth="3" />
                      <polyline points={bm} fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="6 4" />
                    </>
                  );
                })()}
              </svg>
            )}
          </div>
        );
      },
    },
    {
      key: "risk",
      icon: "🛡",
      title: "Risk Report Investor",
      render: () => (
        <div>
          {risk?.investors?.length ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto">
              {risk.investors.slice(0, 6).map((inv) => (
                <div key={inv.id} className="rounded-xl bg-white/5 border border-white/10 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-mono text-white/70">{inv.name}</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                      inv.status.color === "red" ? "bg-red-500/20 text-red-400" :
                      inv.status.color === "amber" ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                    }`}>{inv.status.label}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div><span className="text-white/40">NAV</span><br /><b className="text-white">${fmt(inv.nav)}</b></div>
                    <div><span className="text-white/40">Return</span><br /><b className={inv.returnPct >= 0 ? "text-emerald-400" : "text-red-400"}>{inv.returnPct >= 0 ? "+" : ""}{inv.returnPct}%</b></div>
                    <div><span className="text-white/40">Max DD</span><br /><b className="text-amber-400">-{inv.maxDrawdownPct}%</b></div>
                    <div><span className="text-white/40">Floating</span><br /><b className={inv.floatingPct >= 0 ? "text-emerald-400" : "text-red-400"}>{inv.floatingPct}%</b></div>
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="text-center font-mono text-white/40">Belum ada data investor.</p>}
        </div>
      ),
    },
    {
      key: "equity",
      icon: "📈",
      title: "Equity Curve Broker (30 hari)",
      render: () => {
        const series = wealth?.series || [];
        return series.length > 1 ? (
          <svg viewBox="0 0 700 220" className="w-full max-w-5xl mx-auto">
            {(() => {
              const pts = series;
              const max = Math.max(...pts.map((p) => p.equity));
              const min = Math.min(...pts.map((p) => p.equity));
              const range = max - min || 1;
              const stepX = 700 / (pts.length - 1 || 1);
              const coords = pts.map((p, i) => `${(i * stepX).toFixed(1)},${(210 - ((p.equity - min) / range) * 180).toFixed(1)}`);
              const area = `0,220 ${coords.join(" ")} 700,220`;
              return (
                <>
                  <defs>
                    <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon points={area} fill="url(#eqGrad)" />
                  <polyline points={coords.join(" ")} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
                  <text x="10" y="30" fill="rgba(255,255,255,0.5)" fontSize="12" fontFamily="monospace">${fmt(max)}</text>
                  <text x="10" y="210" fill="rgba(255,255,255,0.5)" fontSize="12" fontFamily="monospace">${fmt(min)}</text>
                </>
              );
            })()}
          </svg>
        ) : <p className="text-center font-mono text-white/40">Belum ada data snapshot cukup.</p>;
      },
    },
  ];

  return (
    <AppShell role={role}> className={embedded ? "w-full bg-[#04070D] border border-[#1a2332] rounded-xl overflow-hidden" : "min-h-screen bg-[#04070D] flex flex-col overflow-hidden"}>
      <div className="flex items-center justify-between px-6 py-4">
        <div className="text-sm font-mono text-white/60">🎤 MODE PRESENTASI — Tante Hedon Command Center</div>
        <div className="flex gap-2">
          <button onClick={prev} className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-white/70 font-mono text-xs hover:bg-white/10">←</button>
          <button onClick={next} className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-white/70 font-mono text-xs hover:bg-white/10">→</button>
          <button onClick={toggleFs} className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-white/70 font-mono text-xs hover:bg-white/10">⛶</button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-0.5 bg-white/5">
        <div key={slide} className="h-full bg-amber-500/70 animate-[progress_10s_linear_forwards]" style={{ width: "100%" }} />
      </div>

      <div className={embedded ? "min-h-[55vh] flex flex-col items-center justify-center px-6 py-8" : "flex-1 flex flex-col items-center justify-center px-6 py-10"}>
        <div key={slide} className="w-full animate-[fadeIn_.6s_ease]">
          <div className="text-center mb-10">
            <div className="text-5xl mb-3">{slides[slide].icon}</div>
            <div className="text-2xl md:text-4xl font-bold font-mono text-white tracking-wide">{slides[slide].title}</div>
          </div>
          {slides[slide].render()}
        </div>
      </div>

      <div className="flex justify-center gap-2 pb-6">
        {slides.map((s, i) => (
          <button key={s.key} onClick={() => setSlide(i)}
            className={`h-2.5 rounded-full transition-all ${i === slide ? "w-8 bg-amber-500" : "w-2.5 bg-white/20 hover:bg-white/40"}`} />
        ))}
      </div>
      <style jsx global>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @keyframes progress { from { width: 100%; } to { width: 0%; } }
      `}</style>
    </div>
  );
    </AppShell>
}
