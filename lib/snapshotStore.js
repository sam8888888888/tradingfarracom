/**
 * lib/snapshotStore.js
 * Path: src/lib/snapshotStore.js
 *
 * Snapshot store — baca snapshot terakhir tiap broker dari accountStore.
 * Konsisten dengan pola yang sudah ada di accountStore.js.
 */
import { getAllAccountsWithId } from './accountStore';

/**
 * Kembalikan semua snapshot broker.
 * Format: { [accountId]: { balance, equity, mode, positions, lastSeen, ... } }
 * Digunakan oleh /api/brokers/status
 */
export function getSnapshots() {
  const accounts = getAllAccountsWithId();
  const snapshots = {};

  for (const acc of accounts) {
    snapshots[acc.accountId] = {
      balance:      acc.bal ?? 0,
      equity:       (acc.bal ?? 0) + (acc.flt ?? 0),
      mode:         acc.mode ?? 'GANAS',
      // FIX (16 Agu 2026, platform generik): EA (Tante Hedon & APEX) kirim
      // state "standby" saat pause — BUKAN "paused" (server malah menolak
      // "paused" sebagai state tidak valid). EngineOn hanya true saat state
      // eksplisit "active"; standby/freeze = engine mati/tahan.
      engineOn:     acc.state === 'active',
      lastSeen:     acc.lastUpdate ? new Date(acc.lastUpdate).toISOString() : null,
      marginLevel:  acc.mgn ?? 0,
      todayPnL:     acc.dpf ?? 0,
      lockedReason: acc.pauseReason?.includes('lock') ? acc.pauseReason : null,
      positions:    [], // akan diisi dari data EA jika ada
      tpOverride:   acc.tgt ?? 0,
      hcOverride:   acc.ach ?? 0,
    };
  }

  return snapshots;
}

/**
 * Update satu field snapshot broker (dari ack command).
 * Dipanggil oleh /api/brokers/poll POST
 */
export async function updateSnapshot(brokerId, data) {
  // Snapshot diupdate otomatis oleh EA via /api/ingest — data dari sini
  // hanya untuk audit command ack. Disimpan di memori saja.
  // Jika perlu persistence, bisa ditambahkan nanti.
  console.log(`[snapshotStore] updateSnapshot(${brokerId}):`, JSON.stringify(data));
}
