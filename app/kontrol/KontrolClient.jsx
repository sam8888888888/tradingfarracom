"use client";

/**
 * app/kontrol/KontrolClient.jsx
 * Broker Control Panel — kontrol individual per broker
 * Pola persis sama dengan LaporanClient.jsx dan PengaturanClient.jsx
 */

import { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";

// ── Types ──────────────────────────────────────────────────────────
const STATUS_COLOR = {
  active:  "#00D28C",
  standby: "#F59E0B",
  locked:  "#EF4444",
  offline: "#6B7280",
  paused:  "#8B5CF6",
};

const STATUS_LABEL = {
  active:  "Active",
  standby: "Standby",
  locked:  "Locked",
  offline: "Offline",
  paused:  "Paused",
};

const MODE_COLOR = {
  GANAS:    "#EF4444",
  MODERAT:  "#F59E0B",
  PROPFIRM: "#3B82F6",
};

// ── Main Component ─────────────────────────────────────────────────
export default function KontrolClient({ role }) {
  // FIX (5 Agu 2026, RBAC — adopsi nasehat "Analyst/Investor read-only"):
  // role admin = eksekusi penuh; role lain (sekretaris/guest) = READ-ONLY
  // — semua tombol aksi disembunyikan (API sudah tolak sejak awal, UI
  // sekarang konsisten).
  const isAdmin = role === "admin";
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterRegion, setFilterRegion] = useState("all");
  const [selectedBroker, setSelectedBroker] = useState(null);
  const [editOverride, setEditOverride] = useState(null);
  const [sending, setSending]           = useState(null);
  const [toast, setToast]               = useState(null);
  const [lastRefresh, setLastRefresh]   = useState(new Date());
  const [killConfirm, setKillConfirm]   = useState(false);   // Fitur 2: Kill Switch 2-langkah
  const [killSending, setKillSending]   = useState(false);

  // ── Fetch ──────────────────────────────────────────────────────
  const fetchBrokers = useCallback(async () => {
    try {
      const res  = await fetch("/api/brokers/status");
      const data = await res.json();
      if (data.brokers) {
        setBrokers(data.brokers);
        setLastRefresh(new Date());
      }
    } catch (e) {
      console.error("Fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBrokers();
    const iv = setInterval(fetchBrokers, 5000);
    return () => clearInterval(iv);
  }, [fetchBrokers]);

  // ── Command ────────────────────────────────────────────────────
  const sendCommand = async (brokerId, action, value, label) => {
    setSending(brokerId + action);
    try {
      const res  = await fetch("/api/brokers/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brokerId, action, value }),
      });
      const data = await res.json();
      showToast(data.ok ? `✅ ${label}` : `❌ ${data.message}`, data.ok);
      if (data.ok) fetchBrokers();
    } catch {
      showToast("❌ Server connection failed", false);
    } finally {
      setSending(null);
    }
  };

  const showToast = (msg, ok) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  // ── KILL SWITCH — Fitur 2 (4 Agu 2026) ──────────────────────────
  // Broadcast ke SEMUA broker sekaligus (brokerId = "ALL" → server
  // loop semua broker). EA handler "killall" = close all + pause + lock.
  const executeKillSwitch = async () => {
    setKillSending(true);
    try {
      const res  = await fetch("/api/brokers/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brokerId: "ALL", action: "killall", value: null }),
      });
      const data = await res.json();
      showToast(data.ok ? `🚨 KILL SWITCH → ${data.targets || 0} broker` : `❌ ${data.message}`, data.ok);
      if (data.ok) {
        setKillConfirm(false);
        fetchBrokers();
      }
    } catch {
      showToast("❌ Server connection failed", false);
    } finally {
      setKillSending(false);
    }
  };

  // ── Filter ─────────────────────────────────────────────────────
  const regions  = ["all", ...Array.from(new Set(brokers.map(b => b.region)))];
  const filtered = brokers.filter(b => {
    const ms = b.label.toLowerCase().includes(search.toLowerCase()) ||
               b.region.toLowerCase().includes(search.toLowerCase());
    const ss = filterStatus === "all" || b.status === filterStatus;
    const rs = filterRegion === "all" || b.region === filterRegion;
    return ms && ss && rs;
  });

  // ── Stats ──────────────────────────────────────────────────────
  const stats = {
    total:        brokers.length,
    active:       brokers.filter(b => b.status === "active").length,
    paused:       brokers.filter(b => b.status === "paused").length,
    locked:       brokers.filter(b => b.status === "locked").length,
    offline:      brokers.filter(b => b.status === "offline").length,
    totalBalance: brokers.reduce((s, b) => s + (b.balance || 0), 0),
    totalPnL:     brokers.reduce((s, b) => s + (b.todayPnL || 0), 0),
  };

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div className="isi-sidebar min-h-screen flex flex-col bg-[#05080F] text-slate-200">
      <Sidebar role={role} />
      {!isAdmin && (
        <div className="px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-[11px] font-mono">
          🔒 MODE READ-ONLY — role {role} hanya bisa melihat. Eksekusi (Kill Switch, Pause/Resume, Close All, Mode, TP/HC) khusus admin.
        </div>
      )}

      <main className="flex-1 px-4 md:px-6 py-6 max-w-[1400px] mx-auto w-full">

        {/* ── PAGE TITLE ──────────────────────────────────────── */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-mono font-bold text-yellow-400 tracking-widest uppercase">
              🎛 Broker Control Panel
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Individual control per broker — no need to log into each terminal one by one
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse inline-block" />
            Updates every 5s · {lastRefresh.toLocaleTimeString("id-ID")}
            <button
              onClick={fetchBrokers}
              className="border border-slate-800 text-slate-500 hover:text-slate-300 px-2 py-1 rounded text-xs font-mono transition"
            >
              ↻ Refresh
            </button>
            {/* KILL SWITCH — Fitur 2 (4 Agu 2026) — konfirmasi 2 langkah (admin only) */}
            {isAdmin && (killConfirm ? (
              <span className="flex items-center gap-2">
                <span className="text-red-400 font-mono font-bold animate-pulse">ARE YOU SURE YOU WANT TO KILL ALL {filtered.length} BROKERS?</span>
                <button
                  onClick={executeKillSwitch}
                  className="border border-red-500 bg-red-600/20 text-red-300 hover:bg-red-600/40 px-3 py-1 rounded text-xs font-mono font-bold transition"
                >
                  ⛔ YA, KILL
                </button>
                <button
                  onClick={() => setKillConfirm(false)}
                  className="border border-slate-700 text-slate-400 hover:text-slate-200 px-2 py-1 rounded text-xs font-mono transition"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                onClick={() => setKillConfirm(true)}
                className="border border-red-500/60 text-red-400 hover:bg-red-600/20 hover:text-red-300 px-3 py-1 rounded text-xs font-mono font-bold transition"
              >
                🚨 KILL SWITCH
              </button>
            ))}
          </div>
        </div>

        {/* ── SUMMARY STATS ───────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-5">
          {[
            { label: "Total Accounts",    value: stats.total,        color: "text-yellow-400" },
            { label: "Aktif",         value: stats.active,       color: "text-green-400"  },
            { label: "Paused",        value: stats.paused,       color: "text-purple-400" },
            { label: "Locked / HC",   value: stats.locked,       color: "text-red-400"    },
            { label: "Offline",       value: stats.offline,      color: "text-slate-500"  },
            { label: "Total Balance", value: `$${stats.totalBalance.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, color: "text-yellow-400" },
            { label: "Today P/L",  value: `${stats.totalPnL >= 0 ? "+" : ""}$${stats.totalPnL.toFixed(0)}`, color: stats.totalPnL >= 0 ? "text-green-400" : "text-red-400" },
          ].map(s => (
            <div key={s.label} className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
              <div className={`text-lg font-mono font-bold ${s.color}`}>{s.value}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wide mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        {/* ── FILTER BAR ──────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 mb-4 items-center">
          <input
            className="bg-[#080E1C] border border-[#1E3A5F] text-slate-300 placeholder-slate-600 rounded-md px-3 py-2 text-xs font-mono flex-1 min-w-[180px] outline-none focus:border-yellow-400/40"
            placeholder="🔍 Search broker / region..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            className="bg-[#080E1C] border border-[#1E3A5F] text-slate-400 rounded-md px-3 py-2 text-xs font-mono outline-none"
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Aktif</option>
            <option value="paused">Paused</option>
            <option value="locked">Locked</option>
            <option value="offline">Offline</option>
            <option value="standby">Standby</option>
          </select>
          <select
            className="bg-[#080E1C] border border-[#1E3A5F] text-slate-400 rounded-md px-3 py-2 text-xs font-mono outline-none"
            value={filterRegion}
            onChange={e => setFilterRegion(e.target.value)}
          >
            {regions.map(r => {
              const reg = brokers.find((b) => b.region === r);
              return <option key={r} value={r}>{r === "all" ? "All Regions" : (reg && reg.regionLabel) || r}</option>;
            })}
          </select>
          <span className="text-xs text-slate-400 font-mono">{filtered.length} brokers</span>
        </div>

        {/* ── TABLE ───────────────────────────────────────────── */}
        {loading ? (
          <div className="text-center text-slate-400 font-mono py-16 text-sm">
            Loading brokers...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#0F1E36]">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="bg-[#080E1C]">
                  {["#","Broker","Region / VPS","Status","Mode","Balance","Today P/L","Positions","Actions"].map(h => (
                    <th key={h} className="px-3 py-2.5 text-left text-[10px] text-slate-400 uppercase tracking-widest border-b border-[#0F1E36] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((b, idx) => (
                  <BrokerRow
                    key={b.id}
                    broker={b}
                    idx={idx + 1}
                    sending={sending}
                    onCommand={sendCommand}
                    onDetail={() => setSelectedBroker(b)}
                    onEditOverride={() => setEditOverride({ id: b.id, tp: b.tpOverride, hc: b.hcOverride })}
                    isAdmin={isAdmin}
                  />
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center text-slate-700 py-10">
                      No brokers match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <GlobalFooter />

      {/* ── MODALS ────────────────────────────────────────────── */}
      {selectedBroker && (
        <DetailModal broker={selectedBroker} onClose={() => setSelectedBroker(null)} />
      )}
      {editOverride && (
        <OverrideModal
          brokerId={editOverride.id}
          initialTP={editOverride.tp}
          initialHC={editOverride.hc}
          onSave={(tp, hc) => {
            sendCommand(editOverride.id, "settp", tp, `TP → $${tp}`);
            sendCommand(editOverride.id, "sethc", hc, `HC → $${hc}`);
            setEditOverride(null);
          }}
          onClose={() => setEditOverride(null)}
        />
      )}

      {/* ── TOAST ─────────────────────────────────────────────── */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-lg border text-xs font-mono z-50 shadow-xl transition-all
          ${toast.ok
            ? "bg-green-950 border-green-500/40 text-green-300"
            : "bg-red-950 border-red-500/40 text-red-300"}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ── BrokerRow ──────────────────────────────────────────────────────
function BrokerRow({ broker: b, idx, sending, onCommand, onDetail, onEditOverride, isAdmin }) {
  const [modeOpen, setModeOpen] = useState(false);
  const isLoading = action => sending === b.id + action;
  const hasRescue = (b.positions || []).some(p =>
    ["L6","L7","L8","L6B","L7B","L8B"].includes(p.level)
  );

  return (
    <tr className={`border-b border-[#0D1B30] hover:bg-[#080E1C]/60 transition ${hasRescue ? "bg-red-950/10" : ""}`}>

      {/* # */}
      <td className="px-3 py-2.5 text-slate-700">{idx}</td>

      {/* Broker */}
      <td className="px-3 py-2.5">
        <div className="font-bold text-slate-200 tracking-wide">{b.label}</div>
        <div className="text-[10px] text-slate-400 mt-0.5">{b.serverLocation}</div>
        {hasRescue && <div className="text-[10px] text-red-400 mt-0.5">⚠ Rescue aktif</div>}
      </td>

      {/* Region / VPS */}
      <td className="px-3 py-2.5">
        <div className="text-slate-400">{b.regionLabel || b.region}</div>
        <div className="text-[10px] text-slate-400">{b.vps}</div>
      </td>

      {/* Status */}
      <td className="px-3 py-2.5">
        <span
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border"
          style={{ color: STATUS_COLOR[b.status], borderColor: STATUS_COLOR[b.status] + "44", background: STATUS_COLOR[b.status] + "18" }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_COLOR[b.status] }} />
          {STATUS_LABEL[b.status]}
        </span>
        {!b.engineOn && <div className="text-[10px] text-slate-400 mt-1">Engine OFF</div>}
      </td>

      {/* Mode — tampilan saja utk non-admin (RBAC 5 Agu 2026) */}
      <td className="px-3 py-2.5 relative">
        {isAdmin ? (
        <button
          onClick={() => setModeOpen(!modeOpen)}
          className="border rounded px-2 py-0.5 text-[10px] font-bold tracking-wide bg-transparent transition hover:opacity-80"
          style={{ color: MODE_COLOR[b.mode], borderColor: MODE_COLOR[b.mode] + "55" }}
        >
          {b.mode} ▾
        </button>
        ) : (
        <span
          className="border rounded px-2 py-0.5 text-[10px] font-bold tracking-wide"
          style={{ color: MODE_COLOR[b.mode], borderColor: MODE_COLOR[b.mode] + "55" }}
        >
          {b.mode}
        </span>
        )}
        {isAdmin && modeOpen && (
          <div className="absolute top-full left-0 mt-1 bg-[#0B1628] border border-[#1E3A5F] rounded-lg p-1.5 z-20 min-w-[130px] shadow-2xl">
            {["GANAS","MODERAT","PROPFIRM"].map(m => (
              <button
                key={m}
                onClick={() => { onCommand(b.id, "setmode", m, `Mode → ${m}`); setModeOpen(false); }}
                className="block w-full text-left px-3 py-1.5 text-[11px] rounded hover:bg-slate-800 transition"
                style={{ color: MODE_COLOR[m], fontWeight: b.mode === m ? 700 : 400 }}
              >
                {b.mode === m ? "● " : "○ "}{m}
              </button>
            ))}
          </div>
        )}
      </td>

      {/* Balance */}
      <td className="px-3 py-2.5">
        <div className="text-yellow-400 font-mono">
          ${(b.balance || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
        <div className={`text-[10px] mt-0.5 ${b.floatPnL >= 0 ? "text-green-400" : "text-red-400"}`}>
          Float: {b.floatPnL >= 0 ? "+" : ""}${(b.floatPnL || 0).toFixed(2)}
        </div>
      </td>

      {/* Today P/L */}
      <td className="px-3 py-2.5">
        <span className={`font-mono font-semibold ${b.todayPnL >= 0 ? "text-green-400" : "text-red-400"}`}>
          {b.todayPnL >= 0 ? "+" : ""}${(b.todayPnL || 0).toFixed(2)}
        </span>
        {(b.tpOverride > 0 || b.hcOverride > 0) && (
          <div className="text-[10px] text-purple-400 mt-0.5">
            {b.tpOverride > 0 ? `TP:$${b.tpOverride}` : ""}
            {b.tpOverride > 0 && b.hcOverride > 0 ? " · " : ""}
            {b.hcOverride > 0 ? `HC:$${b.hcOverride}` : ""}
          </div>
        )}
      </td>

      {/* Posisi */}
      <td className="px-3 py-2.5">
        {(b.positions || []).length === 0 ? (
          <span className="text-slate-700">—</span>
        ) : (
          <button
            onClick={onDetail}
            className="text-slate-400 border border-slate-700 hover:border-slate-500 hover:text-slate-200 px-2 py-0.5 rounded text-[10px] transition"
          >
            {b.positions.length} positions →
          </button>
        )}
        <div className="text-[10px] text-slate-400 mt-0.5">
          ML: {b.marginLevel > 0 ? `${b.marginLevel.toFixed(0)}%` : "—"}
        </div>
      </td>

      {/* Actions — admin only (RBAC 5 Agu 2026: sekretaris/guest read-only) */}
      <td className="px-3 py-2.5">
        {isAdmin ? (
        <div className="flex flex-wrap gap-1.5">
          {/* Pause / Resume */}
          {b.engineOn ? (
            <Btn color="purple" loading={isLoading("pause")}
              onClick={() => onCommand(b.id, "pause", null, `${b.label} → Pause`)}>
              Pause
            </Btn>
          ) : (
            <Btn color="green" loading={isLoading("resume")}
              onClick={() => onCommand(b.id, "resume", null, `${b.label} → Resume`)}>
              Resume
            </Btn>
          )}

          {/* Close All */}
          <Btn color="red" loading={isLoading("closeall")}
            onClick={() => {
              if (!window.confirm(`Tutup SEMUA posisi ${b.label}?\nTidak bisa dibatalkan.`)) return;
              onCommand(b.id, "closeall", null, `${b.label} → Close All`);
            }}>
            Close All
          </Btn>

          {/* TP/HC Override */}
          <Btn color="yellow" loading={false} onClick={onEditOverride}>
            TP/HC
          </Btn>
        </div>
        ) : (
          <span className="text-[10px] text-slate-400 border border-slate-800 rounded px-2 py-1 font-mono">
            🔒 Read-only
          </span>
        )}
      </td>
    </tr>
  );
}

// ── Btn ────────────────────────────────────────────────────────────
const BTN_STYLES = {
  green:  "border-green-500/40 text-green-400 hover:border-green-400",
  purple: "border-purple-500/40 text-purple-400 hover:border-purple-400",
  red:    "border-red-500/40 text-red-400 hover:border-red-400",
  yellow: "border-yellow-500/40 text-yellow-400 hover:border-yellow-400",
};

function Btn({ children, color, loading, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`border px-2.5 py-0.5 rounded text-[10px] font-semibold font-mono bg-transparent transition whitespace-nowrap
        ${BTN_STYLES[color]} ${loading ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}`}
    >
      {loading ? "..." : children}
    </button>
  );
}

// ── DetailModal ────────────────────────────────────────────────────
function DetailModal({ broker: b, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-[#080E1C] border border-[#1E3A5F] rounded-xl p-6 max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl"
           onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-[#0F1E36]">
          <span className="text-yellow-400 font-bold font-mono tracking-wide">{b.label}</span>
          <span className="text-slate-400 text-xs">{b.regionLabel || b.region} · {b.vps}</span>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-300 text-lg transition">✕</button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 bg-[#05080F] rounded-lg p-4 mb-4">
          {[
            { label: "Balance",      value: `$${(b.balance||0).toFixed(2)}`,                         color: "text-yellow-400" },
            { label: "Equity",       value: `$${((b.balance||0)+(b.floatPnL||0)).toFixed(2)}`,       color: b.floatPnL >= 0 ? "text-green-400" : "text-red-400" },
            { label: "Float P/L",    value: `${b.floatPnL>=0?"+":""}$${(b.floatPnL||0).toFixed(2)}`, color: b.floatPnL >= 0 ? "text-green-400" : "text-red-400" },
            { label: "Margin Level", value: b.marginLevel > 0 ? `${b.marginLevel.toFixed(0)}%` : "—",color: b.marginLevel < 200 ? "text-red-400" : "text-green-400" },
            { label: "Mode",         value: b.mode,                                                   color: `text-[${MODE_COLOR[b.mode]}]` },
            { label: "Engine",       value: b.engineOn ? "ON" : "OFF",                               color: b.engineOn ? "text-green-400" : "text-slate-500" },
          ].map(s => (
            <div key={s.label} className="text-center">
              <div className={`font-mono font-bold text-sm ${s.color}`}>{s.value}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Positions */}
        <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-2 font-semibold">
          Active Positions ({(b.positions||[]).length})
        </div>
        {(b.positions||[]).length === 0 ? (
          <div className="text-center text-slate-700 py-8 text-xs">No open positions</div>
        ) : (
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr>
                {["Level","Tipe","Lot","Open Price","Current","Profit"].map(h => (
                  <th key={h} className="px-2 py-1.5 text-left text-[10px] text-slate-400 uppercase tracking-wide border-b border-[#0F1E36]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.positions.map(p => (
                <tr key={p.ticket} className="border-b border-[#0D1B30]">
                  <td className="px-2 py-1.5">
                    <span className={`font-bold ${["L6","L7","L8","L6B","L7B","L8B"].includes(p.level) ? "text-red-400" : "text-yellow-400"}`}>
                      {p.level}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className={p.type === "BUY" ? "text-green-400" : "text-red-400"}>{p.type}</span>
                  </td>
                  <td className="px-2 py-1.5 text-slate-300">{(p.lots||0).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-slate-300">{(p.openPrice||0).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-slate-300">{(p.currentPrice||0).toFixed(2)}</td>
                  <td className={`px-2 py-1.5 font-semibold ${p.profit >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {p.profit>=0?"+":""}${(p.profit||0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="text-[10px] text-slate-700 mt-3">
          Last seen: {b.lastSeen ? new Date(b.lastSeen).toLocaleString("id-ID") : "—"}
          {b.pendingCommand && <span className="text-yellow-400 ml-3">⏳ Pending: {b.pendingCommand}</span>}
        </div>
      </div>
    </div>
  );
}

// ── OverrideModal ──────────────────────────────────────────────────
function OverrideModal({ brokerId, initialTP, initialHC, onSave, onClose }) {
  const [tp, setTP] = useState(initialTP || 0);
  const [hc, setHC] = useState(initialHC || 0);

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-[#080E1C] border border-[#1E3A5F] rounded-xl p-6 max-w-sm w-full shadow-2xl"
           onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#0F1E36]">
          <span className="text-yellow-400 font-bold font-mono tracking-wide">TP / HC Override</span>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-300 transition">✕</button>
        </div>

        <p className="text-xs text-slate-500 mb-4">Set the value to 0 to return to the EA automatic calculation.</p>

        {[
          { label: "Target Profit (TP) dalam USD", val: tp, set: setTP },
          { label: "Hard Cut (HC) dalam USD",      val: hc, set: setHC },
        ].map(f => (
          <div key={f.label} className="mb-4">
            <label className="text-xs text-slate-400 font-semibold block mb-1.5">{f.label}</label>
            <input
              type="number" min={0} step={1}
              value={f.val}
              onChange={e => f.set(Number(e.target.value))}
              className="w-full bg-[#05080F] border border-[#1E3A5F] text-yellow-400 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-yellow-400/40"
            />
            <span className="text-[10px] text-slate-700">0 = auto (EA hitung sendiri)</span>
          </div>
        ))}

        <div className="flex gap-2 mt-5">
          <button
            onClick={() => onSave(tp, hc)}
            className="flex-1 border border-green-500/40 text-green-400 hover:border-green-400 py-2 rounded-md text-xs font-mono font-semibold transition"
          >
            Save Override
          </button>
          <button
            onClick={onClose}
            className="border border-slate-700 text-slate-500 hover:text-slate-300 px-4 py-2 rounded-md text-xs font-mono transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
