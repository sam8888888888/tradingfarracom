/**
 * POST /api/brokers/command
 * Path: src/app/api/brokers/command/route.ts
 *
 * Simpan perintah ke antrian (commandStore).
 * EA polling via /api/brokers/poll?id={brokerId} setiap OnTimer.
 *
 * Request body:
 * {
 *   brokerId: string,
 *   action: "pause" | "resume" | "closeall" | "setmode" | "settp" | "sethc",
 *   value?: string | number   // untuk setmode/settp/sethc
 * }
 */

import { NextRequest, NextResponse } from "next/server";
import { setPendingCommand, getPendingCommands } from "@/lib/commandStore";
import { verifyAdminSession } from "@/lib/auth";
import { getBrokers } from "@/lib/brokerStore";
// FIX (16 Agu 2026, platform generik): resolver command target memakai
// accountStore — EA apa pun (Tante Hedon, APEX, EA TheDonLabs berikutnya)
// yang sedang lapor ingest otomatis menjadi target command. Server tidak
// perlu tahu nama EA — cukup akun yang aktif.
import { getAllAccountsWithId } from "@/lib/accountStore";
// FIX (4 Agu 2026, Audit Trail — adopsi nasehat): catat siapa, kapan,
// dari IP mana, aksi apa. Immutable append-only log.
import { appendAudit } from "@/lib/auditStore";
import { getClientIp } from "@/lib/clientIp";

const VALID_ACTIONS = ["pause","resume","closeall","killall","setmode","settp","sethc"];

/**
 * Resolve target command — platform generik (FIX 16 Agu 2026).
 *
 * Input bisa berupa:
 *   1. brokerId LENGKAP  (misal "109881663_XAUUSD" atau "109881663_XAUUSD_APEX")
 *      → dipakai langsung, 1 target.
 *   2. accountId MURNI   (misal "109881663" — yang dikirim UI Kontrol)
 *      → resolve ke SEMUA instance aktif akun itu di accountStore
 *        (EA apa pun yang sedang lapor ingest — Tante Hedon, APEX, dll).
 *        Format target: `${accountId}_${symbol}` + tag EA kalau tersedia.
 *
 * Dengan resolver ini, EA baru TheDonLabs cukup jalan & ingest —
 * server command otomatis mengenalinya tanpa patch apa pun.
 */
