/**
 * MASK FOR ROLE — satu-satunya titik yang menentukan data mana
 * disensor untuk role tertentu. SENGAJA disentralkan di sini (bukan
 * dicek berulang di tiap komponen) — supaya kalau aturan masking
 * berubah, cukup ubah 1 tempat, tidak mungkin ada halaman yang
 * "kelupaan" menyensor.
 *
 * ATURAN: role "guest" — semua field NOMINAL (uang) disamarkan jadi
 * null (nanti tampil "***" di frontend). Field PERSENTASE/metrik tetap
 * tampil apa adanya (growth%, profit factor, winrate, drawdown% itu
 * bukan angka uang mentah, aman untuk guest lihat).
 *
 * FIX (12 Jul 2026, atas permintaan Boss — 3-Level Admin): role
 * "sekretaris" TIDAK disensor, sama seperti admin (Sekretaris boleh
 * lihat data penuh, cuma tidak boleh UBAH apapun — pembatasan ubah
 * data diatur di middleware.js & tiap route.js API, bukan di sini).
 */

const NOMINAL_FIELDS = ['bal', 'flt', 'tpl', 'wd', 'mtpl', 'mwd']; // field UANG (dolar) — disensor untuk guest

export function maskAccountForRole(account, role) {
  if (role === 'admin' || role === 'sekretaris') return account;

  const masked = { ...account };
  for (const field of NOMINAL_FIELDS) {
    masked[field] = null;
  }
  return masked;
}

export function maskAccountListForRole(accounts, role) {
  return accounts.map((a) => maskAccountForRole(a, role));
}
