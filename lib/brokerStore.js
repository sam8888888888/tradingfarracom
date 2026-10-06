/**
 * lib/brokerStore.js
 * Path: src/lib/brokerStore.js
 *
 * Registry broker — baca daftar broker dari accountMapping.
 * Konsisten dengan pola yang sudah ada.
 */
import { getAllBrokersInternal } from './accountMapping';
import { getAllRegions } from './regionStore';

/**
 * Kembalikan semua broker terdaftar.
 * Format: array of { id, accountId, slot, label, region, regionLabel, vpsId, serverLocation, ... }
 * Digunakan oleh /api/brokers/status
 */
export function getBrokers() {
  const brokers = getAllBrokersInternal();
  const regions = getAllRegions();
  // FIX (5 Agu 2026, keputusan Boss — Control Center tampil label, bukan value):
  // region "london" → "LONDON Equinix LD4" (label dari regionStore), konsisten
  // dengan halaman Infrastruktur.
  const labelOf = (v) => {
    if (!v) return 'unknown';
    const exact = regions.find((x) => x.value === v);
    if (exact) return exact.label;
    // FIX (5 Agu 2026): data lama pakai "london" generic (bukan london-ld4/ld6)
    // — cari region dengan prefix supaya tetap tampil label bagus.
    const prefix = regions.find((x) => x.value.startsWith(v + '-'));
    if (prefix) return prefix.label;
    return v;
  };
  // Mapping ke format { id, label, region, vps, serverLocation }
  return brokers.map((b) => ({
    id: String(b.accountId),
    label: b.label,
    region: b.region || 'unknown',
    regionLabel: labelOf(b.region),
    vps: b.vpsName || b.vpsId || '-',
    serverLocation: b.serverLocation || '',
  }));
}
