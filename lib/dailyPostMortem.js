/**
 * lib/dailyPostMortem.js
 * PRIORITAS 3 (4 Agu 2026): AI DAILY POST-MORTEM — ringkasan otomatis
 * akhir sesi NY. Setiap hari jam 05:00 WIB (22:00 UTC), kirim Telegram:
 *   - Ringkasan: total balance, P/L hari ini, akun profit vs rugi
 *   - Top 3 profit & top 3 rugi (by tpl)
 *   - Floating agregat & DD tertinggi
 *   - HC count, margin terendah
 *   - Broker dengan slippage tertinggi
 *   - Rekomendasi singkat (rule-based, transparan — bukan AI halusinasi)
 *
 * Rule-based deterministic: data nyata dari accountStore + snapshot harian.
 * Di-import dari riskAlertEngine (sudah ter-load saat server start).
 */

import { getAllAccountsWithId } from './accountStore';
import { sendTelegramAlert } from './telegramAlert';
import { getSnapshotsInRange } from './dailySnapshot';

const CFG = {
  hour:   parseInt(process.env.POST_MORTEM_HOUR   || '5', 10),   // 05:00 WIB (server +08)
  minute: parseInt(process.env.POST_MORTEM_MINUTE || '0', 10),
};

let _lastSentDate = null;

function fmtUsd(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const n = Number(v);
  return `${n >= 0 ? "+" : "-"}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function todayDateString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Hitung statistik post-mortem dari data live. Return object ringkasan. */
export function computePostMortem(accounts) {
  const online = accounts.filter(a => a.netStatus === "online");

  // FIX 17 Agu 2026 (audit Boss): totalBalance/totalFloating/totalTpl harus
  // konsisten dengan breakdown profit/loss/flat — hitung dari akun ONLINE saja.
  // Sebelumnya totalTpl dihitung dari SEMUA akun (termasuk offline/test) → laporan
  // bisa menampilkan +$101 padahal 0 profit/0 rugi/0 flat (akun test 999999).
  const totalBalance = online.reduce((s, a) => s + (a.bal || 0), 0);
  const totalFloating = online.reduce((s, a) => s + (a.flt || 0), 0);
  const totalTpl = online.reduce((s, a) => s + (a.tpl || 0), 0);
  const profitAccounts = online.filter(a => (a.tpl || 0) > 0);
  const lossAccounts   = online.filter(a => (a.tpl || 0) < 0);
  const flatAccounts   = online.filter(a => (a.tpl || 0) === 0);
  const totalHc = online.reduce((s, a) => s + (a.dhc || 0), 0);

  const byTpl = [...online].sort((a, b) => (b.tpl || 0) - (a.tpl || 0));
  const topProfit = byTpl.filter(a => (a.tpl || 0) > 0).slice(0, 3);
  const topLoss   = byTpl.filter(a => (a.tpl || 0) < 0).slice(-3).reverse();

  const worstDD = [...online].sort((a, b) => (b.dd || 0) - (a.dd || 0)).slice(0, 3);
  const worstMargin = [...online].filter(a => a.mgn != null).sort((a, b) => (a.mgn || 0) - (b.mgn || 0)).slice(0, 3);
  const worstSlip = [...online].filter(a => a.slpm != null).sort((a, b) => (b.slpm || 0) - (a.slpm || 0)).slice(0, 3);

  // Rata-rata P/L per mode
  const modeStats = {};
  for (const a of online) {
    const m = a.mode || "?";
    if (!modeStats[m]) modeStats[m] = { count: 0, sum: 0 };
    modeStats[m].count++;
    modeStats[m].sum += (a.tpl || 0);
  }

  return {
    totalBalance, totalFloating, totalTpl,
    onlineCount: online.length, totalCount: accounts.length,
    profitCount: profitAccounts.length,
    lossCount: lossAccounts.length,
    flatCount: flatAccounts.length,
    totalHc,
    topProfit, topLoss, worstDD, worstMargin, worstSlip, modeStats,
  };
}

/** Format pesan post-mortem untuk Telegram */
export function formatPostMortem(stats, dateLabel) {
  const winRate = stats.onlineCount > 0
    ? ((stats.profitCount / stats.onlineCount) * 100).toFixed(0) : "0";
  const lines = [];

  lines.push(`📊 <b>AI DAILY POST-MORTEM — ${dateLabel}</b>`);
  lines.push(`━━━━━━━━━━━━━━━━━━`);
  lines.push(`💰 Total Balance: <b>$${stats.totalBalance.toLocaleString("en-US", { maximumFractionDigits: 0 })}</b>`);
  lines.push(`📈 P/L Hari Ini: <b>${fmtUsd(stats.totalTpl)}</b> (${stats.profitCount} profit / ${stats.lossCount} rugi / ${stats.flatCount} flat · ${winRate}% win)`);
  lines.push(`🌊 Floating Agregat: <b>${fmtUsd(stats.totalFloating)}</b>`);
  lines.push(`🔴 Total Hardcut: <b>${stats.totalHc}</b>`);
  // FIX 17 Agu 2026: transparansi — tampilkan jumlah akun online vs total
  lines.push(`🟢 Akun Online: <b>${stats.onlineCount}/${stats.totalCount}</b>`);
  lines.push(``);

  if (stats.topProfit.length > 0) {
    lines.push(`🏆 <b>TOP PROFIT</b>`);
    stats.topProfit.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.label || a.accountId} (${a.mode || "-"}) — <b>${fmtUsd(a.tpl)}</b>`);
    });
  }
  if (stats.topLoss.length > 0) {
    lines.push(`📉 <b>TOP RUGI</b>`);
    stats.topLoss.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.label || a.accountId} (${a.mode || "-"}) — <b>${fmtUsd(a.tpl)}</b>`);
    });
  }
  if (stats.worstDD.length > 0 && stats.worstDD[0].dd > 0) {
    lines.push(``);
    lines.push(`⚠️ <b>DD TERTINGGI</b>`);
    stats.worstDD.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.label || a.accountId} — <b>${(a.dd || 0).toFixed(1)}%</b> (margin ${a.mgn != null ? a.mgn.toFixed(0) + "%" : "-"})`);
    });
  }
  if (stats.worstSlip.length > 0 && stats.worstSlip[0].slpm > 0.5) {
    lines.push(``);
    lines.push(`🛑 <b>SLIPPAGE TERTINGGI</b>`);
    stats.worstSlip.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.label || a.accountId} (${a.broker || "-"}) — max <b>${(a.slpm || 0).toFixed(2)}%</b>`);
    });
  }
  if (stats.worstMargin.length > 0 && stats.worstMargin[0].mgn < 300) {
    lines.push(``);
    lines.push(`🚨 <b>MARGIN RENDAH</b>`);
    stats.worstMargin.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.label || a.accountId} — <b>${(a.mgn || 0).toFixed(0)}%</b>`);
    });
  }

  // Rekomendasi rule-based
  lines.push(``);
  lines.push(`🧠 <b>REKOMENDASI (rule-based)</b>`);
  const recs = [];
  // FIX 17 Agu 2026: kalau 0 akun online, jangan bilang "semua normal" —
  // itu menyesatkan (EA tidak jalan). Tampilkan peringatan cek MT5/EA.
  if (stats.onlineCount === 0) recs.push(`⚠️ 0 akun online — cek MT5/EA apakah jalan.`);
  if (stats.totalHc > 3) recs.push(`Hardcut ${stats.totalHc}x hari ini — evaluasi akun bermasalah.`);
  if (stats.totalTpl < -1000) recs.push(`P/L negatif besar — pertimbangkan mode lebih konservatif besok.`);
  if (stats.worstSlip.length > 0 && stats.worstSlip[0].slpm > 1.0) recs.push(`Slippage >1% di ${stats.worstSlip[0].broker} — pantau broker tsb.`);
  if (stats.worstMargin.length > 0 && stats.worstMargin[0].mgn < 200) recs.push(`Margin <200% di ${stats.worstMargin[0].label} — risiko stop-out.`);
  if (recs.length === 0) recs.push(`Semua normal — lanjutkan strategi.`);
  recs.forEach(r => lines.push(`  • ${r}`));

  lines.push(``);
  lines.push(`🕐 Sesi NY tutup · ${dateLabel}`);
  return lines.join("\n");
}

