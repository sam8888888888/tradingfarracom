/**
 * lib/ccLicenseStore.js
 * COMMAND CENTER LICENSE STORE (24 Agu 2026, permintaan Boss —
 * white label licensing dengan phone-home ke lisensi.coblai.com).
 *
 * Menyimpan lisensi CC lokal di data/cc_license.json (volume Docker).
 * Phone-home ke lisensi.coblai.com/api/validate-cc tiap 24 jam.
 * Enforcement: kalau lisensi invalid/expired → UI diblock (read-only + banner).
 */

import fs from "fs";
import path from "path";

const STORE_PATH =
  process.env.CC_LICENSE_PATH ||
  path.join(process.cwd(), "data", "cc_license.json");

const DEFAULT = {
  licenseKey: "",
  status: "unactivated", // unactivated | active | expired | suspended | grace
  productName: "",
  customerName: "",
  plan: "",
  expiryDate: null,
  gracePeriodHours: 72,
  checkInIntervalHours: 24,
  lastCheckIn: null,
  nextCheckIn: null,
  instanceId: null,
  paired: false,
  features: [],
  serverTime: null,
  localValidatedAt: null,
  error: null,
};

let _cache = null;

function load() {
  if (_cache) return _cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"));
      _cache = { ...DEFAULT, ...raw };
      return _cache;
    }
  } catch (e) {
    console.error("[ccLicenseStore] Gagal baca:", e.message);
  }
  _cache = { ...DEFAULT };
  persist(_cache);
  return _cache;
}

function persist(data) {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    const tmp = STORE_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmp, STORE_PATH);
    _cache = data;
  } catch (e) {
    console.error("[ccLicenseStore] Gagal simpan:", e.message);
  }
}

export function getCcLicense() {
  return load();
}

export function getCcLicenseStatus() {
  const c = load();
  return {
    licenseKey: c.licenseKey ? c.licenseKey.slice(0, 10) + "..." : "",
    status: c.status,
    productName: c.productName,
    customerName: c.customerName,
    plan: c.plan,
    expiryDate: c.expiryDate,
    paired: c.paired,
    instanceId: c.instanceId,
    lastCheckIn: c.lastCheckIn,
    nextCheckIn: c.nextCheckIn,
    localValidatedAt: c.localValidatedAt,
    error: c.error,
  };
}

/**
 * Aktivasi lisensi baru — simpan key & panggil phone-home pertama.
 * Return { ok, status?, message?, data? }
 */
export async function activateLicense({ licenseKey }) {
  const key = String(licenseKey || "").trim().toUpperCase();
  if (!key.startsWith("CC-")) {
    return { ok: false, message: "Format lisensi tidak valid (harus awalan CC-)" };
  }

  const store = load();
  store.licenseKey = key;
  store.status = "checking";
  store.error = null;
  persist(store);

  // Phone-home pertama
  const instanceId = generateInstanceId();
  const result = await phoneHome(key, instanceId);

  if (result.ok) {
    store.status = result.data?.status || "active";
    store.productName = result.data?.productName || "Command Center";
    store.customerName = result.data?.customerName || "";
    store.plan = result.data?.plan || "";
    store.expiryDate = result.data?.expiryDate || null;
    store.gracePeriodHours = result.data?.gracePeriodHours || 72;
    store.checkInIntervalHours = result.data?.checkInIntervalHours || 24;
    store.instanceId = instanceId;
    store.paired = true;
    store.lastCheckIn = new Date().toISOString();
    store.nextCheckIn = new Date(Date.now() + (result.data?.checkInIntervalHours || 24) * 3600000).toISOString();
    store.localValidatedAt = new Date().toISOString();
    store.error = null;
    persist(store);
    return { ok: true, status: store.status, message: result.data?.message || "Lisensi aktif" };
  } else {
    store.status = result.status || "invalid";
    store.error = result.message || "Aktivasi gagal";
    persist(store);
    return { ok: false, status: store.status, message: store.error };
  }
}

