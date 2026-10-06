/**
 * lib/riskAlertEngine.js
 * THRESHOLD ALERT ENGINE — Fitur 3 (4 Agu 2026, keputusan Boss)
 *
 * Scan semua akun tiap 60 detik dan kirim Telegram alert otomatis
 * kalau ada yang menembus ambang risiko:
 *   1. Drawdown per akun > ALERT_DD_PCT           (default 10%)
 *   2. Floating loss per akun < -ALERT_FLOATING_USD (default $500)
 *   3. Margin level per akun < ALERT_MARGIN_PCT     (default 200%)
 *   4. Daily Hardcut count >= ALERT_HC_COUNT        (default 3)
 *   5. TOTAL floating loss gabungan < -ALERT_TOTAL_FLOAT_USD (default $10.000)
 *
 * Config lewat env (bisa di-set di .env.local):
 *   ALERT_DD_PCT, ALERT_FLOATING_USD, ALERT_MARGIN_PCT,
 *   ALERT_HC_COUNT, ALERT_TOTAL_FLOAT_USD, ALERT_COOLDOWN_SEC
 *
 * Cooldown per akun+jenis alert (default 10 menit) — anti spam.
 * Engine di-start otomatis saat modul pertama kali di-import
 * (pola sama dengan interval offline di accountStore).
 */

import { getAllAccountsWithId } from './accountStore';
import { sendAlert } from './alertSender';
// Fitur 5a (4 Agu 2026): Auto De-risking Circuit Breaker — kalau total
// floating loss menembus ambang, sistem OTOMATIS kirim Kill Switch ke
// semua broker (pause + closeall) + Telegram. Ini "zero-fault tolerance".
import { setPendingCommand } from './commandStore';
import { getBrokers } from './brokerStore';
// Fitur 5a lanjutan (4 Agu 2026): config auto de-risk dibaca DINAMIS dari
// deRiskStore SETIAP scan — Boss bisa set sendiri via UI tanpa restart.
import { getDeRiskConfig } from './deRiskStore';
// Daily Loss Limit (24 Agu 2026, Arm Risk Engine — permintaan Boss):
// batas rugi harian per akun, bisa di-set dari UI tanpa restart.
import { getDailyLimitConfig } from './dailyLimitStore';
// FIX (5 Agu 2026, Profit Sweep — permintaan Boss): saat akun capai
// profit target, otomatis masuk pembukuan withdraw (halaman Vault).
import { ensurePendingEntry } from './withdrawStore';
// FITUR B (5 Agu 2026): EOD reconciliation + discrepancy alert.
import { runReconciliation, getReconcileLog } from './reconciliationStore';
import { getSnapshotsInRange } from './dailySnapshot';
import { getCashLedger } from './withdrawStore';
// Prioritas 3 (4 Agu 2026): Daily Post-Mortem — auto-load interval-nya
// saat server start (pola sama: import di route ingest).
import './dailyPostMortem';

// ── Config dari env (dengan default) ────────────────────────────────
const CFG = {
  ddPct:        parseFloat(process.env.ALERT_DD_PCT        || '10'),
  floatUsd:     parseFloat(process.env.ALERT_FLOATING_USD  || '500'),
  marginPct:    parseFloat(process.env.ALERT_MARGIN_PCT    || '200'),
  hcCount:      parseInt(process.env.ALERT_HC_COUNT        || '3', 10),
  totalFloat:   parseFloat(process.env.ALERT_TOTAL_FLOAT_USD || '10000'),
  cooldownSec:  parseInt(process.env.ALERT_COOLDOWN_SEC    || '600', 10),
  scanInterval: parseInt(process.env.ALERT_SCAN_INTERVAL_SEC || '60', 10),
  // ── Auto De-risking Circuit Breaker (Fitur 5a) ────────────────────
  // ALERT_AUTO_DE_RISK_USD: ambang TOTAL floating loss seluruh akun
  //   yang memicu eksekusi OTOMATIS (default $20.000 — sangat konservatif).
  // ALERT_AUTO_DE_RISK_ENABLED: "true" untuk menyalakan (default true —
  //   bisa dimatikan tanpa rebuild lewat env + restart container).
  autoDeRiskUsd:  parseFloat(process.env.ALERT_AUTO_DE_RISK_USD || '20000'),
  autoDeRiskOn:   (process.env.ALERT_AUTO_DE_RISK_ENABLED || 'true') === 'true',
  autoDeRiskResetPct: parseFloat(process.env.ALERT_AUTO_DE_RISK_RESET_PCT || '0.6'),
  // ── Profit Target Notification (5 Agu 2026) ───────────────────────
  // ALERT_PROFIT_TARGET_USD: akun dengan P/L hari ini >= ambang ini
  // akan di-notifikasi (rekomendasi: pertimbangkan tarik profit).
  // 0/nonaktif kalau tidak dipakai.
  profitTargetUsd: parseFloat(process.env.ALERT_PROFIT_TARGET_USD || '1000'),
};
// State: sudah trigger atau belum. Sekali trigger, tidak trigger lagi
// sampai total floating pulih di atas 60% ambang (anti berulang).
let autoDeRiskTriggered = false;

