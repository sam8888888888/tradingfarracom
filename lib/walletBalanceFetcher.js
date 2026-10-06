/**
 * lib/walletBalanceFetcher.js
 * FETCH SALDO ON-CHAIN — RPC publik GRATIS (24 Agu 2026, keputusan Boss).
 * Tanpa API key: Cloudflare/Llama RPC (ETH), bsc-dataseed (BSC),
 * polygon-rpc, TronGrid (TRON), Blockstream (BTC), Solana public RPC.
 *
 * Tiap wallet di-refresh: saldo native (ETH/BNB/TRX/BTC/SOL/MATIC...)
 * + USDT (kontrak per chain, 6 decimals) + estimasi USD (CoinGecko).
 * Harga di-cache 5 menit supaya hemat & cepat.
 */

const COINGECKO_IDS = {
  eth: "ethereum", bsc: "binancecoin", polygon: "matic-network",
  arbitrum: "arbitrum", optimism: "optimism", avax: "avalanche-2",
  tron: "tron", btc: "bitcoin", solana: "solana",
};

const RPC_URLS = {
  eth: ["https://eth.llamarpc.com", "https://cloudflare-eth.com", "https://ethereum-rpc.publicnode.com", "https://rpc.ankr.com/eth"],
  bsc: ["https://bsc-dataseed.binance.org", "https://bsc-dataseed1.binance.org"],
  polygon: ["https://polygon-rpc.com", "https://polygon-bor-rpc.publicnode.com"],
  arbitrum: ["https://arb1.arbitrum.io/rpc"],
  optimism: ["https://mainnet.optimism.io"],
  avax: ["https://api.avax.network/ext/bc/C/rpc"],
  solana: ["https://api.mainnet-beta.solana.com"],
};

// USDT contract (6 decimals) per chain
const USDT_CONTRACTS = {
  eth: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  bsc: "0x55d398326f99059fF775485246999027B3197955",
  polygon: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
  arbitrum: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
  optimism: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
  avax: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7",
};

const EVM_CHAINS = ["eth", "bsc", "polygon", "arbitrum", "optimism", "avax"];

// ── Helper fetch dengan timeout ──
async function fetchJson(url, opts = {}, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (CommandCenter)", ...(opts.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function rpcPost(urls, method, params) {
  const list = Array.isArray(urls) ? urls : [urls];
  let lastErr = null;
  for (const url of list) {
    try {
      const j = await fetchJson(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      if (j.error) throw new Error(j.error.message || "RPC error");
      return j.result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("semua RPC gagal");
}

const BALANCE_OF_SIG = "0x70a08231"; // balanceOf(address)

function balanceOfData(addr) {
  const clean = addr.toLowerCase().replace("0x", "").padStart(64, "0");
  return `${BALANCE_OF_SIG}${clean}`;
}

// ── EVM (ETH/BSC/POLYGON/ARBITRUM/OP/AVAX) ──
async function fetchEvm(wallet) {
  const url = RPC_URLS[wallet.chain];
  const nativeHex = await rpcPost(url, "eth_getBalance", [wallet.address, "latest"]);
  const nativeWei = BigInt(nativeHex || "0x0");
  const native = Number(nativeWei) / 1e18;

  const contract = USDT_CONTRACTS[wallet.chain];
  const usdtHex = contract
    ? await rpcPost(url, "eth_call", [{ to: contract, data: balanceOfData(wallet.address) }, "latest"])
    : "0x0";
  const usdtRaw = BigInt(usdtHex || "0x0");
  const usdt = Number(usdtRaw) / 1e6;

  return { native, usdt };
}

// ── TRON ──
async function fetchTron(wallet) {
  const j = await fetchJson(`https://api.trongrid.io/v1/accounts/${wallet.address}`);
  const acc = j?.data?.[0];
  if (!acc) return { native: 0, usdt: 0 }; // akun baru/kosong
  const trx = Number(acc.balance || 0) / 1e6;
  let usdt = 0;
  for (const t of acc.trc20 || []) {
    const [contract, amount] = Object.entries(t)[0] || [];
    if (contract === "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t") usdt = Number(amount || 0) / 1e6; // USDT TRC20
  }
  return { native: trx, usdt };
}

// ── BTC ──
async function fetchBtc(wallet) {
  const j = await fetchJson(`https://blockstream.info/api/address/${wallet.address}`);
  const cs = j?.chain_stats || {};
  const mem = j?.mempool_stats || {};
  const balanceSat =
    (Number(cs.funded_txo_sum || 0) - Number(cs.spent_txo_sum || 0)) +
    (Number(mem.funded_txo_sum || 0) - Number(mem.spent_txo_sum || 0));
  return { native: balanceSat / 1e8, usdt: 0 };
}

// ── SOLANA ──
async function fetchSolana(wallet) {
  const j = await rpcPost(RPC_URLS.solana, "getBalance", [wallet.address]);
  const lamports = BigInt(j?.value || "0");
  return { native: Number(lamports) / 1e9, usdt: 0 };
}

// ── Harga USD (CoinGecko, cache 5 menit) ──
let _priceCache = { at: 0, prices: {} };
const PRICE_TTL = 5 * 60 * 1000;

async function getPrices() {
  const now = Date.now();
  if (_priceCache.at && now - _priceCache.at < PRICE_TTL) return _priceCache.prices;
  try {
    const ids = [...new Set(Object.values(COINGECKO_IDS))].join(",");
    const j = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`, {}, 10000);
    const prices = {};
    for (const [chain, id] of Object.entries(COINGECKO_IDS)) prices[chain] = Number(j?.[id]?.usd) || 0;
    _priceCache = { at: now, prices };
    return prices;
  } catch (e) {
    return _priceCache.prices || {};
  }
}

/**
 * Refresh saldo SATU wallet. Return { id, ok, balNative, balNativeUsd,
 * balUsdt, usdTotal, error }.
 */
export async function refreshOne(wallet, prices) {
  try {
    let r;
    if (EVM_CHAINS.includes(wallet.chain)) r = await fetchEvm(wallet);
    else if (wallet.chain === "tron") r = await fetchTron(wallet);
    else if (wallet.chain === "btc") r = await fetchBtc(wallet);
    else if (wallet.chain === "solana") r = await fetchSolana(wallet);
    else throw new Error(`chain ${wallet.chain} belum didukung`);

    const price = prices?.[wallet.chain] || 0;
    const balNativeUsd = r.native * price;
    const usdTotal = balNativeUsd + r.usdt;
    return {
      id: wallet.id,
      ok: true,
      balNative: r.native,
      balNativeUsd,
      balUsdt: r.usdt,
      usdTotal,
    };
  } catch (e) {
    return { id: wallet.id, ok: false, error: e.message || "fetch gagal" };
  }
}

/**
 * Refresh SEMUA wallet — sequential dengan paralel chunk kecil (max 4)
 * supaya tidak kena rate-limit RPC publik.
 */
export async function refreshAll(wallets) {
  const prices = await getPrices();
  const results = [];
  const CHUNK = 4;
  for (let i = 0; i < wallets.length; i += CHUNK) {
    const chunk = wallets.slice(i, i + CHUNK);
    const part = await Promise.all(chunk.map((w) => refreshOne(w, prices)));
    results.push(...part);
    await new Promise((r) => setTimeout(r, 250));
  }
  return results;
}
