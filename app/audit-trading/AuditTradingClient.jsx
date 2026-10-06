"use client";

import { useCallback, useEffect, useState } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

// ============================================================
// AUDIT TRADING CLIENT — riwayat per-transaksi EA (11 Agu 2026)
// ============================================================
// FUNGSI: menampilkan setiap transaksi EA (open/close), alasan close,
// slippage per order. BEDA dengan Audit Trail di Risk Center:
//   • Risk Center Audit Trail = log aksi ADMIN (siapa tekan kill switch)
//   • Audit Trading          = riwayat TRANSAKSI EA (order demi order)
// P/L di halaman ini = SUM profit SETIAP TRANSAKSI pada periode filter.
// Beda sumber dengan Reports (snapshot balance harian) — lihat disclaimer.
// ============================================================

const REASON_LABELS = {
  SL: { text: "Stop Loss", cls: "bg-red-500/15 text-red-400" },
  TP: { text: "Take Profit", cls: "bg-emerald-500/15 text-emerald-400" },
  EA: { text: "EA Close", cls: "bg-sky-500/15 text-sky-400" },
  HC: { text: "Hard Cut", cls: "bg-orange-500/15 text-orange-400" },
  EXPIRED: { text: "Expired", cls: "bg-slate-500/15 text-slate-400" },
  UNKNOWN: { text: "UNKNOWN", cls: "bg-yellow-500/15 text-yellow-400" },
};

