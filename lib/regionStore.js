/**
 * REGION REGISTRY — daftar region (London LD4/LD6/Eropa/USA/Asia/dst),
 * CRUD penuh dari Admin Area.
 * =====================================================================
 * (komentar riwayat lama dipertahankan)
 *
 * FIX (12 Jul 2026, sistem ZONA): tiap region SEKARANG WAJIB punya
 * `zoneValue` — menentukan region ini "gabung" ke halaman Kinerja
 * mana (1 Zona = 1 halaman, bisa gabung banyak region). Lihat
 * lib/zoneStore.js untuk detail konsep Zona.
 */
import fs from 'fs';
import path from 'path';

const REGIONS_PATH = process.env.REGIONS_DATA_PATH || path.join(process.cwd(), 'data', 'regions.json');

// Seed pertama kali — SEKARANG langsung dipecah UK jadi LD4/LD6 sejak
// awal (atas permintaan Boss — mau bandingkan performa data center
// lama vs baru). Kalau regions.json SUDAH ADA dari sebelumnya (belum
// punya zoneValue), pakai endpoint migrasi (/api/admin/migrate-zones).
const DEFAULT_REGIONS = [
  { value: 'london-ld4', label: 'London LD4', zoneValue: 'uk' },
  { value: 'london-ld6', label: 'London LD6', zoneValue: 'uk' },
  { value: 'europe', label: 'Europa (Frankfurt / Amsterdam)', zoneValue: 'euro' },
  { value: 'usa', label: 'USA (New York / New Jersey / Ashburn)', zoneValue: 'usa' },
  // FIX (3 Agu 2026, atas permintaan Boss): ASIA dipecah jadi 3 region
  // (seperti London LD4/LD6) — TOKYO, HONG KONG, SINGAPORE. Zona tetap
  // "asia" di Performance, tapi region rinci untuk laporan/penempatan.
  { value: 'tokyo', label: 'TOKYO (Tokyo 09)', zoneValue: 'asia' },
  { value: 'hongkong', label: 'HONG KONG (Hongkong 13)', zoneValue: 'asia' },
  { value: 'singapore', label: 'SINGAPORE (Singapore 09/10)', zoneValue: 'asia' },
];

let regions = null;

function loadRegions() {
  if (regions) return regions;
  try {
    if (fs.existsSync(REGIONS_PATH)) {
      regions = JSON.parse(fs.readFileSync(REGIONS_PATH, 'utf-8'));
      return regions;
    }
  } catch (e) {
    console.error('[regionStore] Gagal baca regions.json, pakai default bawaan:', e.message);
  }
  regions = DEFAULT_REGIONS.map((r) => ({ ...r }));
  persist();
  return regions;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(REGIONS_PATH), { recursive: true });
    if (fs.existsSync(REGIONS_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(REGIONS_PATH, REGIONS_PATH.replace('.json', `_backup_${ts}.json`));
    }
    fs.writeFileSync(REGIONS_PATH, JSON.stringify(regions, null, 2), 'utf-8');
  } catch (e) {
    console.error('[regionStore] GAGAL simpan regions.json:', e.message);
    throw new Error('Gagal menyimpan data region ke disk');
  }
}

function slugify(text) {
  return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');
}

export function getAllRegions() {
  return loadRegions();
}

export function getRegionByValue(value) {
  return loadRegions().find((r) => r.value === value) || null;
}

/** Semua region yang tergabung dalam 1 zona (dipakai halaman Kinerja). */
export function getRegionsByZone(zoneValue) {
  return loadRegions().filter((r) => r.zoneValue === zoneValue);
}

export function addRegion(label, zoneValue) {
  const list = loadRegions();
  const trimmed = String(label || '').trim();
  if (!trimmed) throw new Error('Nama region wajib diisi');
  if (!zoneValue) throw new Error('Zona wajib dipilih');

  const value = slugify(trimmed);
  if (!value) throw new Error('Nama region tidak valid (harus mengandung huruf/angka)');
  if (list.some((r) => r.value === value)) {
    throw new Error('Region dengan nama ini sudah ada');
  }

  const record = { value, label: trimmed, zoneValue };
  list.push(record);
  persist();
  return record;
}

export function editRegion(value, { label, zoneValue }) {
  const list = loadRegions();
  const region = list.find((r) => r.value === value);
  if (!region) throw new Error('Region tidak ditemukan');
  if (label !== undefined) {
    const trimmed = String(label).trim();
    if (!trimmed) throw new Error('Nama region wajib diisi');
    region.label = trimmed;
  }
  if (zoneValue !== undefined) {
    if (!zoneValue) throw new Error('Zona wajib dipilih');
    region.zoneValue = zoneValue;
  }
  persist();
  return region;
}

export function deleteRegion(value) {
  const list = loadRegions();
  const idx = list.findIndex((r) => r.value === value);
  if (idx === -1) throw new Error('Region tidak ditemukan');
  const [removed] = list.splice(idx, 1);
  persist();
  return removed;
}
