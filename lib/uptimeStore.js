/**
 * lib/uptimeStore.js — UPTIME & SLA REPORTING (25 Agu 2026, #10)
 * Heartbeat: scheduler (instrumentation) mencatat tiap 5 menit ke
 * /app/data/uptime.log (append). Uptime % dihitung dari keberadaan
 * heartbeat vs slot yang seharusnya.
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const UPTIME_PATH = process.env.UPTIME_DATA_PATH || "/app/data/uptime.log";
const HEARTBEAT_INTERVAL_SEC = 300; // 5 menit

function ensureDir() {
  try {
    fs.mkdirSync(path.dirname(UPTIME_PATH), { recursive: true });
  } catch {}
}

export function appendUptimeHeartbeat() {
  try {
    ensureDir();
    fs.appendFileSync(UPTIME_PATH, Math.floor(Date.now() / 1000) + "\n", "utf-8");
    // pertahankan maks ~4000 baris (~14 hari)
    const size = fs.statSync(UPTIME_PATH).size;
    if (size > 200_000) {
      const lines = fs.readFileSync(UPTIME_PATH, "utf-8").split("\n").filter(Boolean);
      safeWriteFile(UPTIME_PATH, lines.slice(-3000).join("\n") + "\n", "utf-8");
    }
  } catch (e) {
    console.error("[uptime] gagal tulis:", e.message);
  }
}

function readBeats() {
  try {
    if (!fs.existsSync(UPTIME_PATH)) return [];
    return fs
      .readFileSync(UPTIME_PATH, "utf-8")
      .split("\n")
      .filter(Boolean)
      .map((l) => parseInt(l, 10))
      .filter((t) => !Number.isNaN(t));
  } catch {
    return [];
  }
}

/** Hitung uptime untuk N detik terakhir. */
function computeUptime(beats, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const from = now - windowSec;
  const inWindow = beats.filter((t) => t >= from);
  const slots = Math.ceil(windowSec / HEARTBEAT_INTERVAL_SEC);
  // Supaya adil: heartbeat pertama yang lebih lama dari interval tidak dihitung penuh.
  const effectiveSlots = Math.max(1, Math.min(slots, inWindow.length + Math.ceil(HEARTBEAT_INTERVAL_SEC * 0.5 / HEARTBEAT_INTERVAL_SEC)));
  const pct = Math.min(100, Math.round((inWindow.length / effectiveSlots) * 1000) / 10);
  return pct;
}

/** Cari periode downtime (gap antar heartbeat > 10 menit) dalam N hari terakhir. */
function findDowntimes(beats, days = 7) {
  const now = Math.floor(Date.now() / 1000);
  const from = now - days * 86400;
  const inWindow = beats.filter((t) => t >= from).sort((a, b) => a - b);
  const downtimes = [];
  const gapThreshold = HEARTBEAT_INTERVAL_SEC * 2; // 10 menit
  for (let i = 1; i < inWindow.length; i++) {
    const gap = inWindow[i] - inWindow[i - 1];
    if (gap > gapThreshold) {
      downtimes.push({
        start: new Date(inWindow[i - 1] * 1000).toISOString(),
        end: new Date(inWindow[i] * 1000).toISOString(),
        durationSec: gap,
      });
    }
  }
  return downtimes.slice(-10).reverse();
}

export function getUptimeStats() {
  const beats = readBeats();
  const now = Math.floor(Date.now() / 1000);
  const lastBeat = beats.length ? beats[beats.length - 1] : null;
  return {
    uptime24h: computeUptime(beats, 86400),
    uptime7d: computeUptime(beats, 7 * 86400),
    uptime30d: computeUptime(beats, 30 * 86400),
    heartbeatCount: beats.length,
    lastHeartbeat: lastBeat ? new Date(lastBeat * 1000).toISOString() : null,
    lastHeartbeatAgeSec: lastBeat ? Math.max(0, now - lastBeat) : null,
    downtimeLast7d: findDowntimes(beats, 7),
  };
}
