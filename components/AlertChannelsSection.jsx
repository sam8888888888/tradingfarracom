"use client";

import { useEffect, useState } from "react";

// ── SECTION CHANNEL ALERT (25 Agu 2026, #8) ──
// Konfigurasi kemana alert dikirim: Telegram / Email / Webhook / SMS.

export default function AlertChannelsSection() {
  const [cfg, setCfg] = useState(null);
  const [msg, setMsg] = useState("");
  const [testRes, setTestRes] = useState(null);

  const load = async () => {
    const r = await fetch("/api/alerts/channels");
    if (r.ok) {
      const d = await r.json();
      setCfg(d.channels);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (patch) => {
    const next = { ...cfg, ...patch };
    const r = await fetch("/api/alerts/channels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", ...next }),
    });
    const d = await r.json();
    if (d.ok) {
      setCfg(d.channels);
      setMsg("✅ Pengaturan channel disimpan");
    } else {
      setMsg("⚠ " + (d.error || "Gagal"));
    }
  };

  const test = async () => {
    setTestRes(null);
    setMsg("");
    const r = await fetch("/api/alerts/channels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test", message: "✅ Test alert — Command Center (multi-channel)" }),
    });
    const d = await r.json();
    if (d.ok) setTestRes(d.results);
    else setMsg("⚠ Gagal kirim test");
  };

  if (!cfg) return <p className="text-white/50 text-sm font-mono py-4">Memuat channel alert...</p>;

  const row = "flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-[#121a28]";
  const inputCls = "w-full min-w-0 flex-1 bg-[#05080F] border border-[#1a2332] rounded px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50";

  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-xs font-bold font-mono text-amber-400">📢 Channel Alert (Multi-Channel)</div>
          <div className="text-[10px] text-white/50 font-mono mt-0.5">
            Satu alert risk/drawdown → dikirim ke SEMUA channel aktif. (Fitur #8 — 25 Agu 2026)
          </div>
        </div>
        <button onClick={test} className="px-3 py-1.5 rounded text-[10px] font-mono font-bold bg-sky-600/25 border border-sky-500/50 text-sky-300 hover:bg-sky-600/40">
          📤 Test Alert
        </button>
      </div>

      {msg && <div className="bg-emerald-900/30 border border-emerald-700/40 rounded px-3 py-1.5 text-xs font-mono text-emerald-300 mb-2">{msg}</div>}
      {testRes && (
        <div className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-[10px] font-mono mb-2 space-y-0.5">
          {Object.entries(testRes).map(([k, v]) => (
            <div key={k}>
              <span className="text-white/50">{k.toUpperCase()}: </span>
              <span className={v === "ok" ? "text-emerald-400" : "text-amber-300"}>{v}</span>
            </div>
          ))}
        </div>
      )}

      {/* Telegram */}
      <div className={row}>
        <div>
          <div className="text-xs font-mono text-white/80">✈️ Telegram</div>
          <div className="text-[10px] text-white/35 font-mono">Bot bawaan CC — kirim ke chat ID yang terdaftar</div>
        </div>
        <button onClick={() => save({ telegramEnabled: !cfg.telegramEnabled })} className={`px-3 py-1 rounded text-[10px] font-mono font-bold border ${cfg.telegramEnabled ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-300" : "bg-white/5 border-white/10 text-white/50"}`}>
          {cfg.telegramEnabled ? "AKTIF" : "NONAKTIF"}
        </button>
      </div>

      {/* Email */}
      <div className={row}>
        <div className="flex-1">
          <div className="text-xs font-mono text-white/80">📧 Email</div>
          <div className="text-[10px] text-white/35 font-mono mb-1">Kirim ke alamat email (butuh SMTP diisi di tab Email/SMTP)</div>
          <input className={inputCls} placeholder="email@contoh.com" value={cfg.emailTo || ""} onChange={(e) => setCfg({ ...cfg, emailTo: e.target.value })} onBlur={(e) => save({ emailTo: e.target.value })} />
        </div>
        <button onClick={() => save({ emailEnabled: !cfg.emailEnabled })} className={`px-3 py-1 rounded text-[10px] font-mono font-bold border ${cfg.emailEnabled ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-300" : "bg-white/5 border-white/10 text-white/50"}`}>
          {cfg.emailEnabled ? "AKTIF" : "NONAKTIF"}
        </button>
      </div>

      {/* Webhook */}
      <div className={row}>
        <div className="flex-1">
          <div className="text-xs font-mono text-white/80">🔗 Webhook</div>
          <div className="text-[10px] text-white/35 font-mono mb-1">POST JSON ke URL kamu (ERP, bot Discord, sistem sendiri)</div>
          <input className={inputCls} placeholder="https://contoh.com/hook/cc-alert" value={cfg.webhookUrl || ""} onChange={(e) => setCfg({ ...cfg, webhookUrl: e.target.value })} onBlur={(e) => save({ webhookUrl: e.target.value })} />
        </div>
        <button onClick={() => save({ webhookEnabled: !cfg.webhookEnabled })} className={`px-3 py-1 rounded text-[10px] font-mono font-bold border ${cfg.webhookEnabled ? "bg-emerald-600/25 border-emerald-500/50 text-emerald-300" : "bg-white/5 border-white/10 text-white/50"}`}>
          {cfg.webhookEnabled ? "AKTIF" : "NONAKTIF"}
        </button>
      </div>

      {/* SMS */}
      <div className={row}>
        <div>
          <div className="text-xs font-mono text-white/80">📱 SMS</div>
          <div className="text-[10px] text-white/35 font-mono">Menunggu provider (Twilio) — belum tersedia</div>
        </div>
        <span className="px-3 py-1 rounded text-[10px] font-mono font-bold border bg-white/5 border-white/10 text-white/50">SEGERA</span>
      </div>
    </div>
  );
}
