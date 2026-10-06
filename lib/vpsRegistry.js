/**
 * VPS REGISTRY — daftar VPS MILIK KITA SENDIRI yang menjalankan
 * terminal MT5 (BEDA dari serverLocation broker, lihat catatan di
 * lib/accountMapping.js).
 * =====================================================================
 * FIX (10 Jul 2026, atas permintaan Boss): dipakai untuk tracking/
 * maintenance — "akun X ini macet, dia jalan di VPS mana punya kita?"
 * Disimpan di file JSON di disk (sama pola dengan lib/accountMapping.js),
 * bisa ditambah/dihapus dari Admin Area tanpa redeploy.
 *
 * FIX (12 Jul 2026, atas permintaan Boss): tambah editVps() — nama VPS
 * sekarang bisa diedit langsung, TANPA hapus+buat ulang (yang tadinya
 * bikin broker yang assign ke VPS itu jadi yatim). CATATAN PENTING:
 * `id` TIDAK ikut berubah saat edit (tetap dari slug nama ASLI saat
 * dibuat pertama kali) — supaya referensi broker.vpsId tidak putus.
 * Yang berubah cuma `name` (tampilan).
 */
import fs from 'fs';
import path from 'path';

const VPS_PATH = process.env.VPS_DATA_PATH || path.join(process.cwd(), 'data', 'vps.json');

const DEFAULT_VPS = [
  { id: 'vps-london-1', name: 'VPS-London-1' },
  { id: 'vps-london-2', name: 'VPS-London-2' },
  { id: 'vps-london-3', name: 'VPS-London-3' },
  { id: 'vps-eropa',    name: 'VPS-Eropa' },
  { id: 'vps-usa',      name: 'VPS-USA' },
  { id: 'vps-singapore',name: 'VPS-Singapore' },
  { id: 'vps-hongkong', name: 'VPS-Hongkong' },
];

let vpsList = null;

function loadVpsList() {
  if (vpsList) return vpsList;
  try {
    if (fs.existsSync(VPS_PATH)) {
      vpsList = JSON.parse(fs.readFileSync(VPS_PATH, 'utf-8'));
      return vpsList;
    }
  } catch (e) {
    console.error('[vpsRegistry] Gagal baca vps.json, pakai default bawaan:', e.message);
  }
  vpsList = DEFAULT_VPS.map((v) => ({ ...v }));
  persist();
  return vpsList;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(VPS_PATH), { recursive: true });
    if (fs.existsSync(VPS_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(VPS_PATH, VPS_PATH.replace('.json', `_backup_${ts}.json`));
    }
    fs.writeFileSync(VPS_PATH, JSON.stringify(vpsList, null, 2), 'utf-8');
  } catch (e) {
    console.error('[vpsRegistry] GAGAL simpan vps.json:', e.message);
    throw new Error('Gagal menyimpan data VPS ke disk');
  }
}

export function getAllVps() {
  return loadVpsList();
}

export function getVpsById(id) {
  if (!id) return null;
  return loadVpsList().find((v) => v.id === id) || null;
}

function slugify(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '');
}

export function addVps(name) {
  const list = loadVpsList();
  const trimmed = String(name || '').trim();
  if (!trimmed) throw new Error('Nama VPS wajib diisi');

  const id = slugify(trimmed);
  if (!id) throw new Error('Nama VPS tidak valid (harus mengandung huruf/angka)');
  if (list.some((v) => v.id === id)) {
    throw new Error('VPS dengan nama ini sudah ada');
  }

  const record = { id, name: trimmed };
  list.push(record);
  persist();
  return record;
}

/** Edit nama VPS — id TETAP (referensi broker.vpsId tidak putus). */
export function editVps(id, newName) {
  const list = loadVpsList();
  const vps = list.find((v) => v.id === id);
  if (!vps) throw new Error('VPS tidak ditemukan');
  const trimmed = String(newName || '').trim();
  if (!trimmed) throw new Error('Nama VPS wajib diisi');
  vps.name = trimmed;
  persist();
  return vps;
}

export function deleteVps(id) {
  const list = loadVpsList();
  const idx = list.findIndex((v) => v.id === id);
  if (idx === -1) throw new Error('VPS tidak ditemukan');
  const [removed] = list.splice(idx, 1);
  persist();
  return removed;
}
