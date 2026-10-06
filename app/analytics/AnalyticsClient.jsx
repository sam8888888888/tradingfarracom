'use client';
/**
 * AnalyticsClient — UI halaman /analytics (24 Agu 2026, permintaan Boss:
 * "analytics dibuat satu halaman utuh, biar enak, jangan menu tab-tab").
 * Semua section berurutan dalam SATU halaman scroll:
 *   1. Metrik Institusional (Sharpe, Sortino, VaR, ES, Max DD, dll)
 *   2. Stress Test (skenario pergerakan harga)
 *   3. Broker Health (skor kualitas broker)
 *   4. Slippage (tren slippage per broker)
 *   5. Journal (catatan trading)
 * Laporan Terjadwal (scheduled reports) PINDAH ke halaman Reports.
 */
import { useEffect, useState, useCallback } from 'react';
import GlobalHeader from '@/components/GlobalHeader';
import GlobalFooter from '@/components/GlobalFooter';

const CARD = 'bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4';

function fmtUsd(v) {
  if (v === null || v === undefined || !isFinite(v)) return '-';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${Math.abs(Number(v)).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function ScoreBadge({ label }) {
  const color = label === 'SEHAT' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    : label === 'WASPADA' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    : 'bg-red-500/20 text-red-300 border-red-500/40';
  return <span className={`text-[10px] px-2 py-0.5 rounded-full border ${color}`}>{label}</span>;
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

function SectionTitle({ num, title, accent = 'bg-sky-500/80', extra }) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2 mb-3 mt-8 first:mt-0">
      <h3 className="text-white text-xs uppercase tracking-widest font-mono flex items-center gap-2">
        <span className={`w-1 h-4 ${accent} rounded-full`}></span>
        <span className="text-white/40">{num}.</span> {title}
      </h3>
      {extra}
    </div>
  );
}

export default function AnalyticsClient({ role }) {
  const isAdmin = role === 'admin';

  // --- Metrics ---
  const [metrics, setMetrics] = useState(null);
  // --- Stress ---
  const [stressPct, setStressPct] = useState(-2);
  const [stress, setStress] = useState(null);
  // --- Health / slippage ---
  const [brokers, setBrokers] = useState(null);
  const [slippage, setSlippage] = useState(null);
  // --- Journal ---
  const [journal, setJournal] = useState([]);
  const [jForm, setJForm] = useState({ date: '', accountId: '', tag: '', note: '' });
  const [jMsg, setJMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const m = await fetch('/api/analytics?section=metrics').then((r) => r.json());
      setMetrics(m.metrics || null);
    } catch {}
    try {
      const bh = await fetch('/api/analytics?section=broker-health').then((r) => r.json());
      setBrokers(bh.brokers || []);
    } catch {}
    try {
      const sl = await fetch('/api/analytics?section=slippage').then((r) => r.json());
      setSlippage(sl.trend || null);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  const runStress = useCallback(async (pct) => {
    try {
      const r = await fetch(`/api/analytics?section=stress&pct=${pct}`).then((r) => r.json());
      setStress(r.detail || null);
    } catch {}
  }, []);

  useEffect(() => { runStress(stressPct); }, [stressPct, runStress]);

  const loadJournal = useCallback(async () => {
    try {
      const j = await fetch('/api/journal').then((r) => r.json());
      setJournal(j.entries || []);
    } catch {}
  }, []);
  useEffect(() => { loadJournal(); }, [loadJournal]);

  async function submitJournal(e) {
    e.preventDefault();
    setJMsg('');
    const res = await fetch('/api/journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...jForm }),
    }).then((r) => r.json());
    if (res.ok) {
      setJForm({ date: '', accountId: '', tag: '', note: '' });
      setJMsg('✅ Tersimpan');
      loadJournal();
    } else {
      setJMsg(`❌ ${res.message || 'Gagal'}`);
    }
  }

  return (
    <div className="min-h-screen bg-[#05080F]">
      <GlobalHeader role={role} />
      <div className="px-4 md:px-6 py-4 max-w-6xl mx-auto w-full">
        <h1 className="text-white text-lg font-bold font-mono mb-1">📊 Analytics &amp; Risk Intelligence</h1>
        <p className="text-xs text-white/40 mb-4">Metrik institusional dari snapshot harian + posisi live. Estimasi, bukan janji presisi broker.</p>

        {/* ── 1. METRICS ── */}
        <SectionTitle num={1} title="Metrik Institusional" accent="bg-sky-500/80" />
        {!metrics ? (
          <p className="text-sm text-white/40">Memuat…</p>
        ) : !metrics.enoughData ? (
          <div className={`${CARD} text-sm text-amber-300`}>⏳ Data belum cukup — {metrics.message || 'butuh ≥5 hari return.'} Snapshot harian terus terkumpul otomatis.</div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MetricCard title={`Sharpe (${metrics.confidence * 100}%)`} value={metrics.sharpe ?? '-'} sub="annualized, rf=4.5%" good={(metrics.sharpe ?? 0) >= 1} />
              <MetricCard title="Sortino" value={metrics.sortino ?? '-'} sub="downside risk" good={(metrics.sortino ?? 0) >= 2} />
              <MetricCard title="Profit Factor" value={metrics.profitFactor ?? '-'} sub="gross win / gross loss" good={(Number(metrics.profitFactor) || 0) >= 1.3} />
              <MetricCard title="Expectancy" value={fmtUsd(metrics.expectancyPerDayUsd)} sub="per hari trading" good={(metrics.expectancyPerDayUsd ?? 0) > 0} />
              <MetricCard title="Max Drawdown" value={`${metrics.maxDrawdownPct}%`} sub="dari equity curve" good={metrics.maxDrawdownPct <= 10} />
              <MetricCard title="VaR harian" value={`${metrics.varDailyPct}%`} sub={`ekor kiri ${(metrics.confidence * 100).toFixed(0)}%`} good={false} />
              <MetricCard title="Expected Shortfall" value={`${metrics.esDailyPct}%`} sub="rata-rata hari terburuk" />
              <MetricCard title="Best / Worst Day" value={`${metrics.bestDayPct}% / ${metrics.worstDayPct}%`} sub={`${metrics.daysObserved} hari observasi`} />
            </div>
            <p className="text-[11px] text-white/30 mt-3">Metode: return harian dari balance snapshot; VaR/ES historis; annualisasi √252.</p>
          </>
        )}

        {/* ── 2. STRESS TEST ── */}
        <SectionTitle num={2} title="Stress Test" accent="bg-amber-500/80" />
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

        {/* ── 3. BROKER HEALTH ── */}
        <SectionTitle num={3} title="Broker Health" accent="bg-emerald-500/80" />
        {!brokers ? (
          <p className="text-sm text-white/40">Memuat…</p>
        ) : (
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
        )}

        {/* ── 4. SLIPPAGE ── */}
        <SectionTitle num={4} title="Slippage" accent="bg-rose-500/80" />
        {!slippage ? (
          <p className="text-sm text-white/40">Memuat…</p>
        ) : (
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
        )}

        {/* ── 5. JOURNAL ── */}
        <SectionTitle num={5} title="Journal" accent="bg-purple-500/80" />
        <form onSubmit={submitJournal} className={`${CARD} mb-3 grid grid-cols-2 md:grid-cols-5 gap-2 items-end`}>
          <div>
            <label className="text-[10px] text-white/50 block">Tanggal</label>
            <input type="date" value={jForm.date} onChange={(e) => setJForm({ ...jForm, date: e.target.value })}
              className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 text-xs" />
          </div>
          <div>
            <label className="text-[10px] text-white/50 block">Account ID</label>
            <input value={jForm.accountId} onChange={(e) => setJForm({ ...jForm, accountId: e.target.value })}
              placeholder="opsional" className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 text-xs" />
          </div>
          <div>
            <label className="text-[10px] text-white/50 block">Tag</label>
            <input value={jForm.tag} onChange={(e) => setJForm({ ...jForm, tag: e.target.value })}
              placeholder="news-spike / ea-error" className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 text-xs" />
          </div>
          <div className="col-span-2">
            <label className="text-[10px] text-white/50 block">Catatan</label>
            <input required value={jForm.note} onChange={(e) => setJForm({ ...jForm, note: e.target.value })}
              placeholder="Tulis catatan…" className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 text-xs" />
          </div>
          <div className="col-span-2 md:col-span-5 flex items-center gap-2">
            <button type="submit" className="bg-blue-600 hover:bg-blue-500 px-4 py-1.5 rounded text-xs font-semibold">Simpan Catatan</button>
            {jMsg && <span className="text-[11px]">{jMsg}</span>}
          </div>
        </form>
        <div className="space-y-2">
          {journal.map((e) => (
            <div key={e.id} className={`${CARD} text-xs`}>
              <div className="flex justify-between mb-1">
                <span className="font-semibold">{e.tag}</span>
                <span className="text-white/40">{e.date}{e.accountId ? ` · akun ${e.accountId}` : ''} · oleh {e.createdBy}</span>
              </div>
              <p className="text-white/70">{e.note}</p>
            </div>
          ))}
          {!journal.length && <p className="text-sm text-white/40">Belum ada catatan.</p>}
        </div>

        <p className="text-white/30 text-[10px] font-mono mt-6">
          Laporan PDF terjadwal kini tersedia di menu Reports → Laporan Terjadwal.
        </p>
      </div>
      <GlobalFooter />
    </div>
  );
}
