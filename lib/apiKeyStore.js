/**
 * API KEY STORE — manajemen API Key untuk Command Center
 * =====================================================================
 * Dibuat: 27 Jul 2026 — untuk mendukung white-label Command Center ($599)
 * 
 * FIX KRITIS (11 Agu 2026, audit Aaron — temuan K1): API key sekarang
 * disimpan TERENKRIPSI at-rest (AES-256-GCM) di api-keys.json.
 * - File di disk TIDAK lagi berisi key plaintext (sebelumnya: {key: "cc_live_..."}).
 * - Master key disimpan di FILE data/.api_key_master (bukan process.env) —
 *   Next.js standalone meng-inline env BERBEDA antar route bundle saat
 *   build (pelajaran bug captcha 3 Agu), jadi env TIDAK aman dipakai
 *   sebagai master key lintas bundle. File di volume dibaca konsisten
 *   oleh semua bundle.
 * - Verifikasi HMAC (MODE 1 di ingestSecurity) tetap butuh plaintext di
 *   MEMORY — jadi decrypt dilakukan saat load, key plaintext hanya ada
 *   di RAM, tidak pernah ditulis ke disk.
 * - Migrasi otomatis: file lama yang masih plaintext akan di-encrypt
 *   saat load pertama kali (EA tidak perlu diubah — key value sama).
 * 
 * Tujuan:
 * - Boss (internal): generate 1 key, pakai di semua 55 EA
 * - Aaron (beli white-label): generate key sendiri dari UI, pakai di EA-nya
 * - Validasi ingest: cek key dari store, bukan hardcode env saja
 * 
 * Disk-backed (JSON), tidak perlu database — konsisten dengan pola
 * settingsStore.js, accountStore.js, dll yang sudah ada.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { safeWriteFile } from "./atomicWrite";

// FIX (audit Aaron 5 Des 2026, #11): perbandingan konstan-waktu untuk
// secret — mencegah side-channel timing (murah diperbaiki, tidak ada
// perubahan perilaku).
function eqStr(a, b) {
  const ba = Buffer.from(String(a ?? ""), "utf8");
  const bb = Buffer.from(String(b ?? ""), "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

const API_KEYS_PATH = process.env.API_KEYS_DATA_PATH
  || path.join(process.cwd(), 'data', 'api-keys.json');

// FIX (11 Agu 2026, K1): master key enkripsi di FILE volume, bukan env.
const MASTER_KEY_PATH = process.env.API_KEY_MASTER_PATH
  || path.join(process.cwd(), 'data', '.api_key_master');

const ENC_ALGO = 'aes-256-gcm';
const ENC_PREFIX = 'v1:'; // format: v1:<iv hex>:<authTag hex>:<cipher hex>

/** @type {Array<{id: string, name: string, key: string, createdAt: string, lastUsedAt: string|null, isActive: boolean}>} */
let apiKeys = null;
let masterKeyCache = null;

/** Baca master key dari file; generate + simpan kalau belum ada (mode 600). */
function getMasterKey() {
  if (masterKeyCache) return masterKeyCache;
  try {
    if (fs.existsSync(MASTER_KEY_PATH)) {
      const raw = fs.readFileSync(MASTER_KEY_PATH, 'utf-8').trim();
      if (raw.length >= 32) {
        masterKeyCache = Buffer.from(raw, 'hex');
        return masterKeyCache;
      }
    }
    // Generate 32-byte random, simpan mode 600
    const mk = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(MASTER_KEY_PATH), { recursive: true });
    safeWriteFile(MASTER_KEY_PATH, mk.toString('hex'), { encoding: 'utf-8', mode: 0o600 });
    masterKeyCache = mk;
    console.log('[apiKeyStore] Master key baru dibuat:', MASTER_KEY_PATH);
    return mk;
  } catch (e) {
    console.error('[apiKeyStore] Gagal baca/buat master key:', e.message);
    throw new Error('Gagal mengakses master key API');
  }
}

