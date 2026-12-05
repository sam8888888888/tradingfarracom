/**
 * lib/totp.js — TOTP RFC 6238 (2FA, 25 Agu 2026, #9)
 * Implementasi murni WebCrypto — tanpa library tambahan.
 * - generateSecret(): 32 karakter base32 (160 bit)
 * - generateTotp(secret): 6 digit untuk window 30 detik saat ini
 * - verifyTotp(secret, code): terima kode, toleransi ±1 window
 * - otpauthUri(secret, account, issuer): URI untuk Google Authenticator/Authy
 */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input) {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function generateSecret() {
  const bytes = new Uint8Array(20);
  globalThis.crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

async function hmacSha1(keyBytes, messageBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, messageBytes);
  return new Uint8Array(sig);
}

function intToBytes(value, length) {
  const arr = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    arr[i] = value & 0xff;
    value = Math.floor(value / 256);
  }
  return arr;
}

export async function generateTotp(secret, counter = Math.floor(Date.now() / 1000 / 30)) {
  const key = base32Decode(secret);
  const msg = intToBytes(counter, 8);
  const h = await hmacSha1(key, msg);
  const offset = h[h.length - 1] & 0x0f;
  const code =
    ((h[offset] & 0x7f) << 24) |
    ((h[offset + 1] & 0xff) << 16) |
    ((h[offset + 2] & 0xff) << 8) |
    (h[offset + 3] & 0xff);
  const otp = code % 1000000;
  return String(otp).padStart(6, "0");
}

// FIX (audit Aaron 5 Des 2026, #11): perbandingan konstan-waktu.
function strEqConstTime(a, b) {
  if (a.length !== b.length) return false;
  let m = 0;
  for (let i = 0; i < a.length; i++) m |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return m === 0;
}

// FIX (audit Aaron 5 Des 2026, #8): varian verify yang mengembalikan
// counter TOTP yang cocok (null = gagal) supaya caller bisa menolak REPLAY:
// counter harus lebih besar dari terakhir yang tersimpan di userStore.
export async function verifyTotpCount(secret, code, window = 1) {
  if (!code || typeof code !== "string") return null;
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const current = Math.floor(Date.now() / 1000 / 30);
  for (let i = -window; i <= window; i++) {
    const c = current + i;
    const candidate = await generateTotp(secret, c);
    if (strEqConstTime(candidate, clean)) return c;
  }
  return null;
}

export async function verifyTotp(secret, code, window = 1) {
  return (await verifyTotpCount(secret, code, window)) !== null;
}

export function otpauthUri(secret, account, issuer = "Command Center") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&period=30&digits=6`;
}