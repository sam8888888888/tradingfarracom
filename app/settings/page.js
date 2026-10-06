import { headers } from "next/headers";
import PengaturanClient from "@/app/pengaturan/PengaturanClient";

/**
 * SETTINGS — English route (white label).
 * Me-render PengaturanClient yang sama dengan /pengaturan lama.
 */
export default function SettingsPage() {
  const role = headers().get("x-user-role") || "guest";
  return <PengaturanClient role={role} />;
}
