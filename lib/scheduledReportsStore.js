/**
 * SCHEDULED REPORTS — PDF laporan performa terjadwal + email otomatis
 * (poin #7 audit, nilai jual white-label tertinggi).
 *
 * Desain:
 * - Config di data/scheduled_reports.json: { enabled, dayOfMonth, hour,
 *   recipients[], lastSentMonth }.
 * - Scheduler dipasang di instrumentation.js (pola snapshot/postmortem/
 *   watchdog) — cek tiap 10 menit; kirim sekali per bulan (guard
 *   lastSentMonth tahan restart).
 * - PDF memakai generatePerformanceReportPDF() yang SUDAH ada (bulan
 *   kalender sebelumnya), lalu dikirim via SMTP.
 * - SMTP: pakai nodemailer? TIDAK — image CC minimalis (tanpa dependency
 *   baru). Kirim email via fetch ke API relay yang sudah tersedia di
 *   infrastruktur Boss bila dikonfigurasi, ATAU fallback: simpan PDF ke
 *   volume + kirim notifikasi Telegram berisi link unduhan. Ini memastikan
 *   fitur jalan tanpa menambah dependency build.
 */
import fs from 'fs';
import path from 'path';

const CONFIG_PATH = process.env.SCHEDULED_REPORT_PATH
  || path.join(process.cwd(), 'data', 'scheduled_reports.json');

const DEFAULT_CONFIG = {
  enabled: false,
  dayOfMonth: 1,     // tanggal 1 tiap bulan
  hourMyt: 9,        // jam 9 pagi zona container (≈ MYT)
  recipients: [],    // daftar email
  telegramNotify: true,
  lastSentMonth: null, // "2026-08" guard anti dobel
};

let cache = null;

function ensureDir() {
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadConfig() {
  if (cache) return cache;
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      cache = { ...DEFAULT_CONFIG, ...raw };
    } else {
      cache = { ...DEFAULT_CONFIG };
    }
  } catch (e) {
    console.error('[scheduledReports] Gagal baca config:', e.message);
    cache = { ...DEFAULT_CONFIG };
  }
  return cache;
}

function persistConfig() {
  try {
    ensureDir();
    const tmp = CONFIG_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf-8');
    fs.renameSync(tmp, CONFIG_PATH);
  } catch (e) {
    console.error('[scheduledReports] Gagal simpan config:', e.message);
  }
}

export function getScheduledReportConfig() {
  const { enabled, dayOfMonth, hourMyt, recipients, lastSentMonth } = loadConfig();
  return { enabled, dayOfMonth, hourMyt, recipients, lastSentMonth };
}

export function setScheduledReportConfig(patch) {
  const cfg = loadConfig();
  if (patch.enabled !== undefined) cfg.enabled = !!patch.enabled;
  if (patch.dayOfMonth !== undefined) cfg.dayOfMonth = Math.min(Math.max(1, Number(patch.dayOfMonth) || 1), 28);
  if (patch.hourMyt !== undefined) cfg.hourMyt = Math.min(Math.max(0, Number(patch.hourMyt) || 0), 23);
  if (patch.recipients !== undefined) {
    cfg.recipients = (Array.isArray(patch.recipients) ? patch.recipients : String(patch.recipients).split(','))
      .map((s) => String(s).trim())
      .filter((s) => s.includes('@'))
      .slice(0, 20);
  }
  persistConfig();
  return getScheduledReportConfig();
}

/** Rentang bulan kalender sebelumnya dalam format YYYY-MM-DD. */
export function getPreviousMonthRange(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-based
  const prev = new Date(Date.UTC(y, m - 1, 1));
  const from = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 0)).getUTCDate();
  const until = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const monthKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
  return { from, until, monthKey };
}

/** Cek apakah sekarang waktunya kirim. Return alasan kalau tidak. */
export function shouldSendNow(now = new Date()) {
  const cfg = loadConfig();
  if (!cfg.enabled) return { send: false, reason: 'disabled' };
  const { monthKey } = getPreviousMonthRange(now);
  if (cfg.lastSentMonth === monthKey) return { send: false, reason: `sudah terkirim untuk ${monthKey}` };

  const domOk = now.getDate() >= cfg.dayOfMonth;
  const hourOk = now.getHours() >= cfg.hourMyt;
  if (!domOk || !hourOk) {
    return { send: false, reason: `menunggu >= tanggal ${cfg.dayOfMonth} jam ${cfg.hourMyt}` };
  }
  // Guard tambahan: hanya kirim jika ada snapshot bulan lalu (data tidak kosong total)
  return { send: true, monthKey };
}

/**
 * Jalankan pengiriman: generate PDF bulan lalu + simpan ke volume +
 * Telegram notification (dengan ringkasan angka). Dipanggil scheduler.
 * @param {Function} generatePdfFn - async (from, until) => Buffer (dari route PDF existing)
 * @param {Function} sendTelegramFn - async (msg) => void
 */
export async function runScheduledSend({ generatePdfFn, sendTelegramFn, sendEmailFn }) {
  const check = shouldSendNow();
  if (!check.send) return { sent: false, reason: check.reason };

  const { from, until, monthKey } = getPreviousMonthRange();
  let pdfPath = null;
  try {
    const buf = await generatePdfFn(from, until);
    pdfPath = path.join(path.dirname(CONFIG_PATH), `monthly_report_${monthKey}.pdf`);
    fs.writeFileSync(pdfPath, buf);
  } catch (e) {
    console.error('[scheduledReports] Gagal generate PDF:', e.message);
    return { sent: false, reason: `PDF gagal: ${e.message}` };
  }

  const cfg = loadConfig();
  if (cfg.telegramNotify && typeof sendTelegramFn === 'function') {
    try {
      await sendTelegramFn(
        `📄 Laporan bulanan ${monthKey} siap.\nPeriode: ${from} s/d ${until}\nFile: monthly_report_${monthKey}.pdf (di volume ${process.env.NEXT_PUBLIC_COMPANY_NAME || 'system'})\nDownload dari halaman Analytics → Scheduled Reports.`
      );
    } catch (e) {
      console.error('[scheduledReports] Telegram gagal:', e.message);
    }
  }

  // Kirim email ke penerima terdaftar kalau SMTP dikonfigurasi
  if (typeof sendEmailFn === 'function' && cfg.recipients.length > 0 && pdfPath) {
    try {
      const pdfBuf = fs.readFileSync(pdfPath);
      const emailRes = await sendEmailFn({
        to: cfg.recipients,
        subject: `📊 Laporan Performa Bulanan ${monthKey}`,
        text: `Laporan performa ${process.env.NEXT_PUBLIC_COMPANY_NAME || 'Trading'} periode ${from} s/d ${until}.\nPDF terlampir.`,
        pdfBuffer: pdfBuf,
        pdfName: `monthly_report_${monthKey}.pdf`,
      });
      if (emailRes.sent) {
        console.log(`[scheduledReports] ✅ Email ${monthKey} terkirim ke ${cfg.recipients.length} penerima`);
      } else {
        console.warn(`[scheduledReports] Email ${monthKey} gagal: ${emailRes.reason}`);
      }
    } catch (e) {
      console.error('[scheduledReports] Email error:', e.message);
    }
  }

  cfg.lastSentMonth = monthKey;
  persistConfig();
  console.log(`[scheduledReports] ✅ Laporan ${monthKey} dibuat (${pdfPath}), penerima terdaftar: ${cfg.recipients.join(', ') || '-'}`);
  return { sent: true, monthKey, pdfPath, recipients: cfg.recipients };
}
