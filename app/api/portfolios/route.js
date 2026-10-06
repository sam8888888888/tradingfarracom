/**
 * /api/portfolios — PORTFOLIO GROUPING (FITUR A, 5 Agu 2026)
 * GET  → { ok, portfolios, summary }          (admin + sekretaris)
 * POST → action:
 *   { action: "add",    name, description? }   (admin)
 *   { action: "rename", id, name }             (admin)
 *   { action: "delete", id }                   (admin)
 *   { action: "assign", key, folderId|null }   (admin)
 */
import { NextResponse } from "next/server";
import { verifyStaffSession, verifyAnySession, verifyAdminSession } from "@/lib/auth";
import { getAllAccountsPublicView } from "@/lib/accountStore";
import { getWithdrawEntries } from "@/lib/withdrawStore";
import {
  getPortfolios, addFolder, renameFolder, deleteFolder, assignAccountToFolder, getFolderSummary,
} from "@/lib/portfolioStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyStaffSession(req);  // FIX H1 (11 Agu): guest ditolak
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const accounts = getAllAccountsPublicView();
  const { entries } = getWithdrawEntries();
  const cfg = getPortfolios();
  const accountOptions = accounts.map((a) => ({
    // FIX (5 Agu 2026): `slot` di publicView = sell lot; nomor slot akun = accSlot
    key: a.accountId || `accSlot:${a.accSlot ?? a.slot ?? "?"}`,
    label: a.label || `Slot ${a.accSlot ?? a.slot ?? "?"}`,
    slot: a.accSlot ?? a.slot ?? null,
    broker: a.broker || null,
    folderId: cfg.accountFolder[a.accountId || `slot:${a.accSlot ?? a.slot ?? "?"}`] || null,
  })).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  return NextResponse.json({
    ok: true,
    portfolios: cfg,
    summary: getFolderSummary(accounts, entries),
    accountOptions,
  });
}

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized — butuh admin" }, { status: 401 });
  }
  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  const by = session.user ?? "admin";
  const { action } = body;

  if (action === "add") {
    const r = addFolder({ name: body.name, description: body.description });
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, folder: r.folder, message: `Folder "${r.folder.name}" dibuat` });
  }
  if (action === "rename") {
    const r = renameFolder(body.id, body.name);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, folder: r.folder, message: "Folder di-rename" });
  }
  if (action === "delete") {
    const r = deleteFolder(body.id);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Folder deleted" });
  }
  if (action === "assign") {
    const r = assignAccountToFolder(body.key, body.folderId || null, by);
    if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Account assigned to folder" });
  }
  return NextResponse.json({ ok: false, message: "action tidak dikenal" }, { status: 400 });
}
