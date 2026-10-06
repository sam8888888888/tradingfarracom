/**
 * TELEGRAM ALERT — kirim notifikasi ke Boss saat akun EA offline
 * (berhenti kirim data > 5 menit) atau kembali online.
 *
 * v2 (22 Agu 2026, whitelabel): tambah argumen chatIds opsional —
 * `sendTelegramAlert(message, chatIds)` memungkinkan kirim ke daftar
 * chat ID dari config dashboard (watchdog_config.json), bukan cuma env.
 * Kalau chatIds kosong/tidak diberikan → fallback ke env TELEGRAM_CHAT_IDS.
 */
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ENV_CHAT_IDS = (process.env.TELEGRAM_CHAT_IDS || '').split(',').map(s => s.trim()).filter(Boolean);

export async function sendTelegramAlert(message, chatIds = null) {
  if (!BOT_TOKEN) {
    console.error('[telegramAlert] BOT_TOKEN kosong, skip kirim.');
    return [];
  }
  const targets = (Array.isArray(chatIds) && chatIds.length > 0)
    ? chatIds
    : ENV_CHAT_IDS;
  if (targets.length === 0) {
    console.error('[telegramAlert] Tidak ada chat ID tujuan, skip kirim.');
    return [];
  }
  const ok = [];
  for (const chatId of targets) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'HTML' }),
      });
      if (res.ok) ok.push(chatId);
      else console.error('[telegramAlert] Gagal kirim ke', chatId, 'status', res.status);
    } catch (e) {
      console.error('[telegramAlert] Gagal kirim ke', chatId, e.message);
    }
  }
  return ok;
}