// ── State cooldown per akun+jenis ──────────────────────────────────
const lastAlertAt = new Map();   // key: `${accountId}:${type}` → timestamp

function cooldownKey(accountId, type) {
  return `${accountId}:${type}`;
}

function inCooldown(accountId, type, now) {
  const key = cooldownKey(accountId, type);
  const last = lastAlertAt.get(key) || 0;
  return (now - last) < CFG.cooldownSec * 1000;
}

function markAlerted(accountId, type, now) {
  lastAlertAt.set(cooldownKey(accountId, type), now);
}

function fmtUsd(v) {
  return `$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

// ── Helpers ─────────────────────────────────────────────────────────
function isThreat(acc, field) {
  return acc[field] !== null && acc[field] !== undefined && !Number.isNaN(acc[field]);
}

// ── Fitur 5a: AUTO DE-RISKING CIRCUIT BREAKER ──────────────────────
// Total floating loss seluruh akun menembus ambang → kirim Kill Switch
// (pause + closeall) ke SEMUA broker + Telegram. Sekali trigger, diam
// sampai total floating pulih di atas resetPct ambang (anti berulang).
// Ambang & on/off dibaca DINAMIS dari deRiskStore — Boss set via UI.
async function checkAutoDeRisk(totalFloat, counted, now) {
  const cfg = getDeRiskConfig();          // baca fresh tiap scan
  const autoDeRiskUsd = cfg.usdThreshold;
  const resetPct = cfg.resetPct;
  if (!cfg.enabled) return;

  const hitTrigger = counted >= 3 && totalFloat < -autoDeRiskUsd;
  const recovered  = totalFloat > -autoDeRiskUsd * resetPct;

  if (hitTrigger && !autoDeRiskTriggered) {
    autoDeRiskTriggered = true;
    console.error(`[riskAlert] 🚨 AUTO DE-RISKING TRIGGERED — total floating ${fmtUsd(totalFloat)} < -$${autoDeRiskUsd}. Kirim Kill Switch ke semua broker.`);

    // Kirim Kill Switch broadcast (pause → closeall) ke semua broker
    const brokers = getBrokers();
    let sent = 0;
    for (const b of brokers) {
      if (!b.id) continue;
      try {
        await setPendingCommand(b.id, { action: 'pause',    value: null, issuedAt: new Date().toISOString(), issuedBy: 'auto-de-risk' });
        await setPendingCommand(b.id, { action: 'closeall', value: null, issuedAt: new Date().toISOString(), issuedBy: 'auto-de-risk' });
        sent++;
      } catch (e) {
        console.error(`[riskAlert] Gagal kirim kill switch ke ${b.id}:`, e.message);
      }
    }

    sendAlert(
      `🚨 <b>AUTO DE-RISKING TRIGGERED!</b>\n\n` +
      `Total floating ${counted} akun: <b>${fmtUsd(totalFloat)}</b>\n` +
      `Ambang circuit breaker: ${fmtUsd(autoDeRiskUsd)}\n` +
      `➡️ <b>KILL SWITCH dikirim ke ${sent} broker</b> (pause + close all)\n` +
      `Sistem akan diam sampai floating pulih di atas ${Math.round(resetPct * 100)}% ambang.`,
      "RISK ENGINE"
    );
  } else if (recovered && autoDeRiskTriggered) {
    autoDeRiskTriggered = false;
    console.log(`[riskAlert] ✅ Auto de-risk reset — floating pulih ke ${fmtUsd(totalFloat)}. Circuit breaker siap lagi.`);
    sendAlert(
      `✅ <b>Auto De-risking RESET</b>\n\n` +
      `Total floating pulih ke ${fmtUsd(totalFloat)} (di atas ${Math.round(resetPct * 100)}% ambang).\n` +
      `Circuit breaker aktif kembali untuk siklus berikutnya.`,
      "RISK ENGINE"
    );
  }
}

// ── Scan utama ─────────────────────────────────────────────────────
export function scanRiskAlerts() {
  const accounts = getAllAccountsWithId();
  const now = Date.now();
  let alerts = [];

  // 5. Total floating gabungan (semua akun, termasuk offline yang punya data)
  let totalFloat = 0;
  let counted = 0;
  for (const acc of accounts) {
    if (isThreat(acc, 'flt')) { totalFloat += acc.flt; counted++; }
  }
  // Fitur 5a: Auto De-risking Circuit Breaker — cek SETELAH totalFloat
  // dihitung, SEBELUM alert per-akun (prioritas tertinggi).
  checkAutoDeRisk(totalFloat, counted, now).catch(e =>
    console.error('[riskAlert] Error auto de-risk:', e.message)
  );
  if (counted >= 3 && totalFloat < -CFG.totalFloat) {
    if (!inCooldown('__aggregate__', 'totalFloat', now)) {
      markAlerted('__aggregate__', 'totalFloat', now);
      alerts.push(
        `🛑 <b>FLOATING AGREGAT KRITIS!</b>\n\n` +
        `Total floating ${counted} akun: <b>${fmtUsd(totalFloat)}</b>\n` +
        `Ambang: ${fmtUsd(CFG.totalFloat)}\n` +
        `Rekomendasi: evaluasi Kill Switch atau pause grup.`
      );
    }
  }

  for (const acc of accounts) {
    if (acc.netStatus === 'offline') continue;   // offline sudah ditangani accountStore

    // 1. Drawdown per akun
    if (isThreat(acc, 'dd') && acc.dd > CFG.ddPct) {
      if (!inCooldown(acc.accountId, 'dd', now)) {
        markAlerted(acc.accountId, 'dd', now);
        alerts.push(
          `⚠️ <b>Drawdown Tinggi</b>\n\n` +
          `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
          `Broker: ${acc.broker || '-'}\n` +
          `DD: <b>${acc.dd.toFixed(2)}%</b> (ambang ${CFG.ddPct}%)\n` +
          `Balance: ${fmtUsd(acc.bal ?? 0)} | Margin: ${acc.mgn != null ? acc.mgn.toFixed(0) + '%' : '-'}`
        );
      }
    }

    // 2. Floating loss per akun
    if (isThreat(acc, 'flt') && acc.flt < -CFG.floatUsd) {
      if (!inCooldown(acc.accountId, 'float', now)) {
        markAlerted(acc.accountId, 'float', now);
        alerts.push(
          `⚠️ <b>Floating Loss Besar</b>\n\n` +
          `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
          `Broker: ${acc.broker || '-'}\n` +
          `Floating: <b>-${fmtUsd(acc.flt)}</b> (ambang ${fmtUsd(CFG.floatUsd)})\n` +
          `DD: ${acc.dd != null ? acc.dd.toFixed(2) + '%' : '-'} | Margin: ${acc.mgn != null ? acc.mgn.toFixed(0) + '%' : '-'}`
        );
      }
    }

    // 3. Margin level per akun
    if (isThreat(acc, 'mgn') && acc.mgn < CFG.marginPct) {
      if (!inCooldown(acc.accountId, 'margin', now)) {
        markAlerted(acc.accountId, 'margin', now);
        alerts.push(
          `🚨 <b>Margin Level Rendah</b>\n\n` +
          `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
          `Broker: ${acc.broker || '-'}\n` +
          `Margin: <b>${acc.mgn.toFixed(0)}%</b> (ambang ${CFG.marginPct}%) — risiko stop-out!\n` +
          `Floating: ${acc.flt != null ? fmtUsd(acc.flt) : '-'}`
        );
      }
    }

    // 4. Hardcut count per akun
    if (isThreat(acc, 'dhc') && acc.dhc >= CFG.hcCount) {
      if (!inCooldown(acc.accountId, 'hc', now)) {
        markAlerted(acc.accountId, 'hc', now);
        alerts.push(
          `🔴 <b>Hardcut Beruntun Hari Ini</b>\n\n` +
          `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
          `Broker: ${acc.broker || '-'}\n` +
          `HC hari ini: <b>${acc.dhc}</b> (ambang ${CFG.hcCount})\n` +
          `Mode: ${acc.mode || '-'} | State: ${acc.state || '-'}`
        );
      }
    }

    // 4b. Daily Loss Limit (24 Agu 2026, Arm Risk Engine — permintaan Boss):
    // akun menembus batas rugi harian (dcl = dailyCutLossTotal dari EA)
    // → alert Telegram. Config dibaca DINAMIS tiap scan (bisa di-set UI).
    {
      const dlCfg = getDailyLimitConfig();
      if (dlCfg.enabled && isThreat(acc, 'dcl') && acc.dcl < -dlCfg.usdLimit) {
        if (!inCooldown(acc.accountId, 'dailyLoss', now)) {
          markAlerted(acc.accountId, 'dailyLoss', now);
          alerts.push(
            `🚨 <b>DAILY LOSS LIMIT TERCAPAI</b>\n\n` +
            `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
            `Broker: ${acc.broker || '-'}\n` +
            `Rugi hari ini: <b>-${fmtUsd(acc.dcl)}</b> (ambang ${fmtUsd(dlCfg.usdLimit)})\n` +
            `Rekomendasi: pertimbangkan pause akun / evaluasi strategi.`
          );
        }
      }
    }

    // 5. Profit target tercapai (5 Agu 2026 — adopsi nasehat "Profit Sweep"):
    // akun dengan P/L hari ini >= ambang → notifikasi rekomendasi tarik profit.
    if (CFG.profitTargetUsd > 0 && isThreat(acc, 'tpl') && (acc.tpl || 0) >= CFG.profitTargetUsd) {
      if (!inCooldown(acc.accountId, 'profit', now)) {
        markAlerted(acc.accountId, 'profit', now);
        alerts.push(
          `💰 <b>Profit Target Tercapai!</b>\n\n` +
          `Slot: ${acc.accSlot ?? acc.slot} (${acc.label || '-'})\n` +
          `Broker: ${acc.broker || '-'}\n` +
          `P/L hari ini: <b>+${fmtUsd(acc.tpl)}</b> (target ${fmtUsd(CFG.profitTargetUsd)})\n` +
          `Rekomendasi: pertimbangkan tarik/mengamankan profit.`
        );
      }
      // FIX (5 Agu 2026, Profit Sweep — permintaan Boss): catat otomatis
      // ke pembukuan withdraw (halaman Vault) supaya tidak terlewat.
      try {
        ensurePendingEntry({
          accountId: acc.accountId,
          slot: acc.accSlot ?? acc.slot,  // FIX 5 Agu: slot publicView = sell lot
          label: acc.label,
          profitUsd: acc.tpl,
          source: 'auto',
        });
      } catch (e) {
        console.error('[vault] Gagal auto-create pending:', e.message);
      }
    }
  }

  if (alerts.length > 0) {
    console.log(`[riskAlert] ${alerts.length} alert terpicu — kirim ke semua channel.`);
    // Gabung jadi 1 pesan kalau banyak (hemat notifikasi)
    sendAlert(alerts.join('\n\n━━━━━━━━━━━\n\n'), "RISK ENGINE");
  }

  return alerts.length;
}

