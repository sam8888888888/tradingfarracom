"use client";

import { useEffect, useState } from "react";

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-sm font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50";

export default function AktivasiClient() {
  const [step, setStep] = useState("input"); // input | checking | result
  const [key, setKey] = useState("");
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState("");
  const [licenseInfo, setLicenseInfo] = useState(null);

  useEffect(() => {
    // Cek status existing
    fetch("/api/cc-license")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.license && d.license.licenseKey) {
          setLicenseInfo(d.license);
        }
      })
      .catch(() => {});
  }, []);

  async function handleActivate(e) {
    e.preventDefault();
    const k = key.trim().toUpperCase();
    if (!k.startsWith("CC-")) {
      setMsg({ ok: false, text: "Format lisensi tidak valid (harus awalan CC-)" });
      return;
    }
    setStep("checking");
    setMsg(null);
    try {
      const res = await fetch("/api/cc-license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate", licenseKey: k }),
      }).then((r) => r.json());

      if (res.ok) {
        setStep("result");
        setStatus(res.status);
        setMsg({ ok: true, text: res.message });
        setLicenseInfo({
          licenseKey: k.slice(0, 10) + "...",
          status: res.status,
          productName: res.productName || "Command Center",
          customerName: res.customerName || "",
          plan: res.plan,
          expiryDate: res.expiryDate,
        });
      } else {
        setStep("input");
        setMsg({ ok: false, text: res.message });
      }
    } catch {
      setStep("input");
      setMsg({ ok: false, text: "Gagal koneksi ke server" });
    }
  }

  async function handleDeactivate() {
    if (!window.confirm("Deaktivasi lisensi? Deployment ini tidak bisa pakai Command Center sampai aktivasi ulang.")) return;
    try {
      const res = await fetch("/api/cc-license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deactivate" }),
      }).then((r) => r.json());
      if (res.ok) {
        setStep("input");
        setKey("");
        setLicenseInfo(null);
        setMsg({ ok: true, text: "Lisensi direset" });
      } else {
        setMsg({ ok: false, text: res.message });
      }
    } catch {
      setMsg({ ok: false, text: "Gagal koneksi" });
    }
  }

  async function handleCheck() {
    try {
      const res = await fetch("/api/cc-license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check" }),
      }).then((r) => r.json());
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.message });
    } catch {
      setMsg({ ok: false, text: "Gagal koneksi" });
    }
  }

  const statusColor = {
    active: "text-emerald-400",
    expired: "text-red-400",
    suspended: "text-red-400",
    grace: "text-amber-400",
    checking: "text-sky-400",
    unactivated: "text-white/40",
  };

  return (
    <div className="w-full">
      <div className="p-2 md:p-4 max-w-3xl w-full">
        <h1 className="text-white text-lg font-bold font-mono mb-1">🔐 Aktivasi Lisensi Command Center</h1>
        <p className="text-white/50 text-xs font-mono mb-6">
          Masukkan License Key (awalan <code className="text-amber-300">CC-</code>) yang didapat dari
          <a href="https://thedonlabs.com" target="_blank" rel="noopener" className="text-sky-400 hover:underline">thedonlabs.com/admin</a>.
          Lisensi ini untuk 1 deployment Command Center (1 instance = 1 lisensi).
        </p>

        {licenseInfo && step === "input" && (
          <div className={`mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 ${statusColor[licenseInfo.status] || "text-white/40"}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm">Lisensi Terpasang</span>
              <span className={`text-xs font-mono uppercase px-2 py-0.5 rounded ${licenseInfo.status === "active" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40" : licenseInfo.status === "expired" ? "bg-red-500/15 text-red-400 border-red-500/40" : licenseInfo.status === "grace" ? "bg-amber-500/15 text-amber-400 border-amber-500/40" : "bg-white/10 text-white/70 border-white/20"}`}>
                {licenseInfo.status.toUpperCase()}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono text-white/80">
              <div>Produk: <span className="text-white">{licenseInfo.productName}</span></div>
              <div>Pelanggan: <span className="text-white">{licenseInfo.customerName || "-"}</span></div>
              <div>Plan: <span className="text-white">{licenseInfo.plan || "-"}</span></div>
              <div>Kadaluarsa: <span className="text-white">{licenseInfo.expiryDate ? new Date(licenseInfo.expiryDate).toLocaleDateString("id-ID") : "—"}</span></div>
              <div className="col-span-2">Key: <span className="text-amber-300 font-mono">{licenseInfo.licenseKey}</span></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleCheck} className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-sky-500/60 text-sky-300 hover:bg-sky-600/20">🔄 Cek Sekarang</button>
              <button onClick={handleDeactivate} className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-red-500/60 text-red-400 hover:bg-red-600/20">🗑 Deaktivasi</button>
            </div>
          </div>
        )}

        {step === "input" && !licenseInfo && (
          <form onSubmit={handleActivate} className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
            <div className="mb-4">
              <label className="block text-[11px] text-white/50 uppercase tracking-wide font-mono mb-2">License Key (CC-...)</label>
              <input
                type="text"
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                placeholder="CC-XXXX-XXXX-XXXX"
                className={inputCls}
                autoFocus
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-6 py-2.5 rounded-md text-sm font-bold font-mono border border-amber-500/60 text-amber-300 hover:bg-amber-600/20">
                🚀 Aktivasi
              </button>
              <a href="https://thedonlabs.com/admin" target="_blank" rel="noopener" className="px-4 py-2.5 rounded-md text-sm font-mono border border-sky-500/60 text-sky-300 hover:bg-sky-600/20 flex items-center">
                Beli Lisensi →
              </a>
            </div>
          </form>
        )}

        {step === "checking" && (
          <div className="bg-[#0A0F1A] border border-sky-500/30 rounded-xl p-5 text-center">
            <div className="text-sky-400 text-lg font-mono mb-2">🔄 Menghubungi server lisensi...</div>
            <div className="text-white/50 text-sm">Mohon tunggu, sedang validasi ke thedonlabs.com</div>
          </div>
        )}

        {step === "result" && (
          <div className={`bg-[#0A0F1A] border rounded-xl p-5 ${status === "active" ? "border-emerald-500/30" : "border-red-500/30"}`}>
            <div className="flex items-center justify-center gap-2 mb-3">
              <span className={`text-3xl font-bold ${status === "active" ? "text-emerald-400" : "text-red-400"}`}>
                {status === "active" ? "✅" : "❌"}
              </span>
              <span className={`text-lg font-bold ${status === "active" ? "text-emerald-400" : "text-red-400"}`}>
                {status === "active" ? "AKTIF" : status.toUpperCase()}
              </span>
            </div>
            <p className="text-white/80 text-sm mb-3">{msg?.text || (status === "active" ? "Lisensi berhasil diaktifkan. Command Center siap dipakai." : "Aktivasi gagal.")}</p>
            {msg?.ok && (
              <button onClick={() => { setStep("input"); setLicenseInfo({ licenseKey: key.slice(0, 10) + "...", status, productName: "Command Center" }); }} className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/20">
                Kembali
              </button>
            )}
            {!msg?.ok && (
              <button onClick={() => setStep("input")} className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-white/20 text-white/70 hover:bg-white/10">
                Coba Lagi
              </button>
            )}
          </div>
        )}

        {msg && !licenseInfo && (
          <div className={`mt-4 px-4 py-3 rounded-lg text-sm font-mono ${msg.ok ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-red-500/15 text-red-400 border-red-500/30"}`}>
            {msg.text}
          </div>
        )}

        <div className="mt-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
          <div className="text-[11px] font-bold tracking-widest font-mono text-sky-400 mb-2">ℹ️ Catatan Penting</div>
          <ul className="space-y-1 text-[11px] font-mono text-white/60">
            <li>• 1 lisensi = 1 deployment Command Center (1 instance). Pairing otomatis saat aktivasi pertama.</li>
            <li>• Lisensi check-in ke <code className="text-sky-300">lisensi.coblai.com</code> tiap 24 jam.</li>
            <li>• Kalau server lisensi down, masa grace 72 jam — kemudian mode read-only.</li>
            <li>• Butuh pindah server? Minta admin reset pairing di thedonlabs.com/admin.</li>
            <li>• Hanya bisa memantau EA keluaran <b>thedonlabs.com</b> (Tante Hedon, APEX).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}