function fmtTime(ms) {
  if (!ms) return "—";
  return new Date(ms).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function fmtMoney(v) {
  const n = Number(v) || 0;
  return `${n >= 0 ? "+" : ""}$${n.toFixed(2)}`;
}

export default function AuditTradingClient({ role }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    from: "",
    until: "",
    accountId: "",
    broker: "",
    symbol: "",
    eventType: "",
  });
  const [accounts, setAccounts] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [symbols, setSymbols] = useState([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [showFaq, setShowFaq] = useState(false);
  const [showKb, setShowKb] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (filters.from) params.set("from", filters.from);
      if (filters.until) params.set("until", filters.until);
      if (filters.accountId) params.set("accountId", filters.accountId);
      if (filters.broker) params.set("broker", filters.broker);
      if (filters.symbol) params.set("symbol", filters.symbol);
      if (filters.eventType) params.set("eventType", filters.eventType);
      params.set("limit", "1000");
      const res = await fetch(`/api/ea-audit?${params.toString()}`);
      if (!res.ok) throw new Error((await res.json()).error || "Gagal memuat data");
      const json = await res.json();
      setData(json);

      // Kumpulkan opsi filter unik
      const accs = [...new Set(json.entries.map((e) => e.account_id).filter(Boolean))].sort();
      const brks = [...new Set(json.entries.map((e) => e.broker).filter(Boolean))].sort();
      const syms = [...new Set(json.entries.map((e) => e.symbol).filter(Boolean))].sort();
      setAccounts(accs);
      setBrokers(brks);
      setSymbols(syms);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  function updateFilter(k, v) {
    setFilters((f) => ({ ...f, [k]: v }));
  }

  function exportCsv() {
    const params = new URLSearchParams();
    if (filters.from) params.set("from", filters.from);
    if (filters.until) params.set("until", filters.until);
    if (filters.accountId) params.set("accountId", filters.accountId);
    if (filters.broker) params.set("broker", filters.broker);
    if (filters.symbol) params.set("symbol", filters.symbol);
    if (filters.eventType) params.set("eventType", filters.eventType);
    params.set("format", "csv");
    window.open(`/api/ea-audit?${params.toString()}`, "_blank");
  }

  // ── Anomali otomatis ──
  function buildAnomalies() {
    const list = [];
    if (!data) return list;
    const { stats } = data;
    if (!stats) return list;

    // A1: deal tanpa alasan close
    const unknown = stats.reasons?.UNKNOWN || 0;
    if (unknown > 0) {
      list.push({
        level: "warn",
        title: `${unknown} deal tanpa alasan close (UNKNOWN)`,
        why: "EA versi lama belum mengirim close_reason, atau broker tidak memberikan info.",
        action: "Update EA ke v6.23+. Data baru otomatis lengkap.",
      });
    }

    // A2: slippage tinggi
    if (stats.highSlippageCount > 0) {
      list.push({
        level: "warn",
        title: `${stats.highSlippageCount} deal slippage > 5 pts (maks ${stats.maxSlippage} pts)`,
        why: "Broker nakal / spread melebar / eksekusi saat news.",
        action: "Cek Broker Quality di Risk Center. Kalau sering, pertimbangkan ganti broker/VPS.",
      });
    }

    // A3: tidak ada deal close sama sekali
    if (stats.totalDeals === 0 && (data.summary?.totalEvents || 0) > 0) {
      list.push({
        level: "info",
        title: "Ada event tapi 0 deal close",
        why: "Filter mungkin hanya menangkap open, atau EA baru start.",
        action: "Coba hapus filter eventType, atau periksa status EA di Connections.",
      });
    }

    // A4: tidak ada data sama sekali
    if ((data.summary?.totalEvents || 0) === 0) {
      list.push({
        level: "error",
        title: "Belum ada data audit trading",
        why: "EA belum v6.23+, InpEnableAuditLog belum aktif, key belum diisi, atau belum ada transaksi.",
        action: "1) Update EA v6.23 · 2) Set InpEnableAuditLog=true · 3) Isi InpCmdCenterAPIKey · 4) Restart EA.",
      });
    }

    return list;
  }

  const anomalies = buildAnomalies();
  const stats = data?.stats;
  const entries = data?.entries || [];

  return (
    <>
      <GlobalHeader role={role} />
      <div className="mx-auto max-w-7xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-5 rounded-2xl border border-white/5 bg-white/[0.03] p-5">
        <h1 className="text-xl font-extrabold text-white">📜 Audit Trading</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          <strong className="text-slate-200">FUNGSI:</strong> Menampilkan setiap transaksi
          (order open/close) dari semua EA — lengkap dengan alasan close (SL/TP/EA/HC),
          slippage per order, dan profit per transaksi. Untuk forensik: order mana yang
          bikin untung/rugi, broker nakal atau tidak, EA jalan sesuai desain atau tidak.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          <strong className="text-slate-400">BEDA DENGAN RISK CENTER:</strong> Risk Center =
          data ringkasan & monitoring + log aksi admin (siapa tekan kill switch, kapan).
          Audit Trading = riwayat per-transaksi EA. Risk Center jawab &quot;kondisi aman
          apa tidak&quot;, Audit Trading jawab &quot;transaksi ini kenapa, untung atau rugi&quot;.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          <strong className="text-slate-400">PERIODE:</strong>{" "}
          {filters.from || "awal"} s/d {filters.until || "sekarang"} — P/L di halaman ini
          dihitung dari <strong>SUM profit setiap transaksi</strong> pada periode tersebut.
          Berbeda dengan P/L di Reports (selisih balance snapshot harian) — lihat disclaimer.
        </p>
      </div>

      {/* Filter */}
      <div className="mb-4 grid gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-4 md:grid-cols-6">
        <label className="block text-xs text-slate-500">
          Dari
          <input
            type="date"
            value={filters.from}
            onChange={(e) => updateFilter("from", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          />
        </label>
        <label className="block text-xs text-slate-500">
          Sampai
          <input
            type="date"
            value={filters.until}
            onChange={(e) => updateFilter("until", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          />
        </label>
        <label className="block text-xs text-slate-500">
          Akun
          <select
            value={filters.accountId}
            onChange={(e) => updateFilter("accountId", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          >
            <option value="">Semua</option>
            {accounts.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">
          Broker
          <select
            value={filters.broker}
            onChange={(e) => updateFilter("broker", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          >
            <option value="">Semua</option>
            {brokers.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">
          Symbol
          <select
            value={filters.symbol}
            onChange={(e) => updateFilter("symbol", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          >
            <option value="">Semua</option>
            {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">
          Tipe
          <select
            value={filters.eventType}
            onChange={(e) => updateFilter("eventType", e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#05080F] px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-400/50"
          >
            <option value="">Semua</option>
            <option value="DEAL_OPEN">DEAL_OPEN</option>
            <option value="DEAL_CLOSE">DEAL_CLOSE</option>
          </select>
        </label>
      </div>

      {/* Tombol aksi */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setRefreshTick((t) => t + 1)}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-amber-400/40 hover:text-amber-300"
          >
            🔄 Refresh
          </button>
          <button
            onClick={exportCsv}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-400/40 hover:text-emerald-300"
          >
            📥 Export CSV
          </button>
        </div>
        {stats && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-white/[0.05] px-3 py-2 text-slate-400">
              Deal: <strong className="text-white">{stats.totalDeals}</strong>
            </span>
            <span className="rounded-lg bg-white/[0.05] px-3 py-2 text-slate-400">
              Profit: <strong className={stats.profit >= 0 ? "text-emerald-400" : "text-red-400"}>{fmtMoney(stats.profit)}</strong>
            </span>
            <span className="rounded-lg bg-white/[0.05] px-3 py-2 text-slate-400">
              Win: <strong className="text-white">{stats.wins}/{stats.totalDeals}</strong> ({stats.winRate}%)
            </span>
            <span className="rounded-lg bg-white/[0.05] px-3 py-2 text-slate-400">
              Max Slip: <strong className="text-amber-400">{stats.maxSlippage} pts</strong>
            </span>
          </div>
        )}
      </div>

      {/* Panel Anomali */}
      {anomalies.length > 0 && (
        <div className="mb-4 space-y-2 rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
          <h2 className="text-sm font-bold text-amber-300">⚠️ Anomali & Perbedaan Terdeteksi</h2>
          {anomalies.map((a, i) => (
            <div key={i} className="rounded-xl border border-white/5 bg-[#05080F]/60 p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <span>{a.level === "error" ? "🔴" : a.level === "warn" ? "🟠" : "ℹ️"}</span>
                {a.title}
              </div>
              <div className="mt-1 pl-6 text-xs text-slate-500">
                <span className="text-slate-400">Kenapa:</span> {a.why}
              </div>
              <div className="mt-1 pl-6 text-xs text-emerald-400">
                <span className="text-slate-400">Yang harus dilakukan:</span> {a.action}
              </div>
            </div>
          ))}
        </div>
      )}
      {anomalies.length === 0 && data && !loading && (
        <div className="mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4 text-sm font-semibold text-emerald-300">
          ✅ Tidak ada anomali terdeteksi pada periode ini.
        </div>
      )}

      {/* Tabel */}
      {loading ? (
        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-10 text-center text-sm text-slate-500">
          ⏳ Memuat data audit trading...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.05] p-10 text-center text-sm text-red-400">
          {error}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-10 text-center text-sm text-slate-500">
          Belum ada data untuk filter ini. Pastikan EA sudah v6.23+ dan InpEnableAuditLog aktif.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.02]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/5 bg-white/[0.03] text-slate-500">
                <th className="px-3 py-3 font-semibold">Waktu (UTC)</th>
                <th className="px-3 py-3 font-semibold">Akun</th>
                <th className="px-3 py-3 font-semibold">Broker</th>
                <th className="px-3 py-3 font-semibold">Symbol</th>
                <th className="px-3 py-3 font-semibold">Tipe</th>
                <th className="px-3 py-3 font-semibold">Ticket</th>
                <th className="px-3 py-3 font-semibold">Lot</th>
                <th className="px-3 py-3 font-semibold">Harga</th>
                <th className="px-3 py-3 font-semibold">Profit</th>
                <th className="px-3 py-3 font-semibold">Alasan</th>
                <th className="px-3 py-3 font-semibold">Slippage</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => {
                const reason = REASON_LABELS[e.close_reason] || REASON_LABELS.UNKNOWN;
                const isClose = e.event_type === "DEAL_CLOSE";
                return (
                  <tr key={i} className="border-b border-white/5 transition hover:bg-white/[0.02]">
                    <td className="px-3 py-2 font-mono text-slate-500">{fmtTime(e.received_at)}</td>
                    <td className="px-3 py-2 text-slate-300">{e.account_id || "—"}</td>
                    <td className="px-3 py-2 text-slate-400">{e.broker || "—"}</td>
                    <td className="px-3 py-2 font-semibold text-slate-200">{e.symbol || "—"}</td>
                    <td className="px-3 py-2">
                      <span className={isClose ? "rounded bg-red-500/10 px-2 py-0.5 text-red-400" : "rounded bg-sky-500/10 px-2 py-0.5 text-sky-400"}>
                        {e.event_type === "DEAL_CLOSE" ? "CLOSE" : "OPEN"}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-500">{e.ticket || "—"}</td>
                    <td className="px-3 py-2 text-slate-300">{Number(e.lots) || 0}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{e.price || "—"}</td>
                    <td className={`px-3 py-2 font-mono font-bold ${isClose ? (Number(e.profit) >= 0 ? "text-emerald-400" : "text-red-400") : "text-slate-600"}`}>
                      {isClose ? fmtMoney(e.profit) : "—"}
                    </td>
                    <td className="px-3 py-2">
                      {isClose ? (
                        <span className={`rounded px-2 py-0.5 ${reason.cls}`}>{reason.text}</span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {e.slippage_pts !== undefined ? `${e.slippage_pts} pts` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Disclaimer */}
      <div className="mt-4 rounded-2xl border border-white/5 bg-white/[0.02] p-4 text-xs leading-relaxed text-slate-500">
        <strong className="text-slate-400">DISCLAIMER:</strong> Data per-transaksi berasal dari
        laporan EA ke Command Center. P/L di halaman ini = SUM profit setiap transaksi pada
        periode filter — berbeda sumber dengan P/L di Reports (selisih balance snapshot harian).
        Untuk kepastian final transaksi, selalu verifikasi dengan Broker Statement resmi dari
        broker. Selisih kecil antara data EA dan broker bisa terjadi karena waktu pencatatan,
        swap/komisi, atau koneksi.
      </div>

      {/* FAQ */}
      <div className="mt-4 rounded-2xl border border-white/5 bg-white/[0.02]">
        <button
          onClick={() => setShowFaq(!showFaq)}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-slate-200 transition hover:text-amber-300"
        >
          <span>❓ FAQ — Pertanyaan Umum Audit Trading</span>
          <span>{showFaq ? "▲" : "▼"}</span>
        </button>
        {showFaq && (
          <div className="space-y-2 px-4 pb-4">
            {[
              ["Apa bedanya Audit Trading dengan Reports?", "Reports = ringkasan P/L per hari/bulan dari snapshot balance. Audit Trading = setiap transaksi (order) dengan detail. Sama-sama sah, beda tingkat detail."],
              ["Apa bedanya dengan Risk Center?", "Risk Center = monitoring risiko + log aksi admin (Audit Trail). Audit Trading = riwayat transaksi EA. Risk jawab 'aman tidak?', Audit Trading jawab 'transaksi ini kenapa?'."],
              ["Kenapa P/L di sini beda dengan Reports?", "Sumber beda: di sini = SUM profit per transaksi pada periode filter; di Reports = selisih balance snapshot harian. Lihat periode masing-masing sebelum membandingkan."],
              ["Apa itu 'Alasan Close'?", "Kenapa order ditutup: TP (target profit), SL (stop loss), EA (EA menutup manual/cut-loss), HC (hardcut), UNKNOWN (EA versi lama)."],
              ["Apa itu 'Slippage'?", "Selisih harga yang diminta vs harga eksekusi. Kecil = broker bagus; besar & sering = broker nakal / spread melebar / jam news."],
              ["Data dari mana?", "Dari EA yang mengirim laporan per transaksi ke CC (v6.23+). Kalau EA versi lama / key kosong / InpEnableAuditLog=false, data tidak masuk."],
              ["Kenapa ada akun yang tidak muncul?", "EA belum v6.23, InpEnableAuditLog belum true, key belum diisi, atau EA sedang pause/mati (cek Connections)."],
              ["Bisa export?", "Ya — tombol Export CSV, data sesuai filter aktif."],
            ].map(([q, a]) => (
              <details key={q} className="rounded-xl border border-white/5 bg-[#05080F]/60 p-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-300">{q}</summary>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{a}</p>
              </details>
            ))}
          </div>
        )}
      </div>

      {/* Knowledge Base */}
      <div className="mt-4 rounded-2xl border border-white/5 bg-white/[0.02]">
        <button
          onClick={() => setShowKb(!showKb)}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-slate-200 transition hover:text-amber-300"
        >
          <span>🛠️ Knowledge Base — Cara Menyelesaikan Masalah</span>
          <span>{showKb ? "▲" : "▼"}</span>
        </button>
        {showKb && (
          <div className="space-y-2 px-4 pb-4">
            {[
              ["Tidak ada data sama sekali", "EA belum v6.23 / InpEnableAuditLog=false / key kosong", "1. Update EA v6.23 · 2. Set InpEnableAuditLog=true · 3. Isi InpCmdCenterAPIKey · 4. Restart EA"],
              ["Sebagian akun tidak muncul", "EA di akun itu versi lama / mati", "Cek Connections → status akun; update EA"],
              ["Alasan Close = UNKNOWN", "EA versi lama", "Update EA v6.23 — data baru otomatis lengkap"],
              ["Slippage sering tinggi", "Broker nakal / spread melebar / jam news", "Cek Broker Quality di Risk Center; hindari entry jam news; kalau konsisten, pertimbangkan ganti broker"],
              ["Sum profit ≠ P/L di Reports", "Sumber & periode beda", "Cek periode filter di kedua halaman; selisih kecil normal"],
              ["Ada gap waktu tanpa deal", "EA pause / VPS mati / koneksi putus", "Cek Connections + log EA; pastikan VPS stabil"],
              ["Data berhenti tiba-tiba", "Key di-revoke / CC down", "Cek Settings → API Key aktif; cek status CC"],
            ].map(([gejala, sebab, langkah]) => (
              <div key={gejala} className="rounded-xl border border-white/5 bg-[#05080F]/60 p-3 text-xs">
                <div className="font-bold text-red-400">⚠️ {gejala}</div>
                <div className="mt-1 text-slate-500"><strong className="text-slate-400">Penyebab:</strong> {sebab}</div>
                <div className="mt-1 text-emerald-400"><strong className="text-slate-400">Langkah:</strong> {langkah}</div>
              </div>
            ))}
            <div className="pt-1 text-center">
              <a href="/contact" className="text-xs font-semibold text-amber-300 underline decoration-amber-300/40 underline-offset-4 hover:text-amber-200">
                📩 Masih bermasalah? Laporkan ke Contact Us →
              </a>
            </div>
          </div>
        )}
      </div>
      </div>
      <GlobalFooter />
    </>
  );
}
