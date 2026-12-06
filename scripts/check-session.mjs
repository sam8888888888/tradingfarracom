/**
 * SELF-CHECK lib/session.js — dijalankan manual tanpa framework:
 *   AUTH_SECRET=x node scripts/check-session.mjs
 *
 * FIX (upgrade Next 16, 6 Des 2026): sebelumnya blok ini ada DI DALAM
 * lib/session.js — `process.argv` di baris CLI-guard membuat Turbopack
 * gagal build karena lib/session.js juga di-bundle ke Edge Runtime
 * (middleware.js). Self-check dipindah ke file terpisah; session.js
 * kini murni runtime-agnostik.
 */
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret';
const {
  createSessionToken,
  verifySessionToken,
  b64urlEncode,
  b64urlDecode,
} = await import('../lib/session.js');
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
