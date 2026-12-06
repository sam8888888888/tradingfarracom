import { headers } from "next/headers";
import PengaturanClient from "@/app/pengaturan/PengaturanClient";

/**
 * SETTINGS — English route (white label).
 * Me-render PengaturanClient yang sama dengan /pengaturan lama.
 */
export default async function SettingsPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <PengaturanClient role={role} />;
}
