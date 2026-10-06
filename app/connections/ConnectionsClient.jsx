"use client";

import { useEffect, useState } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

/**
 * CONNECTION MONITOR — FIX (3 Agu 2026, atas permintaan Boss)
 * Verifikasi 1-klik: kapan terakhir tiap broker kirim data ke Command
 * Center. Status:
 *   🟢 ONLINE  — EA kirim data < 5 menit lalu
 *   🟡 STALE   — pernah kirim tapi > 5 menit (data basi, saldo TIDAK akurat)
 *   ⚪ NEVER   — belum pernah kirim sama sekali (EA belum terpasang/aktif)
 */
function fmtAge(ms) {
  if (ms === null || ms === undefined) return "-";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h ago`;
}

function fmtTime(ts) {
  if (!ts) return "-";
  try {
    return new Date(ts).toLocaleString("en-GB", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function statusBadge(status) {
  if (status === "online") return <span className="text-emerald-400 font-bold">🟢 ONLINE</span>;
  if (status === "stale") return <span className="text-amber-400 font-bold">🟡 STALE</span>;
  return <span className="text-white/40">⚪ NEVER</span>;
}

export default function ConnectionsClient({ role, embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  async function load() {
    try {
      const res = await fetch("/api/connections");
      if (res.ok) {
        setData(await res.json());
        setError("");
      } else {
        setError("Failed to load connection data.");
      }
    } catch (e) {
      setError("Error: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  // Auto-refresh tiap 30 detik biar status ONLINE/STALE selalu terbaru
  useEffect(() => {
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, []);

  const conns = data?.connections || [];
  const summary = data?.summary || { total: 0, online: 0, stale: 0, never: 0 };

  const filtered = conns.filter((c) => {
    if (filter === "all") return true;
    return c.status === filter;
  });

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col">
      {!embedded && <GlobalHeader role={role} />}
      <div className={`flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full ${embedded ? "p-0 md:p-0" : ""}`}>

        {!embedded && (
        <>
        <h1 className="text-white text-lg md:text-xl font-bold font-mono mb-1">🔌 Connection Monitor</h1>
        <p className="text-white/50 text-xs font-mono mb-3">
          Last time each broker sent data to the Command Center. STALE = balance shown may be outdated. NEVER = EA not installed or not running.
        </p>
        </>
        )}

        {/* FIX (5 Agu 2026, keputusan Boss — panduan newbie): penjelasan
            singkat fungsi halaman ini untuk user/pembeli white label. */}
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-4">
          <div className="text-[11px] font-bold uppercase tracking-widest font-mono text-sky-400 mb-2">What is this page for?</div>
          <ul className="space-y-1.5 text-[11px] font-mono text-white/60 leading-relaxed">
            <li><span className="text-white/80">🟢 ONLINE</span> — the broker's EA sent data to this Command Center in the last 5 minutes. Everything is working normally.</li>
            <li><span className="text-white/80">🟡 STALE</span> — the broker sent data before, but not recently (more than 5 minutes). The balance shown may be outdated — check the EA / VPS / internet connection.</li>
            <li><span className="text-white/80">⚪ NEVER</span> — no data has ever arrived from this broker. Usually means the EA is not installed yet, is disabled, or the MT5 WebRequest URL is not whitelisted.</li>
            <li><span className="text-white/80">How to add or edit brokers?</span> — click the <span className="text-amber-400 font-bold">⚙️ Kelola Broker</span> button above, or go to <span className="text-white/80">Settings → Broker &amp; Infrastructure</span>. There you can add, edit, delete brokers, and assign each one to a VPS.</li>
            <li><span className="text-white/80">This page is read-only</span> — it only shows connection status. Broker management (add / edit / delete) is done in Settings.</li>
          </ul>
        </div>

        {/* ── Ringkasan ── */}
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
            Total Brokers: <span className="font-bold">{summary.total}</span>
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-emerald-400">
            🟢 Online: {summary.online}
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-amber-400">
            🟡 Stale: {summary.stale}
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white/40">
            ⚪ Never: {summary.never}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {/* FIX (5 Agu 2026, keputusan Boss — UX white label): tombol akses
                cepat ke Settings → Broker & Infrastruktur. Connection Monitor
                read-only; kelola broker (tambah/edit/hapus/assign VPS) di sana. */}
            <a
              href="/settings"
              className="inline-flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/40 text-amber-400 hover:bg-amber-500/20 hover:text-amber-300 rounded-lg px-3 py-2 text-xs font-mono font-bold transition-colors"
              title="Manage brokers: add, edit, delete, assign VPS"
            >
              ⚙️ Kelola Broker
            </a>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="online">🟢 Online</option>
              <option value="stale">🟡 Stale</option>
              <option value="never">⚪ Never</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-white/40 text-xs font-mono py-10 text-center">Loading connection data...</div>
        ) : error ? (
          <div className="text-red-400 text-xs font-mono py-10 text-center">{error}</div>
        ) : (
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-3">Broker</th>
                  <th className="py-3 px-3">Zone</th>
                  <th className="py-3 px-3">Region</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Last Update</th>
                  <th className="py-3 px-3">Data Age</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-3 text-right">P/L</th>
                </tr>
              </thead>
              <tbody className="text-xs font-mono">
                {filtered.map((c) => (
                  <tr key={c.slot} className="border-b border-[#121a28]">
                    <td className="py-2.5 px-4 text-white/40">{c.slot}</td>
                    <td className="py-2.5 px-3 text-white">
                      {c.label}
                      {c.isCent && <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-amber-900/40 text-amber-400">CENT</span>}
                      {c.isPropFirm && <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-purple-900/40 text-purple-400">PROPFIRM</span>}
                    </td>
                    <td className="py-2.5 px-3 text-sky-400">{c.zoneValue}</td>
                    <td className="py-2.5 px-3 text-white/60">{c.region}</td>
                    <td className="py-2.5 px-3 text-white/60">{c.isCent ? "CENT" : c.isPropFirm ? "PROPFIRM" : "STANDARD"}</td>
                    <td className="py-2.5 px-3">{statusBadge(c.status)}</td>
                    <td className="py-2.5 px-3 text-white/70">{fmtTime(c.lastUpdate)}</td>
                    <td className={`py-2.5 px-3 ${c.status === "stale" ? "text-amber-400" : c.status === "online" ? "text-emerald-400" : "text-white/40"}`}>
                      {fmtAge(c.ageMs)}
                    </td>
                    <td className={`py-2.5 px-3 text-right ${c.status === "stale" ? "text-white/50 line-through" : c.status === "online" ? "text-white" : "text-white/40"}`}>
                      {c.balance !== null ? `$${Number(c.balance).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "-"}
                    </td>
                    <td className={`py-2.5 px-3 text-right ${c.tpl !== null && c.tpl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {c.tpl !== null ? `${c.tpl >= 0 ? "+" : ""}$${Number(c.tpl).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-white/30 text-[10px] font-mono mt-3">
          Online = data sent within the last 5 minutes. Stale = last data is older than 5 minutes — balance is NOT current. Never = no data has ever arrived — check that the EA is installed, enabled, and the WebRequest URL is whitelisted in MT5.
        </p>
      </div>
      {!embedded && <GlobalFooter />}
    </div>
  );
}