/**
 * Phone-home ke lisensi.coblai.com/api/validate-cc
 */
async function phoneHome(licenseKey, instanceId) {
  const url = process.env.CC_LICENSE_API_URL || "https://lisensi.coblai.com/api/validate-cc";
  const payload = {
    license_key: licenseKey,
    instance_id: instanceId,
    deployment_url: process.env.NEXT_PUBLIC_BASE_URL || "",
    cc_version: process.env.CC_VERSION || "1.0",
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json();

    if (res.ok && data.valid) {
      return { ok: true, data };
    }
    return { ok: false, status: data?.status || "invalid", message: data?.message || "Lisensi tidak valid" };
  } catch (e) {
    console.error("[ccLicenseStore] Phone-home gagal:", e.message);
    return { ok: false, status: "network_error", message: `Tidak bisa hubungi server lisensi: ${e.message}` };
  }
}

/**
 * Generate instance ID unik per deployment (hash dari base URL + random).
 */
function generateInstanceId() {
  const base = process.env.NEXT_PUBLIC_BASE_URL || "localhost";
  const raw = base + "-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  // Hash singkat agar aman & tidak terlalu panjang
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash) + raw.charCodeAt(i);
    hash |= 0;
  }
  return "cc-" + Math.abs(hash).toString(36);
}

/**
 * Cek apakah perlu phone-home (berdasarkan interval).
 * Dipanggil oleh cron scheduler.
 */
export async function checkLicenseIfNeeded() {
  const store = load();
  if (!store.licenseKey) return { checked: false, reason: "no_license" };
  if (store.status === "unactivated") return { checked: false, reason: "unactivated" };

  const now = new Date();
  const nextCheck = store.nextCheckIn ? new Date(store.nextCheckIn) : null;

  if (nextCheck && now < nextCheck) {
    return { checked: false, reason: "interval_not_due", nextCheckIn: nextCheck.toISOString() };
  }

  // Phone-home
  const result = await phoneHome(store.licenseKey, store.instanceId || generateInstanceId());

  const nowIso = new Date().toISOString();
  if (result.ok) {
    store.status = result.data?.status || "active";
    store.productName = result.data?.productName || "";
    store.customerName = result.data?.customerName || "";
    store.plan = result.data?.plan || "";
    store.expiryDate = result.data?.expiryDate || null;
    store.gracePeriodHours = result.data?.gracePeriodHours || 72;
    store.checkInIntervalHours = result.data?.checkInIntervalHours || 24;
    store.lastCheckIn = nowIso;
    store.nextCheckIn = new Date(Date.now() + (result.data?.checkInIntervalHours || 24) * 3600000).toISOString();
    store.localValidatedAt = nowIso;
    store.error = null;
    persist(store);
    return { checked: true, ok: true, status: store.status, message: "Check-in OK" };
  } else {
    // Network error → masuk grace period, tidak langsung block
    const graceUntil = store.lastCheckIn
      ? new Date(new Date(store.lastCheckIn).getTime() + store.gracePeriodHours * 3600000)
      : null;

    if (graceUntil && new Date() > graceUntil) {
      store.status = "expired";
    } else {
      store.status = "grace";
    }
    store.error = result.message;
    store.lastCheckIn = nowIso;
    persist(store);
    return { checked: true, ok: false, status: store.status, message: result.message };
  }
}

/**
 * Deaktivasi/reset lisensi (dipakai kalau admin minta re-pairing).
 */
export function deactivateLicense() {
  const store = load();
  store.licenseKey = "";
  store.status = "unactivated";
  store.productName = "";
  store.customerName = "";
  store.plan = "";
  store.expiryDate = null;
  store.instanceId = null;
  store.paired = false;
  store.lastCheckIn = null;
  store.nextCheckIn = null;
  store.error = null;
  persist(store);
  return { ok: true };
}