/**
 * lib/investorScheduleStore.js
 * JADWAL LAPORAN TERJADWAL INVESTOR (25 Agu 2026, #4)
 * Config: data/investor_report_schedule.json
 * { enabled, dayOfMonth (1-28), hourMyt (0-23), lastSentMonth (YYYY-MM), lastSentAt }
 * Zona waktu: GMT+8 (Asia/Singapore — zona server), konsisten dgn laporan utama.
 */
import fs from "fs";
import path from "path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const SCHEDULE_PATH = process.env.INVESTOR_SCHEDULE_PATH || path.join(DATA_DIR, "investor_report_schedule.json");

const DEFAULT = {
  enabled: false,
  dayOfMonth: 1,
  hourMyt: 9,
  lastSentMonth: "",
  lastSentAt: "",
};

function read() {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(SCHEDULE_PATH, "utf-8")) };
  } catch {
    return { ...DEFAULT };
  }
}
function write(data) {
  fs.mkdirSync(path.dirname(SCHEDULE_PATH), { recursive: true });
  fs.writeFileSync(SCHEDULE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export function getInvestorSchedule() {
  return read();
}

export function updateInvestorSchedule(updates) {
  const data = { ...read(), ...updates };
  write(data);
  return data;
}

export function markInvestorReportSent(monthLabel) {
  const data = read();
  data.lastSentMonth = monthLabel;
  data.lastSentAt = new Date().toISOString();
  write(data);
  return data;
}

/** Sudah waktunya kirim? monthLabel = YYYY-MM (zona server GMT+8). */
export function isInvestorReportDue(now = new Date()) {
  const cfg = read();
  if (!cfg.enabled) return false;
  // Hitung tanggal/jam dalam GMT+8
  const myt = new Date(now.getTime() + 8 * 3600000);
  const day = myt.getUTCDate();
  const hour = myt.getUTCHours();
  const monthLabel = myt.toISOString().slice(0, 7);
  if (day < cfg.dayOfMonth) return false;
  if (day === cfg.dayOfMonth && hour < cfg.hourMyt) return false;
  if (cfg.lastSentMonth === monthLabel) return false;
  return true;
}
