import fs from 'fs';
import path from 'path';

/**
 * EA AUDIT STORE — riwayat per-transaksi dari EA TheDonLabs (v6.23+)
 * =====================================================================
 * FIX (11 Agu 2026, atas permintaan Boss): fitur "Audit Trading".
 *
 * EA mengirim setiap DEAL_OPEN / DEAL_CLOSE via POST /api/ea-audit
 * (proteksi HMAC ingest sama seperti /api/calendar). Data disimpan
 * append-only ke data/ea_audit.jsonl — granularitas PER-TRANSAKSI,
 * lengkap dengan alasan close (SL/TP/EA/HC) dan slippage per order.
 *
 * Retensi: 90 hari. Setelah itu di-archive ke ea_audit_archive_YYYYMM.jsonl
 * (pola sama seperti audit log CC — archive, bukan hapus).
 */

const DATA_DIR = process.env.SETTINGS_DATA_PATH
  ? path.dirname(process.env.SETTINGS_DATA_PATH)
  : '/app/data';
const AUDIT_PATH = path.join(DATA_DIR, 'ea_audit.jsonl');
const RETENTION_DAYS = 90;

// Whitelist field dari EA — anti field kotor (persis pola ingest)
export const ALLOWED_EVENT_FIELDS = [
  'account_id',
  'broker',
  'server',
  'symbol',
  'event_type',
  'ticket',
  'order_type',
  'lots',
  'price',
  'profit',
  'close_reason',
  'slippage_pts',
  'spread_pts',
  'position',
  'message',
  'ts',
];

// FIX (23 Sep 2026, Rena — ditemukan saat uji v6.24):
// Sebelum append, pastikan file diakhiri newline. Kalau file terakhir tidak
// berakhir newline (mis. hasil restore/copy, atau penulis lain), record BARU
// menempel ke baris terakhir → JSON-nya rusak → readAll() membuangnya diam-diam
// (data hilang tanpa error). Kejadian nyata: 3 record demo tanpa newline akhir
// → record ke-4 jadi satu baris gabungan yang tidak bisa di-parse.
function ensureTrailingNewline() {
  try {
    const st = fs.statSync(AUDIT_PATH);
    if (st.size === 0) return;
    const fd = fs.openSync(AUDIT_PATH, 'r');
    const buf = Buffer.alloc(1);
    fs.readSync(fd, buf, 0, 1, st.size - 1);
    fs.closeSync(fd);
    if (buf[0] !== 0x0a) fs.appendFileSync(AUDIT_PATH, '\n');
  } catch {
    // file belum ada → appendEaAudit yang akan membuatnya
  }
}

export function appendEaAudit(entry) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    ensureTrailingNewline();
    const clean = {};
    for (const k of Object.keys(entry)) {
      if (ALLOWED_EVENT_FIELDS.includes(k)) clean[k] = entry[k];
    }
    // Tambah timestamp server (UTC ms) + role default
    clean.received_at = Date.now();
    fs.appendFileSync(AUDIT_PATH, JSON.stringify(clean) + '\n', 'utf-8');
    return true;
  } catch (e) {
    console.error('[eaAudit] Failed to append:', e.message);
    return false;
  }
}

function readAll() {
  try {
    if (!fs.existsSync(AUDIT_PATH)) return [];
    const lines = fs.readFileSync(AUDIT_PATH, 'utf-8').split('\n').filter(Boolean);
    return lines.map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
}

export function queryEaAudit({ from, until, accountId, broker, symbol, eventType, limit = 500 }) {
  let entries = readAll();

  const fromMs = from ? new Date(from).getTime() : null;
  const untilMs = until ? new Date(until).getTime() : null;

  entries = entries.filter((e) => {
    const ts = e.received_at || e.ts || 0;
    if (fromMs && ts < fromMs) return false;
    if (untilMs && ts > untilMs) return false;
    if (accountId && e.account_id !== accountId) return false;
    if (broker && e.broker !== broker) return false;
    if (symbol && e.symbol !== symbol) return false;
    if (eventType && e.event_type !== eventType) return false;
    return true;
  });

  // Urut terbaru dulu
  entries.sort((a, b) => (b.received_at || 0) - (a.received_at || 0));
  return entries.slice(0, limit);
}

export function getEaAuditStats(entries) {
  let profit = 0;
  let wins = 0;
  let losses = 0;
  let deals = 0;
  let maxSlippage = 0;
  const reasonCount = {};
  const slipHigh = [];

  for (const e of entries) {
    if (e.event_type === 'DEAL_CLOSE') {
      deals++;
      const p = Number(e.profit) || 0;
      profit += p;
      if (p > 0) wins++;
      else if (p < 0) losses++;
      const reason = e.close_reason || 'UNKNOWN';
      reasonCount[reason] = (reasonCount[reason] || 0) + 1;
      const slip = Math.abs(Number(e.slippage_pts) || 0);
      if (slip > maxSlippage) maxSlippage = slip;
      if (slip > 5) slipHigh.push({ ticket: e.ticket, slip });
    }
  }

  return {
    totalDeals: deals,
    profit,
    wins,
    losses,
    winRate: deals ? Math.round((wins / deals) * 100) : 0,
    maxSlippage,
    highSlippageCount: slipHigh.length,
    reasons: reasonCount,
  };
}

export function getEaAuditSummary() {
  const all = readAll();
  const total = all.length;
  const lastTs = total ? Math.max(...all.map((e) => e.received_at || 0)) : 0;
  const accounts = new Set(all.map((e) => e.account_id)).size;
  return { totalEvents: total, lastEventAt: lastTs, uniqueAccounts: accounts };
}

export function rotateEaAuditIfNeeded() {
  // Rotasi archive: jika file > RETENTION_DAYS sejak event terakhir
  try {
    if (!fs.existsSync(AUDIT_PATH)) return;
    const stat = fs.statSync(AUDIT_PATH);
    const ageDays = (Date.now() - stat.mtimeMs) / (1000 * 60 * 60 * 24);
    if (ageDays > RETENTION_DAYS) {
      const month = new Date().toISOString().slice(0, 7).replace('-', '');
      const archivePath = path.join(DATA_DIR, `ea_audit_archive_${month}.jsonl`);
      // FIX (23 Sep 2026): pastikan potongan yang diarsipkan berakhir newline
      // sebelum di-append — kalau tidak, arsip ikut rusak seperti file utama.
      let body = fs.readFileSync(AUDIT_PATH, 'utf-8');
      if (body && !body.endsWith('\n')) body += '\n';
      fs.appendFileSync(archivePath, body, 'utf-8');
      fs.writeFileSync(AUDIT_PATH, '', 'utf-8');
      console.log(`[eaAudit] Rotated: archived to ${archivePath}`);
    }
  } catch (e) {
    console.error('[eaAudit] Rotate failed:', e.message);
  }
}