// ── FITUR B: EOD Reconciliation (cek tiap scan, jalan sekali/hari) ──
function checkEodReconciliation() {
  try {
    const log = getReconcileLog();
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
    if (log.some((e) => e.date === yesterday)) return; // sudah di-reconcile
    const accounts = getAllAccountsWithId();
    const snapshots = getSnapshotsInRange('2000-01-01', '2100-12-31');
    const ledger = getCashLedger();
    const r = runReconciliation({ accounts, snapshots, ledger, date: yesterday });
    if (r.ok && r.alert) {
      sendAlert(`🔍 DISCREPANCY REKONSILIASI ${r.alert.date}!\nBalance: $${r.alert.balanceEnd} vs expected: $${r.alert.expected}\nSelisih: $${r.alert.discrepancy}\nPerlu audit manual (koreksi saldo/dividend adjustment?)`, "RECONCILE");
    } else if (r.ok) {
      console.log(`[reconcile] ${r.entry.date}: ${r.entry.status} — balance ${r.entry.balanceEnd} cocok`);
    }
  } catch (e) {
    console.error('[reconcile] Error EOD check:', e.message);
  }
}

// ── Start interval (pola sama seperti accountStore) ────────────────
setInterval(() => {
  try {
    scanRiskAlerts();
  } catch (e) {
    console.error('[riskAlert] Error saat scan:', e.message);
  }
  checkEodReconciliation();
}, CFG.scanInterval * 1000);

const _dr = getDeRiskConfig();
console.log(`[riskAlert] Engine aktif — scan tiap ${CFG.scanInterval}s | DD>${CFG.ddPct}% | float>-$${CFG.floatUsd} | margin<${CFG.marginPct}% | HC>=${CFG.hcCount} | total>-$${CFG.totalFloat} | AUTO-DE-RISK ${_dr.enabled ? `ON (${fmtUsd(_dr.usdThreshold)})` : 'OFF'}`);
