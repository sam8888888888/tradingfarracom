"use client";
import { useEffect, useState } from "react";

export default function GlobalFooter() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    fetch("/api/settings")
      .then(r => r.json())
      .then(d => setSettings(d))
      .catch(() => {});
  }, []);

  const year        = settings?.footerYear    || new Date().getFullYear();
  const companyName = settings?.companyName   || "PT. SAM Capital Group";
  const city        = settings?.companyCity   || "Kuala Lumpur";
  const country     = settings?.companyCountry|| "Malaysia";

  return (
    <footer className="border-t border-[#0d1420] bg-[#060910] py-3 px-6 mt-auto">
      <div className="flex flex-col items-center gap-1.5 text-[10px] font-mono text-white/40">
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
