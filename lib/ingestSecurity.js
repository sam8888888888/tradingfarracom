/**
 * INGEST SECURITY — validasi signature, anti-replay, dan payload
 * untuk endpoint /api/ingest (data masuk dari EA MQL5, 46 akun per 9 Jul 2026)
 * =====================================================================
 * FIX PENTING: skema ini disesuaikan supaya PERSIS COCOK dengan yang
 * benar-benar dikirim EA (fungsi SendCommandCenterData() di MQL5):
 * - Signature dikirim via HEADER (X-Timestamp, X-Signature), BUKAN
 *   dibungkus di body JSON.
 * - Signature = HMAC-SHA256(key=secret, message=timestamp+"."+rawBodyJson)
 *   — HMAC PENUH (RFC 2104), bukan sekadar SHA256(data+timestamp+secret)
 *   yang jauh lebih lemah.
 * - Field payload singkat (acc, brk, bal, flt, dst) sesuai desain asli
 *   EA untuk minimalkan ukuran payload dari puluhan akun sekaligus.
 */
import crypto from 'crypto';
import { validateApiKey, getAllActiveKeys, touchKeyByValue } from '@/lib/apiKeyStore';

const INGEST_SECRET = process.env.INGEST_SHARED_SECRET || '';
const MAX_TIMESTAMP_DRIFT_SEC = 60;

// Update 27 Jul 2026: validasi key sekarang mendukung 2 sumber:
// 1. INGEST_SHARED_SECRET dari .env (backward compat Boss internal)
// 2. API key dari store UI (untuk Aaron/white-label buyers)
// Kalau keduanya kosong, warning tampil tapi tidak crash.
if (!INGEST_SECRET) {
  console.warn('⚠️ INGEST_SHARED_SECRET belum di-set — gunakan API Key dari UI Settings.');
}

const seenNonces = new Map(); // key: `${timestamp}:${acc}` -> expiryMs

function cleanupNonces() {
  if (seenNonces.size < 5000) return;
  const now = Date.now();
  for (const [key, exp] of seenNonces) {
    if (exp < now) seenNonces.delete(key);
  }
}

/**
 * Verifikasi HMAC-SHA256 dari header X-Timestamp + X-Signature,
 * terhadap RAW BODY STRING (bukan object yang sudah di-parse — HMAC
 * harus dihitung dari string PERSIS SAMA seperti yang dikirim EA,
 * karena JSON.stringify(JSON.parse(x)) tidak selalu identik-byte
 * dengan string asli x kalau ada perbedaan urutan key/spasi).
 */
export function verifyIngestRequest(rawBody, timestampHeader, signatureHeader, apiKeyHeader) {
  if (!rawBody || !timestampHeader || !signatureHeader) {
    return { ok: false, status: 400, error: 'Header/body tidak lengkap' };
  }

  const timestamp = parseInt(timestampHeader, 10);
  if (!Number.isFinite(timestamp)) {
    return { ok: false, status: 400, error: 'Timestamp tidak valid' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > MAX_TIMESTAMP_DRIFT_SEC) {
    return { ok: false, status: 401, error: 'Timestamp kedaluwarsa' };
  }

  // Update 27 Jul 2026: dukung 2 mode autentikasi:
  // MODE 1 — HMAC signature (EA lama, Boss internal pakai INGEST_SHARED_SECRET)
  // MODE 2 — API Key langsung di header X-API-Key (EA baru, Aaron/white-label)
  let authenticated = false;

  // Coba MODE 2 dulu (API Key dari store/header) — lebih simpel untuk user baru
  if (apiKeyHeader && validateApiKey(apiKeyHeader)) {
    authenticated = true;
  }

  // Fallback MODE 1 — HMAC signature (backward compat)
  // FIX (3 Agu 2026, atas permintaan Boss — diaudit skill security):
  // key VALID untuk HMAC = INGEST_SHARED_SECRET ∪ semua API key AKTIF dari
  // store UI. EA v6.5 menandatangani dengan InpCmdCenterAPIKey (bisa = key UI)
  // tanpa header X-API-Key; sebelumnya key UI cuma valid via header (Mode 2),
  // bikin bingung. Deaktivasi key di UI → langsung ditolak (revocation OK).
  if (!authenticated) {
    const candidates = [];
    if (INGEST_SECRET) candidates.push(INGEST_SECRET);
    for (const k of getAllActiveKeys()) {
      if (k && !candidates.includes(k)) candidates.push(k);
    }

    const message = `${timestampHeader}.${rawBody}`;
    let sigBuf = null;
    try { sigBuf = Buffer.from(signatureHeader, 'hex'); } catch { sigBuf = null; }

    for (const candidate of candidates) {
      if (!sigBuf) break;
      const expected = crypto.createHmac('sha256', candidate).update(message).digest('hex');
      const expBuf = Buffer.from(expected, 'hex');
      if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
        authenticated = true;
        // Observability: tandai lastUsedAt key UI yang cocok (bukan secret env)
        if (candidate !== INGEST_SECRET) touchKeyByValue(candidate);
        break;
      }
    }
  }

  if (!authenticated) {
    return { ok: false, status: 401, error: 'Autentikasi gagal — signature atau API key tidak valid' };
  }

  let data;
  try {
    data = JSON.parse(rawBody);
  } catch {
    return { ok: false, status: 400, error: 'Body bukan JSON valid' };
  }

  const accountId = data.acc || 'unknown';
  const nonceKey = `${timestamp}:${accountId}`;
  if (seenNonces.has(nonceKey)) {
    return { ok: false, status: 409, error: 'Duplicate request (replay)' };
  }
  seenNonces.set(nonceKey, Date.now() + MAX_TIMESTAMP_DRIFT_SEC * 1000);
  cleanupNonces();

  return { ok: true, data };
}

