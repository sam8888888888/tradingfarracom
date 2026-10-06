/**
 * ACCOUNT MAPPING / BROKER REGISTRY — masking nomor akun asli menjadi
 * Label + Region + VPS + Lokasi Server
 * =====================================================================
 * (komentar riwayat lama dipertahankan, lihat versi sebelumnya untuk
 * detail lengkap arsitektur & aturan keras nomor akun)
 *
 * FIX (12 Jul 2026, atas permintaan Boss): tambah updateBroker() — edit
 * label/serverLocation/region langsung, TANPA hapus+buat ulang.
 * accountId dan slot TIDAK BISA diubah (accountId = identitas asli dari
 * EA, slot = urutan penciptaan/tracking internal — beda dari nomor urut
 * TAMPILAN 1..N yang dihitung di frontend, lihat AdminClient.jsx).
 */
import fs from 'fs';
import path from 'path';
import { getAllRegions } from './regionStore';

const BROKERS_PATH = process.env.BROKERS_DATA_PATH || path.join(process.cwd(), 'data', 'brokers.json');

function isValidRegion(region) {
  return getAllRegions().some((r) => r.value === region);
}

const DEFAULT_BROKERS = [
  { accountId: "1009001",    slot: 1,  label: "ACTIVETRADES",     serverLocation: "London LD6 25",     region: "london", vpsId: null },
  { accountId: "747640",     slot: 2,  label: "ACY",              serverLocation: "London LD4 02",     region: "london", vpsId: null },
  { accountId: "83122481",   slot: 3,  label: "ADMIRALMARKETS",   serverLocation: "London LD6 06",     region: "london", vpsId: null },
  { accountId: "90091642",   slot: 4,  label: "AVATRADE",         serverLocation: "London LD4 03",     region: "london", vpsId: null },
  { accountId: "521093",     slot: 5,  label: "BLACKBULL",        serverLocation: "London LD4 09",     region: "london", vpsId: null },
  { accountId: "38645987",   slot: 6,  label: "CMCMARKETS",       serverLocation: "London LD6 04",     region: "london", vpsId: null },
  { accountId: "10228392",   slot: 7,  label: "DERIV",            serverLocation: "London LD4 51",     region: "london", vpsId: null },
  { accountId: "1440985",    slot: 8,  label: "EBC",              serverLocation: "London LD4 05",     region: "london", vpsId: null },
  { accountId: "43443008",   slot: 9,  label: "FBS",              serverLocation: "London LD4 05",     region: "london", vpsId: null },
  { accountId: "24465372",   slot: 10, label: "FOREX.COM",        serverLocation: "London LD4 09",     region: "london", vpsId: null },
  { accountId: "23014934",   slot: 11, label: "FXOPEN",           serverLocation: "London LD6 06",     region: "london", vpsId: null },
  { accountId: "515803926",  slot: 12, label: "FXPRO",            serverLocation: "London LD4 04",     region: "london", vpsId: null },
  { accountId: "212085882",  slot: 13, label: "FXTM",             serverLocation: "London LD6 05",     region: "london", vpsId: null },
  { accountId: "50361553",   slot: 14, label: "HMARKETS",         serverLocation: "London LD6 06",     region: "london", vpsId: null },
  { accountId: "16471018",   slot: 15, label: "HEADWAY",          serverLocation: "London LD4 09",     region: "london", vpsId: null },
  { accountId: "211070985",  slot: 16, label: "HFM",              serverLocation: "London LD4 51",     region: "london", vpsId: null },
  { accountId: "111237",     slot: 17, label: "IG",               serverLocation: "London LD6 05",     region: "london", vpsId: null },
  { accountId: "2136121",    slot: 18, label: "KEYTOMARKETS",     serverLocation: "London LD4 09",     region: "london", vpsId: null },
  { accountId: "1129652",    slot: 19, label: "LITEFINANCE",      serverLocation: "London LD4 53",     region: "london", vpsId: null },
  { accountId: "967526",     slot: 20, label: "MULTIBANKFX",      serverLocation: "London LD6 04",     region: "london", vpsId: null },
  { accountId: "90440",      slot: 21, label: "ROCK-WEST",        serverLocation: "London LD4 54",     region: "london", vpsId: null },
  { accountId: "4017918",    slot: 22, label: "SWITCHMARKETS",    serverLocation: "London LD4 05",     region: "london", vpsId: null },
  { accountId: "120035572",  slot: 23, label: "TAUREX",           serverLocation: "London LD4 09",     region: "london", vpsId: null },
  { accountId: "96299",      slot: 24, label: "THINKMARKETS",     serverLocation: "London LD6 05",     region: "london", vpsId: null },
  { accountId: "55896347",   slot: 25, label: "TICKMILL",         serverLocation: "London LD4 05",     region: "london", vpsId: null },
  { accountId: "10857",      slot: 26, label: "VSCAPITAL",        serverLocation: "London LD4 02",     region: "london", vpsId: null },
  { accountId: "420450316",  slot: 27, label: "XM",               serverLocation: "London LD4 50",     region: "london", vpsId: null },
  { accountId: "228054602",  slot: 28, label: "ALPARI",           serverLocation: "Amsterdam 11",      region: "europe", vpsId: null },
  { accountId: "5210867",    slot: 29, label: "EXCLUSIVEMARKETS", serverLocation: "Amsterdam 09",      region: "europe", vpsId: null },
  { accountId: "39007147",   slot: 30, label: "WELTRADE",         serverLocation: "Frankfurt FRA8 01", region: "europe", vpsId: null },
  { accountId: "1561925407", slot: 31, label: "DUKASCOPY",        serverLocation: "Frankfurt FRA8 01", region: "europe", vpsId: null },
  { accountId: "30105611",   slot: 32, label: "TMGM",             serverLocation: "New York NY3 14",   region: "usa", vpsId: null },
  { accountId: "410202520",  slot: 33, label: "PEPPERSTONE",      serverLocation: "New York NY3 03",   region: "usa", vpsId: null },
  { accountId: "5009334",    slot: 34, label: "GLOBALPRIME",      serverLocation: "New York NY03 09",  region: "usa", vpsId: null },
  { accountId: "30072151",   slot: 35, label: "MONETAMARKETS",    serverLocation: "Ashburn DC2 03",    region: "usa", vpsId: null },
  { accountId: "60312351",   slot: 36, label: "AXI",              serverLocation: "New York NY3 14",   region: "usa", vpsId: null },
  { accountId: "84072906",   slot: 37, label: "FPMARKETS",        serverLocation: "New Jersey DC2 02", region: "usa", vpsId: null },
  { accountId: "467176",     slot: 38, label: "FUSIONMARKETS",    serverLocation: "New York NY03 09",  region: "usa", vpsId: null },
  { accountId: "8028147",    slot: 39, label: "ICMARKET",         serverLocation: "New York NY03 03",  region: "usa", vpsId: null },
  { accountId: "75009905",   slot: 40, label: "ELEV8",            serverLocation: "Singapore 10",      region: "singapore", vpsId: null },
  { accountId: "412008653",  slot: 41, label: "EXNESS",           serverLocation: "Singapore 09",      region: "singapore", vpsId: null },
  { accountId: "1150167666", slot: 42, label: "JUSTMARKETS",      serverLocation: "Singapore 09",      region: "singapore", vpsId: null },
  { accountId: "32224250",   slot: 43, label: "PUPRIME",          serverLocation: "Hongkong 13",       region: "hongkong", vpsId: null },
  { accountId: "32352108",   slot: 44, label: "ULTIMAMARKETS",    serverLocation: "Hongkong 13",       region: "hongkong", vpsId: null },
  { accountId: "31561638",   slot: 45, label: "VANTAGE",          serverLocation: "Hongkong 13",       region: "hongkong", vpsId: null },
  { accountId: "565000860",  slot: 46, label: "HANTEC.COM (ASIA)",serverLocation: "Tokyo 09",          region: "tokyo", vpsId: null },
  { accountId: "5145646",    slot: 47, label: "EIGHTCAP.COM",     serverLocation: "TOKYO 09",          region: "tokyo", vpsId: null },
  { accountId: "223676",     slot: 48, label: "BORN2TRADE.COM",   serverLocation: "London LD6 04",     region: "london-ld6", vpsId: null },
  { accountId: "109881663",  slot: 49, label: "MT5 DEMO",         serverLocation: "Singapore 10",      region: "singapore", vpsId: null },
  // FIX (3 Agu 2026, atas permintaan Boss — dummy khusus jenis akun):
  // KCM Trade = contoh akun CENT (ujicoba strategi), Swissquote =
  // contoh akun PROPFIRM (didanai pihak lain). DUMMY — bisa diedit/
  // dihapus/diisi akun asli via Pengaturan > Edit Broker.
  { accountId: "2009001",    slot: 50, label: "KCM TRADE",        serverLocation: "Hong Kong",        region: "hongkong", vpsId: null, isCent: true,  isPropFirm: false },
  { accountId: "3009001",    slot: 51, label: "SWISSQUOTE",       serverLocation: "Zurich",           region: "europe", vpsId: null, isCent: false, isPropFirm: true },
  // FIX (3 Agu 2026, data broker asli Boss — 10 baru, total 58 STANDARD):
  // FIBOGROUP, FXCC, PRIMEXBT, AXIORY, AFTERPRIME, GOMARKETS,
  // ECMARKETS, VTMARKETS, STARTRADER, ATFX — semua standard.
  { accountId: "3116953",    slot: 52, label: "FIBOGROUP",        serverLocation: "Amsterdam 11",     region: "europe", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "14742",      slot: 53, label: "FXCC",             serverLocation: "Frankfurt FR01",   region: "europe", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "1296140",    slot: 54, label: "PRIMEXBT",         serverLocation: "London LD4 51",    region: "london-ld4", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "2045715",    slot: 55, label: "AXIORY",           serverLocation: "London LD6 05",    region: "london-ld6", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "108423",     slot: 56, label: "AFTERPRIME",       serverLocation: "New York NY03 14", region: "usa", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "50033476",   slot: 57, label: "GOMARKETS",        serverLocation: "New York NY03 02", region: "usa", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "86013778",   slot: 58, label: "ECMARKETS",        serverLocation: "Singapore 10",     region: "singapore", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "33795613",   slot: 59, label: "VTMARKETS",        serverLocation: "Hongkong 13",      region: "hongkong", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "33676525",   slot: 60, label: "STARTRADER",       serverLocation: "Hongkong 13",      region: "hongkong", vpsId: null, isCent: false, isPropFirm: false },
  { accountId: "675027368",  slot: 61, label: "ATFX",             serverLocation: "Hongkong 08",      region: "hongkong", vpsId: null, isCent: false, isPropFirm: false },
];