function resolveCommandTargets(brokerId) {
  const id = String(brokerId || "").trim();
  if (id === "") return [];

  // Sudah bentuk acc_sym / acc_sym_tag → langsung
  if (id.includes("_")) return [id];

  // accountId murni → cari semua instance aktif
  const targets = [];
  try {
    const accounts = getAllAccountsWithId();
    for (const acc of accounts) {
      if (String(acc.accountId) !== id) continue;
      const sym = String(acc.symbol || "").trim();
      if (!sym) continue;
      // Sanitasi symbol sama seperti BuildInstanceKey di EA
      const cleanSym = sym.replace(/[#\\/\s]/g, "_").replace(/\./g, "_");
      const tag = acc.tag ? `_${acc.tag}` : "";
      targets.push(`${id}_${cleanSym}${tag}`);
    }
  } catch (e) {
    console.error("[command] resolveCommandTargets gagal:", e.message);
  }
  return [...new Set(targets)];
}

export const dynamic = "force-dynamic";

export async function POST(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  const actorIp = getClientIp(req);

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  const { brokerId, action, value } = body;

  // ── KILL SWITCH GLOBAL (Fitur 2, 4 Agu 2026) ─────────────────────
  // brokerId boleh "ALL" / "*" / kosong → broadcast ke SEMUA broker
  // yang terdaftar. Kirim 2 command berurutan per broker (FIFO queue):
  //   1) pause    — hentikan entry baru (dikenal SEMUA versi EA)
  //   2) closeall — tutup semua posisi + hapus pending
  // Urutan pause-DULU mencegah jendela re-entry antara close & lock.
  // EA v6.8+ juga punya action "killall" (1 langkah) untuk forward-compat,
  // tapi broadcast memakai pause+closeall supaya EA lama ikut berfungsi.
  if (action === "killall") {
    const isBroadcast = !brokerId || brokerId === "ALL" || brokerId === "*";
    let rawTargets = [];
    if (isBroadcast) {
      const brokers = getBrokers();
      rawTargets = brokers.map(b => b.id).filter(Boolean);
    } else {
      rawTargets = [brokerId];
    }

    // FIX (16 Agu 2026, platform generik): resolve SEMUA target — accountId
    // murni dipecah ke instance aktif akun itu; broadcast resolve semua akun
    // ke EA apa pun yang sedang lapor (Tante Hedon, APEX, EA baru).
    const targets = [];
    for (const rt of rawTargets) {
      targets.push(...resolveCommandTargets(rt));
    }
    const uniqueTargets = [...new Set(targets)];

    if (uniqueTargets.length === 0) {
      return NextResponse.json({ ok: false, message: "No target broker" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const by = session.user ?? "admin";
    for (const id of uniqueTargets) {
      await setPendingCommand(id, { action: "pause",    value: null, issuedAt: now, issuedBy: by });
      await setPendingCommand(id, { action: "closeall", value: null, issuedAt: now, issuedBy: by });
    }

    // ── AUDIT TRAIL (4 Agu 2026): immutable log untuk kill switch ──
    appendAudit({
      user: by,
      ip: actorIp,
      action: "killall",
      brokerId: isBroadcast ? "ALL" : brokerId,
      value: null,
      targets: uniqueTargets.length,
      status: "queued",
      message: `Kill Switch broadcast ke ${uniqueTargets.length} broker (pause+closeall)`,
    });

    console.log(`[command] ${session.user} → KILL SWITCH broadcast ke ${uniqueTargets.length} broker (pause+closeall)`);
    return NextResponse.json({
      ok: true,
      message: `KILL SWITCH dikirim ke ${uniqueTargets.length} broker (pause + close all)`,
      broadcast: isBroadcast,
      targets: uniqueTargets.length,
      action: "killall",
      sequence: ["pause", "closeall"],
    });
  }
  // ──────────────────────────────────────────────────────────────────

  if (!brokerId || !action) {
    return NextResponse.json({ ok: false, message: "brokerId and action are required" }, { status: 400 });
  }

  if (!VALID_ACTIONS.includes(action)) {
    return NextResponse.json({ ok: false, message: `Action '${action}' tidak dikenal` }, { status: 400 });
  }

  // Validasi value untuk action yang butuh value
  if (action === "setmode" && !["GANAS","MODERAT","PROPFIRM"].includes(value)) {
    return NextResponse.json({ ok: false, message: "Mode must be GANAS, MODERAT, or PROPFIRM" }, { status: 400 });
  }

  // FIX (16 Agu 2026, platform generik): resolve target — accountId murni
  // dari UI dipecah ke SEMUA instance aktif akun itu (acc_sym + tag EA).
  const targets = resolveCommandTargets(brokerId);
  if (targets.length === 0) {
    return NextResponse.json({ ok: false, message: "No active instance for this account" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const by = session.user ?? "admin";
  // Simpan ke commandStore — EA akan baca di poll berikutnya
  for (const t of targets) {
    await setPendingCommand(t, {
      action,
      value: value ?? null,
      issuedAt: now,
      issuedBy: by,
    });
  }

  // ── AUDIT TRAIL (4 Agu 2026): immutable log untuk command biasa ──
  appendAudit({
    user: session.user ?? "admin",
    ip: actorIp,
    action,
    brokerId,
    value: value ?? null,
    targets: targets.length,
    status: "queued",
    message: `Command ${action} dikirim ke ${targets.length} instance (${targets.join(", ")})`,
  });

  // Log untuk audit trail
  console.log(`[command] ${session.user} → ${brokerId}: ${action}${value !== undefined ? ` = ${value}` : ""} → ${targets.join(", ")}`);

  return NextResponse.json({
    ok: true,
    message: `Command '${action}' dikirim ke ${targets.length} instance`,
    brokerId,
    targets,
    action,
    value,
  });
}
