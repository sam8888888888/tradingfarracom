"use client";

import { useEffect, useState } from "react";

// ── TAB KEAMANAN (25 Agu 2026, #9 audit whale) ──
// Log login (siapa-kapan-dari-IP mana) + IP Whitelist.

const REASON_LABEL = {
  PASSWORD_OK: "✅ Login sukses",
  BAD_CREDENTIALS: "❌ Password salah",
  LOCKED: "🔒 Terkunci (percobaan berlebih)",
  IP_NOT_WHITELISTED: "🚫 IP tidak terdaftar",
  TWO_FA_OK: "🔐 Login + 2FA sukses",
};

export default function SecurityTab() {
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [newIp, setNewIp] = useState("");

  const load = async () => {
    const r = await fetch("/api/security");
    if (r.ok) {
      const d = await r.json();
      setLogs(d.logs || []);
      setStats(d.stats || null);
      setConfig(d.config || null);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const saveWhitelist = async (enabled, list) => {
    const r = await fetch("/api/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save-whitelist", ipWhitelistEnabled: enabled, ipWhitelist: list }),
    });
    const d = await r.json();
    if (d.ok) {
      setConfig(d.config);
      setMsg("✅ Pengaturan whitelist disimpan");
    } else {
      setMsg("⚠ " + (d.error || "Gagal"));
    }
  };

  const toggleWhitelist = () => {
    const next = !config?.ipWhitelistEnabled;
    saveWhitelist(next, config?.ipWhitelist || []);
  };

  const addIp = () => {
    const ip = newIp.trim();
    if (!ip) return;
    if (!/^[0-9.:a-fA-F]+$/.test(ip)) {
      setMsg("⚠ Format IP tidak valid (contoh: 103.10.120.5)");
      return;
    }
    const list = [...(config?.ipWhitelist || []), ip];
    saveWhitelist(config?.ipWhitelistEnabled, list);
    setNewIp("");
  };

  const removeIp = (ip) => {
    const list = (config?.ipWhitelist || []).filter((x) => x !== ip);
    saveWhitelist(config?.ipWhitelistEnabled, list);
  };

  const clearLogs = async () => {
    if (!confirm("Hapus semua log login? Aksi ini permanen.")) return;
    const r = await fetch("/api/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear-logs" }),
    });
    const d = await r.json();
    if (d.ok) {
      setLogs([]);
      setMsg("🗑 Log login dihapus");
      load();
    }
  };

  if (loading) return <p className="text-white/50 text-sm font-mono py-8">Memuat data keamanan...</p>;

  return (
    <div className="space-y-5 max-w-7xl mx-auto w-full px-2 md:px-0">
      {msg && <div className="bg-emerald-900/30 border border-emerald-700/40 rounded-lg px-3 py-2 text-xs font-mono text-emerald-300">{msg}</div>}

      {/* ── BANNER KEAMANAN ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A0F1A] via-[#0d1522] to-[#0A0F1A] border border-amber-500/20 shadow-lg shadow-amber-900/10 p-5 mb-5">
        <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 rounded-full bg-amber-500/5 blur-2xl pointer-events-none" />
        <div className="flex items-center gap-3 mb-2">
          <span className="text-2xl">🛡️</span>
          <h2 className="text-white font-bold font-mono text-lg tracking-tight">Keamanan & Akses</h2>
        </div>
        <p className="text-white/50 text-xs font-mono leading-relaxed max-w-2xl">
          Log login terakhir, statistik akses, dan whitelist IP. Aktifkan whitelist hanya setelah Anda mendaftarkan IP sendiri.
        </p>
      </div>

      {/* ── STATISTIK ── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-white">{stats?.total ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">Total Login</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-emerald-400">{stats?.success ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">Sukses</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-red-400">{stats?.failed ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">Gagal</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-sky-400">{stats?.uniqueUsers ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">User Aktif</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-amber-400">{stats?.uniqueIps ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">IP Berbeda</div>
        </div>
      </div>

      {/* ── IP WHITELIST ── */}
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div>
            <div className="text-xs font-bold font-mono text-amber-400">🛡 IP Whitelist</div>
            <div className="text-[10px] text-white/50 font-mono mt-0.5">
              Aktif = hanya IP di daftar yang boleh login. JANGAN lupa daftarkan IP Anda sendiri sebelum mengaktifkan!
            </div>
          </div>
          <button
            onClick={toggleWhitelist}
            className={`px-3 py-1.5 rounded text-[10px] font-mono font-bold border transition ${
              config?.ipWhitelistEnabled
                ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-300"
                : "bg-white/5 border-white/10 text-white/50"
            }`}
          >
            {config?.ipWhitelistEnabled ? "✅ AKTIF" : "⛔ NONAKTIF"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {(config?.ipWhitelist || []).length === 0 ? (
            <span className="text-[10px] font-mono text-white/50">Belum ada IP terdaftar.</span>
          ) : (
            (config?.ipWhitelist || []).map((ip) => (
              <span key={ip} className="inline-flex items-center gap-1 bg-[#05080F] border border-[#1a2332] rounded px-2 py-1 text-[10px] font-mono text-sky-300">
                {ip}
                <button onClick={() => removeIp(ip)} className="text-red-400 hover:text-red-300">✕</button>
              </span>
            ))
          )}
        </div>

        <div className="flex gap-2">
          <input
            value={newIp}
            onChange={(e) => setNewIp(e.target.value)}
            placeholder="Tambahkan IP (mis. 103.10.120.5)"
            className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50"
          />
          <button onClick={addIp} className="px-3 py-2 rounded text-xs font-mono font-bold bg-amber-600/25 border border-amber-500/50 text-amber-300 hover:bg-amber-600/40">
            + Tambah
          </button>
        </div>
        <p className="text-[10px] text-white/25 font-mono mt-2">
          💡 IP Anda saat ini (untuk whitelist) bisa dilihat dari log login di bawah — baris paling atas dengan status sukses.
        </p>
      </div>

      {/* ── LOG LOGIN ── */}
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <div className="text-xs font-bold font-mono text-amber-400">📋 Log Login</div>
            <div className="text-[10px] text-white/50 font-mono mt-0.5">150 percobaan terakhir — siapa masuk, kapan, dari IP mana</div>
          </div>
          <button onClick={clearLogs} className="px-2 py-1 rounded text-[10px] font-mono text-red-400/80 hover:text-red-300 border border-red-900/40">
            🗑 Hapus Log
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-[10px] font-mono text-white/50 py-4">Belum ada catatan login.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] font-mono">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-white/50 border-b border-[#1a2332]">
                  <th className="py-1.5 pr-3">Waktu</th>
                  <th className="py-1.5 pr-3">User</th>
                  <th className="py-1.5 pr-3">IP</th>
                  <th className="py-1.5 pr-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.slice(0, 60).map((l, i) => (
                  <tr key={i} className="border-b border-[#121a28]">
                    <td className="py-1.5 pr-3 text-white/50">
                      {new Date(l.ts).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </td>
                    <td className="py-1.5 pr-3 text-white/80">{l.username || "?"}</td>
                    <td className="py-1.5 pr-3 text-sky-300/80">{l.ip || "?"}</td>
                    <td className={`py-1.5 ${l.success ? "text-emerald-400" : "text-red-400"}`}>
                      {REASON_LABEL[l.reason] || l.reason || (l.success ? "✅" : "❌")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
