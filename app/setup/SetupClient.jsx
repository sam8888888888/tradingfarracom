"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// ── SETUP WIZARD FIRST-RUN (24 Agu 2026 — Item 3 audit white-label)
//    3 langkah WAJIB: 1) Akun Admin, 2) Lisensi CC, 3) Nama Pemilik.
//    Panduan jelas, mudah dipahami — buyer trader, bukan teknisi.

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2.5 text-sm font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50";

const STEPS = [
  { id: "admin", label: "Akun Admin", icon: "👤", desc: "Buat akun untuk login dashboard" },
  { id: "license", label: "Lisensi", icon: "🔐", desc: "Aktivasi key CC-... dari thedonlabs.com" },
  { id: "name", label: "Nama", icon: "✏️", desc: "Nama Anda / nama perusahaan" },
];

export default function SetupClient() {
  const router = useRouter();
  const [step, setStep] = useState(0); // 0 = sambutan, 1..3 = langkah, 4 = selesai
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [ownerName, setOwnerName] = useState("");

  useEffect(() => {
    fetch("/api/setup/status")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setStatus(d.setup);
          if (d.setup.done) router.replace("/settings"); // 4 Des 2026: setup selesai -> Settings, bukan login
        }
      })
      .catch(() => {});
  }, [router]);

  async function createAdmin(e) {
    e.preventDefault();
    setMsg(null);
    if (password.length < 6) { setMsg({ ok: false, text: "Password minimal 6 karakter" }); return; }
    if (password !== password2) { setMsg({ ok: false, text: "Konfirmasi password tidak cocok" }); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "admin", username, password, fullName }),
      }).then((r) => r.json());
      if (res.ok) { setStep(2); setMsg(null); }
      else setMsg({ ok: false, text: res.message });
    } catch { setMsg({ ok: false, text: "Gagal koneksi server" }); }
    finally { setBusy(false); }
  }

  async function activateLicense(e) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/cc-license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate", licenseKey }),
      }).then((r) => r.json());
      if (res.ok) { setStep(3); setMsg(null); }
      else setMsg({ ok: false, text: res.message });
    } catch { setMsg({ ok: false, text: "Gagal koneksi server" }); }
    finally { setBusy(false); }
  }

  async function saveName(e) {
    e.preventDefault();
    setMsg(null);
    if (!ownerName.trim()) { setMsg({ ok: false, text: "Nama wajib diisi" }); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "name", name: ownerName }),
      }).then((r) => r.json());
      if (res.ok) { setStep(4); }
      else setMsg({ ok: false, text: res.message });
    } catch { setMsg({ ok: false, text: "Gagal koneksi server" }); }
    finally { setBusy(false); }
  }

  // Inisial untuk logo emas (nama pada langkah 3)
  function initials(n) {
    return n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "CC";
  }

  const currentStepIdx = step >= 1 && step <= 3 ? step : 0;

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        {/* Logo emas inisial (default, tanpa upload) */}
        <div className="flex justify-center mb-6">
          <div className="h-16 w-16 rounded-xl bg-gradient-to-b from-[#f7e199] via-[#d4af37] to-[#a67c1f] flex items-center justify-center font-mono font-extrabold text-xl text-[#1a1403] shadow-lg shadow-amber-900/40">
            {step >= 3 && ownerName ? initials(ownerName) : "CC"}
          </div>
        </div>

        <h1 className="text-center text-white text-xl font-bold font-mono mb-2 tracking-wide">
          Selamat Datang di Command Center
        </h1>
        <p className="text-center text-white/50 text-xs font-mono mb-8">
          Dashboard pemantauan EA Tante Hedon &amp; APEX — 3 langkah singkat untuk mulai
        </p>

        {/* Progress bar */}
        <div className="flex items-center gap-2 mb-8">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex-1">
              <div className={`text-center text-[10px] font-mono uppercase tracking-wider mb-1 ${step >= i + 1 ? "text-amber-400" : "text-white/50"}`}>
                {s.icon} {s.label}
              </div>
              <div className={`h-1.5 rounded-full ${step > i ? "bg-amber-500" : step === i + 1 ? "bg-amber-500/50" : "bg-[#1a2332]"}`} />
            </div>
          ))}
        </div>

        {/* ── STEP 0: SAMBUTAN ── */}
        {step === 0 && (
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-2xl p-6">
            <div className="text-sm font-mono text-white/80 mb-4 leading-relaxed">
              Sebelum memakai dashboard, siapkan 3 hal berikut:
            </div>
            <ul className="space-y-3 mb-6">
              {STEPS.map((s) => (
                <li key={s.id} className="flex items-start gap-3 bg-[#05080F] border border-[#1a2332] rounded-xl p-3">
                  <span className="text-xl">{s.icon}</span>
                  <div>
                    <div className="text-white font-semibold text-sm">{s.label}</div>
                    <div className="text-white/50 text-[11px] font-mono">{s.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
            <button
              onClick={() => setStep(1)}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-[#1a1403] font-bold font-mono text-sm hover:from-amber-400 hover:to-amber-500 transition"
            >
              🚀 Mulai Setup
            </button>
            <p className="text-center text-white/50 text-[10px] font-mono mt-3">
              Butuh ±2 menit · Lisensi didapat dari thedonlabs.com
            </p>
          </div>
        )}

        {/* ── STEP 1: AKUN ADMIN ── */}
        {step === 1 && (
          <form onSubmit={createAdmin} className="bg-[#0A0F1A] border border-[#1a2332] rounded-2xl p-6">
            <div className="text-sm font-bold text-white font-mono mb-1">👤 Langkah 1 — Akun Admin</div>
            <p className="text-[11px] text-white/50 font-mono mb-4">
              Ini akun untuk login dashboard. Simpan baik-baik — akun ini punya akses penuh.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Nama Lengkap</label>
                <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="mis. Rudi Hartono" />
              </div>
              <div>
                <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Username</label>
                <input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="mis. rudi" autoComplete="username" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Password</label>
                  <input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="min. 6 karakter" autoComplete="new-password" />
                </div>
                <div>
                  <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Ulangi Password</label>
                  <input type="password" className={inputCls} value={password2} onChange={(e) => setPassword2(e.target.value)} placeholder="ketik ulang" autoComplete="new-password" />
                </div>
              </div>
            </div>
            {msg && <div className={`mt-3 text-[11px] font-mono ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</div>}
            <div className="flex gap-2 mt-5">
              <button type="button" onClick={() => setStep(0)} className="px-4 py-2.5 rounded-lg text-xs font-mono border border-white/10 text-white/50 hover:text-white">← Kembali</button>
              <button type="submit" disabled={busy} className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 text-[#1a1403] font-bold font-mono text-sm hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 transition">
                {busy ? "Menyimpan..." : "Buat Akun & Lanjut →"}
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 2: LISENSI ── */}
        {step === 2 && (
          <form onSubmit={activateLicense} className="bg-[#0A0F1A] border border-[#1a2332] rounded-2xl p-6">
            <div className="text-sm font-bold text-white font-mono mb-1">🔐 Langkah 2 — Aktivasi Lisensi</div>
            <p className="text-[11px] text-white/50 font-mono mb-4">
              Masukkan License Key berawalan <span className="text-amber-300">CC-</span> yang Anda beli dari thedonlabs.com.
              1 lisensi = 1 dashboard.
            </p>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">License Key</label>
              <input className={`${inputCls} text-center text-lg tracking-[0.15em]`} value={licenseKey} onChange={(e) => setLicenseKey(e.target.value.toUpperCase())} placeholder="CC-XXXX-XXXX-XXXX" />
            </div>
            <p className="text-[10px] text-white/50 font-mono mt-2">
              Belum punya? <a href="https://thedonlabs.com" target="_blank" rel="noopener" className="text-sky-400 underline">Beli di thedonlabs.com</a>
            </p>
            {msg && <div className={`mt-3 text-[11px] font-mono ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</div>}
            <div className="flex gap-2 mt-5">
              <button type="button" onClick={() => setStep(1)} className="px-4 py-2.5 rounded-lg text-xs font-mono border border-white/10 text-white/50 hover:text-white">← Kembali</button>
              <button type="submit" disabled={busy} className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 text-[#1a1403] font-bold font-mono text-sm hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 transition">
                {busy ? "Memvalidasi..." : "Aktivasi & Lanjut →"}
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 3: NAMA ── */}
        {step === 3 && (
          <form onSubmit={saveName} className="bg-[#0A0F1A] border border-[#1a2332] rounded-2xl p-6">
            <div className="text-sm font-bold text-white font-mono mb-1">✏️ Langkah 3 — Nama Pemilik</div>
            <p className="text-[11px] text-white/50 font-mono mb-4">
              Nama ini tampil di judul dashboard &amp; footer laporan. Bisa nama pribadi atau nama usaha.
              <span className="text-amber-300"> Logo tidak wajib</span> — diganti kapan pun dari Pengaturan.
            </p>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide font-mono mb-1">Nama Anda / Nama Perusahaan</label>
              <input className={inputCls} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="mis. Rudi Hartono / Rudi Trading" />
            </div>
            {ownerName && (
              <div className="mt-4 flex items-center gap-3 bg-[#05080F] border border-[#1a2332] rounded-xl p-3">
                <div className="h-10 w-10 rounded-lg bg-gradient-to-b from-[#f7e199] via-[#d4af37] to-[#a67c1f] flex items-center justify-center font-mono font-extrabold text-sm text-[#1a1403]">
                  {initials(ownerName)}
                </div>
                <div className="text-xs font-mono text-white/70">
                  <div className="text-white font-bold">{ownerName.toUpperCase()}</div>
                  <div className="text-white/50 text-[10px]">Tampilan header &amp; laporan — tanpa logo</div>
                </div>
              </div>
            )}
            {msg && <div className={`mt-3 text-[11px] font-mono ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</div>}
            <div className="flex gap-2 mt-5">
              <button type="button" onClick={() => setStep(2)} className="px-4 py-2.5 rounded-lg text-xs font-mono border border-white/10 text-white/50 hover:text-white">← Kembali</button>
              <button type="submit" disabled={busy} className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 text-[#1a1403] font-bold font-mono text-sm hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 transition">
                {busy ? "Menyimpan..." : "Simpan & Selesai 🎉"}
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 4: SELESAI ── */}
        {step === 4 && (
          <div className="bg-[#0A0F1A] border border-emerald-500/30 rounded-2xl p-8 text-center">
            <div className="text-5xl mb-3">🎉</div>
            <h2 className="text-white text-lg font-bold font-mono mb-2">Setup Selesai!</h2>
            <p className="text-white/50 text-xs font-mono mb-6 leading-relaxed">
              Dashboard <span className="text-white">{ownerName.toUpperCase()}</span> siap dipakai.
              <br />Sekarang masuk dengan akun admin yang tadi dibuat.
            </p>
            <button
              onClick={() => router.push("/login")}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-[#052012] font-bold font-mono text-sm hover:from-emerald-400 hover:to-emerald-500 transition"
            >
              🔑 Masuk ke Dashboard
            </button>
            <p className="text-[10px] text-white/50 font-mono mt-3">
              Tips: lengkapi SMTP &amp; API Key nanti di menu Pengaturan
            </p>
          </div>
        )}
      </div>

      <p className="text-white/50 text-[10px] font-mono mt-8">
        Command Center · Produk ekosistem thedonlabs.com
      </p>
    </div>
  );
}
