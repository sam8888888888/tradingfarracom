'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import GlobalFooter from '@/components/GlobalFooter';
import {
  ComposedChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

/**
 * HALAMAN LAPORAN (BARU — 13 Jul 2026, atas permintaan Boss)
 * =====================================================================
 * Evolusi dari app/admin/reports/ReportsClient.jsx (yang cuma export PDF
 * tanpa grafik/filter) + app/admin/chart/ChartClient.jsx (grafik historis,
 * isinya sekarang DIPINDAH ke sini). Tambahan baru: filter Zona->Broker,
 * grafik HYBRID (364 hari historis dari snapshot + 1 titik hari ini
 * live dari SSE, sesuai keputusan Boss "Setuju Hybrid").
 *
 * Dropdown Aset/Instrumen SENGAJA DISEMBUNYIKAN (bukan dihapus) --
 * disiapkan untuk pengembangan multi-instrumen mendatang (EURUSD/
 * XAGUSD/USDJPY). Cari komentar "ASET_HIDDEN" di bawah kalau nanti
 * perlu diaktifkan lagi.
 */

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysAgoStr(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const METRICS = [
  { key: 'totalBalance', label: 'Total Balance', color: '#3b82f6', format: 'currency' },
  { key: 'totalTodayPL', label: 'Daily Profit/Loss', color: '#22c55e', format: 'currency' },
  { key: 'totalTodayLot', label: 'Daily Total Lots', color: '#f59e0b', format: 'number' },
  { key: 'avgWinRate', label: 'Average Win Rate', color: '#a855f7', format: 'percent' },
  { key: 'dailyGrowthPct', label: 'Daily Growth', color: '#10b981', format: 'percent' },
  { key: 'monthlyGrowthPct', label: 'Monthly Growth', color: '#06b6d4', format: 'percent' },
  { key: 'yearlyGrowthPct', label: 'Yearly Growth', color: '#f43f5e', format: 'percent' },
];

function fmtValue(value, format) {
  if (value === null || value === undefined) return '-';
  if (format === 'currency') return `$${Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (format === 'percent') return `${Number(value).toFixed(2)}%`;
  return Number(value).toFixed(2);
}

export default function LaporanClient({ role, embedded = false }) {
  const [from, setFrom] = useState(daysAgoStr(29));
  const [until, setUntil] = useState(todayStr());
  const [metric, setMetric] = useState('totalBalance');
  const [zone, setZone] = useState('ALL');
  const [broker, setBroker] = useState('ALL');
  // FIX (3 Agu 2026, atas permintaan Boss): filter jenis akun —
  // standard/cent/propfirm. Laporan kini punya 2 sumbu: jenis akun + zona.
  const [group, setGroup] = useState('ALL');

  const [series, setSeries] = useState([]);
  const [breakdownAvailableSince, setBreakdownAvailableSince] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const [zones, setZones] = useState([]);
  const [brokers, setBrokers] = useState([]);
  // ── Laporan Terjadwal (24 Agu 2026, dipindah dari Analytics) ──
  const [schedule, setSchedule] = useState(null);
  const [smtp, setSmtp] = useState(null);
  const [sMsg, setSMsg] = useState('');
  // Email manager dinamis (permintaan Boss: tambah/edit/hapus email sendiri)
  const [newEmail, setNewEmail] = useState('');
  const [editIdx, setEditIdx] = useState(-1);
  const [editVal, setEditVal] = useState('');
  const [testingEmail, setTestingEmail] = useState('');

  useEffect(() => {
    fetch('/api/analytics?section=schedule')
      .then((res) => res.json())
      .then((d) => {
        if (d.ok) {
          setSchedule(d.schedule || null);
          setSmtp(d.smtp || null);
        }
      })
      .catch(() => {});
  }, []);

  async function saveSchedule(patch) {
    setSMsg('');
    const res = await fetch('/api/analytics?section=schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).then((r) => r.json());
    if (res.ok) { setSchedule(res.schedule); setSMsg('✅ Tersimpan'); setTimeout(() => setSMsg(''), 3000); }
    else setSMsg(`❌ ${res.message || 'Gagal'}`);
  }

  // ── Email manager: tambah / edit / hapus penerima ──
  function addEmail() {
    const email = newEmail.trim();
    if (!email.includes('@')) { setSMsg('❌ Email tidak valid'); return; }
    const current = schedule?.recipients || [];
    if (current.includes(email)) { setSMsg('❌ Email sudah ada di daftar'); return; }
    const next = [...current, email];
    saveSchedule({ recipients: next });
    setNewEmail('');
  }
  function removeEmail(idx) {
    const next = (schedule?.recipients || []).filter((_, i) => i !== idx);
    saveSchedule({ recipients: next });
  }
  function startEdit(idx) {
    setEditIdx(idx);
    setEditVal((schedule?.recipients || [])[idx] || '');
  }
  function commitEdit(idx) {
    const email = editVal.trim();
    if (!email.includes('@')) { setSMsg('❌ Email tidak valid'); return; }
    const next = [...(schedule?.recipients || [])];
    next[idx] = email;
    saveSchedule({ recipients: next });
    setEditIdx(-1);
    setEditVal('');
  }
  async function testEmail(email) {
    setTestingEmail(email);
    setSMsg('');
    const res = await fetch('/api/analytics?section=schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test-email', email }),
    }).then((r) => r.json());
    setSMsg(res.ok ? res.message : res.message);
    setTestingEmail('');
  }

  // ── Data live (SSE) — dipakai untuk override titik terakhir (hybrid) ──
  const [liveAccounts, setLiveAccounts] = useState([]);
  const reconnectAttempt = useRef(0);

  useEffect(() => {
    fetch('/api/laporan/brokers')
      .then((res) => res.json())
      .then((data) => {
        setZones(data.zones || []);
        setBrokers(data.brokers || []);
      })
      .catch(() => {});
  }, []);

  const handleSseMessage = useCallback((event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === 'full_refresh') {
      setLiveAccounts(payload.accounts);
    } else if (payload.type === 'update') {
      setLiveAccounts((prev) => {
        const idx = prev.findIndex((a) => a.slot === payload.account.slot);
        if (idx === -1) return [...prev, payload.account];
        const next = [...prev];
        next[idx] = payload.account;
        return next;
      });
    } else if (payload.type === 'remove') {
      setLiveAccounts((prev) => prev.filter((a) => a.slot !== payload.slot));
    }
  }, []);

  useEffect(() => {
    let es;
    let reconnectTimer;
    function connect() {
      es = new EventSource('/api/stream');
      es.onopen = () => { reconnectAttempt.current = 0; };
      es.onmessage = handleSseMessage;
      es.onerror = () => {
        es.close();
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempt.current);
        reconnectAttempt.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    }
    connect();
    return () => { es?.close(); clearTimeout(reconnectTimer); };
  }, [handleSseMessage]);

  // ── Broker dropdown ikut Zona yang dipilih ──
  const brokerOptions = useMemo(() => {
    if (zone === 'ALL') return brokers;
    return brokers.filter((b) => b.zoneValue === zone);
  }, [brokers, zone]);

  function handleZoneChange(v) {
    setZone(v);
    setBroker('ALL'); // reset broker setiap ganti zona, hindari kombinasi tidak valid
  }

  function handleGroupChange(v) {
    setGroup(v);
    setBroker('ALL'); // reset broker — kombinasi group+broker tidak didukung pickSource
  }

  function setPreset(preset) {
    const today = todayStr();
    if (preset === 'week') { setFrom(daysAgoStr(6)); setUntil(today); }
    else if (preset === 'month') { setFrom(daysAgoStr(29)); setUntil(today); }
    else if (preset === 'quarter') { setFrom(daysAgoStr(89)); setUntil(today); }
    else if (preset === 'year') { setFrom(daysAgoStr(364)); setUntil(today); }
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ from, until, zone, broker, group });
      const res = await fetch(`/api/admin/reports/history?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSeries(data.series);
        setBreakdownAvailableSince(data.breakdownAvailableSince);
      }
    } finally {
      setLoading(false);
    }
  }, [from, until, zone, broker, group]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── HYBRID: kalau rentang sampai HARI INI, timpa titik terakhir pakai
  // agregat live (SSE) yang sudah difilter Zona/Broker yang sama --
  // sesuai keputusan Boss "Setuju Hybrid" (histori tetap dari snapshot,
  // cuma titik hari ini yang live supaya tidak "basi").
  const hybridSeries = useMemo(() => {
    if (series.length === 0 || until !== todayStr()) return series;

    let filteredLive = liveAccounts;
    if (broker !== 'ALL') {
      filteredLive = liveAccounts.filter((a) => String(a.slot) === String(broker));
    } else if (group !== 'ALL') {
      // FIX (3 Agu 2026): filter live sesuai jenis akun (standard/cent/propfirm)
      const g = group;
      filteredLive = liveAccounts.filter((a) =>
        g === 'propfirm' ? a.isPropFirm === true : g === 'cent' ? a.isCent === true : a.isPropFirm !== true && a.isCent !== true
      );
    } else if (zone !== 'ALL') {
      const slotsInZone = new Set(brokers.filter((b) => b.zoneValue === zone).map((b) => String(b.slot)));
      filteredLive = liveAccounts.filter((a) => slotsInZone.has(String(a.slot)));
    }
    if (filteredLive.length === 0) return series;

    const liveBalance = filteredLive.reduce((s, a) => s + (a.bal || 0), 0);
    const liveTodayPL = filteredLive.reduce((s, a) => s + (a.tpl || 0), 0);
    const liveTodayLot = filteredLive.reduce((s, a) => s + (a.dlot || 0), 0);

    const next = [...series];
    const lastIdx = next.length - 1;
    if (next[lastIdx]?.date === todayStr()) {
      next[lastIdx] = {
        ...next[lastIdx],
        totalBalance: liveBalance,
        totalTodayPL: liveTodayPL,
        totalTodayLot: liveTodayLot,
        hasBreakdown: true,
        _liveOverride: true, // penanda internal, dipakai badge "LIVE" di tabel
      };
    }
    return next;
  }, [series, liveAccounts, until, zone, broker, group, brokers]);

  const activeMetric = METRICS.find((m) => m.key === metric);
  const showBreakdownWarning =
    (zone !== 'ALL' || broker !== 'ALL') &&
    breakdownAvailableSince &&
    from < breakdownAvailableSince;

  async function handleDownloadCsv() {
    // OPTIMASI 1C (5 Agu 2026): export CSV dari data series yang sama
    // dengan tabel — tanpa request tambahan, sinkron dengan filter.
    // FIX (11 Agu 2026, audit Reports — H3): pakai hybridSeries (yang
    // sudah di-override LIVE), bukan series mentah — sebelumnya CSV bisa
    // BEDA dengan tabel/grafik yang ditampilkan (titik hari ini tidak sama).
    const header = ["Tanggal", "Total Balance", "Daily P/L", "Daily Lots", "Win Rate"];
    const rows = hybridSeries.map((s) => [
      s.date,
      s.isEmpty ? "NO DATA" : (s.totalBalance ?? ""),
      s.isEmpty ? "NO DATA" : (s.totalTodayPL ?? ""),
      s.isEmpty ? "NO DATA" : (s.totalTodayLot ?? ""),
      s.avgWinRate != null ? s.avgWinRate + "%" : "",
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-performa_${from}_${until}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }

  async function handleDownloadPdf() {
    setPdfLoading(true);
    try {
      const params = new URLSearchParams({ from, until, zone, broker, group });
      const res = await fetch(`/api/admin/reports/export?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json();
        alert(`Failed: ${err.error}`);
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-performa_${from}_${until}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      alert('Failed to download report: ' + e.message);
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className={embedded ? "w-full" : "isi-sidebar min-h-screen bg-[#05080F] flex flex-col"}>
      {!embedded && <Sidebar role={role} />}

      <div className="px-4 md:px-6 py-6 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
          <h1 className="text-white text-lg md:text-xl font-bold font-mono">Performance Reports</h1>
          <div className="flex items-center gap-2">
            {/* OPTIMASI 1D (5 Agu 2026): badge LIVE — data titik hari ini dari SSE */}
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
            </span>
            {/* OPTIMASI 1B (5 Agu 2026): link silang ke Vault Finance — P&L agregat & Balance Sheet */}
            <a href="/vault" className="border border-sky-500/50 text-sky-300 hover:bg-sky-600/20 px-3 py-1.5 rounded text-[11px] font-mono font-bold transition inline-flex items-center">
              📊 Full Financial Reports (Vault) →
            </a>
          </div>
        </div>
        <p className="text-white/50 text-xs font-mono mb-6">
          Historical chart + PDF export, with Period, Account Type, Zone, and Broker filters.
        </p>

        {/* ── LAPORAN TERJADWAL (di ATAS Reports — 24 Agu 2026,
            permintaan Boss: letak atas + email bisa diatur sendiri +
            info SMTP & zona jam jelas) ── */}
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332] flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold tracking-widest font-mono text-amber-400">📅 Laporan Terjadwal — PDF Bulanan Otomatis</div>
              <div className="text-[11px] text-white/50 font-mono mt-0.5">
                Laporan performa bulan kalender sebelumnya dikirim otomatis ke email yang Anda daftarkan.
              </div>
            </div>
            {schedule && (
              <button onClick={() => saveSchedule({ enabled: !schedule.enabled })}
                className={`px-4 py-1.5 rounded text-xs font-bold font-mono transition ${schedule.enabled ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'bg-white/10 text-white/70 hover:bg-white/20'}`}>
                {schedule.enabled ? '🟢 AKTIF' : '⚪ NONAKTIF'}
              </button>
            )}
          </div>

          <div className="px-5 py-4">
            {/* ── Status pengiriman (SMTP) — transparan ── */}
            {smtp && !smtp.configured && (
              <div className="mb-4 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 text-[11px] font-mono text-amber-300">
                ⚠️ <b>SMTP email BELUM dikonfigurasi</b> — laporan PDF <b>tidak akan terkirim via email</b>.
                Saat ini PDF tersimpan di server + notifikasi Telegram tetap jalan.
                <br />Untuk mengaktifkan email, admin perlu mengisi kredensial AWS SES SMTP di <code className="text-amber-200">.env.local</code>:
                <code className="block mt-1 text-amber-200/80">SES_SMTP_USER · SES_SMTP_PASS · SES_FROM_EMAIL</code>
              </div>
            )}
            {smtp && smtp.configured && (
              <div className="mb-4 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-3 text-[11px] font-mono text-emerald-300">
                ✅ <b>Email aktif</b> — laporan dikirim dari{' '}
                <span className="text-white font-bold">{smtp.fromName ? `"${smtp.fromName}" ` : ''}&lt;{smtp.fromEmail}&gt;</span>{' '}
                via <span className="text-white/80">{smtp.host}:{smtp.port}</span> (AWS SES SMTP).
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* ── Jadwal ── */}
              <div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide font-mono mb-2">Jadwal Pengiriman</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-white/50 font-mono mb-1">Kirim tiap tanggal</label>
                    <input type="number" min="1" max="28" defaultValue={schedule?.dayOfMonth}
                      onBlur={(e) => saveSchedule({ dayOfMonth: e.target.value })}
                      className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-xs font-mono text-white" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-white/50 font-mono mb-1">Jam (GMT+8)</label>
                    <input type="number" min="0" max="23" defaultValue={schedule?.hourMyt}
                      onBlur={(e) => saveSchedule({ hourMyt: e.target.value })}
                      className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-xs font-mono text-white" />
                  </div>
                </div>
                {schedule && (
                  <p className="text-[10px] text-white/50 font-mono mt-1.5">
                    ⏰ {String(schedule.hourMyt).padStart(2, '0')}:00 <b className="text-white/70">MYT (GMT+8 — Asia/Singapore, zona server)</b> ={' '}
                    {String((schedule.hourMyt + 7) % 24).padStart(2, '0')}:00 WIB (GMT+7) = {String((schedule.hourMyt + 16) % 24).padStart(2, '0')}:00 UTC
                  </p>
                )}
              </div>

              {/* ── Penerima email ── */}
              <div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide font-mono mb-2">
                  Penerima Email ({schedule?.recipients?.length || 0})
                </div>
                {/* Daftar email — tambah/edit/hapus */}
                <div className="space-y-1.5 mb-2">
                  {(schedule?.recipients || []).length === 0 && (
                    <div className="text-[11px] text-white/50 font-mono py-1">
                      Belum ada penerima — tambahkan email di bawah.
                    </div>
                  )}
                  {(schedule?.recipients || []).map((email, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-[#05080F] border border-[#1a2332] rounded px-3 py-1.5">
                      {editIdx === idx ? (
                        <>
                          <input
                            value={editVal}
                            onChange={(e) => setEditVal(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(idx); if (e.key === 'Escape') setEditIdx(-1); }}
                            className="flex-1 bg-black/30 border border-white/10 rounded px-2 py-1 text-xs font-mono text-white"
                            autoFocus
                          />
                          <button onClick={() => commitEdit(idx)} className="text-emerald-400 hover:text-emerald-300 text-xs font-mono" title="Simpan">✓</button>
                          <button onClick={() => setEditIdx(-1)} className="text-white/50 hover:text-white/70 text-xs font-mono" title="Batal">✕</button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 text-xs font-mono text-white/90 truncate">{email}</span>
                          <button
                            onClick={() => testEmail(email)}
                            disabled={testingEmail === email}
                            className="text-sky-400 hover:text-sky-300 text-[10px] font-mono disabled:opacity-40"
                            title="Kirim test email ke alamat ini"
                          >
                            {testingEmail === email ? '⏳' : '✉ Test'}
                          </button>
                          <button onClick={() => startEdit(idx)} className="text-white/50 hover:text-white text-xs font-mono" title="Edit email">✎</button>
                          <button onClick={() => removeEmail(idx)} className="text-red-400 hover:text-red-300 text-xs font-mono" title="Hapus email">🗑</button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
                {/* Tambah email baru */}
                <div className="flex gap-2">
                  <input
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addEmail(); }}
                    placeholder="investor@contoh.com"
                    className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-xs font-mono text-white placeholder-slate-600 focus:border-amber-600/50"
                  />
                  <button onClick={addEmail} className="px-3 py-1.5 rounded text-xs font-bold font-mono border border-amber-500/60 text-amber-300 hover:bg-amber-600/20">
                    ➕ Tambah
                  </button>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-white/50 font-mono flex flex-wrap items-center gap-3 border-t border-[#1a2332] pt-3">
              <span>Terakhir terkirim: <b className="text-white/70">{schedule?.lastSentMonth || 'belum pernah'}</b></span>
              {sMsg && <span className={sMsg.startsWith('✅') || sMsg.startsWith('⏳') ? 'text-emerald-400' : 'text-red-400'}>{sMsg}</span>}
              <span className="text-white/50 ml-auto">PDF bulan lalu: monthly_report_YYYY-MM.pdf di server · Notifikasi Telegram otomatis</span>
            </div>
          </div>
        </div>

        {/* ── FILTER (1 baris, proporsional) ──
            FIX (3 Agu 2026, atas permintaan Boss): semua dropdown dalam
            SATU baris rapi (Dari, Sampai, Jenis Akun, Zona, Broker,
            Metrik) — tidak terpisah 2 baris. Kolom responsif:
            2 (mobile) → 3 (sm) → 6 (lg, satu baris penuh). */}
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-4">
          <div className="flex gap-2 mb-4 flex-wrap">
            <button onClick={() => setPreset('week')} className="px-3 py-1.5 text-xs font-mono rounded bg-[#1a2332] text-white/80 hover:bg-[#232f42] transition-colors">7 Days</button>
            <button onClick={() => setPreset('month')} className="px-3 py-1.5 text-xs font-mono rounded bg-[#1a2332] text-white/80 hover:bg-[#232f42] transition-colors">30 Days</button>
            <button onClick={() => setPreset('quarter')} className="px-3 py-1.5 text-xs font-mono rounded bg-[#1a2332] text-white/80 hover:bg-[#232f42] transition-colors">90 Days</button>
            <button onClick={() => setPreset('year')} className="px-3 py-1.5 text-xs font-mono rounded bg-[#1a2332] text-white/80 hover:bg-[#232f42] transition-colors">365 Days</button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">From</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50" />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">To</label>
              <input type="date" value={until} onChange={(e) => setUntil(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50" />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">Account Type</label>
              <select value={group} onChange={(e) => handleGroupChange(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50">
                <option value="ALL">All Types</option>
                <option value="standard">STANDARD</option>
                <option value="cent">CENT</option>
                <option value="propfirm">PROPFIRM</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">Zone</label>
              <select value={zone} onChange={(e) => handleZoneChange(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50">
                <option value="ALL">🌐 All Zones</option>
                {zones.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">Broker</label>
              <select value={broker} onChange={(e) => setBroker(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50">
                <option value="ALL">All Brokers</option>
                {brokerOptions.map((b) => <option key={b.slot} value={b.slot}>{b.label}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-white/50 mb-1 font-mono uppercase">Chart Metric</label>
              <select value={metric} onChange={(e) => setMetric(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-2 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-amber-600/50">
                {METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </div>
          </div>

          {/* ASET_HIDDEN: dropdown Aset/Instrumen sengaja disembunyikan di
              sini -- disiapkan untuk multi-instrumen mendatang (EURUSD/
              XAGUSD/USDJPY). Jangan dihapus, tinggal di-unhide nanti kalau
              Boss sudah mulai jalankan EA di aset lain. */}
        </div>

        {showBreakdownWarning && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 mb-4 text-amber-400 text-xs font-mono">
            ⚠ Zone/Broker breakdown is only available since <span className="font-bold">{breakdownAvailableSince}</span>.
            For dates before that, historical data is only available in consolidated form (table rows will be empty).
          </div>
        )}

        {/* ── GRAFIK ── */}
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-4" style={{ height: 340 }}>
          {loading ? (
            <div className="h-full flex items-center justify-center text-white/50 text-xs font-mono">Loading data...</div>
          ) : hybridSeries.length === 0 ? (
            <div className="h-full flex items-center justify-center text-white/50 text-xs font-mono text-center px-4">
              No data for this filter combination yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={hybridSeries} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="laporanGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={activeMetric.color} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={activeMetric.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1a2332" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} />
                <YAxis stroke="#64748b" fontSize={10} />
                <Tooltip
                  contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }}
                  formatter={(value) => fmtValue(value, activeMetric.format)}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey={metric}
                  name={activeMetric.label}
                  stroke={activeMetric.color}
                  fill="url(#laporanGradient)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ── TOMBOL PDF ── */}
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            onClick={handleDownloadPdf}
            disabled={pdfLoading}
            className="px-5 py-2.5 text-sm font-mono font-semibold rounded bg-emerald-600/90 text-white disabled:opacity-40 hover:bg-emerald-500 transition-colors"
          >
            {pdfLoading ? 'Preparing PDF...' : '📄 Download PDF Report (respects filters above)'}
          </button>
          {/* OPTIMASI 1C (5 Agu 2026): export CSV — data sama dengan tabel */}
          <button
            onClick={handleDownloadCsv}
            disabled={series.length === 0}
            className="px-5 py-2.5 text-sm font-mono font-semibold rounded border border-sky-500/60 text-sky-300 disabled:opacity-40 hover:bg-sky-600/20 transition-colors"
          >
            📥 Download CSV
          </button>
        </div>

        {/* ── TABEL DETAIL ── */}
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-x-auto">
          <table className="w-full text-xs font-mono min-w-[640px]">
            <thead>
              <tr className="text-white/60 uppercase border-b border-[#1a2332]">
                <th className="text-left px-4 py-2.5 font-medium">Date</th>
                <th className="text-right px-3 py-2.5 font-medium">Balance</th>
                <th className="text-right px-3 py-2.5 font-medium">Daily P/L</th>
                <th className="text-right px-3 py-2.5 font-medium">Daily Lots</th>
                <th className="text-right px-3 py-2.5 font-medium">Win Rate</th>
              </tr>
            </thead>
            <tbody>
              {hybridSeries.length === 0 && (
                <tr><td colSpan={5} className="text-center text-white/50 py-6">No data yet.</td></tr>
              )}
              {hybridSeries.map((row) => (
                <tr key={row.date} className="border-b border-[#0d1420] last:border-0">
                  <td className="px-4 py-2 text-white">
                    {row.date} {row._liveOverride && <span className="text-emerald-400 text-[10px]">● LIVE</span>}
                  </td>
                  {/* FIX (11 Agu 2026, audit Reports — K2): snapshot kosong
                      ditampilkan "NO DATA" (abu-abu), bukan $0 yang menyesatkan */}
                  {row.isEmpty ? (
                    <>
                      <td className="px-3 py-2 text-right text-white/50 italic" colSpan={4}>
                        NO DATA — EA tidak mengirim / akun offline
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-3 py-2 text-right text-white">{fmtValue(row.totalBalance, 'currency')}</td>
                      <td className={`px-3 py-2 text-right ${row.totalTodayPL >= 0 ? 'text-emerald-400' : 'text-red-500'}`}>
                        {fmtValue(row.totalTodayPL, 'currency')}
                      </td>
                      <td className="px-3 py-2 text-right text-sky-400">{fmtValue(row.totalTodayLot, 'number')}</td>
                      <td className="px-3 py-2 text-right text-white/70">{fmtValue(row.avgWinRate, 'percent')}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!embedded && <GlobalFooter />}
    </div>
  );
}
