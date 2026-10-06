/**
 * MIGRASI ZONA — dijalankan SEKALI (atas permintaan Boss, 12 Jul 2026)
 * untuk pindah dari sistem lama (Region datar: london/europe/usa/asia)
 * ke sistem Zona (Region lebih rinci, dikelompokkan ke Zona buat
 * tampilan monitor).
 *
 * KHUSUS LONDON: dipecah jadi london-ld4 & london-ld6 OTOMATIS —
 * dideteksi dari field serverLocation yang SUDAH ADA di data broker
 * (formatnya sudah mengandung "LD4" atau "LD6", misal
 * "London LD6 25"), TIDAK PERLU Boss edit 27 broker satu-satu manual.
 *
 * AMAN dijalankan berkali-kali (idempotent) — kalau region/zona sudah
 * ada, di-skip; broker yang sudah bukan "london" lagi tidak disentuh.
 */
import { getAllZones, addZone } from './zoneStore';
import { getAllRegions, addRegion, editRegion, deleteRegion } from './regionStore';
import { getAllBrokersInternal, updateBroker } from './accountMapping';

const ZONE_SEEDS = [
  { value: 'uk', label: 'UK (London)' },
  { value: 'euro', label: 'Eropa (Amsterdam/Frankfurt)' },
  { value: 'usa', label: 'USA' },
  { value: 'asia', label: 'Asia' },
];

export function migrateToZoneSystem() {
  const log = [];

  // ── 1. Pastikan 4 zona dasar ada ──────────────────────────────────
  const existingZones = getAllZones();
  for (const seed of ZONE_SEEDS) {
    if (!existingZones.some((z) => z.value === seed.value)) {
      addZone(seed.label); // slugify(seed.label) akan hasilkan value yang sama persis
      log.push(`Zona dibuat: ${seed.label}`);
    }
  }

  // ── 2. Pastikan region "europe", "usa", "asia" punya zoneValue ────
  const regions = getAllRegions();
  const zoneMapping = { europe: 'euro', usa: 'usa', asia: 'asia' };
  for (const [regionValue, zoneValue] of Object.entries(zoneMapping)) {
    const region = regions.find((r) => r.value === regionValue);
    if (region && !region.zoneValue) {
      editRegion(regionValue, { zoneValue });
      log.push(`Region "${regionValue}" di-assign ke zona "${zoneValue}"`);
    }
  }

  // ── 3. Pecah "london" jadi "london-ld4" & "london-ld6" ────────────
  const londonRegion = regions.find((r) => r.value === 'london');
  if (londonRegion) {
    // Buat 2 region baru kalau belum ada
    const currentRegions = getAllRegions();
    if (!currentRegions.some((r) => r.value === 'london-ld4')) {
      addRegion('London LD4', 'uk');
      log.push('Region "London LD4" dibuat');
    }
    if (!currentRegions.some((r) => r.value === 'london-ld6')) {
      addRegion('London LD6', 'uk');
      log.push('Region "London LD6" dibuat');
    }

    // Reassign semua broker yang masih region="london" berdasarkan
    // serverLocation (deteksi otomatis "LD4" atau "LD6" di teksnya)
    const brokers = getAllBrokersInternal();
    let movedLd4 = 0;
    let movedLd6 = 0;
    let ambiguous = [];

    for (const broker of brokers) {
      if (broker.region !== 'london') continue;

      const loc = String(broker.serverLocation || '').toUpperCase();
      let targetRegion;
      if (loc.includes('LD4')) {
        targetRegion = 'london-ld4';
        movedLd4++;
      } else if (loc.includes('LD6')) {
        targetRegion = 'london-ld6';
        movedLd6++;
      } else {
        // Fallback aman: kalau tidak jelas LD4/LD6-nya, taruh LD4 dulu
        // (Boss bisa edit manual belakangan kalau salah)
        targetRegion = 'london-ld4';
        ambiguous.push(broker.label);
        movedLd4++;
      }

      updateBroker(broker.slot, { region: targetRegion });
    }

    log.push(`${movedLd4} broker dipindah ke London LD4, ${movedLd6} broker ke London LD6`);
    if (ambiguous.length > 0) {
      log.push(`⚠️ Tidak jelas LD4/LD6 untuk: ${ambiguous.join(', ')} — ditaruh LD4 sementara, cek manual`);
    }

    // Hapus region "london" lama (sekarang sudah tidak dipakai broker manapun)
    try {
      deleteRegion('london');
      log.push('Region "london" lama dihapus (sudah tidak dipakai)');
    } catch (e) {
      log.push(`Region "london" tidak bisa dihapus: ${e.message}`);
    }
  } else {
    log.push('Region "london" tidak ditemukan (mungkin migrasi sudah pernah jalan sebelumnya)');
  }

  return log;
}
