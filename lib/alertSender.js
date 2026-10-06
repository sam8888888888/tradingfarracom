/**
 * lib/alertSender.js — KIRIM ALERT MULTI-CHANNEL (25 Agu 2026, #8)
 * Satu pesan → SEMUA channel aktif: Telegram + Email + Webhook (+SMS placeholder).
 * Dipakai oleh riskAlertEngine & endpoint lain.
 */
import { getAlertChannels } from "./alertChannelStore";
import { sendTelegramAlert } from "./telegramAlert";
import { sendReportEmail, isSmtpConfigured } from "./emailSender";

/** Kirim pesan ke semua channel yang aktif. Return per-channel status. */
export async function sendAlert(message, source = "CC") {
  const cfg = getAlertChannels();
  const results = { telegram: "skip", email: "skip", webhook: "skip", sms: "skip" };

  // 1. Telegram
  if (cfg.telegramEnabled) {
    try {
      await sendTelegramAlert(`<b>${source}</b>\n${message}`);
      results.telegram = "ok";
    } catch (e) {
      results.telegram = "err:" + e.message;
    }
  }

  // 2. Email
  if (cfg.emailEnabled && cfg.emailTo) {
    try {
      if (isSmtpConfigured()) {
        await sendReportEmail({
          to: cfg.emailTo,
          subject: `[${source}] Alert Command Center`,
          text: message,
        });
        results.email = "ok";
      } else {
        results.email = "err: SMTP belum diisi";
      }
    } catch (e) {
      results.email = "err:" + e.message;
    }
  }

  // 3. Webhook (generic POST JSON)
  if (cfg.webhookEnabled && cfg.webhookUrl) {
    try {
      const res = await fetch(cfg.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          message,
          timestamp: new Date().toISOString(),
          event: "command_center_alert",
        }),
        signal: AbortSignal.timeout(10000),
      });
      results.webhook = res.ok ? "ok" : "http:" + res.status;
    } catch (e) {
      results.webhook = "err:" + e.message;
    }
  }

  // 4. SMS — placeholder jujur (butuh provider Twilio/dll, belum terpasang)
  if (cfg.smsEnabled) {
    results.sms = "err: provider SMS belum terpasang";
  }

  return results;
}
