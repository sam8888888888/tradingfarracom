"use client";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
const ROLE_BADGE = {
  admin: { label: "Super User", className: "bg-amber-500/15 text-amber-400 border border-amber-500/30" },
  sekretaris: { label: "Sekretaris", className: "bg-sky-500/15 text-sky-400 border border-sky-500/30" },
  guest: { label: "Guest", className: "bg-white/10 text-white/70 border border-white/10" },
};

/**
 * FIX (13 Jul 2026, atas permintaan Boss — tambah Jam Sesi Pasar Dunia):
 * 1. Baris baru di bawah header institusi: 6 jam kota berjejer
 *    (Sydney, Tokyo, Jakarta, Singapore, London, New York), update tiap
 *    detik, timezone-aware pakai Intl.DateTimeFormat + IANA timezone DB
 *    (otomatis akurat DST, TIDAK ADA tabel manual kapan pindah musim).
 * 2. Badge sesi trading (🟢 Aktif / ⚫ Tutup) HANYA untuk 4 sesi resmi
 *    forex: Sydney, Tokyo, London, New York. Jakarta & Singapore murni
 *    jam referensi pribadi Boss, TANPA badge sesi (sesuai keputusan
 *    eksplisit: "SG dan ID memang ga ada, itu untuk patokan saya aja").
 * 3. Grid jam responsive: 3 kolom x 2 baris di HP, 6 kolom sejajar di
 *    layar lebar (sm: ke atas) — ukuran font menyesuaikan otomatis.
 * 4. Menu nav dirombak urutan & isi (atas permintaan Boss, 13 Jul 2026):
 *    HOME → Kinerja per Zona → Ringkasan → Laporan → Pengaturan.
 *    - "HOME" (baru) → /home, link logo & judul diarahkan ke /home juga
 *      (sebelumnya ke /ringkasan).
 *    - "Pengaturan" sekarang 1 pintu masuk (/pengaturan) yang di
 *      dalamnya menggabungkan Admin Area + User + Header/Branding lama
 *      — bukan 3 link nav terpisah lagi. Admin-only.
 *    - "Laporan" tetap admin+sekretaris, sekarang menuju /laporan
 *      (versi baru, gabungan grafik historis+live + filter Zona/Broker).
 *    - Menu "Grafik" (dulu /admin/chart) DIHAPUS dari nav — isinya
 *      dipindah ke Ringkasan (live) & Laporan (historis+hybrid).
 * Route lama (/admin, /admin/settings, /admin/users, /admin/reports,
 * /admin/chart) SENGAJA belum dihapus dari server — dibiarkan aktif di
 * belakang layar sampai versi baru terverifikasi jalan semua.
 */

// Sesi trading resmi forex — HANYA 4 kota ini yang dapat badge Aktif/Tutup.
// Jam start/end dalam WAKTU LOKAL kota ybs (bukan UTC), standar umum pasar.
// FIX (3 Agu 2026, atas permintaan Boss — bug jam): perhitungan pindah ke
// presisi MENIT (bukan jam integer). Sebelumnya jam 10:50 Tokyo dihitung
// 18-10=8 → "Tutup ~8j lagi", padahal 18:00-10:50 = 7j10m. Menyesatkan.
// FIX (5 Agu 2026, keputusan Boss — home base): urutan World Clock =
// HOME BASE (default Jakarta, bisa diganti sesuai timezone user/pembeli
// via Settings → Branding), lalu Singapore, Sydney, Tokyo, London, NY.
function buildWorldClocks(homebase) {
  const home = {
    tz:        (homebase && homebase.tz)       || "Asia/Jakarta",
    label:     (homebase && homebase.label)    || "Jakarta",
    session:   null,
    isHomeBase: true,
  };
  return [
    home,
    { tz: "Asia/Singapore",      label: "Singapore", session: null },
    { tz: "Australia/Sydney",    label: "Sydney",    session: { start: 7,  end: 16 } },
    { tz: "Asia/Tokyo",          label: "Tokyo",     session: { start: 9,  end: 18 } },
    { tz: "Europe/London",       label: "London",    session: { start: 8,  end: 17 } },
    { tz: "America/New_York",    label: "New York",  session: { start: 8,  end: 17 } },
  ];
}

function getZonedTimeStr(tz) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return "--:--:--";
  }
}

