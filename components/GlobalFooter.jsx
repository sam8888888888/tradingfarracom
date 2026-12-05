"use client";
import { useEffect, useState } from "react";

// Badge role (dipindah dari GlobalHeader — 5 Des 2026, permintaan Boss)
const ROLE_BADGE = {
  admin: { label: "Super User", className: "bg-amber-500/15 text-amber-400 border border-amber-500/30" },
  sekretaris: { label: "Sekretaris", className: "bg-sky-500/15 text-sky-400 border border-sky-500/30" },
  investor: { label: "Investor", className: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" },
  guest: { label: "Guest", className: "bg-white/10 text-white/70 border border-white/10" },
};

export default function GlobalFooter() {
  const [settings, setSettings] = useState(null);
  const [me, setMe] = useState(null);

  useEffect(() => {
    fetch("/api/settings")
      .then(r => r.json())
      .then(d => setSettings(d))
      .catch(() => {});
    // role + username dari sesi aktif (401 = belum login → baris akun disembunyikan)
    fetch("/api/auth/me")
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && d.role && setMe(d))
      .catch(() => {});
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const year        = settings?.footerYear    || new Date().getFullYear();
  const companyName = settings?.companyName   || "PT. SAM Capital Group";
  const city        = settings?.companyCity   || "Kuala Lumpur";
  const country     = settings?.companyCountry|| "Malaysia";

  return (
    <footer className="border-t border-[#0d1420] bg-[#060910] py-3 px-6 mt-auto">
      <div className="flex flex-col items-center gap-1.5 text-[10px] font-mono text-white/50">
        {/* BARIS AKUN — badge role + Log Out (pindahan dari header) */}
        {me && (
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-flex text-[9px] uppercase tracking-wider px-2 py-1 rounded font-mono ${ROLE_BADGE[me.role]?.className || ROLE_BADGE.guest.className}`}>
              {ROLE_BADGE[me.role]?.label || me.role}
            </span>
            <span className="text-white/40">{me.username}</span>
            <button
              onClick={handleLogout}
              className="text-[10px] text-white/70 hover:text-red-400 transition-colors font-mono uppercase tracking-wide border border-white/10 rounded-md px-2.5 py-1 hover:border-red-500/40 hover:bg-red-500/5"
            >
              Log Out
            </button>
          </div>
        )}

        {/* Kiri: Copyright — hanya nama perusahaan (white label) */}
        <span>© {year} {companyName}. All rights reserved.</span>

        {/* JEJAK PEMBUAT (5 Agu 2026, permintaan Boss — WAJIB, anti-ubah):
            Identitas TheDonLabs selalu tampil walau white label. HARDCODED di
            komponen — TIDAK bisa diubah dari Settings/Branding (user nakal).
            Teks resmi: "Designed and Developed by TheDonLabs.com" (5 Agu 2026). */}
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          <span>
            Designed and Developed by{" "}
            <a
              href="https://www.thedonlabs.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-400/80 hover:text-amber-300 underline decoration-dotted underline-offset-2 transition-colors"
            >
              TheDonLabs.com
            </a>
          </span>
          <span className="text-white/25">·</span>
          <span>Made with Love in Surabaya, Indonesia 🇮🇩</span>
        </div>
      </div>
    </footer>
  );
}
