/**
 * lib/fxRate.js — KURS MATA UANG (25 Agu 2026, #6 multi-currency)
 * open.er-api.com gratis — rate USD → semua mata uang, cache 6 jam.
 */
const cache = { data: null, at: 0 };
const CACHE_MS = 6 * 60 * 60 * 1000;

export async function getFxRates() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const j = await res.json();
    if (j?.result === "success" && j?.rates) {
      cache.data = j.rates;
      cache.at = Date.now();
      return j.rates;
    }
    return null;
  } catch (e) {
    console.error("[fxRate] gagal:", e.message);
    return cache.data; // fallback cache lama
  }
}

/** Konversi nilai dari USD ke mata uang target (default: USD → 1). */
export async function usdTo(amount, currency) {
  if (!currency || currency.toUpperCase() === "USD") return amount;
  const rates = await getFxRates();
  const rate = rates?.[currency.toUpperCase()];
  if (!rate) return amount; // fallback USD
  return amount * rate;
}

export const CURRENCY_LABELS = {
  USD: "$ USD",
  EUR: "€ EUR",
  SGD: "S$ SGD",
  MYR: "RM MYR",
  IDR: "Rp IDR",
  GBP: "£ GBP",
  AUD: "A$ AUD",
  JPY: "¥ JPY",
};
