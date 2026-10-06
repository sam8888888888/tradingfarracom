/**
 * lib/webhookStore.js — KONFIGURASI WEBHOOK EXPORT (25 Agu 2026, #4)
 * Data: /app/data/webhooks.json
 * { webhooks: [{ id, url, label, enabled, createdAt }] }
 * Webhook dipakai: alert risk (via alertSender) + test dari UI.
 */
import fs from "fs";
import path from "path";
import { safeWriteFile } from "./atomicWrite";

const FILE = process.env.WEBHOOKS_PATH || path.join(process.cwd(), "data", "webhooks.json");

function read() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf-8"));
  } catch {
    return { webhooks: [] };
  }
}

function write(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  safeWriteFile(FILE, JSON.stringify(data, null, 2), "utf-8");
}

export function getWebhooks() {
  return read().webhooks || [];
}

export function getActiveWebhooks() {
  return getWebhooks().filter((w) => w.enabled);
}

export function addWebhook({ url, label = "" }) {
  const data = read();
  const id = "wh_" + Date.now().toString(36);
  data.webhooks.push({ id, url, label, enabled: true, createdAt: new Date().toISOString() });
  write(data);
  return data.webhooks[data.webhooks.length - 1];
}

export function updateWebhook(id, patch) {
  const data = read();
  const w = data.webhooks.find((x) => x.id === id);
  if (!w) return null;
  Object.assign(w, patch);
  write(data);
  return w;
}

export function deleteWebhook(id) {
  const data = read();
  data.webhooks = data.webhooks.filter((x) => x.id !== id);
  write(data);
  return true;
}

export function sendWebhookTest(url) {
  try {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "command-center", event: "test", message: "✅ Test webhook berhasil", timestamp: new Date().toISOString() }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    return Promise.reject(e);
  }
}