/** Encrypt plaintext key → "v1:iv:tag:cipher" (hex). */
function encryptKey(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ENC_ALGO, getMasterKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf-8'), cipher.final()]);
  return `${ENC_PREFIX}${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
}

/** Decrypt "v1:iv:tag:cipher" → plaintext. Throw kalau gagal (key rusak). */
function decryptKey(stored) {
  if (typeof stored !== 'string' || !stored.startsWith(ENC_PREFIX)) {
    throw new Error('Format key terenkripsi tidak valid');
  }
  const parts = stored.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) throw new Error('Format key terenkripsi tidak lengkap');
  const [ivHex, tagHex, cipherHex] = parts;
  const decipher = crypto.createDecipheriv(ENC_ALGO, getMasterKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(cipherHex, 'hex')), decipher.final()]).toString('utf-8');
}

/** Deteksi & migrasi entry plaintext lama → encrypted, lalu persist. */
function migrateIfNeeded(keys) {
  let changed = false;
  for (const k of keys) {
    if (k.keyEnc) {
      // Sudah encrypted — pastikan tidak ada field key plaintext tersisa
      if (k.key) { delete k.key; changed = true; }
    } else if (k.key) {
      // Entry lama plaintext → encrypt
      k.keyEnc = encryptKey(k.key);
      delete k.key;
      changed = true;
    }
  }
  return changed;
}

function load() {
  if (apiKeys) return apiKeys;
  try {
    if (fs.existsSync(API_KEYS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(API_KEYS_PATH, 'utf-8'));
      if (!Array.isArray(parsed)) throw new Error('format api-keys.json bukan array');
      // Migrasi otomatis plaintext → encrypted (sekali saja)
      const changed = migrateIfNeeded(parsed);
      if (changed) persist(parsed);
      // Decrypt semua key ke memory (plaintext hanya di RAM)
      for (const k of parsed) {
        if (k.keyEnc) k.key = decryptKey(k.keyEnc);
      }
      apiKeys = parsed;
      return apiKeys;
    }
  } catch (e) {
    console.error('[apiKeyStore] Gagal baca api-keys.json:', e.message);
  }
  apiKeys = [];
  persist(apiKeys);
  return apiKeys;
}

function persist(keys = apiKeys) {
  try {
    fs.mkdirSync(path.dirname(API_KEYS_PATH), { recursive: true });
    // Pastikan semua entry terenkripsi sebelum ditulis ke disk
    const out = (keys || []).map(k => {
      const enc = k.keyEnc || (k.key ? encryptKey(k.key) : undefined);
      const { key: _k, keyEnc: _e, ...rest } = k;
      return { ...rest, keyEnc: enc };
    });
    safeWriteFile(API_KEYS_PATH, JSON.stringify(out, null, 2), 'utf-8');
  } catch (e) {
    console.error('[apiKeyStore] GAGAL simpan api-keys.json:', e.message);
    throw new Error('Gagal menyimpan API key ke disk');
  }
}

/**
 * Generate API key baru — format: cc_live_[32 hex chars]
 * Prefix "cc_live_" memudahkan identifikasi sumber key.
 * FIX (8 Sep 2026, audit real-money Aaron): role & ownerUsername & flag
 * exportEnabled KINI DISIMPAN. Sebelumnya tidak pernah disimpan sehingga
 * validateExportKey memberi default manager ke SEMUA key (termasuk key EA
 * yang diedarkan ke VPS broker) → key ingest bisa menarik seluruh data.
 */
export function generateApiKey(name = 'Default', role = 'manager', ownerUsername = '', exportEnabled = false) {
  const keys = load();
  const raw  = crypto.randomBytes(32).toString('hex');
  const key  = `cc_live_${raw}`;
  const entry = {
    id:         crypto.randomUUID(),
    name:       String(name).slice(0, 100),
    role:       String(role || 'manager').slice(0, 20),
    ownerUsername: String(ownerUsername || '').slice(0, 100),
    exportEnabled: exportEnabled === true,
    key,               // plaintext di memory — untuk return sekali saat generate
    keyEnc:     encryptKey(key),
    createdAt:  new Date().toISOString(),
    lastUsedAt: null,
    isActive:   true,
  };
  keys.push(entry);
  persist();
  // Return FULL key hanya sekali saat generate — setelah ini hanya tampil prefix
  return entry;
}

/**
 * List semua API key — key di-mask, hanya tampil prefix 12 char + "..."
 * Aman untuk ditampilkan di UI tanpa expose full key.
 */
export function listApiKeys() {
  return load().map(k => ({
    id:         k.id,
    name:       k.name,
    role:       k.role || 'manager',
    ownerUsername: k.ownerUsername || '',
    exportEnabled: k.exportEnabled === true,
    keyPreview: (k.key || '').slice(0, 20) + '...',
    createdAt:  k.createdAt,
    lastUsedAt: k.lastUsedAt,
    isActive:   k.isActive,
  }));
}

/**
 * Hapus API key berdasarkan id.
 */
export function deleteApiKey(id) {
  const keys = load();
  const idx  = keys.findIndex(k => k.id === id);
  if (idx === -1) throw new Error('API key tidak ditemukan');
  keys.splice(idx, 1);
  persist();
}

/**
 * Toggle aktif/nonaktif API key.
 */
export function toggleApiKey(id, isActive) {
  const keys = load();
  const key  = keys.find(k => k.id === id);
  if (!key) throw new Error('API key tidak ditemukan');
  key.isActive = Boolean(isActive);
  persist();
  return key;
}

/** FIX (8 Sep 2026): aktif/nonaktifkan izin EXPORT API utk sebuah key. */
export function setExportEnabled(id, exportEnabled) {
  const keys = load();
  const key  = keys.find(k => k.id === id);
  if (!key) throw new Error('API key tidak ditemukan');
  key.exportEnabled = exportEnabled === true;
  persist();
  return key;
}

/**
 * Validasi key — dipanggil dari ingestSecurity.js saat EA kirim data.
 * Juga update lastUsedAt jika valid.
 * 
 * Cek 2 sumber:
 * 1. API key dari store (UI-generated)
 * 2. INGEST_SHARED_SECRET dari .env (backward compat untuk Boss sendiri)
 */
export function validateApiKey(keyToCheck) {
  if (!keyToCheck) return false;

  // Cek env legacy (backward compat)
  const envSecret = process.env.INGEST_SHARED_SECRET || '';
  if (envSecret && eqStr(keyToCheck, envSecret)) return true;

  // Cek store (key plaintext sudah di-decrypt saat load)
  const keys = load();
  const found = keys.find(k => eqStr(k.key, keyToCheck) && k.isActive);
  if (found) {
    found.lastUsedAt = new Date().toISOString();
    persist();
    return true;
  }
  return false;
}

/**
 * Hitung jumlah key aktif — untuk dashboard info.
 */
export function countActiveKeys() {
  return load().filter(k => k.isActive).length;
}

/**
 * Ambil semua API key AKTIF (full value, decrypted di memory) — dipakai
 * ingestSecurity untuk memverifikasi HMAC mode lama (EA yang menandatangani
 * pakai key UI).
 * FIX (3 Agu 2026, atas permintaan Boss): key dari UI sekarang bisa
 * langsung dipakai EA sebagai kunci HMAC — tidak wajib INGEST_SHARED_SECRET.
 */
export function getAllActiveKeys() {
  return load().filter(k => k.isActive && k.key).map(k => k.key);
}

/**
 * Update lastUsedAt key AKTIF berdasarkan value (dipakai ingestSecurity
 * saat HMAC mode lama cocok dengan key UI) — biar UI menunjukkan key
 * yang benar-benar dipakai EA. Hanya observability, bukan otorisasi.
 */
export function touchKeyByValue(keyValue) {
  const keys = load();
  const found = keys.find(k => eqStr(k.key, keyValue) && k.isActive);
  if (found) {
    found.lastUsedAt = new Date().toISOString();
    persist();
    return true;
  }
  return false;
}

// ── FIX (25 Agu 2026, #4 Export API — keamanan ketat) ──
// Validasi key KHUSUS untuk EXPORT API. BEDA dari validateApiKey:
// TIDAK menerima INGEST_SHARED_SECRET (rahasia EA) — jadi kunci EA
// tidak bisa dipakai untuk menarik data via export. Hanya key dari
// store yang AKTIF yang valid, plus role & owner.
export function validateExportKey(keyToCheck) {
  if (!keyToCheck || typeof keyToCheck !== 'string') return { valid: false, reason: 'missing' };
  const keys = load();
  const found = keys.find((k) => eqStr(k.key, keyToCheck) && k.isActive);
  if (!found) return { valid: false, reason: 'invalid_or_inactive' };
  // FIX (8 Sep 2026, audit real-money Aaron): key TANPA izin export
  // eksplisit TIDAK bisa menarik data via /api/export/v1. Key yang dibuat
  // untuk EA/ingest tidak boleh sekaligus menjadi kunci baca semua data.
  if (found.exportEnabled !== true) return { valid: false, reason: 'export_not_enabled' };
  found.lastUsedAt = new Date().toISOString();
  persist();
  return { valid: true, keyId: found.id, keyName: found.name, role: found.role || 'manager', ownerUsername: found.ownerUsername || '' };
}

export function getExportKeyInfo() {
  const keys = load();
  return keys.map(({ id, name, role, ownerUsername, isActive, createdAt, lastUsedAt }) => ({
    id, name, role: role || 'manager', ownerUsername: ownerUsername || '', isActive, createdAt, lastUsedAt,
  }));
}