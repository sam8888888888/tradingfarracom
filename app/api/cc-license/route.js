/**
 * GET/POST /api/cc-license
 * Command Center License Management (24 Agu 2026).
 * GET  → { ok, license: status publik }        (admin/sekretaris)
 * POST → { action: "activate"|"deactivate"|"check", licenseKey? }
 *        Admin only.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import {
  getCcLicense,
  getCcLicenseStatus,
  activateLicense,
  deactivateLicense,
  checkLicenseIfNeeded,
} from "@/lib/ccLicenseStore";

async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== "admin") return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, license: getCcLicenseStatus() });
}

export async function POST(req) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  const { action, licenseKey } = body;

  if (action === "activate") {
    if (!licenseKey) return NextResponse.json({ ok: false, message: "License Key wajib" }, { status: 400 });
    const result = await activateLicense({ licenseKey });
    return NextResponse.json(result);
  }

  if (action === "deactivate") {
    const result = deactivateLicense();
    return NextResponse.json(result);
  }

  if (action === "check") {
    const result = await checkLicenseIfNeeded();
    return NextResponse.json({ ok: true, ...result });
  }

  return NextResponse.json({ ok: false, message: `Action tidak dikenal: ${action}` }, { status: 400 });
}