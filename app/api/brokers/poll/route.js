/**
 * GET /api/brokers/poll?id={brokerId}
 * Path: src/app/api/brokers/poll/route.ts
 *
 * Dipanggil oleh EA setiap OnTimer (setiap 5 detik).
 * Kalau ada perintah pending untuk broker ini → return perintah + hapus dari antrian.
 * Kalau tidak ada → return { command: null }
 *
 * EA mengeksekusi perintah sesuai action yang diterima.
 */

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPendingCommand, clearPendingCommand } from "@/lib/commandStore";
import { updateSnapshot } from "@/lib/snapshotStore";
// FIX (4 Agu 2026, Audit Trail — adopsi nasehat): catat HASIL eksekusi
// command dari EA (ack status + message) ke immutable audit log.
import { appendAudit } from "@/lib/auditStore";
// FIX (5 Agu 2026, Poin 4 — HMAC poll+ack): kandidat key HMAC sama persis
// dengan ingestSecurity.js (INGEST_SHARED_SECRET ∪ API keys aktif UI).
import { getAllActiveKeys } from "@/lib/apiKeyStore";
const INGEST_SECRET = process.env.INGEST_SHARED_SECRET || "";

// Mode transisi: EA lama (v6.5) belum kirim signature — layani dulu sambil
// log warning. Set ENFORCE_POLL_SIGNATURE=true setelah SEMUA broker
// di-upgrade ke v6.18+ supaya unsigned poll DITOLAK.
const ENFORCE_SIGNATURE = process.env.ENFORCE_POLL_SIGNATURE === "true";

function keyCandidates() {
  const cands = [];
  if (INGEST_SECRET) cands.push(INGEST_SECRET);
  try {
    const keys = getAllActiveKeys();
    if (Array.isArray(keys)) for (const k of keys) if (k && typeof k === "string") cands.push(k);
  } catch (e) { /* apiKeyStore error — jangan crash poll */ }
  return cands;
}

function timestampOk(tsHeader, skewSec = 60) {
  const ts = parseInt(String(tsHeader || ""), 10);
  if (!ts || Number.isNaN(ts)) return false;
  return Math.abs(Math.floor(Date.now() / 1000) - ts) <= skewSec;
}

function verifyHmac(message, sigHeader) {
  const sig = String(sigHeader || "").trim().toLowerCase();
  if (!message || !sig) return false;
  const sigBuf = Buffer.from(sig, "hex");
  if (sigBuf.length !== 32) return false;   // SHA256 hex = 32 byte
  return keyCandidates().some((key) => {
    try {
      const expected = crypto.createHmac("sha256", key).update(message).digest();
      // timingSafeEqual = perbandingan constant-time (anti timing attack)
      return expected.length === sigBuf.length && crypto.timingSafeEqual(expected, sigBuf);
    } catch { return false; }
  });
}

// Verifikasi GET poll: canonical = ts + ".GET." + brokerId
function verifyPollSignature(req, brokerId) {
  const tsHeader = req.headers.get("x-timestamp") || "";
  if (!timestampOk(tsHeader)) return false;
  return verifyHmac(`${tsHeader}.GET.${brokerId}`, req.headers.get("x-signature") || "");
}

// Verifikasi ACK POST: canonical = ts + "." + rawBody
function verifyAckSignature(req, rawBody) {
  const tsHeader = req.headers.get("x-timestamp") || "";
  if (!timestampOk(tsHeader)) return false;
  return verifyHmac(`${tsHeader}.${rawBody}`, req.headers.get("x-signature") || "");
}

// FIX (3 Agu 2026, audit skill security — temuan LOW #1):
// Endpoint ini sengaja TANPA autentikasi (EA v6.5 belum kirim header auth),
// jadi diperkeras di lapisan data: id/brokerId divalidasi ketat, field
// action/status/message dibatasi charset & panjang (cegah junk write &
// log injection). Rate limit tambahan dipasang di nginx (poll_limit).
const BROKER_ID_RE = /^\d{1,20}_[A-Za-z0-9._\-]{1,32}$/;

function validBrokerId(id) {
  return typeof id === 'string' && BROKER_ID_RE.test(id);
}

function sanitizeText(v, maxLen) {
  if (typeof v !== 'string') return '';
  return v.replace(/[^\x20-\x7E]/g, '').slice(0, maxLen);
}