let brokers = null;

function loadBrokers() {
  if (brokers) return brokers;
  brokers = new Map();
  let list = DEFAULT_BROKERS;
  try {
    if (fs.existsSync(BROKERS_PATH)) {
      list = JSON.parse(fs.readFileSync(BROKERS_PATH, 'utf-8'));
    }
  } catch (e) {
    console.error('[accountMapping] Gagal baca brokers.json, pakai default bawaan:', e.message);
    list = DEFAULT_BROKERS;
  }
  // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
  // Normalisasi field isCent / isPropFirm. Broker lama (dari JSON
  // sebelum fitur ini) tidak punya field → default false = STANDARD.
  for (const b of list) {
    b.isCent     = b.isCent === true;
    b.isPropFirm = b.isPropFirm === true;
    brokers.set(b.accountId, b);
  }
  if (!fs.existsSync(BROKERS_PATH)) persist();
  return brokers;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(BROKERS_PATH), { recursive: true });
    if (fs.existsSync(BROKERS_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(BROKERS_PATH, BROKERS_PATH.replace('.json', `_backup_${ts}.json`));
    }
    const list = brokers ? Array.from(brokers.values()) : DEFAULT_BROKERS;
    fs.writeFileSync(BROKERS_PATH, JSON.stringify(list, null, 2), 'utf-8');
  } catch (e) {
    console.error('[accountMapping] GAGAL simpan brokers.json:', e.message);
    throw new Error('Gagal menyimpan data broker ke disk');
  }
}

