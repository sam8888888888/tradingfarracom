/**
 * DAILY SNAPSHOT — "kamera" harian buat riwayat performa, DIKELOMPOKKAN
 * PER SIMBOL (bukan cuma total gabungan) — supaya siap saat Boss mulai
 * jalankan EA di aset lain (Forex, Crypto, Silver), bukan cuma XAUUSD.
 *
 * Dibuat (12 Jul 2026, atas permintaan Boss) untuk fitur Export PDF +
 * Grafik Historis Performa, dengan rentang tanggal bebas.
 *
 * FIX (12 Jul 2026, revisi arsitektur SEBELUM deploy pertama kali):
 * awalnya cuma simpan 1 angka agregat total. Boss berencana ekspansi
 * ke multi-aset (Forex/Crypto/Silver selain Gold), jadi struktur
 * diubah PER SIMBOL dari awal — field "symbol" sudah dikirim EA
 * (SendCommandCenterData), tinggal dikelompokkan, tidak perlu tabel
 * mapping tambahan. "overall" tetap ada untuk total gabungan semua aset.
 *
 * FIX (13 Jul 2026, atas permintaan Boss — Opsi A, fitur Laporan
 * Zona/Broker): tambah breakdown PER ZONA (byZone) dan PER BROKER
 * (byBroker), sama pola dengan bySymbol. PENTING: snapshot LAMA
 * (sebelum fitur ini deploy) TIDAK PUNYA byZone/byBroker — cuma
 * overall+bySymbol. Fungsi getBreakdownAvailableSince() dipakai
 * Laporan untuk kasih catatan transparan ke user soal keterbatasan ini.
 */
import fs from 'fs';
import path from 'path';
import { getAllRegions } from './regionStore';

const SNAPSHOT_PATH = process.env.DAILY_SNAPSHOT_PATH || path.join(process.cwd(), 'data', 'daily_snapshots.jsonl');
const SNAPSHOT_DATE_PATH = path.join(path.dirname(SNAPSHOT_PATH), 'last_snapshot_date');
const SNAPSHOT_HOUR = 23;
const SNAPSHOT_MINUTE = 55;
const CHECK_INTERVAL_MS = 60 * 1000;

let lastSnapshotDate = null;
// FIX (11 Agu 2026): throttle log detak scheduler — bukti interval jalan
let lastSchedulerDebugLog = 0;

/**
 * Muat tanggal snapshot terakhir dari file disk — biar gak hilang pas restart.
 * Dipanggil sekali saat module pertama di-load.
 */
function loadLastSnapshotDateFromDisk() {
  try {
    if (fs.existsSync(SNAPSHOT_DATE_PATH)) {
      const val = fs.readFileSync(SNAPSHOT_DATE_PATH, 'utf-8').trim();
      if (val) {
        console.log(`[dailySnapshot] lastSnapshotDate dipulihkan dari disk: ${val}`);
        return val;
      }
    }
  } catch (e) {
    console.error('[dailySnapshot] Gagal baca lastSnapshotDate dari disk:', e.message);
  }
  return null;
}

