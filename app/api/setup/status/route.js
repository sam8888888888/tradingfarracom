/**
 * GET /api/setup/status — status setup first-run (PUBLIC, tanpa auth).
 * Dipakai halaman /setup & GlobalHeader untuk gate aplikasi.
 */
import { NextResponse } from "next/server";
import { getSetupStatus } from "@/lib/setupCheck";

// PENTING (24 Agu 2026): GET tanpa parameter dianggap STATIC oleh Next.js
// → hasil dirender saat BUILD TIME (volume kosong) & di-cache selamanya.
// Paksa dynamic supaya baca data LIVE setiap request.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, setup: getSetupStatus() });
}
