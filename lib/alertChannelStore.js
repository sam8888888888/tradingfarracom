/**
 * lib/alertChannelStore.js — KONFIGURASI CHANNEL ALERT (25 Agu 2026, #8)
 * Data: /app/data/alerts.json
 * { telegramEnabled, emailEnabled, emailTo, webhookEnabled, webhookUrl, smsEnabled }
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const ALERTS_PATH = process.env.ALERTS_DATA_PATH || "/app/data/alerts.json";
const DEFAULT = {
  telegramEnabled: true,
  emailEnabled: false,
  emailTo: "",
  webhookEnabled: false,
  webhookUrl: "",
  smsEnabled: false,
};

function read() {
  try {
    if (!fs.existsSync(ALERTS_PATH)) return { ...DEFAULT };
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(ALERTS_PATH, "utf-8")) };
  } catch {
    return { ...DEFAULT };
  }
}

function write(data) {
  try {
    fs.mkdirSync(path.dirname(ALERTS_PATH), { recursive: true });
    safeWriteFile(ALERTS_PATH, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export function getAlertChannels() {
  return read();
}

export function updateAlertChannels(partial = {}) {
  const cur = read();
  if (typeof partial.telegramEnabled === "boolean") cur.telegramEnabled = partial.telegramEnabled;
  if (typeof partial.emailEnabled === "boolean") cur.emailEnabled = partial.emailEnabled;
  if (typeof partial.emailTo === "string") cur.emailTo = partial.emailTo.trim();
  if (typeof partial.webhookEnabled === "boolean") cur.webhookEnabled = partial.webhookEnabled;
  if (typeof partial.webhookUrl === "string") cur.webhookUrl = partial.webhookUrl.trim();
  if (typeof partial.smsEnabled === "boolean") cur.smsEnabled = partial.smsEnabled;
  return write(cur) ? cur : null;
}

/** Ringkas status channel buat tampilan UI. */
export function summarizeChannels() {
  const c = read();
  return {
    telegramEnabled: !!c.telegramEnabled,
    emailEnabled: !!c.emailEnabled && !!c.emailTo,
    emailTo: c.emailTo || "",
    webhookEnabled: !!c.webhookEnabled && !!c.webhookUrl,
    webhookUrl: c.webhookUrl || "",
    smsEnabled: !!c.smsEnabled,
    smsReady: false, // butuh provider (Twilio dst) — placeholder jujur
  };
}