function ensureDataDir() {
  const dir = path.dirname(SNAPSHOT_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/**
 * Simpan tanggal snapshot terakhir ke disk — biar tahan restart container.
 * Dipanggil SETIAP kali snapshot berhasil diambil.
 */
function saveLastSnapshotDateToDisk(dateStr) {
  try {
    ensureDataDir();
    fs.writeFileSync(SNAPSHOT_DATE_PATH, dateStr, 'utf-8');
  } catch (e) {
    console.error('[dailySnapshot] Gagal simpan lastSnapshotDate ke disk:', e.message);
  }
}

// Muat lastSnapshotDate dari disk pas module pertama di-load — biar ingat
// walau container restart.
lastSnapshotDate = loadLastSnapshotDateFromDisk();

function todayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Hitung agregat dari 1 kelompok akun (dipakai untuk overall, per-simbol,
 * per-zona, dan per-broker -- semua bentuk kelompok pakai fungsi yang sama).
 */
function aggregateGroup(accountsList) {
  const total = accountsList.length;
  let onlineCount = 0;
  let sumBalance = 0;
  let sumFloating = 0;
  let sumTodayPL = 0;
  let sumTodayLot = 0;
  let sumTodayWithdrawal = 0;
  let sumWinRate = 0;
  let sumProfitFactor = 0;
  let countWithWinRate = 0;
  let countWithProfitFactor = 0; // FIX (11 Agu 2026, audit Reports): counter TERPISAH untuk PF — sebelumnya PF dihitung /countWithWinRate → salah kalau jumlah akun dgn dwr ≠ dpf
  // A3 (5 Agu 2026): Realized P/L (tplc dari EA v6.11+) — pisah dari total
  // yang campur floating. Dipakai laporan P&L bulanan presisi.
  let sumRealizedPL = 0;
  let countWithRealized = 0;

  for (const acc of accountsList) {
    if (acc.netStatus === 'online') onlineCount++;
    sumBalance += Number(acc.bal) || 0;
    sumFloating += Number(acc.flt) || 0;
    sumTodayPL += Number(acc.tpl) || 0;
    sumTodayLot += Number(acc.dlot) || 0;
    sumTodayWithdrawal += Number(acc.wd) || 0;
    if (acc.tplc !== null && acc.tplc !== undefined) {
      sumRealizedPL += Number(acc.tplc) || 0;
      countWithRealized++;
    }
    if (acc.dwr !== null && acc.dwr !== undefined) {
      sumWinRate += Number(acc.dwr) || 0;
      countWithWinRate++;
    }
    if (acc.dpf !== null && acc.dpf !== undefined) {
      sumProfitFactor += Number(acc.dpf) || 0;
      countWithProfitFactor++; // FIX (11 Agu 2026): hitung counter PF sendiri
    }
  }

  return {
    totalAccounts: total,
    accountsOnline: onlineCount,
    accountsOffline: total - onlineCount,
    // FIX (11 Agu 2026, audit Reports — K2): snapshot KOSONG (EA mati saat
    // jam snapshot) jangan tampil sebagai balance $0. Kalau totalAccounts=0,
    // UI menampilkan "NO DATA" — bukan $0 yang menyesatkan.
    isEmpty: total === 0,
    totalBalance: round2(sumBalance),
    totalFloating: round2(sumFloating),
    totalTodayPL: round2(sumTodayPL),
    // A3: realized kalau setidaknya 1 akun kirim tplc; null kalau belum
    totalRealizedPL: countWithRealized > 0 ? round2(sumRealizedPL) : null,
    totalUnrealizedPL: countWithRealized > 0 ? round2(sumTodayPL - sumRealizedPL) : null,
    totalTodayLot: round2(sumTodayLot),
    totalTodayWithdrawal: round2(sumTodayWithdrawal),
    avgWinRate: countWithWinRate > 0 ? round2(sumWinRate / countWithWinRate) : null,
    // FIX (11 Agu 2026, audit Reports — H1): PF dihitung dengan counter
    // profit factor TERPISAH. Sebelumnya pakai countWithWinRate → kalau
    // jumlah akun yang kirim dwr ≠ dpf, PF rata-rata salah.
    avgProfitFactor: countWithProfitFactor > 0 ? round2(sumProfitFactor / countWithProfitFactor) : null,
  };
}

/**
 * Peta region -> zona, dibangun dari regionStore (1 region wajib 1 zona).
 * Kalau region broker tidak ditemukan/tidak valid, masuk kelompok 'unknown'.
 */
function buildRegionToZoneMap() {
  const map = {};
  for (const r of getAllRegions()) {
    map[r.value] = r.zoneValue || 'unknown';
  }
  return map;
}

/**
 * Hitung snapshot lengkap: overall (semua akun) + bySymbol + byZone +
 * byBroker (dikelompokkan per instrumen / per zona / per broker individual).
 */
export function computeDailyAggregate(accountsList) {
  const regionToZone = buildRegionToZoneMap();

  const bySymbolGroups = {};
  const byZoneGroups = {};
  const byBrokerGroups = {};
  // FIX (4 Agu 2026, Prioritas 4): byAccountGroups — granularity per akun
  // asli (accountId). Dipakai Correlation Matrix per akun. Kunci = accountId.
  const byAccountGroups = {};
  // FIX (3 Agu 2026, atas permintaan Boss — laporan per jenis akun):
  // grup STANDARD / CENT / PROPFIRM. dipakai Reports & PDF supaya bisa
  // generate laporan terpisah per jenis akun (bukan cuma standard).
  const byGroupGroups = { standard: [], cent: [], propfirm: [] };
  // Kombinasi zona × kelompok — untuk filter "UK + PROPFIRM" dsb.
  const byZoneGroupGroups = {};

  for (const acc of accountsList) {
    const sym = acc.symbol || 'UNKNOWN';
    if (!bySymbolGroups[sym]) bySymbolGroups[sym] = [];
    bySymbolGroups[sym].push(acc);

    const zoneValue = regionToZone[acc.region] || 'unknown';
    if (!byZoneGroups[zoneValue]) byZoneGroups[zoneValue] = [];
    byZoneGroups[zoneValue].push(acc);

    // Kunci broker pakai "slot" (identitas internal stabil, BUKAN accountId
    // asli EA) -- konsisten dengan cara BrokerSection di AdminClient.jsx
    // mengidentifikasi broker.
    const brokerKey = String(acc.accSlot ?? acc.slot);  // FIX 5 Agu: slot= sell lot
    byBrokerGroups[brokerKey] = [acc]; // 1 broker = 1 akun, tidak perlu digabung

    // byAccount: kunci accountId asli
    byAccountGroups[String(acc.accountId ?? acc.acc ?? acc.slot)] = [acc];

    // Klasifikasi kelompok: PROPFIRM > CENT > STANDARD (propfirm tidak
    // mungkin cent, tapi urutan ini aman kalau keduanya ter-set)
    const group = acc.isPropFirm ? 'propfirm' : acc.isCent ? 'cent' : 'standard';
    byGroupGroups[group].push(acc);

    // Zona × kelompok
    if (!byZoneGroupGroups[zoneValue]) byZoneGroupGroups[zoneValue] = { standard: [], cent: [], propfirm: [] };
    byZoneGroupGroups[zoneValue][group].push(acc);
  }

  const bySymbol = {};
  for (const [sym, list] of Object.entries(bySymbolGroups)) bySymbol[sym] = aggregateGroup(list);

  const byZone = {};
  for (const [zoneValue, list] of Object.entries(byZoneGroups)) byZone[zoneValue] = aggregateGroup(list);

  const byBroker = {};
  for (const [slot, list] of Object.entries(byBrokerGroups)) byBroker[slot] = aggregateGroup(list);

  const byAccount = {};
  for (const [accountId, list] of Object.entries(byAccountGroups)) byAccount[accountId] = aggregateGroup(list);

  const byGroup = {};
  for (const [group, list] of Object.entries(byGroupGroups)) byGroup[group] = aggregateGroup(list);

  const byZoneGroup = {};
  for (const [zoneValue, groups] of Object.entries(byZoneGroupGroups)) {
    byZoneGroup[zoneValue] = {};
    for (const [group, list] of Object.entries(groups)) byZoneGroup[zoneValue][group] = aggregateGroup(list);
  }

  return {
    date: todayDateString(),
    timestamp: Date.now(),
    overall: aggregateGroup(accountsList),
    bySymbol,
    byZone,
    byBroker,
    byAccount,
    byGroup,
    byZoneGroup,
  };
}

export function saveDailySnapshot(aggregate) {
  ensureDataDir();
  // FIX (11 Agu 2026, audit Reports — M3): guard ANTI-DUPLIKAT di TULIS.
  // SEBELUMNYA dedupe cuma di getSnapshotsInRange() (baca) → file mentah
  // tetap menumpuk baris ganda (contoh nyata: 07-12 ×2, 07-17 ×3). Sekarang
  // cek file dulu: kalau tanggal sudah ada, TIMPA baris lama (bukan append).
  // Ini juga mencegah duplikat dari scheduler ganda (instrumentation + route).
  let existingLines = [];
  try {
    if (fs.existsSync(SNAPSHOT_PATH)) {
      existingLines = fs.readFileSync(SNAPSHOT_PATH, 'utf-8').split('\n').filter(Boolean);
    }
  } catch (e) {
    console.error('[dailySnapshot] Gagal baca file untuk dedupe:', e.message);
  }
  const date = aggregate.date;
  const kept = existingLines.filter((l) => {
    try {
      return JSON.parse(l).date !== date;
    } catch {
      return true; // baris rusak tetap dipertahankan
    }
  });
  const out = [...kept, JSON.stringify(aggregate) + '\n'];
  try {
    fs.writeFileSync(SNAPSHOT_PATH, out.join('\n'), 'utf-8');
  } catch (e) {
    console.error('[dailySnapshot] Gagal tulis snapshot:', e.message);
    // Fallback: append biasa kalau write gagal
    fs.appendFileSync(SNAPSHOT_PATH, JSON.stringify(aggregate) + '\n', 'utf-8');
  }
  saveLastSnapshotDateToDisk(aggregate.date);
  console.log(`[dailySnapshot] ✅ Tersimpan snapshot ${aggregate.date} | totalAccounts: ${aggregate.overall.totalAccounts} | ${Object.keys(aggregate.bySymbol).length} simbol, ${Object.keys(aggregate.byZone).length} zona, ${Object.keys(aggregate.byBroker).length} broker.`);
  if (aggregate.overall.totalAccounts === 0) {
    console.log(`[dailySnapshot] ⚠️  Catatan: snapshot ${aggregate.date} KOSONG (totalAccounts=0) — data EA belum masuk.`);
  }
}

export function getSnapshotsInRange(from, until) {
  if (!fs.existsSync(SNAPSHOT_PATH)) return [];
  const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf-8');
  const lines = raw.split('\n').filter(Boolean);
  const results = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj.date >= from && obj.date <= until) results.push(obj);
    } catch (e) {
      console.error('[dailySnapshot] Baris rusak, dilewati.');
    }
  }
  // FIX (11 Agu 2026, audit Aaron — temuan L2): dedupe by date — kalau ada
  // beberapa snapshot di tanggal yang sama (timestamp beda), ambil yang
  // PALING BARU saja. Sebelumnya semua baris dikembalikan → laporan
  // menampilkan tanggal duplikat (contoh nyata: 2026-07-12 muncul 3×).
  const byDate = new Map();
  for (const snap of results) {
    byDate.set(snap.date, snap); // Map.set menimpa → yang terakhir (terbaru) menang
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Daftar semua simbol unik yang pernah muncul dalam rentang tanggal —
 * dipakai UI buat isi dropdown filter grafik (SAAT INI DISEMBUNYIKAN di
 * Laporan, atas permintaan Boss -- disiapkan untuk multi-instrumen
 * mendatang: EURUSD/XAGUSD/USDJPY. Jangan dihapus, tinggal di-unhide.)
 */
export function getAvailableSymbols(from, until) {
  const snapshots = getSnapshotsInRange(from, until);
  const symbols = new Set();
  for (const snap of snapshots) {
    for (const sym of Object.keys(snap.bySymbol || {})) {
      symbols.add(sym);
    }
  }
  return Array.from(symbols).sort();
}

/**
 * Tanggal snapshot PERTAMA yang sudah punya breakdown byZone/byBroker
 * (yaitu sejak fitur ini di-deploy). Dipakai Laporan untuk kasih catatan
 * transparan kalau rentang yang diminta melebihi tanggal ini -- data
 * sebelumnya cuma tersedia dalam bentuk gabungan (overall/bySymbol).
 * Return null kalau belum ada snapshot dengan breakdown sama sekali
 * (baru saja deploy, breakdown pertama baru muncul jam 23:55 nanti).
 */
export function getBreakdownAvailableSince() {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf-8');
  const lines = raw.split('\n').filter(Boolean);
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj.byZone && Object.keys(obj.byZone).length > 0) return obj.date;
    } catch (e) {
      // baris rusak, lewati
    }
  }
  return null;
}

