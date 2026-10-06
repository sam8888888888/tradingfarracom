/**
 * EMAIL SENDER — kirim laporan PDF via AWS SES SMTP interface (nodemailer).
 * Dibuat (23 Agu 2026, poin #7 — Boss sudah punya AWS SES, region us-east-1).
 *
 * FIX (24 Agu 2026, permintaan Boss — setup via UI): kredensial kini
 * dibaca PRIORITAS dari smtpConfigStore (diatur dari menu Pengaturan,
 * data/smtp_config.json) dengan FALLBACK ke env .env.local:
 *   SES_SMTP_HOST / SES_SMTP_PORT / SES_SMTP_USER / SES_SMTP_PASS /
 *   SES_FROM_EMAIL / SES_FROM_NAME
 * TIDAK menyimpan kredensial di kode. Kalau belum lengkap, fungsi kirim
 * kembalikan { sent:false, reason:'smtp-not-configured' } tanpa crash.
 */
import { getSmtpConfig } from './smtpConfigStore';

let nodemailer = null;

function resolveCfg() {
  // Store (UI Pengaturan) menang; env jadi fallback untuk transisi.
  const stored = getSmtpConfig();
  const fromStore = !!(stored.user && stored.pass);
  return {
    host: fromStore ? stored.host : (process.env.SES_SMTP_HOST || 'email-smtp.us-east-1.amazonaws.com'),
    port: fromStore ? stored.port : parseInt(process.env.SES_SMTP_PORT || '587', 10),
    user: fromStore ? stored.user : process.env.SES_SMTP_USER,
    pass: fromStore ? stored.pass : process.env.SES_SMTP_PASS,
    fromEmail: fromStore ? stored.fromEmail : process.env.SES_FROM_EMAIL,
    fromName: fromStore ? stored.fromName : (process.env.SES_FROM_NAME || process.env.NEXT_PUBLIC_COMPANY_NAME || 'Trading System'),
  };
}

async function getTransport() {
  const cfg = resolveCfg();

  if (!cfg.user || !cfg.pass) return { ok: false, reason: 'smtp-not-configured' };

  if (!nodemailer) {
    try {
      nodemailer = (await import('nodemailer')).default;
    } catch (e) {
      return { ok: false, reason: `nodemailer-not-installed: ${e.message}` };
    }
  }

  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15000,
    socketTimeout: 20000,
  });
  return { ok: true, transport };
}

/** Cek apakah SMTP sudah dikonfigurasi (tanpa kirim). */
export function isSmtpConfigured() {
  const cfg = resolveCfg();
  return !!(cfg.user && cfg.pass && cfg.fromEmail);
}

/**
 * Kirim email dengan PDF attachment.
 * @param {Object} opts { to: string|string[], subject, text, pdfBuffer, pdfName }
 * @returns {Promise<{sent:boolean, reason?:string}>}
 */
export async function sendReportEmail({ to, subject, text, pdfBuffer, pdfName }) {
  const cfg = resolveCfg();
  const fromEmail = cfg.fromEmail;
  const fromName = cfg.fromName;

  if (!fromEmail) return { sent: false, reason: 'SES_FROM_EMAIL belum diisi' };

  const t = await getTransport();
  if (!t.ok) return { sent: false, reason: t.reason };

  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) return { sent: false, reason: 'tidak ada penerima' };

  try {
    const info = await t.transport.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: recipients.join(', '),
      subject,
      text,
      attachments: pdfBuffer && pdfName ? [{ filename: pdfName, content: pdfBuffer }] : [],
    });
    return { sent: true, messageId: info.messageId };
  } catch (e) {
    console.error('[emailSender] Gagal kirim:', e.message);
    return { sent: false, reason: e.message };
  }
}

/** Kirim test email sederhana (verifikasi kredensial + from + ke sandbox). */
export async function sendTestEmail(to) {
  if (!to) return { sent: false, reason: 'email tujuan kosong' };
  const cfg = resolveCfg();
  return sendReportEmail({
    to,
    subject: `✅ Test Email — ${cfg.fromName || process.env.NEXT_PUBLIC_COMPANY_NAME || 'Sistem'} (AWS SES)`,
    text:
      'Koneksi SMTP AWS SES berhasil.\n\n' +
      `Ini email uji dari ${cfg.fromName || 'sistem'}.\n` +
      'Kalau Anda menerima ini, laporan PDF bulanan akan terkirim otomatis ke alamat ini.\n\n' +
      `— ${cfg.fromName || 'Sistem'}`,
  });
}