// Field PERSIS sesuai yang dikirim SendCommandCenterData() di EA —
// whitelist, field lain di luar ini DITOLAK.
// FIX (7 Jul 2026, atas permintaan Boss): tambah sym (symbol aset),
// lev (leverage), dan seluruh field versi BULANAN (mwd, mtpl, mgrw,
// mpf, mwr) + versi HARIAN yang proper untuk PF/WR (dpf, dwr) —
// sebelumnya "pf"/"wr" itu LIFETIME (sejak EA pertama dipasang),
// bukan harian, jadi field lama itu digantikan field baru yang jelas.
// FIX (3 Agu 2026, audit EA↔CC — kritis): tambah dlot & mlot (total
// lot harian/bulanan yang dieksekusi) — EA v6.4 SUDAH mengirim sejak
// 8 Jul 2026 tapi tidak ada di whitelist → data lot dibuang di
// validasi, kolom "Total Lot" di Laporan/CC selalu kosong.
// FIX (3 Agu 2026, EA v6.5): tambah hcl/dcl/dhc — field PROPFIRM
// untuk Risk Center compliance tracker (hardcut lock, daily cutloss,
// daily hardcut count). EA v6.5 mengirim ini tiap snapshot.
const ALLOWED_FIELDS = [
  'acc', 'brk', 'sym', 'lev', 'ping', 'state', 'mode', 'pauseReason', 'tier', 'tgt', 'ach',
  'bal', 'flt', 'dd', 'mgn', 'grw', 'maxdd', 'wd', 'tpl', 'dpf', 'dwr',
  'mwd', 'mtpl', 'mgrw', 'mpf', 'mwr',
  'dlot', 'mlot', 'hcl', 'dcl', 'dhc',
  // FIX (4 Agu 2026, EA v6.7): field baru — exposure matrix, posisi count,
  // slippage tracker, override TP/HC. EA v6.7 kirim ini tiap snapshot.
  'blot', 'slot', 'net', 'ops', 'slpa', 'slpm', 'rejr', 'tpovr', 'hcovr',
  // FIX (5 Agu 2026, sinkronisasi EA v6.21): field friction & slippage riil
  // dari EA v6.11/v6.12 — tplc/sc/cm/sw (GetDailyFriction) + slipUsd
  // (GetDailySlippageUsd). accountStore sudah siap; whitelist yang belum
  // loloskan → field dibuang diam-diam sebelum ini.
  'tplc', 'sc', 'cm', 'sw', 'slipUsd',
  // FIX (16 Agu 2026, platform generik TheDonLabs): field GENERIK untuk
  // EA baru — tag instance (untuk resolve command multi-EA per akun),
  // DNA mode, equilibrium lock, grid level, martingale, HWM, cut-loss.
  // EA baru cukup pakai field ini — TIDAK perlu patch server lagi.
  'tag', 'dna', 'eq', 'grd', 'marti', 'hwm', 'cld', 'inst',
];