/**
 * Baca tanggal snapshot TERAKHIR yang benar-benar tersimpan di FILE
 * (bukan dari variabel memori). Ini sumber kebenaran yang tidak hilang
 * saat container restart -- beda dari `lastSnapshotDate` yang cuma di
 * memori dan otomatis balik ke null tiap kali proses mulai ulang.
 */
function getLastSavedDate() {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  try {
    const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf-8');
    const lines = raw.split('\n').filter(Boolean);
    if (lines.length === 0) return null;
    const lastObj = JSON.parse(lines[lines.length - 1]);
    return lastObj.date || null;
  } catch (e) {
    return null;
  }
}

export function checkAndTakeDailySnapshot(getAccountsFn) {
  const now = new Date();
  const currentDate = todayDateString();

  // FIX (11 Agu 2026, audit Reports): log ringan THROTTLE 30 mnt —
  // bukti scheduler interval BERDETAK walau bukan jam snapshot (sebelumnya
  // tidak ada log sama sekali → sulit membuktikan scheduler hidup).
  // Variabel module-level di bawah file ini (lastSchedulerDebugLog).
  if (Date.now() - lastSchedulerDebugLog >= 30 * 60 * 1000) {
    lastSchedulerDebugLog = Date.now();
    console.log(`[dailySnapshot] ⏱ Scheduler detak OK — ${currentDate} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} (snapshot jam 23:55). lastSnapshotDate=${lastSnapshotDate}`);
  }

  if (lastSnapshotDate === currentDate) return;

  if (now.getHours() === SNAPSHOT_HOUR && now.getMinutes() >= SNAPSHOT_MINUTE) {
    // FIX (17 Jul 2026, konsensus review beberapa AI -- Boss sempat
    // curiga `lastSnapshotDate` yang cuma di memori itu rapuh, dan
    // benar): kalau container restart PAS di jendela snapshot (23:00-
    // 23:59), variabel ini balik ke null lagi, dan TANPA cek file,
    // kita bisa ambil snapshot DOBEL untuk tanggal yang sama (persis
    // pola 2 baris kosong tanggal 12 Juli yang pernah kita temukan,
    // walau penyebab ASLINYA waktu itu beda -- ini pencegahan untuk
    // skenario serupa ke depan). Sekarang WAJIB cek file dulu sebagai
    // sumber kebenaran, baru simpan kalau memang belum ada untuk hari ini.
    const lastSaved = getLastSavedDate();
    if (lastSaved === currentDate) {
      lastSnapshotDate = currentDate; // sinkronkan cache memori dengan file
      return;
    }
    const accountsList = getAccountsFn();
    const aggregate = computeDailyAggregate(accountsList);
    // FIX (11 Agu 2026, audit Reports — K2): deteksi SNAPSHOT BASI/KOSONG.
    // Kalau TIDAK ADA akun yang lapor data fresh (semua offline/stale) saat
    // jam snapshot, tandai isEmpty=true → UI menampilkan "NO DATA", bukan
    // balance $0 yang menyesatkan. Sebelumnya snapshot kosong disimpan
    // sebagai data SAH (contoh nyata: 01-03 Agu bal=0 di laporan).
    const freshCount = accountsList.filter((a) => a.netStatus === 'online').length;
    if (freshCount === 0) {
      aggregate.overall.isEmpty = true;
      aggregate.overall.accountsOnline = 0;
      console.log(`[dailySnapshot] ⚠️  Snapshot ${currentDate} KOSONG (tidak ada akun online) — ditandai isEmpty.`);
    }
    saveDailySnapshot(aggregate);
    lastSnapshotDate = currentDate;
  }
}

