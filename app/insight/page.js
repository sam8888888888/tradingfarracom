import { headers } from "next/headers";
import InsightClient from "./InsightClient";

export const metadata = {
  title: "Insight — Command Center",
};

/**
 * INSIGHT — menu BARU (5 Des 2026, permintaan Boss).
 * Tab 1: P&L Explain (#1) · Tab 2: Komentar AI (#5).
 * Menyusul: Simulasi (#2), VaR (#3), Stress Test (#4) — semua tab di
 * halaman ini. Halaman lain TIDAK disentuh.
 */
export default async function InsightPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <InsightClient role={role} />;
}
