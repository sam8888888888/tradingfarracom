"use client";

import { useEffect, useRef, useState } from "react";

// ── BENCHMARK & ALPHA/BETA (25 Agu 2026, #3 audit whale) ──
// Animasi: count-up angka, fade-in kartu, shimmer border, grafik dua garis.

const BENCHES = [
  { key: "gold", label: "🥇 Emas", color: "#f59e0b" },
  { key: "sp500", label: "📈 S&P 500", color: "#38bdf8" },
  { key: "btc", label: "₿ Bitcoin", color: "#a78bfa" },
];
const PERIODS = [
  { key: "30d", label: "30H" },
  { key: "90d", label: "3B" },
  { key: "1y", label: "1T" },
  { key: "all", label: "Semua" },
];

function useCountUp(target, duration = 900) {
  const [val, setVal] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const start = performance.now();
    const from = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(from + (target - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return [val, ref];
}

function FmtPct({ value, refEl, decimals = 1 }) {
  const v = Number(value) || 0;
  const sign = v > 0 ? "+" : "";
  return (
    <span ref={refEl} className={v >= 0 ? "text-emerald-400" : "text-red-400"}>
      {sign}
      {v.toFixed(decimals)}%
    </span>
  );
}

function MetricCard({ label, value, sub, accent }) {
  return (
    <div className="bench-fade bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
      <div className={`text-lg font-mono font-bold ${accent || "text-white"}`}>{value}</div>
      <div className="text-[10px] text-slate-400 uppercase tracking-wide mt-1">{label}</div>
      {sub && <div className="text-[10px] text-white/50 font-mono mt-0.5">{sub}</div>}
    </div>
  );
}

export default function BenchmarkSection() {
  const [bench, setBench] = useState("gold");
  const [period, setPeriod] = useState("90d");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [countUp, countRef] = useCountUp(0, 1000);

  const load = async () => {
    setLoading(true);
    setErr("");
    try {
      const r = await fetch(`/api/benchmark?bench=${bench}&period=${period}`).then((res) => res.json());
      if (!r.ok) {
        setErr(r.error || "Gagal memuat data");
        setData(null);
      } else {
        setData(r);
      }
    } catch (e) {
      setErr("Network error");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, period]);

  const metrics = data?.metrics;
  const alphaPct = metrics?.ok ? (metrics.alpha * 100) : null;
  useEffect(() => {
    if (alphaPct != null) countRef.current = null; // trigger re-count via key
  }, [alphaPct, countRef]);

  const benchColor = BENCHES.find((b) => b.key === bench)?.color || "#38bdf8";

  // grafik normalized (indeks 100)
  const g = data?.graph;
  const chartPoints = g?.dates?.map((d, i) => ({
    date: d,
    cc: g.cc[i],
    bench: g.bench[i],
  })) || [];

  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-4 bench-wrap">
      {/* Header */}
      <div className="px-5 py-3 border-b border-[#1a2332] flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold tracking-widest font-mono text-amber-400">
          📊 BENCHMARK &amp; ALPHA
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Pilih benchmark */}
          <div className="flex gap-1">
            {BENCHES.map((b) => (
              <button
                key={b.key}
                onClick={() => setBench(b.key)}
                className={`px-2.5 py-1 rounded text-[10px] font-mono border transition-all ${
                  bench === b.key ? "bg-amber-600/25 border-amber-500/60 text-amber-300" : "border-[#1a2332] text-white/50 hover:text-white"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          {/* Pilih periode */}
          <div className="flex gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className={`px-2.5 py-1 rounded text-[10px] font-mono border transition-all ${
                  period === p.key ? "bg-sky-600/25 border-sky-500/60 text-sky-300" : "border-[#1a2332] text-white/50 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-5">
        {loading ? (
          <p className="text-white/50 text-sm font-mono py-8 text-center bench-pulse">Menghitung alpha &amp; beta...</p>
        ) : err ? (
          <p className="text-red-400 text-xs font-mono py-6 text-center">{err}</p>
        ) : !metrics?.ok ? (
          <p className="text-white/50 text-xs font-mono py-6 text-center">{metrics?.reason || "Data belum cukup — tunggu snapshot harian berikutnya."}</p>
        ) : (
          <>
            {/* ── KARTU ALPHA UTAMA ── */}
            <div className="bench-shimmer rounded-xl p-[1px] mb-4">
              <div className="bg-[#0B1120] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[10px] font-mono text-white/50 uppercase tracking-widest">Alpha vs {data?.benchLabel}</div>
                  <div className="text-4xl md:text-5xl font-mono font-black bench-countup" style={{ color: alphaPct >= 0 ? "#34d399" : "#f87171" }}>
                    <FmtPct value={alphaPct} refEl={countRef} decimals={2} />
                  </div>
                  <div className="text-[10px] font-mono text-white/50 mt-1">
                    {alphaPct >= 0 ? "🏆 Outperform pasar — EA menciptakan nilai" : "⚠️ Kalah dari pasar — review strategi"}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-right">
                  <div className="bg-[#080E1C] rounded-lg px-3 py-2">
                    <div className="text-[10px] text-white/50 font-mono uppercase">Return CC</div>
                    <div className={`text-sm font-mono font-bold ${metrics.ccReturn >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {(metrics.ccReturn * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-[#080E1C] rounded-lg px-3 py-2">
                    <div className="text-[10px] text-white/50 font-mono uppercase">Return {data?.benchLabel?.split(" ")[0]}</div>
                    <div className="text-sm font-mono font-bold" style={{ color: benchColor }}>
                      {(metrics.benchReturn * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── GRAFIK DUA GARIS ── */}
            <div className="mb-4">
              <div className="flex items-center gap-4 text-[10px] font-mono mb-2">
                <span className="flex items-center gap-1 text-amber-400"><span className="w-3 h-0.5 inline-block bg-amber-400 rounded"></span> Command Center</span>
                <span className="flex items-center gap-1" style={{ color: benchColor }}><span className="w-3 h-0.5 inline-block rounded" style={{ background: benchColor }}></span> {data?.benchLabel}</span>
              </div>
              {chartPoints.length > 1 ? (
                <svg viewBox="0 0 560 160" className="w-full" style={{ background: "#080E1C", borderRadius: 8 }}>
                  {(() => {
                    const pts = chartPoints;
                    const min = Math.min(...pts.map((p) => Math.min(p.cc, p.bench))) * 0.98;
                    const max = Math.max(...pts.map((p) => Math.max(p.cc, p.bench))) * 1.02;
                    const range = max - min || 1;
                    const X = (i) => 6 + (i / (pts.length - 1)) * 548;
                    const Y = (v) => 150 - ((v - min) / range) * 140;
                    const ccPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${X(i).toFixed(1)},${Y(p.cc).toFixed(1)}`).join(" ");
                    const benchPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${X(i).toFixed(1)},${Y(p.bench).toFixed(1)}`).join(" ");
                    return (
                      <>
                        <polyline points={ccPath.replace(/M/g, "").replace(/L/g, " ")} fill="none" stroke="#f59e0b" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
                        <polyline points={ccPath.replace(/M/g, "").replace(/L/g, " ")} fill="none" stroke="#f59e0b" strokeWidth="5" opacity="0.18" strokeLinejoin="round" />
                        <polyline points={benchPath.replace(/M/g, "").replace(/L/g, " ")} fill="none" stroke={benchColor} strokeWidth="1.8" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
                      </>
                    );
                  })()}
                </svg>
              ) : (
                <div className="text-[10px] text-white/50 font-mono py-4 text-center">Grafik belum tersedia — periode terlalu pendek.</div>
              )}
              {chartPoints.length > 1 && (
                <div className="flex justify-between text-[10px] font-mono text-white/50 mt-1">
                  <span>{chartPoints[0].date}</span>
                  <span>{chartPoints[chartPoints.length - 1].date}</span>
                </div>
              )}
            </div>

            {/* ── GRID METRIK ── */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <MetricCard label="Alpha" value={<FmtPct value={alphaPct} />} accent={alphaPct >= 0 ? "text-emerald-400" : "text-red-400"} sub="vs benchmark" />
              <MetricCard label="Beta" value={metrics.beta ? metrics.beta.toFixed(2) : "—"} sub={Math.abs(metrics.beta) < 1 ? "Lebih stabil dr pasar" : "Lebih volatil dr pasar"} />
              <MetricCard label="Korelasi" value={metrics.correlation ? (metrics.correlation * 100).toFixed(0) + "%" : "—"} sub="sama arah dgn pasar" />
              <MetricCard label="Win Rate" value={metrics.winRate ? metrics.winRate.toFixed(0) + "%" : "—"} sub="hari menang vs pasar" />
              <MetricCard label="Max Drawdown" value={metrics.maxDrawdown ? (metrics.maxDrawdown * 100).toFixed(1) + "%" : "—"} sub="periode ini" accent="text-amber-400" />
              <MetricCard label="Sample" value={metrics.sampleDays + " hari"} sub="data sejajar" />
            </div>

            <p className="text-[10px] text-white/25 font-mono mt-3">
              Alpha = return CC − return benchmark. Beta = sensitivitas CC terhadap pergerakan benchmark. Data benchmark: harga penutupan harian (stooq.com), disinkronkan dengan tanggal snapshot.
            </p>
          </>
        )}
      </div>

      <style jsx>{`
        .bench-fade { animation: benchFade 0.6s ease both; }
        @keyframes benchFade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        .bench-pulse { animation: benchPulse 1.4s ease-in-out infinite; }
        @keyframes benchPulse { 0%,100% { opacity: 0.35; } 50% { opacity: 1; } }
        .bench-shimmer { background: linear-gradient(120deg, rgba(245,158,11,0.7), rgba(56,189,248,0.4), rgba(245,158,11,0.7)); background-size: 200% 100%; animation: benchShimmer 3s linear infinite; }
        @keyframes benchShimmer { 0% { background-position: 0% 0; } 100% { background-position: 200% 0; } }
        .bench-countup { text-shadow: 0 0 18px rgba(52,211,153,0.35); animation: benchGlow 2.2s ease-in-out infinite; }
        @keyframes benchGlow { 0%,100% { text-shadow: 0 0 12px rgba(52,211,153,0.25); } 50% { text-shadow: 0 0 26px rgba(52,211,153,0.6); } }
      `}</style>
    </div>
  );
}