export { CHECK_INTERVAL_MS };

/**
 * GROWTH 3-TINGKAT (Harian/Bulanan/Tahunan), BERBOBOT MODAL
 * =====================================================================
 * FIX (12 Jul 2026, atas permintaan Boss): "Growth Lifetime" per akun
 * itu KELIRU untuk laporan perusahaan (yang biasanya per tahun, bukan
 * lifetime). Sekarang dihitung 3 tingkat, SEMUA berbobot modal (Opsi
 * B — bukan rata-rata mentah 46 angka growth%, tapi:
 *   (Total P/L periode gabungan) / (Total modal awal periode gabungan) × 100%
 * — supaya akun besar tidak "tenggelam" pengaruhnya oleh akun kecil.
 *
 * Harian & Bulanan bisa dihitung LIVE dari data SSE (EA sudah kirim
 * tpl/mtpl), TIDAK butuh snapshot — lihat perhitungan yang sama di
 * app/ringkasan/RingkasanClient.jsx untuk versi live real-time.
 *
 * Fungsi di bawah ini untuk kebutuhan GRAFIK HISTORIS (lihat tren dari
 * waktu ke waktu) — baseline bulanan/tahunan dicari dari snapshot
 * PERTAMA di bulan/tahun terkait yang sudah terekam.
 *
 * FIX (13 Jul 2026): generalisasi filter -- terima symbolFilter (lama,
 * dropdown disembunyikan) DAN/ATAU zoneFilter/brokerFilter (baru, buat
 * Laporan). Prioritas kalau lebih dari 1 diisi: broker > zone > symbol.
 * FIX (3 Agu 2026, atas permintaan Boss — laporan per jenis akun):
 * tambah groupFilter (standard/cent/propfirm/ALL). Kombinasi yang valid:
 *   groupFilter + zoneFilter -> byZoneGroup[zone][group]
 *   groupFilter saja         -> byGroup[group]
 *   (brokerFilter tetap prioritas tertinggi — broker sudah unik,
 *    jadi gabungan broker+group tidak diperlukan)
 */
