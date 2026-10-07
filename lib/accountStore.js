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
 *
 * FIX (17 Jul 2026, atas permintaan Boss -- audit backup latest_state.json):
 * scheduleBackup()/persistToDisk() TERBUKTI lewat tes manual tidak pernah
 * benar-benar menulis file walau 11+ jam berjalan dengan data live terus
 * masuk dari 46 broker -- TIDAK ADA log sukses maupun log gagal sama
 * sekali. Ditambahkan logging EKSPLISIT (bukan cuma di catch block) di
 * kedua fungsi ini supaya kita tahu PERSIS: apakah scheduleBackup()
 * benar-benar dipanggil, apakah timernya benar-benar menyala, dan
 * apakah persistToDisk() benar-benar dieksekusi -- daripada menebak lagi.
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
// SYNC (7 Okt 2026): instance trading.farraha.com tidak menerima laporan EA —
// sumber kebenarannya file state milik instance produksi (mount read-only).
// Baca dari sana, tulis tetap ke BACKUP_PATH (milik instance sendiri).
const SYNC_PATH = process.env.STATE_SYNC_PATH || null;
const SYNC_INTERVAL_MS = 60_000;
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
    // FIX (5 Agu 2026, cross-check keterkaitan — permintaan Boss):
    // `slot` di record DULU ditimpa oleh `slot` dari payload EA (sell lot,
    // baris di bawah) → nomor slot akun hilang. Sekarang nomor slot akun
    // disimpan di field TERPISAH `accSlot`; `slot` tetap = sell lot (dipakai
    // RiskClient & Factor Exposure per Asset).
    accSlot: mapping.slot,
    label: mapping.label,
    serverLocation: mapping.serverLocation || '-',
    region: mapping.region || 'unknown',
    vpsName: vps ? vps.name : null,
    // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
    // isCent / isPropFirm dari registry broker — dipakai frontend untuk
    // memisah kelompok STANDARD / PROPFIRM / CENT di semua halaman.
    isCent: mapping.isCent === true,
    isPropFirm: mapping.isPropFirm === true,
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
    // FIX (3 Agu 2026, EA v6.5): field PROPFIRM untuk Risk Center
    hcl: data.hcl ?? null,  // hardcutLimitReached (0/1)
    dcl: data.dcl ?? null,  // dailyCutLossTotal ($)
    dhc: data.dhc ?? null,  // dailyHardcutCount
    mwd: data.mwd ?? null,
    mtpl: data.mtpl ?? null,
    mgrw: data.mgrw ?? null,
    mpf: data.mpf ?? null,
    mwr: data.mwr ?? null,
    mlot: data.mlot ?? null,
    // FIX (4 Agu 2026, EA v6.7): field baru — exposure matrix, posisi count,
    // slippage tracker, override TP/HC.
    blot: data.blot ?? null,   // total lot BUY terbuka
    slot: data.slot ?? null,   // total lot SELL terbuka
    net: data.net ?? null,     // net exposure (blot - slot)
    ops: data.ops ?? null,     // jumlah posisi terbuka (Zombie EA detector)
    slpa: data.slpa ?? null,   // slippage rata-rata % (rolling 24 jam)
    slpm: data.slpm ?? null,   // slippage maksimum % (rolling 24 jam)
    rejr: data.rejr ?? null,   // reject rate % (order ditolak broker / total) — EA v6.9
    tpovr: data.tpovr ?? null, // TP override dari web ($, 0 = auto)
    hcovr: data.hcovr ?? null, // HC override dari web ($, 0 = auto)
    // FITUR F (5 Agu 2026, EA v6.11): friction harian — dipakai
    // frictionStore utk True Net Profit PRESISI (ganti estimasi).
    tplc: data.tplc ?? null,   // realized P/L hari ini ($)
    sc: data.sc ?? null,       // spread cost hari ini ($)
    cm: data.cm ?? null,       // komisi broker hari ini ($)
    sw: data.sw ?? null,       // swap/rollover hari ini ($)
    // POINT 2 (5 Agu 2026, EA v6.12): slippage cost $ RIIL hari ini —
    // selisih harga eksekusi vs harga request order (bukan estimasi %).
    slipUsd: data.slipUsd ?? null,
    // FIX (16 Agu 2026, platform generik TheDonLabs): field GENERIK untuk
    // EA baru. `tag` = instance tag (misal "APEX") — dipakai resolver
    // command untuk membangun brokerId `acc_sym_tag` yang benar per EA.
    // Field lain (dna/eq/grd/marti/hwm/cld/inst) sengaja disimpan apa
    // adanya supaya dashboard EA baru bisa menampilkan tanpa patch server.
    tag: data.tag ?? null,
    dna: data.dna ?? null,
    eq: data.eq ?? null,
    grd: data.grd ?? null,
    marti: data.marti ?? null,
    hwm: data.hwm ?? null,
    cld: data.cld ?? null,
    inst: data.inst ?? null,
    // FIX (4 Agu 2026, Prioritas 2): HIGH-WATER MARK (HWM) — equity
    // tertinggi yang pernah dicapai akun. Dipakai hitung DD dari puncak
    // (persis aturan prop firm) & margin utilization agregat.
    hwm: prev?.hwm ?? null,    // equity peak (bal+flt tertinggi pernah tercatat)
    hwmAt: prev?.hwmAt ?? null, // timestamp saat peak tercapai
    netStatus: 'online',
    lastUpdate: Date.now(),
    _wasOffline: prev?._wasOffline ?? false,
    _lastAlertAt: prev?._lastAlertAt ?? 0,
  };
  // HWM update: kalau equity sekarang lebih tinggi dari peak → update.
  // Catatan: equity dihitung bal+flt. HWM hanya maju (monotonic), tidak
  // pernah turun — itulah definisi High-Water Mark.
  const eqNow = (data.bal ?? 0) + (data.flt ?? 0);
  if (record.hwm === null || eqNow > record.hwm) {
    record.hwm = eqNow;
    record.hwmAt = Date.now();
  }
  accounts.set(accountId, record);
  emitter.emit('update', publicView(record, accountId));
  scheduleBackup();

  if (record._wasOffline) {
    record._wasOffline = false;
    const now = Date.now();
    const sinceLastAlert = now - record._lastAlertAt;

    if (sinceLastAlert >= ALERT_COOLDOWN_MS) {
      record._lastAlertAt = now;
      sendTelegramAlert(
        `✅  <b>Akun Pulih Online</b>\n\n` +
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

function publicView(record, accountId) {
  const { _wasOffline, _lastAlertAt, ...rest } = record;
  // FIX (4 Agu 2026, Position Limit): sertakan accountId asli — dipakai
  // RiskClient resolve limit per akun (getAccountLimit).
  return { ...rest, accountId: String(accountId ?? rest.accountId ?? "") };
}

export function getAllAccountsPublicView() {
  const now = Date.now();
  return Array.from(accounts.entries())
    .map(([accountId, r]) => ({
      ...publicView(r, accountId),
      netStatus: now - r.lastUpdate > OFFLINE_THRESHOLD_MS ? 'offline' : 'online',
      // FIX (3 Agu 2026, atas permintaan Boss — akurasi saldo): kirim
      // umur data (ms) + lastUpdate eksplisit supaya UI bisa tampilkan
      // label STALE & "last update X ago" — dashboard tidak menyesatkan
      // dengan saldo basi.
      lastUpdate: r.lastUpdate ?? null,
      ageMs: now - (r.lastUpdate ?? now),
    }))
    .sort((a, b) => (a.accSlot ?? a.slot ?? 0) - (b.accSlot ?? b.slot ?? 0));
}

/**
 * Sama seperti getAllAccountsPublicView tapi dengan key accountId.
 * Dipakai oleh snapshotStore.js untuk mapping snapshot per broker.
 */
export function getAllAccountsWithId() {
  const now = Date.now();
  return Array.from(accounts.entries())
    .map(([accountId, r]) => ({
      accountId,
      ...publicView(r),
      netStatus: now - r.lastUpdate > OFFLINE_THRESHOLD_MS ? 'offline' : 'online',
      // FIX (3 Agu 2026): sama seperti getAllAccountsPublicView — umur
      // data untuk label STALE / "last update X ago".
      lastUpdate: r.lastUpdate ?? null,
      ageMs: now - (r.lastUpdate ?? now),
    }))
    .sort((a, b) => (a.accSlot ?? a.slot ?? 0) - (b.accSlot ?? b.slot ?? 0));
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
  // FIX (17 Jul 2026 -- audit): log EKSPLISIT setiap kali timer baru
  // dipasang, supaya kita tahu pasti fungsi ini benar-benar dipanggil
  // dan timer-nya benar-benar menyala (bukan cuma menduga dari log error
  // yang kosong).
  if (backupTimer) return;
  console.log(`[accountStore] 🕐 scheduleBackup() dipanggil -- timer dipasang, akan tulis dalam ${BACKUP_INTERVAL_MS / 1000} detik. Waktu: ${new Date().toISOString()}`);
  backupTimer = setTimeout(() => {
    console.log(`[accountStore] ⏰ Timer backup berbunyi, memanggil persistToDisk()... Waktu: ${new Date().toISOString()}`);
    backupTimer = null;
    persistToDisk();
  }, BACKUP_INTERVAL_MS);
}

function persistToDisk() {
  try {
    const snapshot = Array.from(accounts.entries());
    fs.writeFileSync(BACKUP_PATH, JSON.stringify(snapshot), 'utf-8');
    // FIX (17 Jul 2026 -- audit): SEBELUMNYA tidak ada log sukses sama
    // sekali, cuma log kalau gagal -- jadi kita tidak pernah tahu pasti
    // apakah fungsi ini benar-benar tercapai atau tidak pernah dipanggil.
    console.log(`[accountStore] ✅ persistToDisk() BERHASIL -- ${snapshot.length} akun tersimpan ke ${BACKUP_PATH}. Waktu: ${new Date().toISOString()}`);
  } catch (e) {
    console.error('[accountStore] ❌ persistToDisk() GAGAL:', e.message);
  }
}

export function restoreFromDisk() {
  try {
    const src = SYNC_PATH || BACKUP_PATH;
    if (!fs.existsSync(src)) {
      console.log(`[accountStore] restoreFromDisk(): file ${src} belum ada, mulai dari kosong.`);
      return;
    }
    const raw = fs.readFileSync(src, 'utf-8');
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
if (SYNC_PATH) {
  restoreFromDisk();
  setInterval(restoreFromDisk, SYNC_INTERVAL_MS);
  console.log(`[accountStore] 🔄 SYNC aktif — reload state dari ${SYNC_PATH} tiap ${SYNC_INTERVAL_MS / 1000}s.`);
}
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
    console.error(`[accountStore] ✅  ${snapshot.length} akun tersimpan.`);
  } catch (e) {
    console.error('[accountStore] Gagal backup saat shutdown:', e.message);
  }
  // JANGAN panggil process.exit() — NEXT_MANUAL_SIG_HANDLE yang
  // bakal handle itu. Atau kalau tidak aktif, Docker yang kirim SIGKILL.
}

process.on('SIGTERM', () => shutdownHandler('SIGTERM'));
process.on('SIGINT', () => shutdownHandler('SIGINT'));

restoreFromDisk();
