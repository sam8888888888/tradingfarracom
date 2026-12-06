import { headers } from "next/headers";
import KontrolClient from "@/app/kontrol/KontrolClient";

/**
 * CONTROL CENTER — English route (white label).
 * Me-render KontrolClient yang sama dengan /kontrol lama.
 */
export default async function ControlPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <KontrolClient role={role} />;
}