function pickSource(snap, { symbolFilter, zoneFilter, brokerFilter, groupFilter } = {}) {
  if (brokerFilter && brokerFilter !== 'ALL') return snap.byBroker?.[brokerFilter] || null;
  if (groupFilter && groupFilter !== 'ALL' && zoneFilter && zoneFilter !== 'ALL') {
    return snap.byZoneGroup?.[zoneFilter]?.[groupFilter] || null;
  }
  if (groupFilter && groupFilter !== 'ALL') return snap.byGroup?.[groupFilter] || null;
  if (zoneFilter && zoneFilter !== 'ALL') return snap.byZone?.[zoneFilter] || null;
  if (symbolFilter && symbolFilter !== 'ALL') return snap.bySymbol?.[symbolFilter] || null;
  return snap.overall;
}

export function getGrowthSeriesInRange(from, until, filters) {
  // Kompatibel dengan pemanggilan lama (symbolFilter sebagai string biasa)
  // dan pemanggilan baru (object filter) -- ChartClient.jsx lama masih
  // panggil dengan string, jadi TIDAK PERLU diubah.
  const normalizedFilters = typeof filters === 'string' || filters == null ? { symbolFilter: filters } : filters;

  // FIX (11 Agu 2026, audit Reports — H4): snapshot KOSONG (totalAccounts=0
  // atau overall.isEmpty=true) tidak boleh dipakai sebagai baseline growth
  // bulanan/tahunan — baseline harus dari hari yang benar-benar ada data.
  function isEmptySource(snap) {
    const o = snap.overall;
    if (!o) return true;
    if (o.isEmpty === true) return true;
    if ((o.totalAccounts || 0) === 0) return true;
    return false;
  }

  // Ambil dari 1 Januari tahun 'from' supaya baseline tahunan SELALU
  // tersedia dalam data yang di-fetch (bukan cuma dalam rentang yang diminta).
  const yearStart = from.slice(0, 4) + '-01-01';
  const allSnapshots = getSnapshotsInRange(yearStart, until);

  function getBalanceFor(snap) {
    const source = pickSource(snap, normalizedFilters);
    return source?.totalBalance ?? null;
  }

  const series = [];
  for (const snap of allSnapshots) {
    if (snap.date < from) continue; // baseline tetap dihitung dari data sebelum 'from', tapi tidak ikut di-output

    const source = pickSource(snap, normalizedFilters);
    if (!source) continue;

    const monthPrefix = snap.date.slice(0, 7); // YYYY-MM
    const yearPrefix = snap.date.slice(0, 4);  // YYYY

    // FIX (11 Agu 2026, audit Reports — H4): baseline bulan/tahun harus dari
    // snapshot yang TIDAK kosong. SEBELUMNYA pakai .find() pertama di bulan —
    // kalau awal bulan snapshot kosong (contoh 01-03 Agu), monthBaseBal=0 →
    // growth bulanan jadi null/0 semua. Sekarang cari yang punya data.
    const monthBaseline = allSnapshots.find((s) => s.date.startsWith(monthPrefix) && !isEmptySource(s));
    const yearBaseline = allSnapshots.find((s) => s.date.startsWith(yearPrefix) && !isEmptySource(s));

    const monthBaseBal = monthBaseline ? getBalanceFor(monthBaseline) : null;
    const yearBaseBal = yearBaseline ? getBalanceFor(yearBaseline) : null;
    const currentBal = getBalanceFor(snap);

    const dailyStartBal = source.totalBalance - (source.totalTodayPL || 0);

    series.push({
      date: snap.date,
      dailyGrowthPct: dailyStartBal !== 0 ? ((source.totalTodayPL || 0) / dailyStartBal) * 100 : null,
      monthlyGrowthPct:
        monthBaseBal && currentBal !== null && monthBaseBal !== 0
          ? ((currentBal - monthBaseBal) / monthBaseBal) * 100
          : null,
      yearlyGrowthPct:
        yearBaseBal && currentBal !== null && yearBaseBal !== 0
          ? ((currentBal - yearBaseBal) / yearBaseBal) * 100
          : null,
    });
  }
  return series;
}

