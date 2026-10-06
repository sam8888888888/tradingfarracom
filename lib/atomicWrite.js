/**
 * lib/atomicWrite.js — SAFE ATOMIC FILE WRITE (25 Agu 2026, audit #4)
 * Tulis ke file tmp dulu, lalu rename (atomic di Linux) — kalau proses
 * crash di tengah, file asli TIDAK pernah korup (sebagian tertulis).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";

export function safeWriteFile(filePath, content, options = undefined) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp_${crypto.randomBytes(4).toString("hex")}`;
  fs.writeFileSync(tmp, content, options);
  fs.renameSync(tmp, filePath);
  // Pastikan mode file dipertahankan setelah rename (rename tidak mengubah mode)
  if (options && options.mode) {
    try { fs.chmodSync(filePath, options.mode); } catch {}
  }
}
