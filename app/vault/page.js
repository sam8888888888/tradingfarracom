import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { cookies } from "next/headers";
import VaultClient from "./VaultClient";

export const metadata = { title: "Pembukuan Withdraw — Command Center" };

export default async function VaultPage({ searchParams }) {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  const role = session?.role ?? "guest";
  // FIX (2 Sep 2026, KOREKSI Boss): /wealth redirect → /vault?tab=wealth
  // supaya halaman langsung terbuka di tab Wealth.
  const sp = searchParams || {};
  const initialTab = typeof sp.tab === "string" ? sp.tab : undefined;
  return <VaultClient role={role} initialTab={initialTab} />;
}