/**
 * Baseline modal awal TAHUN INI (snapshot pertama yang tercatat di
 * tahun berjalan) — dipakai Ringkasan untuk hitung Growth Tahunan
 * LIVE (bandingkan balance live sekarang vs baseline ini).
 */
export function getYearStartBaseline() {
  const now = new Date();
  const yearStart = `${now.getFullYear()}-01-01`;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const snapshots = getSnapshotsInRange(yearStart, todayStr);
  if (snapshots.length === 0) return { baselineBalance: null, baselineDate: null };
  return { baselineBalance: snapshots[0].overall?.totalBalance ?? null, baselineDate: snapshots[0].date };
}

export { pickSource };

/**
 * PRIORITAS 4 (4 Agu 2026): CORRELATION MATRIX antar akun/broker.
 * Hitung korelasi Pearson dari deret floating harian (byAccount —
 * fallback byBroker untuk snapshot lama yang belum punya byAccount).
 * Dipakai Risk Center untuk deteksi risiko sistemik: kalau banyak akun
 * bergerak sama (korelasi tinggi), portofolio rentan saat regime shift.
 *
 * Return: { labels: [{id,label}], matrix: [[corr,...],...], days, warning }
 * - corr berkisar -1 s/d 1. >0.7 = korelasi kuat (merah risiko),
 *   < -0.3 = berlawanan (hijau hedge).
 * - Hanya sertakan entitas dengan >= minDays data non-null.
 */
