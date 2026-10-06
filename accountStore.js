/**
 * ACCOUNT STORE — state akun (Map, 46+ akun, skala jangka panjang
 * sampai 100+) di memori + broadcast SSE
 * =====================================================================
 * (komentar riwayat lama dipertahankan, lihat versi sebelumnya)
 *
 * FIX (12 Jul 2026, ketiga): integrasi Daily Snapshot — tiap 1 menit,
 * selain cek akun offline, juga cek apakah sudah waktunya ambil
 * snapshot harian (jam 23:55 waktu lokal server) untuk fitur Export
 * PDF Laporan Performa (Harian/Mingguan/Bulanan, rentang tanggal bebas).
 */
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { getAccountMapping } from './accountMapping';
import { getVpsById } from './vpsRegistry';
import { sendTelegramAlert } from './telegramAlert';
import { checkAndTakeDailySnapshot } from './dailySnapshot';

const accounts = new Map();
const emitter = new EventEmitter();
emitter.setMaxListeners(100);
const BACKUP_PATH = process.env.STATE_BACKUP_PATH || path.join(process.cwd(), 'latest_state.json');
const BACKUP_INTERVAL_MS = 30_000;
let backupTimer = null;

const OFFLINE_THRESHOLD_MS = 5 * 60 * 1000;
const OFFLINE_CHECK_INTERVAL_MS = 60 * 1000;
const ALERT_COOLDOWN_MS = 10 * 60 * 1000;

export function upsertAccount(data) {
  const accountId = data.acc;
  const mapping = getAccountMapping(accountId);
  const vps = getVpsById(mapping.vpsId);
  const prev = accounts.get(accountId);

  const record = {
    slot: mapping.slot,
    label: mapping.label,
    serverLocation: mapping.serverLocation || '-',
    region: mapping.region || 'unknown',
    vpsName: vps ? vps.name : null,
    broker: data.brk,
    symbol: data.sym ?? null,
    leverage: data.lev ?? null,
    ping: data.ping ?? -1,
    state: data.state || 'standby',
    pauseReason: data.pauseReason || '',
    mode: data.mode || 'hardwork',
    tier: data.tier ?? null,
    tgt: data.tgt ?? null,
    ach: data.ach ?? null,
    bal: data.bal ?? null,
    flt: data.flt ?? null,
    dd: data.dd ?? null,
    mgn: data.mgn ?? null,
    grw: data.grw ?? null,
    maxdd: data.maxdd ?? null,
    wd: data.wd ?? null,
    tpl: data.tpl ?? null,
    dpf: data.dpf ?? null,
    dwr: data.dwr ?? null,
    dlot: data.dlot ?? null,
    mwd: data.mwd ?? null,
    mtpl: data.mtpl ?? null,
    mgrw: data.mgrw ?? null,
    mpf: data.mpf ?? null,
    mwr: data.mwr ?? null,
    mlot: data.mlot ?? null,
    netStatus: 'online',
    lastUpdate: Date.now(),
    _wasOffline: prev?._wasOffline ?? false,
    _lastAlertAt: prev?._lastAlertAt ?? 0,
  };
  accounts.set(accountId, record);
  emitter.emit('update', publicView(record));
  scheduleBackup();

  if (record._wasOffline) {
    record._wasOffline = false;
    const now = Date.now();
    const sinceLastAlert = now - record._lastAlertAt;

    if (sinceLastAlert >= ALERT_COOLDOWN_MS) {
      record._lastAlertAt = now;
      sendTelegramAlert(
        `✅ <b>Akun Pulih Online</b>\n\n` +
        `Slot: ${record.slot} (${record.label || '-'})\n` +
        `Broker: ${record.broker || '-'}\n` +
        `VPS: ${record.vpsName || '-'}\n` +
        `Sudah mulai lapor data lagi ke Command Center.`
      );
    } else {
      console.log(`[accountStore] Skip alert pulih untuk slot ${record.slot} — masih dalam cooldown.`);
    }
  }
}

export function removeAccount(accountId) {
  const record = accounts.get(accountId);
  if (!record) return;
  accounts.delete(accountId);
  emitter.emit('remove', record.slot);
  scheduleBackup();
}