export const dynamic = "force-dynamic";

export async function GET(req) {
  const id = req.nextUrl.searchParams.get("id");
  // Validasi format id — id acak/tidak dikenal ditolak diam-diam
  // (balas shape yang sama supaya EA tetap jalan normal).
  if (!validBrokerId(id)) return NextResponse.json({ command: null });

  // FIX (5 Agu 2026, Poin 4 — HMAC auth GET poll):
  // - EA v6.18+ kirim X-Timestamp + X-Signature → verifikasi ketat.
  // - EA lama (tanpa signature) → mode transisi: layani + log warning.
  const hasSig = !!(req.headers.get("x-signature") || "");
  if (hasSig) {
    if (!verifyPollSignature(req, id)) {
      console.warn(`[poll] UNAUTHORIZED signature (broker ${id}) — ditolak.`);
      return NextResponse.json({ command: null }, { status: 401 });
    }
  } else if (ENFORCE_SIGNATURE) {
    console.warn(`[poll] unsigned request ditolak (ENFORCE_POLL_SIGNATURE=true): ${id}`);
    return NextResponse.json({ command: null }, { status: 401 });
  } else {
    console.warn(`[poll] unsigned request (EA lama?) — layani sementara: ${id}`);
  }

  const pending = getPendingCommand(id);
  if (!pending) return NextResponse.json({ command: null });

  // Hapus dari antrian setelah dibaca (fire-and-forget)
  // EA bertanggung jawab eksekusi — tidak ada retry dari server
  await clearPendingCommand(id);

  return NextResponse.json({
    command: {
      action:   pending.action,
      value:    pending.value,
      issuedAt: pending.issuedAt,
    }
  });
}

/**
 * POST /api/brokers/poll
 * EA konfirmasi eksekusi command (opsional — untuk audit log)
 */
export async function POST(req) {
  try {
    // FIX (5 Agu 2026, Poin 4): baca RAW BODY dulu untuk verifikasi HMAC
    // (canonical = ts + "." + rawBody — sama pola dgn ingest).
    const rawBody = await req.text();
    const body = JSON.parse(rawBody);
    const { brokerId, action, status, message } = body;
    // Validasi ketat: brokerId harus format akun_simbol, field dibatasi.
    if (!validBrokerId(brokerId)) return NextResponse.json({ ok: false });

    // FIX (5 Agu 2026, Poin 4 — HMAC auth ACK): EA v6.18+ kirim signature;
    // mode transisi melayani unsigned sampai ENFORCE_POLL_SIGNATURE=true.
    const hasSig = !!(req.headers.get("x-signature") || "");
    if (hasSig) {
      if (!verifyAckSignature(req, rawBody)) {
        console.warn(`[poll-ack] UNAUTHORIZED signature (broker ${brokerId}) — ack ditolak.`);
        return NextResponse.json({ ok: false }, { status: 401 });
      }
    } else if (ENFORCE_SIGNATURE) {
      console.warn(`[poll-ack] unsigned ack ditolak (ENFORCE_POLL_SIGNATURE=true): ${brokerId}`);
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    // unsigned ACK di mode transisi: layani diam-diam (tidak log spam)

    const cleanAction = sanitizeText(action, 40);
    const cleanStatus = sanitizeText(status, 10);
    const cleanMsg    = sanitizeText(message, 200);
    if (!cleanAction || !cleanStatus) return NextResponse.json({ ok: false });

    // Update snapshot dengan hasil eksekusi
    await updateSnapshot(brokerId, {
      lastCommandAck:    cleanAction,
      lastCommandStatus: cleanStatus,   // "ok" | "failed"
      lastCommandMsg:    cleanMsg,
      lastCommandTime:   new Date().toISOString(),
    });

    // ── AUDIT TRAIL (4 Agu 2026): catat HASIL eksekusi dari EA ──
    appendAudit({
      user: "ea",
      ip: "ea",
      action: cleanAction,
      brokerId,
      value: null,
      targets: 1,
      status: cleanStatus,          // "ok" | "failed"
      message: cleanMsg || (cleanStatus === "ok" ? "EA eksekusi sukses" : "EA eksekusi gagal"),
    });

    console.log(`[poll-ack] ${brokerId}: ${cleanAction} → ${cleanStatus}`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
