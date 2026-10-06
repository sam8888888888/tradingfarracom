import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// FIX (2 Sep 2026, KOREKSI Boss — Presentasi BUKAN menu/dropdown/halaman
// terpisah): /presentasi sekarang REDIRECT ke /vault?tab=presentasi —
// Presentasi hidup sebagai TAB di dalam halaman Vault (satu grup dengan
// Crypto Wallets & Wealth). Mode kiosk fullscreen tetap ada lewat tombol
// ⛶ di dalam tab.
export default function PresentationPage() {
  redirect("/vault?tab=presentasi");
}
