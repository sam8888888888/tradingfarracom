"use client";

import { useEffect, useState } from "react";

// ── EXPORT API & WEBHOOK SECTION (25 Agu 2026, #4 audit whale) ──
// Tampil di Settings → API Key. Menampilkan endpoint export, contoh curl,
// webhook config, dan log pemakaian.

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-600 focus:border-amber-600/50 outline-none";

export default function ExportSection({ role }) {
  const [webhooks, setWebhooks] = useState([]);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, []);

  const load = () => {
    fetch("/api/export/webhooks").then((r) => r.json()).then((d) => d.ok && setWebhooks(d.webhooks)).catch(() => {});
    fetch("/api/export/v1/usage").then((r) => r.json()).then((d) => {
      if (d.ok) {
        setLogs(d.data || []);
      }
    }).catch(() => {});
  };

  const add = async () => {
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/export/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", url, label }),
      });
      const d = await r.json();
      if (d.ok) { setUrl(""); setLabel(""); load(); } else setMsg(d.error || "Gagal");
    } catch { setMsg("Error"); }
    setBusy(false);
  };

  const del = async (id) => {
    await fetch("/api/export/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id }),
    });
    load();
  };

  const toggle = async (id, enabled) => {
    await fetch("/api/export/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", id, enabled: !enabled }),
    });
    load();
  };

  const test = async (u) => {
    setMsg("Mengirim test...");
    try {
      const r = await fetch("/api/export/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", url: u }),
      });
      const d = await r.json();
      setMsg(d.ok ? `✅ Test terkirim (status ${d.status})` : `❌ Gagal: ${d.error}`);
    } catch { setMsg("❌ Gagal"); }
  };

  const ENDPOINTS = [
    ["GET", "/api/export/v1/accounts", "Daftar akun broker (status, balance, equity, floating)"],
    ["GET", "/api/export/v1/trades", "Riwayat trade (ticket, symbol, lot, profit, slippage)"],
    ["GET", "/api/export/v1/vault", "Transaksi vault/ledger (deposit, withdrawal)"],
    ["GET", "/api/export/v1/investors", "Data investor (NAV, return, drawdown, status)"],
    ["GET", "/api/export/v1/audit-log", "Log login (siapa, IP, sukses/gagal)"],
    ["GET", "/api/export/v1/usage", "Log pemakaian export API"],
  ];

  return (
    <div className="mt-8 space-y-6 border-t border-[#1a2332] pt-6">
      <div>
        <h3 className="text-amber-400 font-mono font-bold text-sm">📡 Export API (untuk Excel/ERP/Akuntan)</h3>
        <p className="text-white/50 text-xs font-mono mt-1">
          Tarik data mentah dari dashboard memakai API Key (header x-api-key) — format JSON atau CSV. Keamanan: key nonaktif ditolak, maks 300 request/jam/key, semua pemakaian tercatat.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#1a2332]">
        <table className="w-full text-xs font-mono">
          <thead>
            <tr className="text-left text-white/40 bg-[#0c1320]">
              <th className="px-3 py-2">Method</th>
              <th className="px-3 py-2">Endpoint</th>
              <th className="px-3 py-2">Isi Data</th>
            </tr>
          </thead>
          <tbody>
            {ENDPOINTS.map(([m, e, d]) => (
              <tr key={e} className="border-t border-[#1a2332]">
                <td className="px-3 py-2 text-sky-400">{m}</td>
                <td className="px-3 py-2 text-amber-300">{e}</td>
                <td className="px-3 py-2 text-white/60">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-[#05080F] border border-[#1a2332] rounded-lg p-4">
        <p className="text-white/60 text-[11px] font-mono mb-2">Contoh pemakaian (Excel / ERP / curl):</p>
        <code className="block bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-green-400 text-[11px] font-mono whitespace-pre-wrap">
{`curl -H "x-api-key: cc_live_xxx" "https://tantehedon.coblai.com/api/export/v1/accounts"
curl -H "x-api-key: cc_live_xxx" "https://tantehedon.coblai.com/api/export/v1/trades?format=csv&from=2026-08-01"
# Excel: Data → Get Data → From Web → paste URL + header x-api-key`}
        </code>
        <p className="text-white/30 text-[10px] font-mono mt-2">
          ⚠️ Simpan API key Anda rahasia — siapa pun yang memegang key bisa menarik data sesuai hak key tersebut.
        </p>
      </div>

      {/* Webhook */}
      <div>
        <h3 className="text-amber-400 font-mono font-bold text-sm">🔗 Webhook (kirim otomatis ke sistem lain)</h3>
        <p className="text-white/50 text-xs font-mono mt-1">
          Saat alert risk terpicu, dashboard mengirim POST JSON ke URL webhook Anda (Discord, ERP, server sendiri).
        </p>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-2">
          <input className={inputCls} placeholder="https://sistem-anda.com/hook (URL webhook)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <input className={inputCls} placeholder="Label (opsional)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button onClick={add} disabled={busy || !url} className="px-4 py-2 text-xs font-mono rounded bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-50">
            + Tambah Webhook
          </button>
        </div>
        {msg && <p className="text-white/60 text-[11px] font-mono mt-2">{msg}</p>}
        {webhooks.length > 0 && (
          <div className="mt-3 space-y-2">
            {webhooks.map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-3 bg-[#0c1320] border border-[#1a2332] rounded-lg px-3 py-2">
                <div className="flex-1 min-w-0">
                  <code className="text-white/70 text-xs font-mono truncate block">{w.label || "(tanpa label)"}</code>
                  <code className="text-white/40 text-[11px] font-mono truncate block">{w.url}</code>
                </div>
                <button onClick={() => toggle(w.id, w.enabled)}
                  className={`text-[10px] font-mono px-2 py-1 rounded border ${w.enabled ? "border-green-700/40 text-green-400" : "border-red-900/40 text-red-400"}`}>
                  {w.enabled ? "AKTIF" : "NONAKTIF"}
                </button>
                <button onClick={() => test(w.url)} className="text-[10px] font-mono px-2 py-1 rounded border border-sky-800/50 text-sky-400 hover:bg-sky-900/20">Test</button>
                <button onClick={() => del(w.id)} className="text-[10px] font-mono px-2 py-1 rounded border border-red-900/40 text-red-400 hover:bg-red-900/20">Hapus</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Log pemakaian */}
      <div>
        <h3 className="text-amber-400 font-mono font-bold text-sm">📜 Log Pemakaian Export API</h3>
        <p className="text-white/50 text-xs font-mono mt-1">Semua request export tercatat: key mana, resource apa, dari IP mana, kapan.</p>
        {logs.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded-lg border border-[#1a2332]">
            <table className="w-full text-[11px] font-mono">
              <thead>
                <tr className="text-left text-white/40 bg-[#0c1320]">
                  <th className="px-3 py-2">Waktu</th>
                  <th className="px-3 py-2">Key</th>
                  <th className="px-3 py-2">Resource</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.slice(0, 20).map((l, i) => (
                  <tr key={i} className="border-t border-[#1a2332]">
                    <td className="px-3 py-1.5 text-white/50">{l.ts ? new Date(l.ts).toLocaleString("id-ID") : ""}</td>
                    <td className="px-3 py-1.5 text-white/70">{l.keyName}</td>
                    <td className="px-3 py-1.5 text-amber-300">{l.resource}</td>
                    <td className={`px-3 py-1.5 ${l.status === 200 ? "text-green-400" : "text-red-400"}`}>{l.status}</td>
                    <td className="px-3 py-1.5 text-white/50">{l.ip}</td>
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
