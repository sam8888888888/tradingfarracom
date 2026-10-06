/**
 * CLIENT IP HELPER — ambil IP klien dengan aman untuk LOG & rate-limit.
 * =====================================================================
 * FIX (3 Agu 2026, audit skill security — temuan LOW #2):
 * X-Forwarded-For bisa dipalsukan klien (kalau request sampai langsung
 * ke app tanpa nginx) — jangan pernah dipakai untuk otorisasi, dan
 * output WAJIB disanitasi supaya tidak bisa log injection (header berisi
 * newline/karakter aneh).
 *
 * Prioritas:
 *   1. X-Real-IP   — di-set nginx dari $remote_addr (sumber kebenaran,
 *                    header ini DI-OVERRIDE nginx, tidak bisa dipalsukan
 *                    lewat request masuk)
 *   2. X-Forwarded-For — entry PERTAMA (IP asli klien; nginx menambahkan
 *                    $remote_addr di belakang daftar)
 *   3. fallback 'unknown'
 *
 * Output: hanya karakter aman (hex, titik, titik dua, minus, bracket),
 * maks 45 char (panjang IPv6 maksimal) — sisanya dibuang.
 */
export function getClientIp(req) {
  const raw =
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0] ||
    '';
  const clean = String(raw).replace(/[^0-9a-fA-F:.\-[\]]/g, '').slice(0, 45);
  return clean || 'unknown';
}