// Ambil jam+menit lokal kota (presisi menit untuk hitung sisa waktu sesi)
function getZonedHourMinute(tz) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value || "0";
    return { h: parseInt(get("hour"), 10) % 24, m: parseInt(get("minute"), 10) };
  } catch {
    return null;
  }
}

function getSessionStatus(tz, session) {
  if (!session) return null;
  const hm = getZonedHourMinute(tz);
  if (!hm) return null;
  const nowMin = hm.h * 60 + hm.m;
  const startMin = session.start * 60;
  const endMin = session.end * 60;
  const active = nowMin >= startMin && nowMin < endMin;

  let subLabel;
  if (active) {
    const minsLeft = endMin - nowMin;
    const hLeft = Math.floor(minsLeft / 60);
    const mLeft = minsLeft % 60;
    subLabel = `Closes in ~${hLeft}h ${mLeft}m`;
  } else {
    const minsUntil = nowMin < startMin ? startMin - nowMin : 24 * 60 - nowMin + startMin;
    const hUntil = Math.floor(minsUntil / 60);
    const mUntil = minsUntil % 60;
    subLabel = `Opens in ~${hUntil}h ${mUntil}m`;
  }
  return { active, subLabel };
}

function WorldClockBar({ clocks }) {
  // Tick tiap detik supaya jam berjalan live tanpa perlu refresh halaman.
  const [, setTick] = useState(0);
  // FIX HYDRATION (4 Des 2026): jam & status sesi dihitung dari new Date() saat
  // render → HTML server ≠ HTML browser → React error #425/#418/#423 dan isi
  // header "muncul lalu hilang". Render placeholder dulu, isi setelah mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    // FIX (3 Agu 2026, atas permintaan Boss): lebar bar jam dikurangi 25%
    // (gap 2→1.5, padding py-2→py-1.5, teks lebih kecil) supaya header
    // tidak terlalu tinggi/lebar — semua jam tetap dalam satu baris.
    // FIX (5 Agu 2026, keputusan Boss): HOME BASE (kota pertama) diberi
    // warna oranye gelap; jam sesi aktif tetap hijau terang.
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 px-3 md:px-5 py-1.5 border-b border-[#0d1420] bg-[#060910]">
      {(clocks || []).map((c) => {
        const timeStr = mounted ? getZonedTimeStr(c.tz) : "--:--:--";
        const sess = mounted ? getSessionStatus(c.tz, c.session) : null;
        const home = c.isHomeBase;
        return (
          <div
            key={c.tz}
            className={`flex flex-col items-center justify-center rounded-lg border py-1 px-1 min-w-0 ${
              home ? "bg-orange-950/40 border-orange-900/70" : "bg-[#0A0F1A] border-[#1a2332]"
            }`}
          >
            <span className={`text-[10px] uppercase tracking-wider font-mono truncate w-full text-center ${home ? "text-orange-500/90" : "text-white/50"}`}>
              {c.label}{home ? " ★" : ""}
            </span>
            <span className={`text-[11px] sm:text-xs md:text-sm font-bold font-mono tabular-nums ${home ? "text-orange-400" : "text-white"}`}>
              {timeStr}
            </span>
            {sess && (
              <span
                className={`text-[10px] sm:text-[10px] font-mono mt-0.5 text-center leading-tight ${
                  sess.active ? "text-emerald-400" : "text-white/50"
                }`}
              >
                {sess.active ? "🟢 Open" : "⚫ Closed"} · {sess.subLabel}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// FIX (11 Agu 2026, permintaan Boss — icon bendera zona di menu):
// Ganti EMOJI → GAMBAR PNG lokal (public/flags/) karena emoji bendera
// tidak dirender di Android/Windows (muncul sebagai huruf GB/EU/US/JP).
// ASIA diwakili Jepang (jp.png). Path di /flags/ (Next.js public).
const ZONE_FLAGS = {
  uk: "/flags/gb.png",
  euro: "/flags/eu.png",
  eu: "/flags/eu.png",
  usa: "/flags/us.png",
  us: "/flags/us.png",
  asia: "/flags/jp.png",
};

// KOREKSI (2 Sep 2026, Boss: "SAYA TIDAK MAU ADA MENU DROPDOWN"):
// fungsi NavDropdown DIHAPUS — semua menu kini link tunggal; konten
// gabungan (Summary/Reports, Crypto/Wealth/Presentasi dll) ditampung
// sebagai TAB DI DALAM halaman masing-masing (pola Settings).

export default function GlobalHeader({ role }) {
  const router = useRouter();
  const pathname = usePathname();
  const [zones, setZones] = useState([]);
  const [settings, setSettings] = useState(null);
  // FIX (24 Agu 2026, permintaan Boss — header mobile friendly):
  // hamburger menu di layar kecil (< md); desktop tetap satu baris.
  const [mobileOpen, setMobileOpen] = useState(false);
  // FIX (24 Agu 2026, Item 3 white-label — setup wizard):
  // kalau instance belum setup (admin/lisensi/nama), arahkan ke /setup.
  useEffect(() => {
    if (pathname === "/setup" || pathname === "/login") return;
    fetch("/api/setup/status")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.setup && !d.setup.done) router.replace("/setup");
      })
      .catch(() => {});
  }, [pathname, router]);
  // Tutup panel mobile setiap pindah halaman (pathname berubah)
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    fetch("/api/zones")
      .then((res) => res.json())
      .then((data) => setZones(data.zones || []))
      .catch(() => {});
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => setSettings(data.settings))
      .catch(() => {});
  }, []);
  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  const navLinks = [
    { href: "/home", label: "🏠 Home", show: true, exact: true },
    // FIX (3 Agu 2026, atas permintaan Boss — menu lebih pendek):
    // kata "Performance:" DIHAPUS — cukup nama zona saja. User sudah
    // paham maksudnya. CENT & PROPFIRM huruf kapital penuh.
    // FIX (11 Agu 2026, permintaan Boss — icon bendera zona):
    // UK → 🇬🇧, EU → 🇪🇺, US → 🇺🇸, ASIA → 🇯🇵 (diwakili Jepang).
    // Pakai GAMBAR PNG (/flags/*.png) karena emoji bendera tidak
    // muncul di Android/Windows (cuma huruf GB/EU/US/JP).
    // flag = path gambar; label tetap teks; dirender <img> di bawah.
    ...zones.map((z) => ({
      href: `/performance/${z.value}`,
      flag: ZONE_FLAGS[z.value] || null,
      label: z.label.toUpperCase(),
      show: true,
    })),
    { href: "/performance/cent", label: "💵 Cent", show: true },
    { href: "/performance/propfirm", label: "🏦 Propfirm", show: true },
    // FIX (2 Sep 2026, permintaan Boss): menu REPORTING — SATU menu utama,
    // isinya TAB Summary & Reports DI DALAM halaman /reporting (pola Settings,
    // BUKAN dropdown — Boss: dropdown tidak muncul di Google Chrome).
    { href: "/reporting", label: "📊 Reporting", show: true },
    // FIX (2 Sep 2026, permintaan Boss — Roadmap Trading):
    // Menu ROADMAP — peta perjalanan & proyeksi skenario global (Fase 1 GOLD
    // pertama). Boleh dilihat admin/sekretaris/INVESTOR (user biasa) — guest
    // TIDAK. Hanya admin & sekretaris yang bisa ubah parameter.
    { href: "/roadmap", label: "🗺 Roadmap", show: role === "admin" || role === "sekretaris" || role === "investor" },
    // FIX (24 Agu 2026, permintaan Boss — Summary & Cockpit digabung):
    // konten Cockpit (KPI eksekutif, equity curve, leaderboard) sudah
    // dipindah ke Summary. Menu Cockpit dihapus; /cockpit redirect ke
    // /summary.
    // FIX (11 Agu 2026, atas permintaan Boss): halaman Audit Trading baru
    // — riwayat per-transaksi EA (alasan close, slippage per order).
    // Sejajar menu utama, setelah Summary.
    { href: "/audit-trading", label: "📜 Audit Trade", show: role === "admin" || role === "sekretaris" },
    // FIX (24 Agu 2026, permintaan Boss): menu Calendar DIHAPUS dari
    // header — isinya (event ekonomi) sudah tampil di Home (TradingView
    // CalendarWidget + EA feeder). Halaman /calendar tetap ada di
    // belakang layar (URL langsung), hanya tidak lagi di navigasi.
    { href: "/control", label: "🎛 Control EA", show: role === "admin" || role === "sekretaris" },
    { href: "/risk", label: "🛡 Risk", show: role === "admin" || role === "sekretaris" },
    // FIX (2 Sep 2026, KOREKSI Boss — Vault BUKAN dropdown): menu Vault
    // cukup SATU link ke /vault — di DALAM halaman vault ada tab
    // Crypto & Wealth (pola Settings, BUKAN dropdown). Route /wealth
    // di-redirect ke /vault. Wealth bukan lagi menu terpisah.
    { href: "/vault", label: "💰 Vault", show: role === "admin" || role === "sekretaris" },
    // FIX (2 Sep 2026, KOREKSI Boss — TIDAK MAU DROPDOWN SAMA SEKALI):
    // menu INVESTOR cukup SATU link ke /investor — Presentasi (dulu item
    // dropdown) pindah jadi TAB di dalam Vault (satu grup Crypto/Wealth).
    { href: "/investor", label: "🏦 INVESTOR", show: role === "admin" || role === "sekretaris" || role === "investor" },
    // FIX (24 Agu 2026, permintaan Boss): menu Analytics DIHAPUS dari
    // header — isinya sudah terwakili (Summary: KPI/leaderboard; Reports:
    // laporan terjadwal; Risk: broker health). Halaman /analytics tetap
    // ada via URL langsung.
    // FIX (24 Agu 2026, permintaan Boss — Exposure digabung ke Risk):
    // Exposure kini menjadi section "Open Exposure" di dalam halaman
    // Risk (lebih cocok secara konsep — eksposur = inti risiko).
    // /exposure redirect ke /risk. Menu Exposure dihapus dari header.
    // FIX (24 Agu 2026, optimasi menu — permintaan Boss): menu Connect
    // DIHAPUS dari header — status koneksi broker kini ada di Settings
    // → tab "Connect" (supaya menu utama tidak kembar dengan
    // Performance & Infrastruktur).
    // FIX (24 Agu 2026, KOREKSI Boss — Connect BEDA TUJUAN): Connect
    // DIPULANGKAN jadi menu utama. Fungsinya mengawasi broker nakal
    // (rogue broker), ping server, dan status koneksi tiap broker —
    // bukan konfigurasi, jadi tidak cocok di dalam Settings.
    { href: "/connections", label: "🔌 Connect", show: role === "admin" || role === "sekretaris" },
    // FIX (11 Agu 2026, atas permintaan Boss): Contact Us dipindah ke
    // dalam Settings (tab) — menu utama tidak penuh.
    { href: "/settings", label: "⚙ Settings", show: role === "admin" },
  ].filter((l) => l.show);
  function isActive(link) {
    if (link.exact) return pathname === link.href;
    return pathname === link.href || pathname.startsWith(link.href + "/");
  }
  const badge = ROLE_BADGE[role] || ROLE_BADGE.guest;
  return (
    <header className="border-b border-[#1a2332] bg-[#080C14]">
      {/* ── BARIS 1 — HEADER INSTITUSI 3 KOLOM ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-3 md:gap-2 px-4
md:px-6 py-4 border-b border-[#0d1420]">
        {/* KIRI — Logo */}
        <a href="/home" className="flex items-center justify-center md:justify-start order-2 md:order-1 hover:opacity-80 transition-opacity" title="Kembali ke Beranda">
          {settings?.logoUrl ? (
            <img src={settings.logoUrl} alt="Logo" className="h-12 md:h-14 w-auto max-w-[180px] object-contain" />
          ) : (
            // FIX (24 Agu 2026, keputusan Boss — buyer trader bukan desainer):
            // kalau logo belum di-upload, tampilkan INISIAL NAMA dalam kotak
            // emas elegan (gaya Gmail/WhatsApp) — bukan placeholder "LOGO".
            <div className="h-12 w-12 rounded-xl bg-gradient-to-b from-[#f7e199] via-[#d4af37] to-[#a67c1f] flex items-center justify-center font-mono font-extrabold text-lg text-[#1a1403] shadow-md shadow-amber-900/30">
              {(() => {
                const name = settings?.companyName || settings?.headerTitle || "CC";
                return name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "CC";
              })()}
            </div>
          )}
        </a>
        {/* TENGAH — Judul, GOLD elegan, gaya Fortune 500 */}
        <a href="/home" className="text-center order-1 md:order-2 hover:opacity-90 transition-opacity" title="Kembali ke Beranda">
          <span
            className="font-mono text-xl md:text-2xl tracking-[0.15em] font-extrabold bg-clip-text text-transparent"
            style={{
              backgroundImage: "linear-gradient(180deg, #f7e199 0%, #d4af37 45%, #a67c1f 100%)",
              textShadow: "0 1px 2px rgba(0,0,0,0.4)",
              filter: "drop-shadow(0 0 6px rgba(212,175,55,0.25))",
            }}
          >
            {settings?.headerTitle || "COMMAND CENTER"}
          </span>
        </a>
        {/* KANAN — Info Institusi */}
        <div className="text-center md:text-right text-[11px] font-mono text-white/70 leading-relaxed order-3">
          {settings?.companyName && <div className="text-white font-semibold text-xs">{settings.companyName}</div>}
          {settings?.tagline && <div className="text-amber-400/90 italic">{settings.tagline}</div>}
          {settings?.address && <div className="whitespace-pre-line">{settings.address}</div>}
          <div className="flex justify-center md:justify-end gap-2 flex-wrap">
            {settings?.website && <span>{settings.website}</span>}
            {settings?.email && <span>· {settings.email}</span>}
            {settings?.phone && <span>· {settings.phone}</span>}
          </div>
        </div>
      </div>

      {/* ── BARIS 2 — JAM SESI PASAR DUNIA (BARU) ── */}
      <WorldClockBar clocks={buildWorldClocks(settings?.homebase)} />

      {/* ── BARIS 3 — NAVIGASI ── */}
      {/* FIX (24 Agu 2026, permintaan Boss — header MOBILE FRIENDLY):
          - Desktop (md+): menu satu baris seperti biasa (nowrap + overflow-x-auto untuk layar menengah).
          - Mobile (< md): tombol hamburger ☰ — klik buka panel vertikal penuh, tap-friendly,
            semua menu terlihat tanpa scroll horizontal. Panel auto tutup saat pindah halaman. */}
      <div className="flex items-center justify-between px-4 md:px-6 py-2.5">
        <div className="flex items-center gap-2">
          {/* Hamburger — hanya tampil di mobile */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-md border border-white/10 bg-white/5 text-white/80 hover:bg-white/10 transition-colors"
            aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={mobileOpen}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {mobileOpen ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
          {/* Nav desktop — FIX (25 Agu 2026, permintaan Boss — header lengkap):
              flex-wrap: kalau menu terlalu banyak untuk satu baris, menu
              pindah ke baris berikutnya — SEMUA menu tampak, tidak
              tersembunyi di overflow/scroll. */}
          <nav className="hidden md:flex flex-wrap gap-x-0.5 gap-y-1 text-[11px] items-center" style={{ WebkitOverflowScrolling: "touch" }}>
            {navLinks.map((link) => {
              const active = isActive(link);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`px-1.5 py-1.5 rounded transition-colors font-mono whitespace-nowrap text-center inline-flex items-center justify-center gap-1 flex-shrink-0 ${
                    active
                      ? "bg-emerald-500/15 text-emerald-400 font-bold"
                      : "text-white hover:text-emerald-300 hover:bg-white/5"
                  }`}
                  style={{ minWidth: "32px" }}
                >
                  {link.flag && (
                    <img
                      src={link.flag}
                      alt=""
                      className="inline-block rounded-[2px] object-cover"
                      style={{ width: "20px", height: "14px", objectFit: "cover" }}
                    />
                  )}
                  {link.label}
                </a>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className={`hidden md:inline-block text-[10px] uppercase tracking-wider px-2 py-1 rounded font-mono ${badge.className}`}>
            {badge.label}
          </span>
          <button onClick={handleLogout} className="text-xs text-white/70 hover:text-red-400 transition-colors font-mono uppercase tracking-wide border border-white/10 rounded-md px-2.5 py-1.5 hover:border-red-500/40 hover:bg-red-500/5">
            Log Out
          </button>
        </div>
      </div>

      {/* Panel menu mobile — muncul saat hamburger diklik */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#0d1420] bg-[#080C14] px-4 py-3">
          <div className="flex flex-col gap-0.5 max-h-[60vh] overflow-y-auto">
            {navLinks.map((link) => {
              const active = isActive(link);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-mono transition-colors ${
                    active ? "bg-emerald-500/15 text-emerald-400 font-bold" : "text-white/85 hover:bg-white/5"
                  }`}
                >
                  {link.flag && (
                    <img src={link.flag} alt="" className="inline-block rounded-[2px] object-cover" style={{ width: "20px", height: "14px", objectFit: "cover" }} />
                  )}
                  {link.label}
                  {active && <span className="ml-auto text-emerald-400">●</span>}
                </a>
              );
            })}
            <div className="mt-2 pt-2 border-t border-[#1a2332] flex items-center justify-between">
              <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded font-mono ${badge.className}`}>{badge.label}</span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
