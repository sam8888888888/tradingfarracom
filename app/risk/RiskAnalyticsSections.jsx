"use client";

import { useEffect, useState } from "react";

// ── ANALISIS RISIKO LANJUTAN (24 Agu 2026, optimasi menu — permintaan
//    Boss): Stress Test, Broker Health & Slippage dipindah dari halaman
//    Analytics (menunya dihapus) ke Risk Center — semuanya analisis
//    risiko, jadi rumahnya di sini.

const CARD = 'bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4';

function fmtUsd(v) {
  if (v === null || v === undefined || !isFinite(v)) return '-';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${Math.abs(Number(v)).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function SectionTitle({ num, title, accent = 'bg-cyan-500/80' }) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2 mb-3 mt-8">
      <h3 className="text-white text-xs uppercase tracking-widest font-mono flex items-center gap-2">
        <span className={`w-1 h-4 ${accent} rounded-full`}></span>
        <span className="text-white/40">{num}.</span> {title}
      </h3>
    </div>
  );
}

function MetricCard({ title, value, sub, good }) {
  return (
    <div className={CARD}>
      <div className="text-[11px] text-white/50 uppercase tracking-wide">{title}</div>
      <div className={`text-2xl font-bold mt-1 ${good === true ? 'text-emerald-400' : good === false ? 'text-red-400' : 'text-white'}`}>{value}</div>
      {sub && <div className="text-[11px] text-white/40 mt-1">{sub}</div>}
    </div>
  );
}

function ScoreBadge({ label }) {
  const color = label === 'SEHAT' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    : label === 'WASPADA' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    : 'bg-red-500/20 text-red-300 border-red-500/40';
  return <span className={`text-[10px] px-2 py-0.5 rounded-full border ${color}`}>{label}</span>;
}

