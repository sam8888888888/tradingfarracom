import { headers } from "next/headers";
import MonitoringClient from "./MonitoringClient";

/**
 * MONITORING & NOTIFIKASI (22 Agu 2026 — whitelabel)
 * Halaman ini menggantikan kebutuhan cron job server: user atur semuanya
 * dari dashboard (aktif/mati, chat ID Telegram, ambang, notifikasi uji).
 * Admin only (diproteksi middleware + cek role di bawah).
 */
export default async function MonitoringPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <MonitoringClient role={role} />;
}
