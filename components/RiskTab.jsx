"use client";

import { useEffect, useState } from "react";

// ── TAB RISIKO (25 Agu 2026, #12 audit whale) ──
// Risk report per investor: max drawdown, floating, return, status.
// Admin/sekretaris → semua investor; investor → hanya datanya sendiri.

const fmt = (n) => (n == null || isNaN(n) ? "0" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 }));

const STATUS_STYLE = {
  red: "bg-red-500/15 border border-red-500/40 text-red-400",
  amber: "bg-amber-500/15 border border-amber-500/40 text-amber-400",
  emerald: "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400",
};

export default function RiskTab({ role }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    fetch("/api/investors/risk")
      .then((r) => r.json())
      .then((d) => (d.ok ? setData(d) : setErr(d.error || "Gagal")))
      .catch(() => setErr("Gagal memuat data"));
  }, []);

  const invs = data?.investors || [];

  return (
    <div className="space-y-4">
      {err && <p className="font-mono text-xs text-red-400">Error: {err}</p>}
      {!data && !err && <p className="font-mono text-xs text-white/40">Memuat data risiko...</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div className="rounded-lg bg-[#0c1320] border border-[#1a2332] p-3">
              <div className="text-[10px] font-mono uppercase text-white/40">🛡 AMAN</div>
              <div className="text-xl font-mono text-emerald-400">{invs.filter((i) => i.status.color === "emerald").length}</div>
            </div>
            <div className="rounded-lg bg-[#0c1320] border border-[#1a2332] p-3">
              <div className="text-[10px] font-mono uppercase text-white/40">⚠️ PERHATIAN</div>
              <div className="text-xl font-mono text-amber-400">{invs.filter((i) => i.status.color === "amber").length}</div>
            </div>
            <div className="rounded-lg bg-[#0c1320] border border-[#1a2332] p-3">
              <div className="text-[10px] font-mono uppercase text-white/40">🚨 KRITIS</div>
              <div className="text-xl font-mono text-red-400">{invs.filter((i) => i.status.color === "red").length}</div>
            </div>
            <div className="rounded-lg bg-[#0c1320] border border-[#1a2332] p-3">
              <div className="text-[10px] font-mono uppercase text-white/40">👥 Investor</div>
              <div className="text-xl font-mono text-white">{invs.length}</div>
            </div>
          </div>

          {invs.length === 0 ? (
            <p className="font-mono text-xs text-white/30 py-8">Belum ada data investor.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {invs.map((inv) => (
                <div key={inv.id} className="rounded-xl border border-[#1a2332] bg-[#0c1320] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-mono text-white/80">{inv.name}</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${STATUS_STYLE[inv.status.color]}`}>{inv.status.label}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div><span className="text-white/35">NAV</span><br /><b className="text-white">${fmt(inv.nav)}</b></div>
                    <div><span className="text-white/35">Return</span><br /><b className={inv.returnPct >= 0 ? "text-emerald-400" : "text-red-400"}>{inv.returnPct >= 0 ? "+" : ""}{inv.returnPct}%</b></div>
                    <div><span className="text-white/35">Max Drawdown</span><br /><b className="text-amber-400">-{inv.maxDrawdownPct}%</b></div>
                    <div><span className="text-white/35">Floating</span><br /><b className={inv.floatingPct >= 0 ? "text-emerald-400" : "text-red-400"}>{inv.floatingPct}%</b></div>
                    <div><span className="text-white/35">Alokasi</span><br /><b className="text-sky-400">{inv.allocatedPct}%</b></div>
                    <div><span className="text-white/35">Entity</span><br /><b className="text-white/70">{inv.entity || "—"}</b></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
