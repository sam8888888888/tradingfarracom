/**
 * lib/commandStore.js
 * Path: src/lib/commandStore.js
 *
 * Simpan dan baca perintah pending per broker.
 * Menggunakan JSON file storage — konsisten dengan pattern
 * yang sudah ada di licenseStore.js dan brokerStore.js.
 *
 * FIX (4 Agu 2026, Fitur 2 — Kill Switch): storage diubah dari
 * 1-command-per-broker menjadi FIFO QUEUE (array per broker).
 * Alasan: Kill Switch global kirim 2 command berurutan
 * (pause → closeall) supaya kompatibel dengan SEMUA versi EA
 * (action killall hanya dikenal EA v6.8+; pause/closeall dikenal
 * semua versi). EA poll mengambil 1 command terdepan, lalu
 * clearPendingCommand menghapusnya — sisanya menunggu poll berikutnya.
 *
 * File: data/commands.json
 * Format:
 * {
 *   "broker-id-1": [
 *     { "action": "pause", "value": null, "issuedAt": "...", "issuedBy": "admin" },
 *     { "action": "closeall", "value": null, "issuedAt": "...", "issuedBy": "admin" }
 *   ],
 *   "broker-id-2": [ ... ]
 * }
 */

import fs   from "fs";
import path from "path";

const CMD_PATH = path.join(process.cwd(), "data", "commands.json");

// ── Read ───────────────────────────────────────────────────────────
function readStore() {
  try {
    if (!fs.existsSync(CMD_PATH)) return {};
    return JSON.parse(fs.readFileSync(CMD_PATH, "utf-8"));
  } catch {
    return {};
  }
}

// ── Write ──────────────────────────────────────────────────────────
function writeStore(store) {
  fs.writeFileSync(CMD_PATH, JSON.stringify(store, null, 2), "utf-8");
}

// ── Normalisasi format lama → queue ────────────────────────────────
// File lama berbentuk { id: {command} } (objek tunggal). Setiap akses
// baca dinormalisasi jadi array supaya tidak crash saat upgrade.
function normalizeQueue(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") return [v];
  return [];
}

// ── Public API ─────────────────────────────────────────────────────

/** Simpan perintah pending untuk satu broker (APPEND ke queue) */
export async function setPendingCommand(brokerId, cmd) {
  const store = readStore();
  const q = normalizeQueue(store[brokerId]);
  q.push(cmd);
  store[brokerId] = q;
  writeStore(store);
}

/** Baca perintah PALING DEPAN untuk satu broker (null kalau kosong) */
export function getPendingCommand(brokerId) {
  const store = readStore();
  const q = normalizeQueue(store[brokerId]);
  return q.length > 0 ? q[0] : null;
}

/** Baca semua pending commands */
export function getPendingCommands() {
  return readStore();
}

/** Hapus perintah PALING DEPAN setelah dibaca EA (shift queue) */
export async function clearPendingCommand(brokerId) {
  const store = readStore();
  const q = normalizeQueue(store[brokerId]);
  q.shift();
  if (q.length > 0) store[brokerId] = q;
  else delete store[brokerId];
  writeStore(store);
}