const NUMERIC_FIELDS = [
  'lev', 'ping', 'tgt', 'ach', 'bal', 'flt', 'dd', 'mgn', 'grw', 'maxdd',
  'wd', 'tpl', 'dpf', 'dwr', 'mwd', 'mtpl', 'mgrw', 'mpf', 'mwr',
  'dlot', 'mlot', 'hcl', 'dcl', 'dhc',
  'blot', 'slot', 'net', 'ops', 'slpa', 'slpm', 'rejr', 'tpovr', 'hcovr',
  'tplc', 'sc', 'cm', 'sw', 'slipUsd',
  // FIX (16 Agu 2026, platform generik TheDonLabs): field numerik generik
  // untuk EA baru — eq (equilibrium lock 0/1), grd (grid level), marti
  // (martingale level), hwm (high-water mark), cld (cut-loss USD), inst
  // (instance count). EA baru cukup kirim — tanpa patch server.
  'eq', 'grd', 'marti', 'hwm', 'cld', 'inst',
];

// FIX (16 Agu 2026, platform generik TheDonLabs): state & mode TIDAK lagi
// dibatasi ke daftar Tante Hedon. EA baru (APEX, dst) punya state/mode unik
// (freeze, eq-lock, dna-shark, dll) — server harus TERIMA apa pun yang wajar,
// simpan apa adanya, dashboard tinggal menampilkan. Hanya charset & panjang
// yang dibatasi (anti junk write / log injection).
const VALID_STATES = null; // semua string wajar diterima (lihat validate)
const VALID_MODES = null;  // semua string wajar diterima (lihat validate)

function isSafeText(v, maxLen) {
  return typeof v === 'string' && v.length > 0 && v.length <= maxLen &&
         /^[A-Za-z0-9 _\-.:/]+$/.test(v);
}

/**
 * Validasi ketat isi payload — cegah prototype pollution & data kotor.
 */
export function validateAccountPayload(data) {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: 'Payload harus berupa object' };
  }
  if (Object.hasOwn(data, '__proto__') || Object.hasOwn(data, 'constructor') || Object.hasOwn(data, 'prototype')) {
    return { ok: false, error: 'Payload mengandung field terlarang' };
  }

  const clean = {};
  for (const field of ALLOWED_FIELDS) {
    if (field in data) clean[field] = data[field];
  }

  if (typeof clean.acc !== 'string' || !/^[0-9]{1,20}$/.test(clean.acc)) {
    return { ok: false, error: 'acc (account id) tidak valid' };
  }
  if (typeof clean.brk !== 'string' || clean.brk.length > 100) {
    return { ok: false, error: 'brk (broker) tidak valid' };
  }
  // FIX (16 Agu 2026, platform generik): state/mode diterima apa pun yang
  // wajar (Tante Hedon: active/standby/freeze + hardwork/santai/puasa;
  // APEX & EA baru: freeze, eq-lock, dna-*, dll). Bukan lagi daftar tertutup.
  if (clean.state !== undefined && !isSafeText(clean.state, 20)) {
    return { ok: false, error: 'state tidak valid' };
  }
  if (clean.mode !== undefined && !isSafeText(clean.mode, 20)) {
    return { ok: false, error: 'mode tidak valid' };
  }
  if (clean.tag !== undefined && !isSafeText(clean.tag, 32)) {
    return { ok: false, error: 'tag tidak valid' };
  }
  if (clean.dna !== undefined && !isSafeText(clean.dna, 32)) {
    return { ok: false, error: 'dna tidak valid' };
  }
  if (clean.tier !== undefined && (typeof clean.tier !== 'string' || clean.tier.length > 10)) {
    return { ok: false, error: 'tier tidak valid' };
  }
  if (clean.sym !== undefined && (typeof clean.sym !== 'string' || clean.sym.length > 20)) {
    return { ok: false, error: 'sym (symbol) tidak valid' };
  }
  if (clean.pauseReason !== undefined && (typeof clean.pauseReason !== 'string' || clean.pauseReason.length > 300)) {
    return { ok: false, error: 'pauseReason tidak valid' };
  }

  for (const field of NUMERIC_FIELDS) {
    if (clean[field] === undefined) continue;
    if (typeof clean[field] !== 'number' || !Number.isFinite(clean[field])) {
      return { ok: false, error: `${field} tidak valid (harus angka)` };
    }
  }

  return { ok: true, data: clean };
}
