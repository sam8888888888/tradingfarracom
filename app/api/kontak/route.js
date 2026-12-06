import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
const KONTAK_PATH = process.env.KONTAK_DATA_PATH
  || path.join(process.cwd(), 'data', 'kontak.json');

function loadKontak() {
  try {
    if (fs.existsSync(KONTAK_PATH)) return JSON.parse(fs.readFileSync(KONTAK_PATH, 'utf-8'));
  } catch {}
  return [];
}

function saveKontak(data) {
  fs.mkdirSync(path.dirname(KONTAK_PATH), { recursive: true });
  fs.writeFileSync(KONTAK_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

// POST — submit pesan kontak
export const dynamic = "force-dynamic";

export async function POST(req) {
  // FIX (3 Agu 2026, atas permintaan Boss — bug kritis): SEBELUMNYA
  // hardcode 'cc-session' — padahal cookie session asli bernama
  // SESSION_COOKIE_NAME ('th_session'). Akibatnya SEMUA submit form
  // kontak selalu 401 Unauthorized — pesan tidak pernah tersimpan.
  const token   = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { category, subject, message, email, wa } = await req.json();
  if (!subject || !message) return Response.json({ error: 'Subject and message are required' }, { status: 400 });

  const list = loadKontak();
  list.unshift({
    id:          Date.now().toString(),
    category:    category || 'other',
    subject,
    message,
    email:       email || '',
    // FIX (11 Agu 2026, permintaan Boss): field nomor WA — supaya admin
    // bisa kontak langsung user via WhatsApp.
    wa:          wa || '',
    submittedBy: session.username,
    status:      'open',
    createdAt:   new Date().toISOString(),
  });
  saveKontak(list);

  // FIX (11 Agu 2026, permintaan Boss): notifikasi LANGSUNG ke admin via
  // Telegram saat ada pesan kontak baru — CC belum punya SMTP, jadi ini
  // jalur andal supaya Boss tahu pesan masuk (bukan cuma tersimpan diam).
  try {
    const { sendTelegramAlert } = await import('@/lib/telegramAlert');
    // FIX (audit Aaron 5 Des 2026, #6): escape data user SEBELUM masuk
    // template HTML Telegram — cegah link/mention phishing diselipkan
    // lewat subject/message/email/wa.
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    await sendTelegramAlert(
      `📬 <b>Pesan Kontak Baru</b>\n\n` +
      `Kategori: ${esc(category || 'other')}\n` +
      `Subjek: <b>${esc(subject.slice(0, 100))}</b>\n` +
      `Dari: ${session.username}${email ? ` (${esc(email)})` : ''}${wa ? ` | WA: ${esc(wa)}` : ''}\n` +
      `Pesan: ${esc(message.slice(0, 500))}`
    );
  } catch (e) {
    console.error('[kontak] Gagal kirim Telegram alert:', e.message);
  }

  return Response.json({ status: 'ok' });
}

// GET — list pesan kontak (admin only)
export async function GET() {
  // FIX (3 Agu 2026): cookie salah ('cc-session' → SESSION_COOKIE_NAME)
  const token   = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return Response.json({ error: 'Unauthorized' }, { status: 401 });

  return Response.json({ messages: loadKontak() });
}