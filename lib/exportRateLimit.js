/**
 * lib/exportRateLimit.js — RATE LIMIT EXPORT API (25 Agu 2026, #4)
 * Anti-penyalahgunaan: maks 300 request per jam per API key.
 * In-memory sliding window (reset otomatis saat container restart).
 */
const MAX_PER_HOUR = 300;

// Map<keyId, { bucketStart, count }>
const buckets = new Map();

export function checkExportRateLimit(keyId) {
  const now = Date.now();
  const hourMs = 3600 * 1000;
  const b = buckets.get(keyId);
  if (!b || now - b.bucketStart >= hourMs) {
    buckets.set(keyId, { bucketStart: now, count: 1 });
    return { ok: true, remaining: MAX_PER_HOUR - 1, resetInSec: Math.ceil(hourMs / 1000) };
  }
  if (b.count >= MAX_PER_HOUR) {
    const resetInSec = Math.ceil((b.bucketStart + hourMs - now) / 1000);
    return { ok: false, remaining: 0, resetInSec };
  }
  b.count += 1;
  return { ok: true, remaining: MAX_PER_HOUR - b.count, resetInSec: Math.ceil((b.bucketStart + hourMs - now) / 1000) };
}

export function getExportRateLimitInfo() {
  return { maxPerHour: MAX_PER_HOUR, activeBuckets: buckets.size };
}
