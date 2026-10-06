/**
 * lib/calendarStore.js
 * NEWS COUNTDOWN (Point 1, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Membaca calendar_events.json (dari EA feeder v6.10+) dan menghitung
 * countdown ke news berikutnya. Dipakai panel "News Countdown" di
 * Risk Center — trader tahu berapa jam/menit lagi news high-impact
 * yang bisa bikin spread melebar & slippage.
 *
 * Field event (dari EA CalendarValueHistory):
 *   { time, event_id, currency, name, impact, importance, forecast, actual, country }
 * `time` bisa Unix detik (EA) atau ISO string — di-normalisasi.
 */

import fs from "fs";
import path from "path";

const DATA_DIR = process.env.SETTINGS_DATA_PATH ? path.dirname(process.env.SETTINGS_DATA_PATH) : "/app/data";
const CALENDAR_PATH = path.join(DATA_DIR, "calendar_events.json");

function readEvents() {
  try {
    if (!fs.existsSync(CALENDAR_PATH)) return [];
    const raw = fs.readFileSync(CALENDAR_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Normalisasi time → epoch ms. */
function toMs(t) {
  if (t == null) return null;
  if (typeof t === "number") {
    // Unix detik (10 digit) atau ms (13 digit)
    return t < 1e12 ? t * 1000 : t;
  }
  const d = Date.parse(String(t));
  return Number.isNaN(d) ? null : d;
}

/**
 * News mendatang (terurut oleh waktu), sudah dihitung countdown.
 * options: { nowMs, limit, impactFilter ('HIGH' saja default) }
 */
export function getUpcomingNews({ nowMs, limit = 8, impactFilter = "HIGH" } = {}) {
  const now = nowMs || Date.now();
  const events = readEvents();
  const upcoming = events
    .map((e) => {
      const timeMs = toMs(e.time);
      if (timeMs == null) return null;
      const minsTo = Math.round((timeMs - now) / 60000);
      return {
        ...e,
        timeMs,
        minsTo,
        countdownLabel: formatCountdown(minsTo),
        isPassed: minsTo < 0,
      };
    })
    .filter(Boolean);

  const filtered = impactFilter
    ? upcoming.filter((e) => String(e.impact || "").toUpperCase() === String(impactFilter).toUpperCase())
    : upcoming;

  const sorted = filtered.sort((a, b) => a.timeMs - b.timeMs);
  return {
    nowMs: now,
    next: sorted.filter((e) => !e.isPassed)[0] || null,
    upcoming: sorted.filter((e) => !e.isPassed).slice(0, limit),
    passed24h: sorted.filter((e) => e.isPassed && e.minsTo > -1440).slice(0, 5),
    totalEvents: events.length,
  };
}

/** Format countdown ramah baca: "2j 15m", "< 1m", "2 hari". */
export function formatCountdown(minsTo) {
  if (minsTo < 0) return "sudah lewat";
  if (minsTo < 1) return "< 1 menit";
  if (minsTo < 60) return `${minsTo} menit`;
  if (minsTo < 24 * 60) {
    const h = Math.floor(minsTo / 60);
    const m = minsTo % 60;
    return m > 0 ? `${h}j ${m}m` : `${h} jam`;
  }
  return `${Math.floor(minsTo / 1440)} hari`;
}
