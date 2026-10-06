/**
 * lib/hwmStore.js
 * HWM MINGGUAN TRACKER (ITEM 5, 5 Agu 2026 — permintaan Boss)
 * =================================================================
 * Menandai titik ekuitas tertinggi per minggu sebagai acuan batas aman
 * modal & basis perhitungan profit sharing. Data dari snapshot harian
 * (equity = totalBalance + totalFloating):
 *
 * { weeks: [ { week, maxEquity, lastEquity, changePct } ], current: {...} }
 *
 * Keterkaitan:
 *   - HWM per akun (accountStore.hwm, monotonic) → HWM agregat saat ini
 *   - daily_snapshots.jsonl → riwayat mingguan
 */

import fs from "fs";
import path from "path";

/** ISO week: kembalikan { year, week } utk tanggal 'YYYY-MM-DD'. */
function isoWeek(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = (d.getUTCDay() + 6) % 7; // Senin = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // Kamis minggu ini
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d - firstThursday) / (7 * 24 * 3600 * 1000)));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * Riwayat HWM mingguan dari snapshot harian (12 minggu terakhir yang ada).
 * accounts: getAllAccountsWithId() → HWM saat ini (sum hwm, equity sekarang).
 */
export function getWeeklyHwm(snapshots, accounts) {
  // equity per hari dari snapshot
  const byWeek = {};
  for (const s of snapshots || []) {
    if (!s.overall || s.overall.totalAccounts <= 0) continue;
    const equity = (s.overall.totalBalance || 0) + (s.overall.totalFloating || 0);
    const week = isoWeek(s.date);
    if (!byWeek[week]) byWeek[week] = [];
    byWeek[week].push({ date: s.date, equity });
  }
  const weeks = Object.entries(byWeek)
    .map(([week, days]) => {
      days.sort((a, b) => a.date.localeCompare(b.date));
      const maxEquity = Math.round(Math.max(...days.map((d) => d.equity)));
      const lastEquity = Math.round(days[days.length - 1].equity);
      return {
        week,
        maxEquity,
        lastEquity,
        changePct: maxEquity > 0 ? Number((((lastEquity - maxEquity) / maxEquity) * 100).toFixed(2)) : 0,
        daysCount: days.length,
      };
    })
    .sort((a, b) => b.week.localeCompare(a.week))
    .slice(0, 12);

  // HWM saat ini (agregat dari accountStore.hwm)
  const totalHwm = Math.round((accounts || []).reduce((s, a) => s + (Number(a.hwm) || 0), 0));
  const totalEquity = Math.round((accounts || []).reduce((s, a) => s + (a.bal ?? 0) + (a.flt ?? 0), 0));
  const ddFromHwm = totalHwm > 0 ? Number((((totalEquity - totalHwm) / totalHwm) * 100).toFixed(2)) : null;

  return {
    weeks,
    current: {
      totalHwm,
      totalEquity,
      ddFromHwm,
      accountsWithHwm: (accounts || []).filter((a) => Number(a.hwm) > 0).length,
      totalAccounts: (accounts || []).length,
    },
  };
}
