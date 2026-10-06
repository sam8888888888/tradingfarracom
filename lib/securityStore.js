/**
 * lib/securityStore.js — KONFIGURASI KEAMANAN (25 Agu 2026, #9 audit whale)
 * IP Whitelist: hanya IP terdaftar yang boleh login (opsional).
 * Data: /app/data/security.json
 * { ipWhitelistEnabled: false, ipWhitelist: ["1.2.3.4"] }
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const SEC_PATH = process.env.SECURITY_DATA_PATH || "/app/data/security.json";
const DEFAULT = { ipWhitelistEnabled: false, ipWhitelist: [] };

function read() {
  try {
    if (!fs.existsSync(SEC_PATH)) return { ...DEFAULT };
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(SEC_PATH, "utf-8")) };
  } catch {
    return { ...DEFAULT };
  }
}

function write(data) {
  try {
    fs.mkdirSync(path.dirname(SEC_PATH), { recursive: true });
    safeWriteFile(SEC_PATH, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export function getSecurityConfig() {
  return read();
}

/** updateSecurityConfig(partial) — hanya field yang boleh diubah. */
export function updateSecurityConfig({ ipWhitelistEnabled, ipWhitelist } = {}) {
  const cur = read();
  if (typeof ipWhitelistEnabled === "boolean") cur.ipWhitelistEnabled = ipWhitelistEnabled;
  if (Array.isArray(ipWhitelist)) {
    cur.ipWhitelist = ipWhitelist
      .map((x) => String(x).trim())
      .filter(Boolean)
      .slice(0, 200);
  }
  return write(cur) ? cur : null;
}

/** True kalau IP diizinkan (whitelist mati = semua boleh). */
export function isIpAllowed(ip) {
  const cfg = read();
  if (!cfg.ipWhitelistEnabled) return true;
  const list = (cfg.ipWhitelist || []).map((x) => String(x).trim());
  if (!ip) return false;
  return list.includes(String(ip));
}
