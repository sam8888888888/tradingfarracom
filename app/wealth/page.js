import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// FIX (2 Sep 2026, KOREKSI Boss — Wealth BUKAN halaman/menu terpisah):
// /wealth sekarang REDIRECT ke /vault?tab=wealth — Wealth hidup sebagai
// TAB di dalam halaman Vault (di sebelah tab Crypto).
export default function WealthPage() {
  redirect("/vault?tab=wealth");
}