// ── 1. STRESS TEST ───────────────────────────────────────────────
function StressTestBlock() {
  const [stressPct, setStressPct] = useState(-2);
  const [stress, setStress] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/analytics?section=stress&pct=${stressPct}`)
      .then((r) => r.json())
      .then((d) => { if (alive) setStress(d.detail || null); })
      .catch(() => {});
    return () => { alive = false; };
  }, [stressPct]);

  return (
    <>
      <div className={`${CARD} mb-3`}>
        <label className="text-xs text-white/60 block mb-2">Skenario pergerakan harga:</label>
        <div className="flex flex-wrap gap-1.5 items-center">
          {[-3, -2, -1, 1, 2, 3].map((p) => (
            <button key={p} onClick={() => setStressPct(p)}
              className={`px-2.5 py-1 rounded-md text-xs border ${stressPct === p ? 'bg-white/15 border-white/30 font-bold' : 'border-white/10 bg-white/5'}`}>
              {p > 0 ? '+' : ''}{p}%
            </button>
          ))}
          <span className="text-[11px] text-white/40 ml-2">Notional estimasi: XAU $240k/lot · Forex $100k/lot · lain $50k/lot</span>
        </div>
      </div>
      {!stress ? (
        <p className="text-sm text-white/40">Menghitung…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <MetricCard title={`Dampak total (${stress.scenarioPct > 0 ? '+' : ''}${stress.scenarioPct}%)`}
              value={fmtUsd(stress.totalImpactUsd)} good={(stress.totalImpactUsd ?? 0) >= 0} />
            <MetricCard title="Akun terdampak" value={stress.accountsAffected} />
          </div>
          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full text-xs">
              <thead><tr className="text-white/50 text-left">
                <th className="py-2 pr-2">Symbol</th><th className="pr-2">Net Lot</th><th className="pr-2">Buy/Sell</th><th className="pr-2">Est. Notional</th><th>Dampak</th>
              </tr></thead>
              <tbody>
                {(stress.symbols || []).map((r) => (
                  <tr key={r.symbol} className="border-t border-white/5">
                    <td className="py-1.5 pr-2 font-medium">{r.symbol}</td>
                    <td className={`pr-2 font-semibold ${r.netLots > 0 ? 'text-emerald-400' : 'text-red-400'}`}>{r.netLots}</td>
                    <td className="pr-2 text-white/60">{r.buyLots?.toFixed(2)} / {r.sellLots?.toFixed(2)}</td>
                    <td className="pr-2">{fmtUsd(r.estNotional)}</td>
                    <td className={r.impact >= 0 ? 'text-emerald-400' : 'text-red-400'}>{fmtUsd(r.impact)}</td>
                  </tr>
                ))}
                {!stress.symbols?.length && <tr><td colSpan={5} className="py-3 text-white/40">Tidak ada posisi net terbuka.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

// ── 2. BROKER HEALTH ─────────────────────────────────────────────
function BrokerHealthBlock() {
  const [brokers, setBrokers] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/analytics?section=broker-health')
      .then((r) => r.json())
      .then((d) => { if (alive) setBrokers(d.brokers || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!brokers) return <p className="text-sm text-white/40">Memuat…</p>;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {brokers.map((b) => (
        <div key={b.broker} className={CARD}>
          <div className="flex justify-between items-center mb-2">
            <span className="font-semibold text-sm">{b.broker}</span>
            <ScoreBadge label={b.label} />
          </div>
          <div className="text-3xl font-bold mb-1">{b.compositeScore}<span className="text-sm text-white/40">/100</span></div>
          <div className="text-[11px] text-white/50 space-y-0.5">
            <div>Akun: {b.online}/{b.accounts} online · stale: {b.staleAccounts}</div>
            <div>Balance: {fmtUsd(b.balance)} ({b.balanceSharePct}% dari total)</div>
            <div>Slippage avg: {b.avgSlippageUsd !== null ? `$${b.avgSlippageUsd}` : 'n/a'}</div>
            <div className="text-white/35">Skor: uptime {b.scores.uptime} · slip {b.scores.slippage ?? '-'} · konsentrasi {b.scores.concentration} · fresh {b.scores.freshness}</div>
          </div>
        </div>
      ))}
      {!brokers.length && <p className="text-sm text-white/40">Belum ada akun live.</p>}
    </div>
  );
}

// ── 3. SLIPPAGE ──────────────────────────────────────────────────
function SlippageBlock() {
  const [slippage, setSlippage] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/analytics?section=slippage')
      .then((r) => r.json())
      .then((d) => { if (alive) setSlippage(d.trend || null); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!slippage) return <p className="text-sm text-white/40">Memuat…</p>;
  return (
    <div className={CARD}>
      <p className="text-xs text-white/50 mb-2">{slippage.note}</p>
      <table className="w-full text-xs">
        <thead><tr className="text-white/50 text-left"><th className="py-2">Broker</th><th>Slippage rata-rata</th></tr></thead>
        <tbody>
          {(slippage.brokers || []).map((b, i) => (
            <tr key={i} className="border-t border-white/5">
              <td className="py-1.5">{b.broker}</td>
              <td className={b.currentAvgSlippageUsd > 1 ? 'text-red-400 font-semibold' : b.currentAvgSlippageUsd > 0.5 ? 'text-amber-400' : 'text-emerald-400'}>
                ${b.currentAvgSlippageUsd}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-white/30 mt-2">Ambang warna: hijau &lt;$0.50 · kuning $0.50–1 · merah &gt;$1 per order.</p>
    </div>
  );
}

// ── GABUNGAN ─────────────────────────────────────────────────────
// CATATAN (24 Agu 2026): Stress Test dari Analytics TIDAK ditambahkan
// karena Risk Center sudah punya "⚡ Shock Simulator" (lebih detail,
// per aset). Cukup Broker Health & Slippage yang belum ada.
export default function RiskAnalyticsSections() {
  return (
    <>
      <SectionTitle num={1} title="Broker Health — Skor Kualitas Broker" accent="bg-emerald-500/80" />
      <BrokerHealthBlock />

      <SectionTitle num={2} title="Slippage — Kualitas Eksekusi" accent="bg-rose-500/80" />
      <SlippageBlock />
    </>
  );
}
