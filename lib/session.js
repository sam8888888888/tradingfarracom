/**
 * SESSION (EDGE-SAFE) — dipisah dari lib/auth.js, 13 Okt 2026
 * ================================================================
 * KENAPA FILE INI ADA (akar masalah 500 di trading.farraha.com):
 *   middleware.js jalan di Edge Runtime. Sebelumnya ia meng-import
 *   `@/lib/auth`, dan lib/auth.js meng-import `./userStore`
 *   (userStore.js pakai `fs` + `path` — Node-only).
 *   Akibatnya webpack Edge men-stub import Node itu jadi
 *   `__import_unsupported`, dan bundel middleware.js GAGAL DIMUAT
 *   saat runtime:
 *       TypeError: Cannot redefine property: __import_unsupported
 *       Error [ERR_HTTP_HEADERS_SENT] (digest 1836837417)
 *   → semua rute yang match middleware (/home, /reports, ...) = HTTP 500.
 *
 * ATURAN: file ini TIDAK BOLEH meng-import apa pun yang Node-only.
 *   Hanya Web Crypto (crypto.subtle), atob/btoa, TextEncoder/Decoder —
 *   semuanya ada di Edge Runtime MAUPUN Node. lib/auth.js me-re-export
 *   dari sini supaya pemanggil lama (route API, lib lain) tidak berubah.
 *
 * Format token (tetap sama dengan versi lama, base64url tanpa padding):
 *   <payloadB64>.<hmacSha256Hex>
 *   payload = {"role":"admin","username":"x","exp":<ms>,"sv":<sessionVersion>}
 */
let AUTH_SECRET = process.env.AUTH_SECRET || '';

export const SESSION_MAX_AGE_SEC = 12 * 60 * 60; // 12 jam
export const SESSION_COOKIE_NAME = 'th_session';

let cachedKey = null;
async function getHmacKey() {
  if (cachedKey) return cachedKey;
  // FIX (audit login 5 Des 2026): secret kosong = token bisa dipalsukan
  // siapa pun → FAIL-FAST, jangan pernah menandatangani/menerima dengan kunci kosong.
  if (!AUTH_SECRET) {
    throw new Error('[session] AUTH_SECRET kosong — operasi sesi ditolak (fail-fast)');
  }
  cachedKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(AUTH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return cachedKey;
}

function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** HMAC-SHA256 hex dari string payload. */
export async function sign(payload) {
  const key = await getHmacKey();
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return bufferToHex(sigBuffer);
}

/** Perbandingan konstan-waktu (anti timing attack). */
export function safeCompare(a, b) {
  const strA = String(a);
  const strB = String(b);
  if (strA.length !== strB.length) return false;
  let mismatch = 0;
  for (let i = 0; i < strA.length; i++) {
    mismatch |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return mismatch === 0;
}

// base64url TANPA Buffer (Buffer tidak dijamin ada di Edge Sandbox).
export function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(str) {
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export async function createSessionToken(role, username, sessionVersion = 0) {
  const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000;
  // FIX (audit Aaron 5 Des 2026, #1): sv = sessionVersion user saat login.
  // userStore menaikkan sv saat role/password/suspend/2FA berubah →
  // token lama otomatis ditolak oleh /api/auth/session-revoked.
  const payloadB64 = b64urlEncode(JSON.stringify({ role, username, exp, sv: sessionVersion | 0 }));
  const signature = await sign(payloadB64);
  return `${payloadB64}.${signature}`;
}

/** Return { role, username } atau null kalau invalid/expired/di-tamper/dicabut. */
export async function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, signature] = token.split('.');
  if (!payloadB64 || !signature) return null;
  let expectedSig;
  try {
    expectedSig = await sign(payloadB64);
  } catch {
    // AUTH_SECRET kosong → gagal verifikasi = TOLAK (fail-closed, bukan terima)
    return null;
  }
  if (!safeCompare(signature, expectedSig)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(payloadB64));
    if (Date.now() > payload.exp) return null;
    if (!['admin', 'sekretaris', 'guest', 'investor'].includes(payload.role)) return null;
    // PENCABUTAN SESI (audit login 5 Des 2026): token yang sudah di-logout
    // DITOLAK walau signature & masa berlaku masih sah. Checker dipasang di
    // globalThis oleh instrumentation.js / lib/auth.js (runtime Node); di
    // Edge (middleware) globalThis kosong → dicek terpisah lewat
    // GET /api/auth/session-revoked.
    const revoked = globalThis.__CC_REVOKED__;
    if (typeof revoked === 'function' && revoked(token)) return null;
    return { role: payload.role, username: payload.username, sv: typeof payload.sv === 'number' ? payload.sv : 0 };
  } catch {
    return null;
  }
}

// ponytail: self-check 1 file, jalan tanpa framework: `AUTH_SECRET=x node lib/session.js`
export async function demo() {
  process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret';
  AUTH_SECRET = process.env.AUTH_SECRET;
  cachedKey = null;
  const assert = (await import('node:assert')).default;
  const t = await createSessionToken('admin', 'budi', 3);
  const s = await verifySessionToken(t);
  assert.deepStrictEqual(s, { role: 'admin', username: 'budi', sv: 3 });
  const t0 = await createSessionToken('admin', 'budi');
  assert.deepStrictEqual(await verifySessionToken(t0), { role: 'admin', username: 'budi', sv: 0 });
  assert.strictEqual(await verifySessionToken(t + 'x'), null);
  assert.strictEqual(await verifySessionToken(null), null);
  assert.strictEqual(b64urlDecode(b64urlEncode('{"a":"ü"}')), '{"a":"ü"}');
  console.log('session.js self-check OK');
}
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('session.js')) {
  demo();
}