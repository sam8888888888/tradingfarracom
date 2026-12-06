import { headers } from "next/headers";
import ConnectionsClient from "./ConnectionsClient";

/**
 * CONNECTION MONITOR — FIX (3 Agu 2026, atas permintaan Boss).
 * Status koneksi semua broker vs data live ingest.
 */
export default async function ConnectionsPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <ConnectionsClient role={role} />;
}
