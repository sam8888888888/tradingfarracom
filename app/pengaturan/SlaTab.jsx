"use client";

import { useEffect, useState } from "react";

// ── TAB UPTIME / SLA (25 Agu 2026, #10 audit whale) ──
// Bukti uptime dashboard: % 24 jam / 7 hari / 30 hari + riwayat downtime.

function fmtDur(sec) {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h} jam ${m} mnt` : `${m} mnt`;
}

export default function SlaTab() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const r = await fetch("/api/uptime");
    if (r.ok) {
      const d = await r.json();
      setStats(d.stats || null);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <p className="text-white/50 text-sm font-mono py-8">Memuat data uptime...</p>;

  const cards = [
    { label: "Uptime 24 Jam", value: stats?.uptime24h ?? 0, color: (stats?.uptime24h ?? 0) >= 99 ? "text-emerald-400" : "text-amber-400" },
    { label: "Uptime 7 Hari", value: stats?.uptime7d ?? 0, color: (stats?.uptime7d ?? 0) >= 99 ? "text-emerald-400" : "text-amber-400" },
    { label: "Uptime 30 Hari", value: stats?.uptime30d ?? 0, color: (stats?.uptime30d ?? 0) >= 99 ? "text-emerald-400" : "text-amber-400" },
  ];
  const age = stats?.lastHeartbeatAgeSec ?? null;
  const healthy = age !== null && age < 15 * 60;

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Status + 3 kartu */}
      <div className="flex items-center justify-between bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
        <div>
          <div className="text-xs font-bold font-mono text-amber-400">📈 Uptime & SLA</div>
          <div className="text-[10px] text-white/50 font-mono mt-0.5">
            Heartbeat tiap 5 menit — bukti dashboard aktif. Data mulai terekam sejak fitur ini aktif.
          </div>
        </div>
        <span className={`px-2 py-1 rounded-full text-[10px] font-mono font-bold border ${healthy ? "bg-emerald-900/40 text-emerald-300 border-emerald-600/40" : "bg-red-900/40 text-red-300 border-red-600/40"}`}>
          {healthy ? "● SISTEM SEHAT" : "⚠ HEARTBEAT TERLAMBAT"}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {cards.map((c) => (
          <div key={c.label} className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-4 text-center">
            <div className={`text-3xl font-mono font-bold ${c.color}`}>{c.value}%</div>
            <div className="text-[10px] text-white/50 font-mono uppercase mt-1">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-lg font-mono font-bold text-white">{stats?.heartbeatCount ?? 0}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">Total Heartbeat</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
          <div className="text-sm font-mono font-bold text-sky-300">{stats?.lastHeartbeat ? new Date(stats.lastHeartbeat).toLocaleString("id-ID") : "—"}</div>
          <div className="text-[10px] text-white/50 font-mono uppercase mt-1">Heartbeat Terakhir</div>
        </div>
      </div>

      {/* Riwayat downtime */}
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
        <div className="text-xs font-bold font-mono text-amber-400 mb-2">⛔ Downtime Terdeteksi (7 hari terakhir)</div>
        {!stats?.downtimeLast7d?.length ? (
          <p className="text-[10px] font-mono text-white/50 py-2">
            Tidak ada downtime tercatat. (Catatan: data baru mulai terekam sejak fitur aktif — semakin lama berjalan, semakin akurat bukti SLAnya.)
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] font-mono">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-white/50 border-b border-[#1a2332]">
                  <th className="py-1.5 pr-3">Mulai</th>
                  <th className="py-1.5 pr-3">Selesai</th>
                  <th className="py-1.5">Durasi</th>
                </tr>
              </thead>
              <tbody>
                {stats.downtimeLast7d.map((d, i) => (
                  <tr key={i} className="border-b border-[#121a28]">
                    <td className="py-1.5 pr-3 text-red-300/80">{new Date(d.start).toLocaleString("id-ID")}</td>
                    <td className="py-1.5 pr-3 text-white/60">{new Date(d.end).toLocaleString("id-ID")}</td>
                    <td className="py-1.5 text-amber-300">{fmtDur(d.durationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-white/25 font-mono">
        Metode: heartbeat internal tiap 5 menit. Downtime = selisih antar heartbeat &gt; 10 menit. Angka uptime = heartbeat sukses / slot yang seharusnya.
      </p>
    </div>
  );
}