/** Kirim post-mortem sekarang (bisa dipanggil manual) */
export function sendDailyPostMortem() {
  const accounts = getAllAccountsWithId();
  const stats = computePostMortem(accounts);
  const msg = formatPostMortem(stats, todayDateString());
  console.log(`[postMortem] Kirim daily post-mortem — ${stats.onlineCount}/${stats.totalCount} akun online, P/L ${fmtUsd(stats.totalTpl)}`);
  sendTelegramAlert(msg);
  _lastSentDate = todayDateString();
  return stats;
}

/** Cek jadwal — panggil tiap menit dari interval */
export function checkPostMortemSchedule() {
  const now = new Date();
  const today = todayDateString();
  if (_lastSentDate === today) return false;
  if (now.getHours() === CFG.hour && now.getMinutes() >= CFG.minute) {
    sendDailyPostMortem();
    return true;
  }
  return false;
}

// Scheduler dipindah ke instrumentation.js (22 Agu 2026):
// module scope setInterval di sini TIDAK lagi dipakai — sebelumnya cuma
// jalan kalau module di-load (route /api/ingest dipanggil EA), sehingga
// notifikasi mati saat EA diam. instrumentation.js sekarang yang memanggil
// checkPostMortemSchedule() tiap 60 detik (independen dari EA).
// (Komentar sengaja dipertahankan sebagai jejak audit.)
// setInterval(() => { try { checkPostMortemSchedule(); } catch (e) { console.error('[postMortem] Error:', e.message); } }, 60 * 1000);
// console.log(`[postMortem] Daily Post-Mortem siap — kirim tiap hari ${String(CFG.hour).padStart(2, "0")}:${String(CFG.minute).padStart(2, "0")} (+08). Panggil sendDailyPostMortem() utk manual.`);
