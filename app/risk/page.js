import { headers } from "next/headers";
import RiskClient from "./RiskClient";

/**
 * RISK CENTER — English route (white label).
 * Halaman baru (3 Agu 2026, atas permintaan Boss): pengamatan fokus
 * risiko, 3 kelompok akun (STANDARD / PROPFIRM / CENT), urutan adaptif.
 */
export default function RiskPage() {
  const role = headers().get("x-user-role") || "guest";
  return <RiskClient role={role} />;
}
