/**
 * ZONE REGISTRY — pengelompokan REGION buat kebutuhan tampilan MONITOR
 * FISIK Boss (misal 1 layar "Asia" gabung Singapore+HongKong+Japan).
 * =====================================================================
 * Dibuat (12 Jul 2026, atas permintaan Boss): Region tetap RINCI (per
 * kota/data center — buat pencatatan broker akurat), tapi halaman
 * Kinerja sekarang berdasarkan ZONA (gabungan beberapa region jadi 1
 * layar) — supaya jumlah layar monitor Boss tidak meledak walau Region
 * makin detail (LD4 vs LD6, Jakarta, Shanghai, dst nanti).
 *
 * 1 Region WAJIB masuk 1 Zona (field zoneValue di regionStore.js).
 * 1 Zona = 1 halaman Kinerja (/kinerja/[zone]), isinya SEMUA broker
 * dari SEMUA region yang tergabung di zona itu.
 */
import fs from 'fs';
import path from 'path';

const ZONES_PATH = process.env.ZONES_DATA_PATH || path.join(process.cwd(), 'data', 'zones.json');

const DEFAULT_ZONES = [
  { value: 'uk', label: 'UK (London)' },
  { value: 'euro', label: 'Eropa (Amsterdam/Frankfurt)' },
  { value: 'usa', label: 'USA' },
  { value: 'asia', label: 'Asia' },
];

let zones = null;

function loadZones() {
  if (zones) return zones;
  try {
    if (fs.existsSync(ZONES_PATH)) {
      zones = JSON.parse(fs.readFileSync(ZONES_PATH, 'utf-8'));
      return zones;
    }
  } catch (e) {
    console.error('[zoneStore] Gagal baca zones.json, pakai default:', e.message);
  }
  zones = DEFAULT_ZONES.map((z) => ({ ...z }));
  persist();
  return zones;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(ZONES_PATH), { recursive: true });
    if (fs.existsSync(ZONES_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(ZONES_PATH, ZONES_PATH.replace('.json', `_backup_${ts}.json`));
    }
    fs.writeFileSync(ZONES_PATH, JSON.stringify(zones, null, 2), 'utf-8');
  } catch (e) {
    console.error('[zoneStore] GAGAL simpan zones.json:', e.message);
    throw new Error('Gagal menyimpan data zona ke disk');
  }
}

function slugify(text) {
  return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');
}

export function getAllZones() {
  return loadZones();
}

export function getZoneByValue(value) {
  return loadZones().find((z) => z.value === value) || null;
}

export function addZone(label) {
  const list = loadZones();
  const trimmed = String(label || '').trim();
  if (!trimmed) throw new Error('Nama zona wajib diisi');
  const value = slugify(trimmed);
  if (!value) throw new Error('Nama zona tidak valid');
  if (list.some((z) => z.value === value)) throw new Error('Zona dengan nama ini sudah ada');
  const record = { value, label: trimmed };
  list.push(record);
  persist();
  return record;
}

export function editZoneLabel(value, newLabel) {
  const list = loadZones();
  const zone = list.find((z) => z.value === value);
  if (!zone) throw new Error('Zona tidak ditemukan');
  const trimmed = String(newLabel || '').trim();
  if (!trimmed) throw new Error('Nama zona wajib diisi');
  zone.label = trimmed;
  persist();
  return zone;
}

export function deleteZone(value) {
  const list = loadZones();
  const idx = list.findIndex((z) => z.value === value);
  if (idx === -1) throw new Error('Zona tidak ditemukan');
  const [removed] = list.splice(idx, 1);
  persist();
  return removed;
}
