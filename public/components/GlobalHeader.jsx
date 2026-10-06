"use client";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
const ROLE_BADGE = {
  admin: { label: "🔓 Super User", className: "bg-amber-500/15 text-amber-400" },
  sekretaris: { label: "📋 Sekretaris", className: "bg-sky-500/15 text-sky-400" },
  guest: { label: "👁 Guest", className: "bg-white/10 text-white/70" },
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
const WORLD_CLOCKS = [
  { tz: "Australia/Sydney", label: "Sydney", session: { start: 7, end: 16 } },
  { tz: "Asia/Tokyo", label: "Tokyo", session: { start: 9, end: 18 } },
  { tz: "Asia/Jakarta", label: "Jakarta", session: null },
  { tz: "Asia/Singapore", label: "Singapore", session: null },
  { tz: "Europe/London", label: "London", session: { start: 8, end: 17 } },
  { tz: "America/New_York", label: "New York", session: { start: 8, end: 17 } },
];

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

function getZonedHour(tz) {
  try {
    const raw = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    return parseInt(raw, 10) % 24;
  } catch {
    return null;
  }
}

function getSessionStatus(tz, session) {
  if (!session) return null;
  const hour = getZonedHour(tz);
  if (hour === null) return null;
  const active = hour >= session.start && hour < session.end;
  let subLabel;
  if (active) {
    const hoursLeft = session.end - hour;
    subLabel = `Tutup ~${hoursLeft}j lagi`;
  } else {
    const hoursUntil = hour < session.start ? session.start - hour : 24 - hour + session.start;
    subLabel = `Buka ~${hoursUntil}j lagi`;
  }
  return { active, subLabel };
}

function WorldClockBar() {
  // Tick tiap detik supaya jam berjalan live tanpa perlu refresh halaman.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 px-4 md:px-6 py-2 border-b border-[#0d1420] bg-[#060910]">
      {WORLD_CLOCKS.map((c) => {
        const timeStr = getZonedTimeStr(c.tz);
        const sess = getSessionStatus(c.tz, c.session);
        return (
          <div
            key={c.tz}
            className="flex flex-col items-center justify-center rounded-lg bg-[#0A0F1A] border border-[#1a2332] py-1.5 px-1 min-w-0"
          >
            <span className="text-[9px] uppercase tracking-wider text-white/50 font-mono truncate w-full text-center">
              {c.label}
            </span>
            <span className="text-xs sm:text-sm md:text-base font-bold font-mono text-white tabular-nums">
              {timeStr}
            </span>
            {sess && (
              <span
                className={`text-[8px] sm:text-[9px] font-mono mt-0.5 text-center leading-tight ${
                  sess.active ? "text-emerald-400" : "text-white/40"
                }`}
              >
                {sess.active ? "🟢 Aktif" : "⚫ Tutup"} · {sess.subLabel}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function GlobalHeader({ role }) {
  const router = useRouter();
  const pathname = usePathname();
  const [zones, setZones] = useState([]);
  const [settings, setSettings] = useState(null);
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
    ...zones.map((z) => ({ href: `/kinerja/${z.value}`, label: `Kinerja: ${z.label}`, show: true })),
    { href: "/ringkasan", label: "Ringkasan", show: true },
    { href: "/laporan", label: "Laporan", show: role === "admin" || role === "sekretaris" },
    { href: "/pengaturan", label: "⚙ Pengaturan", show: role === "admin" },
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
            <div className="h-12 w-12 rounded bg-white/5 flex items-center justify-center text-white/30 text-[10px] font-mono">
              LOGO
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
      <WorldClockBar />

      {/* ── BARIS 3 — NAVIGASI ── */}
      <div className="flex items-center justify-between px-6 py-2.5">
        <nav className="flex gap-1 text-xs flex-wrap">
          {navLinks.map((link) => {
            const active = isActive(link);
            return (
              <a
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded transition-colors font-mono ${
                  active
                    ? "bg-emerald-500/15 text-emerald-400 font-bold"
                    : "text-white hover:text-emerald-300 hover:bg-white/5"
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>
        <div className="flex items-center gap-4">
          <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded font-mono ${badge.className}`}>
            {badge.label}
          </span>
          <button onClick={handleLogout} className="text-xs text-white/70 hover:text-red-400 transition-colors font-mono">
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
