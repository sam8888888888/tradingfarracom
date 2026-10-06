/**
 * TRADE JOURNAL — catatan manual per akun/tanggal (poin #8 audit).
 * Pola store sama dengan store lain CC: JSON file di volume data,
 * atomic write, tahan restart. Tidak menyentuh store existing.
 *
 * Entri: { id, date, accountId, tag, note, createdBy, createdAt }
 * Tag bebas (mis. "news-spike", "ea-error", "manual-close", "insight").
 */
import fs from 'fs';
import path from 'path';

const JOURNAL_PATH = process.env.JOURNAL_DATA_PATH
  || path.join(process.cwd(), 'data', 'trade_journal.json');

let cache = null;

function ensureDir() {
  const dir = path.dirname(JOURNAL_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function load() {
  if (cache) return cache;
  try {
    if (fs.existsSync(JOURNAL_PATH)) {
      const raw = JSON.parse(fs.readFileSync(JOURNAL_PATH, 'utf-8'));
      // Format: { entries: [...] }
      cache = Array.isArray(raw?.entries) ? { entries: raw.entries } : { entries: [] };
    } else {
      cache = { entries: [] };
    }
  } catch (e) {
    console.error('[tradeJournal] Gagal baca journal:', e.message);
    cache = { entries: [] };
  }
  return cache;
}

function persist() {
  try {
    ensureDir();
    const tmp = JOURNAL_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf-8');
    fs.renameSync(tmp, JOURNAL_PATH); // atomic
  } catch (e) {
    console.error('[tradeJournal] Gagal simpan journal:', e.message);
  }
}

export function listJournalEntries({ date, accountId, tag, limit = 200 } = {}) {
  let entries = load().entries;
  if (date) entries = entries.filter((e) => e.date === date);
  if (accountId) entries = entries.filter((e) => String(e.accountId) === String(accountId));
  if (tag) entries = entries.filter((e) => e.tag === tag);
  // Terbaru dulu
  entries = [...entries].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return entries.slice(0, limit);
}

export function addJournalEntry({ date, accountId, tag, note, createdBy }) {
  const store = load();
  const entry = {
    id: `j_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    date: String(date || new Date().toISOString().slice(0, 10)),
    accountId: accountId == null || accountId === '' ? null : String(accountId),
    tag: String(tag || 'note').slice(0, 40),
    note: String(note || '').slice(0, 2000),
    createdBy: String(createdBy || 'unknown'),
    createdAt: new Date().toISOString(),
  };
  store.entries.push(entry);
  // Jaga ukuran file wajar: max 5000 entri (buang paling lama).
  if (store.entries.length > 5000) {
    store.entries.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    store.entries = store.entries.slice(-5000);
  }
  persist();
  return entry;
}

export function deleteJournalEntry(id) {
  const store = load();
  const before = store.entries.length;
  store.entries = store.entries.filter((e) => e.id !== id);
  const removed = before - store.entries.length;
  if (removed > 0) persist();
  return removed > 0;
}
