"use client";

import { useEffect, useState } from "react";

// ── SMTP / EMAIL TAB (24 Agu 2026, permintaan Boss — setup pertama kali
//    CC diatur dari menu Pengaturan utama, bukan edit .env manual) ──
// Form konfigurasi AWS SES SMTP: host, port, username, password,
// from email & nama pengirim. Password tidak pernah dikirim balik ke
// UI — input kosong = pertahankan yang sudah tersimpan.

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-sm font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50";

export default function SmtpTab() {
  const [cfg, setCfg] = useState(null);
  const [form, setForm] = useState({ host: "", port: "587", user: "", pass: "", fromEmail: "", fromName: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [testBusy, setTestBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings/smtp")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.smtp) {
          setCfg(d.smtp);
          setForm({
            host: d.smtp.host || "",
            port: String(d.smtp.port || 587),
            user: d.smtp.hasUser ? "" : "", // user ditampilkan placeholder, tidak dikembalikan
            pass: "",                       // password TIDAK pernah dikembalikan
            fromEmail: d.smtp.fromEmail || "",
            fromName: d.smtp.fromName || "",
          });
        }
      })
      .catch(() => {});
  }, []);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      setMsg({ ok: d.ok, text: d.message });
      if (d.ok && d.smtp) {
        setCfg(d.smtp);
        setForm((f) => ({ ...f, user: "", pass: "" })); // bersihkan field kredensial setelah simpan
      }
    } catch {
      setMsg({ ok: false, text: "❌ Server connection failed" });
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    const email = testEmail.trim();
    if (!email.includes("@")) { setMsg({ ok: false, text: "❌ Isi email tujuan test dulu" }); return; }
    setTestBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test-email", email }),
      });
      const d = await res.json();
      setMsg({ ok: d.ok, text: d.message });
    } catch {
      setMsg({ ok: false, text: "❌ Server connection failed" });
    } finally {
      setTestBusy(false);
    }
  }

  async function resetAll() {
    if (!window.confirm("Hapus semua kredensial SMTP? Laporan email akan nonaktif sampai diisi ulang.")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      const d = await res.json();
      setMsg({ ok: d.ok, text: d.message });
      if (d.ok && d.smtp) setCfg(d.smtp);
    } catch {
      setMsg({ ok: false, text: "❌ Server connection failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="text-xs font-bold tracking-widest font-mono text-amber-400">📧 SMTP / Email Pengirim</div>
            <div className="text-[11px] text-white/50 font-mono mt-0.5">
              Dipakai Laporan Terjadwal (PDF bulanan) untuk kirim email. Setup sekali di sini — tanpa SSH / edit file.
            </div>
          </div>
          {cfg && (
            <span className={`shrink-0 px-3 py-1 rounded-full text-[10px] font-mono font-bold border ${cfg.configured ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40" : "bg-amber-500/15 text-amber-300 border-amber-500/40"}`}>
              {cfg.configured ? "✅ AKTIF" : "⚠ BELUM DIISI"}
            </span>
          )}
        </div>

        {cfg && !cfg.configured && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 text-[11px] font-mono text-amber-300">
            ⚠️ SMTP belum dikonfigurasi — laporan PDF <b>tidak terkirim via email</b> (PDF tetap tersimpan di server + notifikasi Telegram jalan).
            <br />Isi kredensial AWS SES di bawah (AWS Console → SES → SMTP settings → <b>Create SMTP credentials</b>), lalu tekan Simpan.
          </div>
        )}
        {cfg && cfg.configured && (
          <div className="mb-4 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-3 text-[11px] font-mono text-emerald-300">
            ✅ Email aktif — dikirim dari <b className="text-white">{cfg.fromName ? `"${cfg.fromName}" ` : ""}&lt;{cfg.fromEmail}&gt;</b> via {cfg.host}:{cfg.port}.
            {cfg.updatedBy ? <span className="text-white/50"> · Disimpan oleh {cfg.updatedBy}</span> : null}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <div className="md:col-span-2">
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">SMTP Host</label>
            <input className={inputCls} value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })}
              placeholder="email-smtp.us-east-1.amazonaws.com" />
          </div>
          <div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Port</label>
            <input className={inputCls} value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })}
              placeholder="587 (TLS) / 465 (SSL)" />
          </div>
          <div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Username (SMTP)</label>
            <input className={inputCls} value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })}
              placeholder={cfg?.hasUser ? "•••••••• (tersimpan — kosongkan biarkan)" : "AKIA..."} />
          </div>
          <div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Password (SMTP)</label>
            <input type="password" className={inputCls} value={form.pass} onChange={(e) => setForm({ ...form, pass: e.target.value })}
              placeholder={cfg?.hasPass ? "•••••••• (tersimpan — kosongkan biarkan)" : "Masukkan password"} />
          </div>
          <div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">From Email (terverifikasi di SES)</label>
            <input className={inputCls} value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })}
              placeholder="report@perusahaan.com" />
          </div>
          <div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Nama Pengirim (opsional)</label>
            <input className={inputCls} value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })}
              placeholder="PT. SAM Capital Group" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={save} disabled={busy}
            className="px-5 py-2 rounded-md text-xs font-bold font-mono border border-amber-500 bg-amber-600/20 text-amber-300 hover:bg-amber-600/40 disabled:opacity-50">
            {busy ? "Menyimpan..." : "💾 Simpan Konfigurasi"}
          </button>
          <button onClick={resetAll} disabled={busy}
            className="px-4 py-2 rounded-md text-xs font-mono border border-red-500/50 text-red-400 hover:bg-red-600/20 disabled:opacity-50">
            Hapus Kredensial
          </button>
          {msg && <span className={`text-[11px] font-mono ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</span>}
        </div>
      </div>

      {/* ── Test pengiriman ── */}
      <div className="mt-4 bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
        <div className="text-xs font-bold tracking-widest font-mono text-sky-400 mb-1">🧪 Uji Kirim Email</div>
        <div className="text-[11px] text-white/50 font-mono mb-3">
          Kirim email test untuk memastikan kredensial + From Email benar dan tidak masuk spam. Gunakan alamat yang Anda pegang.
        </div>
        <div className="flex gap-2">
          <input className={inputCls} value={testEmail} onChange={(e) => setTestEmail(e.target.value)}
            placeholder="email-anda@contoh.com" />
          <button onClick={sendTest} disabled={testBusy}
            className="shrink-0 px-4 py-2 rounded-md text-xs font-bold font-mono border border-sky-500/60 text-sky-300 hover:bg-sky-600/20 disabled:opacity-50">
            {testBusy ? "⏳ Mengirim..." : "✉ Kirim Test"}
          </button>
        </div>
        <p className="text-[10px] text-white/50 font-mono mt-2">
          Tips anti-spam: pastikan From Email terverifikasi di SES · domain pengirim punya SPF/DKIM · cek folder spam kalau tidak muncul di inbox.
        </p>
      </div>
    </div>
  );
}
