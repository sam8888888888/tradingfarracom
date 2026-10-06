/**
 * lib/auditStore.js
 * AUDIT TRAIL — IMMUTABLE (4 Agu 2026, adopsi nasehat: "siapa, kapan,
 * dari IP mana, aksi apa, hasilnya").
 *
 * Append-only log file: data/audit_log.jsonl (1 JSON per baris).
 * - TIDAK ada update/delete — hanya append. Itulah definisi immutable.
 * - Setiap entri: ts, user, ip, action, brokerId, value, targets, status,
 *   message (hasil eksekusi dari EA ack), durationMs.
 * - Dipakai untuk pertanggungjawaban investor/kustomer: "siapa pencet
 *   close all, jam berapa, dari mana".
 */

import fs from "fs";
import path from "path";
// FIX (5 Agu 2026, Crypto Audit — adopsi nasehat "Cryptographic Log
// Audit"): hash-chain SHA-256. Setiap entri menyimpan hash entri
// sebelumnya (prevHash) + hash sendiri. Kalau ada entri diubah/dihapus
// di tengah, SEMUA hash setelahnya tidak cocok → tamper terdeteksi.
import crypto from "crypto";

const AUDIT_PATH =
  process.env.AUDIT_LOG_PATH ||
  path.join(process.cwd(), "data", "audit_log.jsonl");

const MAX_AUDIT_LINES = 5000;   // rotasi: simpan max 5000 baris terakhir (anti-bloat)

function ensureDir() {
  fs.mkdirSync(path.dirname(AUDIT_PATH), { recursive: true });
}

/** Hash SHA-256: prevHash + canonical body entri (tanpa hash/prevHash). */
function hashEntry(prevHash, entryWithoutHash) {
  const canonical = JSON.stringify(entryWithoutHash);
  return crypto.createHash("sha256").update((prevHash || "") + canonical).digest("hex");
}

/** Baca hash entri terakhir yang valid (null kalau belum ada). */
function getLastHash() {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return null;
    const lines = fs.readFileSync(AUDIT_PATH, "utf-8").split("\n").filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const e = JSON.parse(lines[i]);
        if (e && typeof e.hash === "string") return e.hash;
      } catch { /* skip baris rusak */ }
    }
  } catch { /* ignore */ }
  return null;
}

/** Append satu entri audit (immutable — tidak ada edit/hapus). */
export function appendAudit(entry) {
  try {
    ensureDir();
    const prevHash = getLastHash();
    // Field hash/prevHash TIDAK boleh datang dari caller (anti spoof).
    const { hash: _h, prevHash: _p, ...body } = entry;
    const store = { ...body, ts: new Date().toISOString() };
    // Hash dihitung dari body TANPA prevHash/hash (konsisten dgn verify).
    store.hash = hashEntry(prevHash, store);
    store.prevHash = prevHash;
    const line = JSON.stringify(store) + "\n";
    fs.appendFileSync(AUDIT_PATH, line, "utf-8");
  } catch (e) {
    console.error("[auditStore] GAGAL tulis audit:", e.message);
  }
}

/**
 * VERIFIKASI CHAIN KRIPTOGRAFIS — deteksi entri diubah/dihapus di tengah.
 * Entri legacy (tanpa hash, sebelum upgrade) di-skip & reset chain.
 */
export function verifyAuditChain() {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return { ok: true, count: 0, legacy: 0 };
    const lines = fs.readFileSync(AUDIT_PATH, "utf-8").split("\n").filter(Boolean);
    let prevHash = null;
    let legacy = 0;
    let verified = 0;
    for (let i = 0; i < lines.length; i++) {
      let e;
      try { e = JSON.parse(lines[i]); } catch { return { ok: false, brokenAt: i, reason: "baris bukan JSON valid" }; }
      if (!e || typeof e.hash !== "string") { legacy++; prevHash = null; continue; }
      const { hash, prevHash: p, ...body } = e;
      if (p !== prevHash) {
        return { ok: false, brokenAt: i, reason: `prevHash mismatch (diharapkan ${prevHash?.slice(0,8) ?? "null"}, dapat ${p?.slice(0,8) ?? "null"})` };
      }
      const computed = hashEntry(p, body);
      if (computed !== hash) {
        return { ok: false, brokenAt: i, reason: `hash mismatch entri ${i}` };
      }
      prevHash = hash;
      verified++;
    }
    return { ok: true, count: verified, legacy };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

/** Baca audit log, urut terbaru dulu. Optional filter. */
export function getAuditLog({ limit = 100, action, brokerId } = {}) {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return [];
    const raw = fs.readFileSync(AUDIT_PATH, "utf-8");
    const lines = raw.split("\n").filter(Boolean);
    let entries = lines.map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);

    if (action) entries = entries.filter((e) => e.action === action);
    if (brokerId) entries = entries.filter((e) => String(e.brokerId) === String(brokerId));

    return entries.slice(-limit).reverse();
  } catch (e) {
    console.error("[auditStore] Gagal baca audit:", e.message);
    return [];
  }
}

/** Rotasi file kalau terlalu besar (panggil dari append, jarang).
 * FIX (11 Agu 2026, audit Aaron — temuan M3): baris yang dirotasi
 * DI-ARCHIVE ke data/audit_archive_YYYYMM.jsonl, bukan dihapus —
 * forensik & pertanggungjawaban investor tetap utuh.
 */
function rotateIfNeeded() {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return;
    const raw = fs.readFileSync(AUDIT_PATH, "utf-8");
    const lines = raw.split("\n").filter(Boolean);
    if (lines.length > MAX_AUDIT_LINES) {
      const keep = lines.slice(-MAX_AUDIT_LINES);
      const archived = lines.slice(0, lines.length - MAX_AUDIT_LINES);
      fs.writeFileSync(AUDIT_PATH, keep.join("\n") + "\n", "utf-8");
      // Archive baris lama ke file bulanan (append, bukan timpa)
      if (archived.length > 0) {
        const ym = new Date().toISOString().slice(0, 7).replace("-", ""); // YYYYMM
        const archivePath = path.join(path.dirname(AUDIT_PATH), `audit_archive_${ym}.jsonl`);
        fs.appendFileSync(archivePath, archived.join("\n") + "\n", "utf-8");
        console.log(`[auditStore] Rotasi audit log — arsip ${archived.length} baris ke ${path.basename(archivePath)}, simpan ${keep.length} baris.`);
      } else {
        console.log(`[auditStore] Rotasi audit log — simpan ${keep.length} baris terakhir.`);
      }
    }
  } catch (e) {
    console.error("[auditStore] Gagal rotasi:", e.message);
  }
}

// Rotasi dijalankan saat module load (sekali per proses start)
rotateIfNeeded();