function publicView(record) {
  const { _wasOffline, _lastAlertAt, ...rest } = record;
  return rest;
}

export function getAllAccountsPublicView() {
  const now = Date.now();
  return Array.from(accounts.values())
    .map((r) => ({
      ...publicView(r),
      netStatus: now - r.lastUpdate > OFFLINE_THRESHOLD_MS ? 'offline' : 'online',
    }))
    .sort((a, b) => a.slot - b.slot);
}

export function subscribeToUpdates(callback) {
  emitter.on('update', callback);
  return () => emitter.off('update', callback);
}

export function subscribeToRemovals(callback) {
  emitter.on('remove', callback);
  return () => emitter.off('remove', callback);
}

function scheduleBackup() {
  if (backupTimer) return;
  backupTimer = setTimeout(() => {
    backupTimer = null;
    persistToDisk();
  }, BACKUP_INTERVAL_MS);
}

function persistToDisk() {
  try {
    const snapshot = Array.from(accounts.entries());
    fs.writeFileSync(BACKUP_PATH, JSON.stringify(snapshot), 'utf-8');
  } catch (e) {
    console.error('[accountStore] Gagal backup ke disk:', e.message);
  }
}

export function restoreFromDisk() {
  try {
    if (!fs.existsSync(BACKUP_PATH)) return;
    const raw = fs.readFileSync(BACKUP_PATH, 'utf-8');
    const entries = JSON.parse(raw);
    for (const [accountId, record] of entries) {
      accounts.set(accountId, record);
    }
    console.log(`[accountStore] Restore ${entries.length} akun dari backup.`);
  } catch (e) {
    console.error('[accountStore] Gagal restore dari disk:', e.message);
  }
}

function checkOfflineAccounts() {
  const now = Date.now();
  for (const [accountId, record] of accounts.entries()) {
    const isOfflineNow = now - record.lastUpdate > OFFLINE_THRESHOLD_MS;

    if (isOfflineNow && !record._wasOffline) {
      record._wasOffline = true;
      const sinceLastAlert = now - record._lastAlertAt;

      if (sinceLastAlert >= ALERT_COOLDOWN_MS) {
        record._lastAlertAt = now;
        const menitDiam = Math.floor((now - record.lastUpdate) / 60000);
        sendTelegramAlert(
          `🔴 <b>Akun EA Berhenti Lapor!</b>\n\n` +
          `Slot: ${record.slot} (${record.label || '-'})\n` +
          `Broker: ${record.broker || '-'}\n` +
          `VPS: ${record.vpsName || '-'}\n` +
          `Sudah diam ${menitDiam} menit — kemungkinan EA crash/terminal mati.\n` +
          `Perlu dicek manual.`
        );
      } else {
        console.log(`[accountStore] Skip alert offline untuk slot ${record.slot} — masih dalam cooldown.`);
      }
    }
  }
}

setInterval(checkOfflineAccounts, OFFLINE_CHECK_INTERVAL_MS);
setInterval(() => checkAndTakeDailySnapshot(getAllAccountsPublicView), 60 * 1000);

// ── SHUTDOWN HOOK — backup data SEBELUM container mati ──
// Dengan NEXT_MANUAL_SIG_HANDLE=true, SIGTERM tidak langsung
// mematikan proses. Handler ini nge-pastikan state terakhir
// tersimpan ke disk SEBELUM proses beneran berhenti.
function shutdownHandler(signal) {
  console.error(`[accountStore] 📥 Menerima ${signal}, menyimpan state terakhir ke disk...`);
  try {
    const snapshot = Array.from(accounts.entries());
    fs.writeFileSync(BACKUP_PATH, JSON.stringify(snapshot), 'utf-8');
    console.error(`[accountStore] ✅ ${snapshot.length} akun tersimpan.`);
  } catch (e) {
    console.error('[accountStore] Gagal backup saat shutdown:', e.message);
  }
  // JANGAN panggil process.exit() — NEXT_MANUAL_SIG_HANDLE yang
  // bakal handle itu. Atau kalau tidak aktif, Docker yang kirim SIGKILL.
}

process.on('SIGTERM', () => shutdownHandler('SIGTERM'));
process.on('SIGINT', () => shutdownHandler('SIGINT'));

restoreFromDisk();
