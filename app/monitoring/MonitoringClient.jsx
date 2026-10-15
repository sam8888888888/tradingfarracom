"use client";
import { useEffect, useState, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";
import AlertChannelsSection from "@/components/AlertChannelsSection";

/**
 * MONITORING & NOTIFIKASI — client (22 Agu 2026, whitelabel)
 * =================================================================
 * Form ramah awam: semua pengaturan monitoring dari dashboard,
 * TANPA perlu tahu cron job / Linux / server. Termasuk panduan
 * lengkap cara membuat Chat ID Telegram.
 */

function Field({ label, help, children }) {
  return (
    <div className="mb-5">
      <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase tracking-wide">{label}</label>
      {children}
      {help && <p className="text-[11px] text-white/50 mt-1 leading-relaxed">{help}</p>}
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border font-mono text-xs transition-colors ${
        checked
          ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
          : "bg-[#0A0F1A] border-[#1a2332] text-white/50"
      }`}
    >
      <span className={`w-3 h-3 rounded-full ${checked ? "bg-emerald-400" : "bg-white/20"}`} />
      {checked ? "AKTIF" : "MATI"} — {label}
    </button>
  );
}

export default function MonitoringClient({ role, embedded = false }) {
  const [config, setConfig] = useState(null);
  const [status, setStatus] = useState(null);
  const [log, setLog] = useState([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState(null);
  const [showGuide, setShowGuide] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/watchdog", { cache: "no-store" });
      const data = await res.json();
      if (data.ok) {
        setConfig(data.config);
        setStatus(data.status);
        setLog(data.log || []);
      } else {
        setMessage({ type: "error", text: data.message || "Gagal memuat data" });
      }
    } catch (e) {
      setMessage({ type: "error", text: "Gagal terhubung ke server" });
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/watchdog", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data.ok) {
        setConfig(data.config);
        setMessage({ type: "success", text: "✅ Pengaturan tersimpan. Monitoring berjalan otomatis." });
      } else {
        setMessage({ type: "error", text: data.message || "Gagal menyimpan" });
      }
    } catch (e) {
      setMessage({ type: "error", text: "Gagal menyimpan pengaturan" });
    }
    setSaving(false);
  }

  async function sendTest() {
    setTesting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/watchdog/test", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        setMessage({ type: "success", text: data.message });
      } else {
        setMessage({ type: "error", text: data.message || "Gagal kirim uji" });
      }
    } catch (e) {
      setMessage({ type: "error", text: "Gagal kirim notifikasi uji" });
    }
    setTesting(false);
    load();
  }

  function set(field, value) {
    setConfig((c) => ({ ...c, [field]: value }));
  }

  if (!config) {
    return (
      <div className={`${embedded ? "" : "isi-sidebar "}min-h-screen bg-[#05080F] text-white`}>
        {!embedded && <Sidebar role={role} />}
        <main className={embedded ? "w-full px-4 py-2" : "w-full max-w-7xl mx-auto px-4 md:px-6 py-8"}>
          <p className="text-white/50 font-mono text-sm">Memuat pengaturan...</p>
        </main>
        {!embedded && <GlobalFooter />}
      </div>
    );
  }

  const staleAccounts = (status?.accounts || []).filter((a) => a.netStatus === "stale");

  return (
    <div className={`${embedded ? "" : "isi-sidebar "}min-h-screen bg-[#05080F] text-white`}>
      {!embedded && <Sidebar role={role} />}
      <main className={embedded ? "w-full px-4 py-2" : "w-full max-w-7xl mx-auto px-4 md:px-6 py-8"}>
        {!embedded && (
        <>
        <h1 className="text-xl font-bold font-mono mb-1">🔔 Monitoring &amp; Notifikasi</h1>
        <p className="text-xs text-white/50 font-mono mb-6">
          Command Center memantau EA secara otomatis dan mengirim notifikasi ke Telegram.
          Semua diatur di halaman ini — <span className="text-emerald-400">tidak perlu menyentuh server</span>.
        </p>
        </>
        )}

        {message && (
          <div className={`mb-5 px-4 py-3 rounded-lg text-xs font-mono border ${
            message.type === "success" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-red-500/10 border-red-500/30 text-red-400"
          }`}>
            {message.text}
          </div>
        )}

        {/* FIX (25 Agu 2026, #8 — permintaan Boss): channel alert multi-channel */}
        <AlertChannelsSection />

        <div className="grid md:grid-cols-2 gap-5">
          {/* ── KIRI: FORM PENGATURAN ── */}
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
            <h2 className="text-sm font-bold font-mono text-sky-400 mb-4">⚙️ Pengaturan</h2>

            <Field label="Status Monitoring">
              <Toggle
                checked={config.enabled}
                onChange={(v) => set("enabled", v)}
                label="monitoring EA & notifikasi"
              />
              <p className="text-[11px] text-white/50 mt-2">
                Saat AKTIF, Command Center mengecek EA setiap menit. EA yang berhenti lapor akan
                langsung di-notifikasi ke Telegram.
              </p>
            </Field>

            <Field
              label="Chat ID Telegram (tujuan notifikasi)"
              help="Isi dengan angka ID chat tujuan. Bisa lebih dari satu, pisah dengan koma.
                    Kosongkan untuk memakai Chat ID bawaan. Tidak tahu cara dapat Chat ID?
                    Lihat panduan di bawah (tombol hijau)."
            >
              <input
                value={(config.chatIds || []).join(", ")}
                onChange={(e) => set("chatIds", e.target.value)}
                placeholder="Contoh: -1004367839725 atau 857988821"
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
              />
            </Field>

            <Field
              label="Batas 'EA Berhenti Lapor' (menit)"
              help="Berapa menit tanpa data EA dianggap berhenti. Default 5 menit."
            >
              <input
                type="number"
                min="1"
                value={config.staleMinutes}
                onChange={(e) => set("staleMinutes", e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <button
                type="button"
                onClick={() => set("alertOnStale", !config.alertOnStale)}
                className={`px-3 py-2 rounded-lg border text-[11px] font-mono text-left ${
                  config.alertOnStale
                    ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-300"
                    : "bg-[#05080F] border-[#1a2332] text-white/50"
                }`}
              >
                {config.alertOnStale ? "✅" : "⬜"} Notif saat EA berhenti
              </button>
              <button
                type="button"
                onClick={() => set("alertOnRecover", !config.alertOnRecover)}
                className={`px-3 py-2 rounded-lg border text-[11px] font-mono text-left ${
                  config.alertOnRecover
                    ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-300"
                    : "bg-[#05080F] border-[#1a2332] text-white/50"
                }`}
              >
                {config.alertOnRecover ? "✅" : "⬜"} Notif saat EA pulih
              </button>
            </div>

            <Field
              label="Ulang peringatan setiap (menit)"
              help="Kalau EA terus berhenti, berapa menit sekali peringatan diulang. 0 = sekali saja."
            >
              <input
                type="number"
                min="0"
                value={config.reAlertMinutes}
                onChange={(e) => set("reAlertMinutes", e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
              />
            </Field>

            <Field label="Laporan Harian (Post-Mortem)">
              <Toggle
                checked={config.dailyPostMortem}
                onChange={(v) => set("dailyPostMortem", v)}
                label="laporan ringkasan tiap jam 05:00"
              />
            </Field>

            <div className="flex gap-3 mt-6">
              <button
                onClick={save}
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-sky-600 text-white font-mono text-xs font-bold hover:bg-sky-500 disabled:opacity-40 transition-colors"
              >
                {saving ? "Menyimpan..." : "💾 Simpan Pengaturan"}
              </button>
              <button
                onClick={sendTest}
                disabled={testing}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white font-mono text-xs font-bold hover:bg-emerald-500 disabled:opacity-40 transition-colors"
              >
                {testing ? "Mengirim..." : "📨 Kirim Notifikasi Uji"}
              </button>
            </div>
          </div>

          {/* ── KANAN: STATUS & RIWAYAT ── */}
          <div className="space-y-5">
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
              <h2 className="text-sm font-bold font-mono text-emerald-400 mb-4">📡 Status Akun</h2>
              <p className="text-[11px] text-white/50 mb-3">
                Pemeriksaan terakhir: {status?.lastCheckAt ? new Date(status.lastCheckAt).toLocaleString("id-ID") : "belum berjalan"}.
                Akun <span className="text-amber-400">berhenti lapor</span>: <b>{staleAccounts.length}</b>
              </p>
              {(status?.accounts || []).length === 0 ? (
                <p className="text-white/50 text-xs font-mono">Belum ada akun EA terdaftar.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {(status?.accounts || []).map((a) => (
                    <div key={a.accountId} className="flex items-center justify-between bg-[#05080F] border border-[#161d2b] rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-white/80 truncate">{a.label || a.accountId}</div>
                        <div className="text-[10px] font-mono text-white/50">
                          {a.accountId} · {a.broker || "-"} {a.symbol || ""}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        {a.netStatus === "stale" ? (
                          <span className="text-[10px] font-mono text-amber-400">🔴 {a.ageMinutes} mnt lalu</span>
                        ) : a.netStatus === "online" ? (
                          <span className="text-[10px] font-mono text-emerald-400">🟢 online</span>
                        ) : (
                          <span className="text-[10px] font-mono text-white/50">⚪ belum kirim</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
              <h2 className="text-sm font-bold font-mono text-amber-400 mb-4">📜 Riwayat Notifikasi</h2>
              {log.length === 0 ? (
                <p className="text-white/50 text-xs font-mono">Belum ada notifikasi terkirim.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {log.slice().reverse().map((entry, i) => (
                    <div key={i} className="bg-[#05080F] border border-[#161d2b] rounded-lg px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono text-white/50">
                          {new Date(entry.ts).toLocaleString("id-ID")}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-white/50">
                          {entry.type === "stale" ? "🔴 berhenti" : entry.type === "recover" ? "🟢 pulih" : "✅ uji"}
                        </span>
                      </div>
                      {entry.label && <div className="text-[11px] font-mono text-white/70 mt-1">{entry.label}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── PANDUAN LENGKAP (AWAM) ── */}
        <div className="mt-8">
          <button
            onClick={() => setShowGuide(!showGuide)}
            className="w-full bg-emerald-900/20 border border-emerald-700/30 rounded-xl px-5 py-4 text-left hover:bg-emerald-900/30 transition-colors"
          >
            <span className="text-sm font-bold font-mono text-emerald-300">
              {showGuide ? "▾ Sembunyikan Panduan Lengkap" : "▸ Buka Panduan Lengkap (untuk pemula)"}
            </span>
          </button>
          {showGuide && (
            <div className="bg-[#0A0F1A] border border-emerald-900/30 rounded-xl p-6 mt-2 space-y-6 text-sm leading-relaxed text-white/80">
              <section>
                <h3 className="text-emerald-400 font-bold font-mono mb-2">📱 Cara Membuat Chat ID Telegram (Langkah Demi Langkah)</h3>
                <p className="mb-3">Chat ID adalah "nomor alamat" chat di Telegram tempat notifikasi dikirim. Ada 2 cara:</p>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-[#05080F] border border-[#1a2332] rounded-lg p-4">
                    <div className="font-bold text-white mb-2 text-xs font-mono">CARA 1 — Notifikasi ke Diri Sendiri (paling mudah)</div>
                    <ol className="list-decimal ml-5 space-y-1.5 text-xs text-white/70">
                      <li>Buka aplikasi <b>Telegram</b> di HP atau komputer.</li>
                      <li>Cari bot bernama <b>@userinfobot</b> (ketik di kolom pencarian Telegram: "userinfobot").</li>
                      <li>Tekan tombol <b>Start</b> atau kirim pesan <b>/start</b>.</li>
                      <li>Bot akan membalas dengan informasi akun kamu. Cari baris <b>"Id"</b> — itulah Chat ID kamu.</li>
                      <li>Salin angka tersebut, tempel ke kolom <b>Chat ID Telegram</b> di halaman ini.</li>
                      <li>Tekan <b>Kirim Notifikasi Uji</b> untuk memastikan berhasil.</li>
                    </ol>
                  </div>
                  <div className="bg-[#05080F] border border-[#1a2332] rounded-lg p-4">
                    <div className="font-bold text-white mb-2 text-xs font-mono">CARA 2 — Notifikasi ke Grup (untuk tim/beberapa orang)</div>
                    <ol className="list-decimal ml-5 space-y-1.5 text-xs text-white/70">
                      <li>Buat grup baru di Telegram (misal: "Notifikasi Trading").</li>
                      <li>Masukkan bot Command Center ke grup (nama bot: tanya penjual/petunjuk instalasi).</li>
                      <li>Kirim pesan apa saja di grup (misal: "test").</li>
                      <li>Buka <b>@userinfobot</b> di chat pribadi, kirim <b>/start</b>.</li>
                      <li>Bot menampilkan Id grup kamu — biasanya angka negatif (contoh: <b>-1001234567890</b>).</li>
                      <li>Salin angka tersebut (termasuk tanda minus), tempel ke kolom Chat ID.</li>
                      <li>Tekan <b>Kirim Notifikasi Uji</b>.</li>
                    </ol>
                  </div>
                </div>
                <p className="text-[11px] text-amber-400/80 mt-3">
                  ⚠️ Penting: Chat ID grup selalu diawali tanda minus (-100...). Chat ID pribadi biasanya angka positif.
                  Kalau notifikasi uji tidak masuk, periksa kembali angka & tanda minusnya.
                </p>
              </section>

              <section>
                <h3 className="text-emerald-400 font-bold font-mono mb-2">🔧 Cara Mengisi Setiap Kolom</h3>
                <table className="w-full text-xs border border-[#1a2332] rounded-lg overflow-hidden">
                  <thead className="bg-[#05080F]">
                    <tr className="text-left text-white/60 font-mono">
                      <th className="px-3 py-2 border-b border-[#1a2332]">Kolom</th>
                      <th className="px-3 py-2 border-b border-[#1a2332]">Isi Dengan</th>
                      <th className="px-3 py-2 border-b border-[#1a2332]">Contoh</th>
                    </tr>
                  </thead>
                  <tbody className="text-white/70">
                    <tr>
                      <td className="px-3 py-2 border-b border-[#161d2b] font-mono">Status Monitoring</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">Biarkan AKTIF (hijau)</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">AKTIF</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 border-b border-[#161d2b] font-mono">Chat ID Telegram</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">Angka ID dari @userinfobot. Bisa lebih dari satu (pisah koma).</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">-1004367839725, 857988821</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 border-b border-[#161d2b] font-mono">Batas EA Berhenti Lapor</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">Menit toleransi. 5 = wajar, 10 = santai, 3 = ketat.</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">5</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 border-b border-[#161d2b] font-mono">Ulang peringatan</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">60 = ingatkan tiap jam kalau masih mati. 0 = cukup sekali.</td>
                      <td className="px-3 py-2 border-b border-[#161d2b]">60</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono">Laporan Harian</td>
                      <td className="px-3 py-2">AKTIF = terima ringkasan trading tiap jam 05:00 pagi.</td>
                      <td className="px-3 py-2">AKTIF</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section>
                <h3 className="text-emerald-400 font-bold font-mono mb-2">❓ Yang Sering Ditanyakan</h3>
                <div className="space-y-3">
                  <div>
                    <p className="font-bold text-white text-xs font-mono">Q: Notifikasi uji tidak masuk ke Telegram. Kenapa?</p>
                    <p className="text-xs text-white/60">1) Periksa Chat ID (angka & tanda minus). 2) Pastikan bot Command Center sudah pernah di-Start / ditambahkan ke grup. 3) Tekan "Kirim Notifikasi Uji" lagi setelah menyimpan.</p>
                  </div>
                  <div>
                    <p className="font-bold text-white text-xs font-mono">Q: Apakah saya perlu mengatur cron job / server?</p>
                    <p className="text-xs text-white/60">Tidak. Semua berjalan otomatis di dalam Command Center selama server hidup. Halaman ini satu-satunya yang perlu diisi.</p>
                  </div>
                  <div>
                    <p className="font-bold text-white text-xs font-mono">Q: Kenapa ada akun bertanda "berhenti lapor"?</p>
                    <p className="text-xs text-white/60">Berarti EA di MT5 tidak mengirim data selama melebihi batas menit. Cek: MT5 masih terbuka? EA masih terpasang di chart? Koneksi internet VPS/PC stabil?</p>
                  </div>
                  <div>
                    <p className="font-bold text-white text-xs font-mono">Q: Saya ganti nomor/chat tujuan, kapan berlaku?</p>
                    <p className="text-xs text-white/60">Segera setelah menekan "Simpan Pengaturan" — tidak perlu restart apa pun.</p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
      {!embedded && <GlobalFooter />}
    </div>
  );
}