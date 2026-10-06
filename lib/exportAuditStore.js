/**
 * lib/exportAuditStore.js — LOG PEMAKAIAN EXPORT API (25 Agu 2026, #4)
 * Mencatat SETIAP request export: siapa (nama key), role, resource, format,
 * IP, waktu. Data: /app/data/export_audit.jsonl (append, cap 2000 baris).
 */
import fs from "fs";
import path from "path";

const FILE = process.env.EXPORT_AUDIT_PATH || path.join(process.cwd(), "data", "export_audit.jsonl");
const MAX_LINES = 2000;

export function appendExportAudit(entry) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.appendFileSync(FILE, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n", "utf-8");
    // Rotasi kalau terlalu besar
    const stat = fs.existsSync(FILE) ? fs.statSync(FILE) : null;
    if (stat && stat.size > 5 * 1024 * 1024) {
      const lines = fs.readFileSync(FILE, "utf-8").split("\n").filter(Boolean);
      if (lines.length > MAX_LINES) fs.writeFileSync(FILE, lines.slice(-MAX_LINES).join("\n") + "\n", "utf-8");
    }
  } catch (e) {
    console.error("[exportAudit] gagal tulis log:", e.message);
  }
}

export function getExportAudit({ limit = 200 } = {}) {
  try {
    if (!fs.existsSync(FILE)) return [];
    const lines = fs.readFileSync(FILE, "utf-8").split("\n").filter(Boolean);
    return lines.slice(-limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch {
    return [];
  }
}

export function getExportAuditStats() {
  const logs = getExportAudit({ limit: 5000 });
  const now = Date.now();
  const hourAgo = now - 3600 * 1000;
  const dayAgo = now - 86400 * 1000;
  return {
    total: logs.length,
    lastHour: logs.filter((l) => new Date(l.ts).getTime() >= hourAgo).length,
    lastDay: logs.filter((l) => new Date(l.ts).getTime() >= dayAgo).length,
    byResource: logs.reduce((acc, l) => { acc[l.resource] = (acc[l.resource] || 0) + 1; return acc; }, {}),
    uniqueKeys: new Set(logs.map((l) => l.keyName || l.keyId)).size,
  };
}