export function getAccountMapping(accountId) {
  const map = loadBrokers();
  const found = map.get(accountId);
  if (found) return found;

  const masked = String(accountId).slice(0, 3) + '***';
  return { slot: 9999, label: `Akun Belum Terdaftar (${masked})`, serverLocation: '-', region: 'unknown', vpsId: null, isCent: false, isPropFirm: false };
}

export function getAllBrokersInternal() {
  return Array.from(loadBrokers().values()).sort((a, b) => (a.slot || 0) - (b.slot || 0));
}

export function getAllBrokersForAdmin() {
  return getAllBrokersInternal().map(({ accountId, ...safe }) => safe);
}

export function addBroker({ accountId, label, serverLocation, region, vpsId, isCent, isPropFirm }) {
  const map = loadBrokers();

  const id = String(accountId || '').trim();
  if (!/^[0-9]{1,20}$/.test(id)) {
    throw new Error('Nomor akun tidak valid (harus angka, 1-20 digit)');
  }
  if (map.has(id)) {
    throw new Error('Nomor akun ini sudah terdaftar');
  }
  const trimmedLabel = String(label || '').trim();
  if (!trimmedLabel) {
    throw new Error('Label broker wajib diisi');
  }
  if (!isValidRegion(region)) {
    throw new Error(`Region tidak valid atau belum terdaftar: ${region}`);
  }
  const existingSlots = Array.from(map.values()).map(b => b.slot || 0);
  const maxSlot = existingSlots.length > 0 ? Math.max(...existingSlots) : 0;

  const record = {
    accountId: id,
    slot: maxSlot + 1,
    label: trimmedLabel,
    serverLocation: String(serverLocation || '-').trim() || '-',
    region,
    vpsId: vpsId || null,
    isCent: isCent === true,
    isPropFirm: isPropFirm === true,
  };
  map.set(id, record);
  persist();
  return { ...record, accountId: undefined };
}

