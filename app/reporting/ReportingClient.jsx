/**
 * app/reporting/ReportingClient.jsx
 * SUMMARY — (12 Okt 2026, permintaan Boss)
 * Dulu: satu menu "Reporting" berisi 2 TAB [📊 Summary] [📄 Reports].
 * Sekarang: dua menu sidebar SEJAJAR — "Summary" (/reporting) dan
 * "Reports" (/reports). Halaman ini = Summary saja, tanpa tab bar.
 * Summary bisa dilihat semua role login (Reports khusus admin/sekretaris).
 */
"use client";

import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";
import RingkasanClient from "@/app/ringkasan/RingkasanClient";

export default function ReportingClient({ role }) {
  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F] flex flex-col">
      <Sidebar role={role} />
      <main className="flex-1 w-full">
        <div className="border-b border-[#1a2332] bg-[#080C14]">
          <div className="px-4 md:px-6 pt-4 pb-4 max-w-7xl mx-auto w-full">
            <h1 className="text-white text-lg md:text-xl font-bold font-mono mb-1">Summary</h1>
            <p className="text-white/50 text-[11px] font-mono">
              Ringkasan eksekutif performa trading. Laporan rinci ada di menu Reports.
            </p>
          </div>
        </div>
        <div className="bg-[#05080F]">
          <RingkasanClient role={role} embedded />
        </div>
      </main>
      <GlobalFooter />
    </div>
  );
}
