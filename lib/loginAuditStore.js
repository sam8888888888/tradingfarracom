/**
 * lib/loginAuditStore.js — AUDIT LOGIN (25 Agu 2026, #9 audit whale)
 * Mencatat SEMUA percobaan login/logout: siapa, kapan, dari IP mana,
 * sukses/gagal, alasan. Data: /app/data/login_audit.jsonl (append-only).
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const AUDIT_PATH = process.env.LOGIN_AUDIT_PATH || "/app/data/login_audit.jsonl";

function ensureDir() {
  try {
    fs.mkdirSync(path.dirname(AUDIT_PATH), { recursive: true });
  } catch {}
}

export function appendLoginAudit(entry) {
  try {
    ensureDir();
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
    fs.appendFileSync(AUDIT_PATH, line, "utf-8");
  } catch (e) {
    console.error("[loginAudit] gagal tulis:", e.message);
  }
}

/** Ambil N entri terakhir (terbaru dulu). */
export function getLoginAudit(limit = 200) {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return [];
    const raw = fs.readFileSync(AUDIT_PATH, "utf-8");
    const lines = raw.split("\n").filter(Boolean);
    const entries = [];
    for (const line of lines.slice(-500)) {
      try {
        entries.push(JSON.parse(line));
      } catch {}
    }
    return entries.slice(-limit).reverse();
  } catch {
    return [];
  }
}

/** Statistik ringkas untuk dashboard keamanan. */
export function getLoginAuditStats(limit = 1000) {
  const entries = getLoginAudit(limit);
  const total = entries.length;
  const success = entries.filter((e) => e.success).length;
  const failed = total - success;
  const users = new Set(entries.filter((e) => e.success).map((e) => e.username)).size;
  const ips = new Set(entries.map((e) => e.ip || "?")).size;
  const last24h = entries.filter((e) => Date.now() - new Date(e.ts).getTime() < 24 * 3600 * 1000).length;
  return { total, success, failed, uniqueUsers: users, uniqueIps: ips, last24h };
}

export function clearLoginAudit() {
  try {
    ensureDir();
    safeWriteFile(AUDIT_PATH, "", "utf-8");
    return true;
  } catch {
    return false;
  }
}
