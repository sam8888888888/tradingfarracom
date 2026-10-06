/**
 * GET /api/audit
 * Audit Trail — baca immutable log (4 Agu 2026, adopsi nasehat).
 * Query: ?limit=100&action=killall&brokerId=123&user=username
 * Admin only (audit = data sensitif pertanggungjawaban).
 * FIX (23 Agu 2026, audit Aaron poin #10): tambah filter ?user=
 */
import { NextResponse } from "next/server";
// FIX (5 Agu 2026, RBAC): audit = data READ-ONLY — admin + sekretaris
// boleh lihat (transparansi investor), eksekusi tetap admin-only.
import { verifyStaffSession } from "@/lib/auth";
// FIX (5 Agu 2026, Crypto Audit): verifyAuditChain — verifikasi hash-chain.
import { getAuditLog, verifyAuditChain } from "@/lib/auditStore";
// FIX (11 Agu 2026, audit Aaron — temuan M4): masking username admin di
// UI — tampilkan "admin" generik, log internal tetap lengkap. Membaca
// users.json untuk tahu username mana yang ber-role admin.
import fs from "fs";
import path from "path";

const USERS_PATH = process.env.USERS_DATA_PATH
  || path.join(process.cwd(), "data", "users.json");

/** Kumpulkan username dengan role admin (untuk masking di response). */
function getAdminUsernames() {
  try {
    if (!fs.existsSync(USERS_PATH)) return new Set();
    const users = JSON.parse(fs.readFileSync(USERS_PATH, "utf-8"));
    const set = new Set();
    for (const [uname, u] of Object.entries(users || {})) {
      if (u && (u.role === "admin" || u.role === "superadmin")) set.add(uname);
    }
    return set;
  } catch {
    return new Set();
  }
}

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);
  const action = url.searchParams.get("action") || undefined;
  const brokerId = url.searchParams.get("brokerId") || undefined;
  const userFilter = url.searchParams.get("user") || undefined;
  const verify = url.searchParams.get("verify") === "1";

  // FIX (5 Agu 2026, Crypto Audit): kalau ?verify=1 → verifikasi hash-chain
  if (verify) {
    const chain = verifyAuditChain();
    return NextResponse.json({ ok: true, ...chain });
  }

  let entries = getAuditLog({ limit, action, brokerId });
  // FIX (23 Agu 2026, poin #10): filter per user
  if (userFilter) entries = entries.filter((e) => e.user === userFilter);

  // FIX (11 Agu 2026, M4): mask username admin di response — log internal
  // tetap menyimpan username asli, tapi UI tidak menampilkan nama admin
  // (anti brute-force target). Hanya field `user` yang di-mask.
  const adminUsers = getAdminUsernames();
  if (adminUsers.size > 0) {
    for (const e of entries) {
      if (e.user && adminUsers.has(e.user)) e.user = "admin";
    }
  }

  return NextResponse.json({ ok: true, count: entries.length, entries });
}