/**
 * Edit broker berdasarkan "slot" — label/serverLocation/region bisa
 * diubah. accountId (identitas asli EA) dan slot TIDAK BISA diubah.
 */
export function updateBroker(slot, { label, serverLocation, region, isCent, isPropFirm }) {
  const map = loadBrokers();
  const target = Array.from(map.values()).find((b) => b.slot === slot);
  if (!target) {
    throw new Error('Broker tidak ditemukan');
  }
  if (label !== undefined) {
    const trimmed = String(label).trim();
    if (!trimmed) throw new Error('Label broker wajib diisi');
    target.label = trimmed;
  }
  if (serverLocation !== undefined) {
    target.serverLocation = String(serverLocation).trim() || '-';
  }
  if (region !== undefined) {
    if (!isValidRegion(region)) {
      throw new Error(`Region tidak valid atau belum terdaftar: ${region}`);
    }
    target.region = region;
  }
  // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
  // Toggle isCent / isPropFirm dari UI admin (Standard / PropFirm / Cent).
  if (isCent !== undefined) target.isCent = isCent === true;
  if (isPropFirm !== undefined) target.isPropFirm = isPropFirm === true;
  persist();
  return { ...target, accountId: undefined };
}

export function deleteBrokerBySlot(slot, confirmLabel) {
  const map = loadBrokers();
  const target = Array.from(map.values()).find((b) => b.slot === slot);
  if (!target) {
    throw new Error('Broker tidak ditemukan');
  }
  if (String(confirmLabel || '').trim() !== target.label) {
    throw new Error('Konfirmasi nama broker tidak cocok — penghapusan dibatalkan');
  }
  map.delete(target.accountId);
  persist();
  return target.accountId;
}

export function updateBrokerVps(slot, vpsId) {
  const map = loadBrokers();
  const target = Array.from(map.values()).find((b) => b.slot === slot);
  if (!target) {
    throw new Error('Broker tidak ditemukan');
  }
  target.vpsId = vpsId || null;
  persist();
  return { ...target, accountId: undefined };
}
