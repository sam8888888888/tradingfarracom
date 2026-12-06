import { headers } from "next/headers";
import LaporanClient from "@/app/laporan/LaporanClient";

/**
 * REPORTS — (12 Okt 2026, permintaan Boss)
 * Dulu: tab "📄 Reports" di dalam /reporting. Sekarang: halaman & menu
 * sendiri, sejajar dengan Summary (bukan tab lagi).
 * Akses: admin & sekretaris saja — dikunci di middleware.js + menu sidebar.
 * LaporanClient dipakai non-embedded, jadi dia membawa Sidebar + footer sendiri.
 */
export const metadata = {
  title: "Reports — Command Center",
};

export default async function ReportsPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <LaporanClient role={role} />;
}
