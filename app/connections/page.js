import { headers } from "next/headers";
import ConnectionsClient from "./ConnectionsClient";

/**
 * CONNECTION MONITOR — FIX (3 Agu 2026, atas permintaan Boss).
 * Status koneksi semua broker vs data live ingest.
 */
export default function ConnectionsPage() {
  const role = headers().get("x-user-role") || "guest";
  return <ConnectionsClient role={role} />;
}
