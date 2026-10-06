/**
 * lib/setupCheck.js
 * STATUS SETUP FIRST-RUN (24 Agu 2026 — Item 3 audit white-label):
 * deteksi apakah instance Command Center sudah "disetup" oleh buyer.
 *
 * 3 persyaratan WAJIB (keputusan Boss, diskusi 24 Agu):
 *   1. admin — ada user admin (kalau kosong, instance terkunci)
 *   2. license — lisensi CC aktif (proteksi pendapatan induk)
 *   3. name — nama pemilik terisi (bisa nama pribadi ATAU perusahaan;
 *      logo TIDAK wajib — default inisial emas)
 *
 * Dipakai: halaman /setup (wizard), GlobalHeader (gate client-side),
 * login page (redirect setelah login).
 */

import fs from "fs";
import path from "path";

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return null;
  }
}

export function getSetupStatus() {
  const cwd = process.cwd();
  const dataDir = path.join(cwd, "data");

  // 1. Admin — ada user dengan role admin?
  const users = readJson(path.join(dataDir, "users.json")) || {};
  const hasAdmin = Object.values(users).some(
    (u) => u && (u.role === "admin" || u.isAdmin === true)
  );

  // 2. Lisensi CC aktif (grace masih dianggap "jalan")
  const lic = readJson(path.join(dataDir, "cc_license.json")) || {};
  const licenseActive =
    lic.status === "active" || lic.status === "grace";

  // 3. Nama pemilik (companyName / directorName) — logo TIDAK wajib
  const settings = readJson(path.join(dataDir, "settings.json")) || {};
  const nameSet = !!(settings.companyName || settings.directorName || "");

  const missing = [];
  if (!hasAdmin) missing.push("admin");
  if (!licenseActive) missing.push("license");
  if (!nameSet) missing.push("name");

  return {
    done: missing.length === 0,
    hasAdmin,
    licenseActive,
    nameSet,
    missing,
  };
}