export function computeCorrelationMatrix({ from, until, minDays = 5 } = {}) {
  const now = new Date();
  const defUntil = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const defFrom = new Date(now); defFrom.setDate(defFrom.getDate() - 30);
  const fromStr = from || `${defFrom.getFullYear()}-${String(defFrom.getMonth() + 1).padStart(2, '0')}-${String(defFrom.getDate()).padStart(2, '0')}`;

  const snaps = getSnapshotsInRange(fromStr, until || defUntil);
  if (snaps.length < minDays) {
    return { labels: [], matrix: [], days: snaps.length, warning: `Butuh minimal ${minDays} hari data (baru ${snaps.length} hari).` };
  }

  // Kumpulkan deret floating per entitas: { id: { date: floating } }
  const seriesMap = {};
  const dates = [];
  for (const snap of snaps) {
    const date = snap.date;
    dates.push(date);
    const accMap = snap.byAccount || snap.byBroker || {};
    for (const [id, agg] of Object.entries(accMap)) {
      if (!seriesMap[id]) seriesMap[id] = {};
      seriesMap[id][date] = agg?.totalFloating ?? null;
    }
  }

  // Filter: cukup data (>= minDays)
  const ids = Object.keys(seriesMap).filter((id) => {
    const vals = dates.map((d) => seriesMap[id][d]).filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
    return vals.length >= minDays;
  });

  if (ids.length < 2) {
    return { labels: [], matrix: [], days: snaps.length, warning: 'Data per-akun belum cukup untuk korelasi.' };
  }

  // Helper Pearson
  function pearson(xs, ys) {
    const n = xs.length;
    if (n < 2) return 0;
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
    mx /= n; my /= n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) {
      const xd = xs[i] - mx, yd = ys[i] - my;
      num += xd * yd; dx += xd * xd; dy += yd * yd;
    }
    if (dx === 0 || dy === 0) return 0;
    return num / Math.sqrt(dx * dy);
  }

  const pairs = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      const xs = [], ys = [];
      for (const d of dates) {
        const va = seriesMap[a][d], vb = seriesMap[b][d];
        if (va != null && vb != null && !Number.isNaN(va) && !Number.isNaN(vb)) { xs.push(va); ys.push(vb); }
      }
      if (xs.length >= minDays) pairs.push({ i, j, r: pearson(xs, ys) });
    }
  }

  // Build matrix n x n (diagonal 1)
  const n = ids.length;
  const matrix = Array.from({ length: n }, () => Array(n).fill(null));
  for (let i = 0; i < n; i++) matrix[i][i] = 1;
  for (const p of pairs) {
    matrix[p.i][p.j] = p.r;
    matrix[p.j][p.i] = p.r;
  }

  return { labels: ids, matrix, days: snaps.length, warning: null };
}

