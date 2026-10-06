import { headers } from "next/headers";
import FleetGrid from "@/components/FleetGrid";

/**
 * PERFORMANCE PAGE — English route (white label).
 * Sama persis dengan /kinerja/[zone] lama, hanya path-nya English.
 * zoneValue bisa: zona geografis (uk/euro/usa/asia) ATAU kelompok
 * khusus "cent" / "propfirm" (FIX 3 Agu 2026 — 3 kelompok akun).
 */
export default async function PerformanceZonePage({ params }) {
  const role = headers().get("x-user-role") || "guest";
  const zoneValue = params.zone;
  return <FleetGrid zoneValue={zoneValue} role={role} />;
}
