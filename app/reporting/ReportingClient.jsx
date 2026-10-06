/**
 * app/reporting/ReportingClient.jsx
 * REPORTING — (2 Sep 2026, permintaan Boss)
 * Menu utama ringkas: SATU menu "Reporting" di header, isinya TAB:
 *   [📊 Summary] [📄 Reports]
 * Pola tab mengikuti Settings (bukan dropdown — Boss: dropdown tidak muncul
 * di Google Chrome). Summary bisa dilihat semua role login; Reports
 * admin/sekretaris saja (tab disembunyikan utk role lain).
 *
 * Halaman lama /summary & /reports tetap ada (akses URL langsung),
 * tapi tidak lagi jadi menu utama terpisah.
 */
"use client";

import { useState } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";
import RingkasanClient from "@/app/ringkasan/RingkasanClient";
import LaporanClient from "@/app/laporan/LaporanClient";

const IS_STAFF = ["admin", "sekretaris"];

export default function ReportingClient({ role }) {
  const isStaff = IS_STAFF.includes(role);
  // Tab default: Summary utk semua; kalau staff bisa pilih Reports.
  const [tab, setTab] = useState("summary");

  const tabs = [
    { key: "summary", label: "📊 Summary", show: true },
    { key: "reports", label: "📄 Reports", show: isStaff },
  ].filter((t) => t.show);

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col">
      <GlobalHeader role={role} />
      <main className="flex-1 w-full">
        {/* ── TAB BAR (pola Settings) ── */}
        <div className="border-b border-[#1a2332] bg-[#080C14]">
          <div className="px-4 md:px-6 pt-4 pb-0 max-w-7xl mx-auto w-full">
            <h1 className="text-white text-lg md:text-xl font-bold font-mono mb-1">Reporting</h1>
            <p className="text-white/40 text-[11px] font-mono mb-4">
              Ringkasan eksekutif & laporan performa — semua dalam satu tempat.
            </p>
            <div className="flex gap-2 flex-wrap">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`px-4 py-2.5 text-xs font-mono transition-colors border-b-2 -mb-px ${
                    tab === t.key
                      ? "border-amber-500 text-amber-400 font-bold"
                      : "border-transparent text-white/60 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── KONTEN TAB ── */}
        <div className="bg-[#05080F]">
          {tab === "summary" && <RingkasanClient role={role} embedded />}
          {tab === "reports" && isStaff && <LaporanClient role={role} embedded />}
        </div>
      </main>
      <GlobalFooter />
    </div>
  );
}
