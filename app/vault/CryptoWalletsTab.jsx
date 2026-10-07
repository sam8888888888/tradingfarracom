"use client";

import { useEffect, useState, useCallback } from "react";

// ── CRYPTO WALLET TRACKER (24 Agu 2026, permintaan Boss — pantau semua
//    wallet penarikan crypto dari Vault, tanpa buka blockchain tracker).
//    Deteksi chain otomatis dari format alamat; saldo on-chain via RPC
//    publik gratis; estimasi USD via CoinGecko.

const CARD = "bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4";

const CHAIN_COLORS = {
  eth: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  bsc: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  polygon: "bg-purple-500/15 text-purple-300 border-purple-500/40",
  arbitrum: "bg-blue-500/15 text-blue-300 border-blue-500/40",
  optimism: "bg-red-500/15 text-red-300 border-red-500/40",
  avax: "bg-rose-500/15 text-rose-300 border-rose-500/40",
  tron: "bg-red-500/15 text-red-300 border-red-500/40",
  btc: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  solana: "bg-teal-500/15 text-teal-300 border-teal-500/40",
};

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-amber-600/50";

function fmtUsd(v) {
  if (v === null || v === undefined) return "—";
  return `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}
function fmtCoin(v, d = 4) {
  if (v === null || v === undefined) return "—";
  return Number(v).toLocaleString("en-US", { maximumFractionDigits: d });
}
function shortAddr(a, n = 8) {
  if (!a) return "";
  return a.length > n + 4 ? `${a.slice(0, n)}…${a.slice(-4)}` : a;
}

export default function CryptoWalletsTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  // Form tambah
  const [form, setForm] = useState({ label: "", address: "", chain: "", note: "" });
  const [detected, setDetected] = useState(null);
  // Import CSV
  const [csvText, setCsvText] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editChain, setEditChain] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await fetch("/api/wallets").then((r) => r.json());
      if (d.ok) setData(d);
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Preview chain terdeteksi saat mengetik alamat
  useEffect(() => {
    const a = form.address.trim();
    if (!a) { setDetected(null); return; }
    const d = document.createElement("span");
    // Reuse logika sederhana: TRON T..., BTC bc1/1/3, EVM 0x, SOL base58 panjang
    if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) setDetected("tron");
    else if (/^(bc1[a-z0-9]{25,59}|1[1-9A-HJ-NP-Za-km-z]{25,34}|3[1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a)) setDetected("btc");
    else if (/^0x[a-fA-F0-9]{40}$/.test(a)) setDetected(form.chain || "eth");
    else if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) setDetected("solana");
    else setDetected(null);
  }, [form.address, form.chain]);

  async function api(body) {
    setMsg(null);
    try {
      const d = await fetch("/api/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => r.json());
      setMsg({ ok: d.ok, text: d.message });
      if (d.ok) { await load(); return d; }
      return d;
    } catch (e) {
      setMsg({ ok: false, text: "❌ Gagal koneksi" });
      return { ok: false };
    }
  }

  async function addWallet() {
    const r = await api({ action: "add", ...form });
    if (r.ok) { setForm({ label: "", address: "", chain: "", note: "" }); setDetected(null); }
  }

  async function refreshAll() {
    setRefreshing(true);
    setMsg({ ok: true, text: "⏳ Menyegarkan saldo…" });
    const d = await api({ action: "refresh" });
    if (d.ok && d.totals) setData(d);
    setRefreshing(false);
  }

  async function doImport() {
    const lines = csvText.split("\n").map((l) => l.trim()).filter(Boolean);
    const items = [];
    const errors = [];
    lines.forEach((line, i) => {
      if (i === 0 && line.toLowerCase().startsWith("label")) return; // header
      const parts = line.split(",").map((p) => p.trim());
      if (parts.length < 2) { errors.push(`baris ${i + 1}: minimal 2 kolom`); return; }
      items.push({ label: parts[0], address: parts[1], chain: parts[2] || "", note: parts[3] || "" });
    });
    if (!items.length) { setMsg({ ok: false, text: "Tidak ada data valid. Format: label,address,chain?,note?" }); return; }
    const r = await api({ action: "import", items });
    if (r.ok) { setCsvText(""); setShowImport(false); }
  }

  function copyAddr(a) {
    if (navigator.clipboard) navigator.clipboard.writeText(a).then(() => setMsg({ ok: true, text: "✅ Alamat disalin" }));
  }

  const wallets = (data?.wallets || []).filter((w) => filter === "all" || w.chain === filter);
  const chains = [...new Set((data?.wallets || []).map((w) => w.chain))];
  const t = data?.totals;

  return (
    <div>
      {/* ── Ringkasan ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className={CARD}>
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Total Portofolio</div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-0.5">{t ? fmtUsd(t.usdTotal) : "—"}</div>
          <div className="text-[10px] text-white/35 font-mono">native + USDT ≈ USD</div>
        </div>
        <div className={CARD}>
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Jumlah Wallet</div>
          <div className="text-xl font-bold font-mono text-white mt-0.5">{t?.count ?? 0}</div>
          <div className="text-[10px] text-white/35 font-mono">{t?.withBalance ?? 0} terisi saldo</div>
        </div>
        <div className={CARD}>
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">USDT Terpantau</div>
          <div className="text-xl font-bold font-mono text-white mt-0.5">{t ? fmtUsd(t.usdt) : "—"}</div>
          <div className="text-[10px] text-white/35 font-mono">semua chain</div>
        </div>
        <div className={CARD}>
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Refresh Terakhir</div>
          <div className="text-sm font-bold font-mono text-white mt-1.5">
            {data?.lastRefreshAt ? new Date(data.lastRefreshAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) : "belum pernah"}
          </div>
          {t?.errorCount > 0 && <div className="text-[10px] font-mono text-red-400">⚠ {t.errorCount} gagal fetch</div>}
        </div>
      </div>

      {/* ── Aksi + filter ── */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button onClick={refreshAll} disabled={refreshing}
          className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/20 disabled:opacity-50">
          {refreshing ? "⏳ Menyegarkan…" : "🔄 Refresh Semua Saldo"}
        </button>
        <button onClick={() => setShowImport((v) => !v)}
          className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-sky-500/60 text-sky-300 hover:bg-sky-600/20">
          📥 Import CSV
        </button>
        <div className="flex gap-1 flex-wrap ml-1">
          <button onClick={() => setFilter("all")}
            className={`px-2.5 py-1.5 rounded-md text-[10px] font-mono border ${filter === "all" ? "bg-white/15 border-white/30 font-bold" : "border-white/10 bg-white/5 text-white/60"}`}>
            Semua ({t?.count ?? 0})
          </button>
          {chains.map((c) => (
            <button key={c} onClick={() => setFilter(c)}
              className={`px-2.5 py-1.5 rounded-md text-[10px] font-mono border ${filter === c ? "bg-white/15 border-white/30 font-bold" : "border-white/10 bg-white/5 text-white/60"}`}>
              {c.toUpperCase()}
            </button>
          ))}
        </div>
        {msg && <span className={`text-[11px] font-mono ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</span>}
      </div>

      {/* ── Form tambah ── */}
      <div className={`${CARD} mb-4`}>
        <div className="text-[11px] font-bold tracking-widest font-mono text-amber-400 mb-3">➕ Tambah Wallet</div>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <div className="md:col-span-1">
            <label className="block text-[10px] text-white/50 font-mono mb-1">Label</label>
            <input className={inputCls} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="mis. WD Broker A" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] text-white/50 font-mono mb-1">Alamat Wallet *</label>
            <input className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="T… / 0x… / bc1… / base58" />
          </div>
          <div className="md:col-span-1">
            <label className="block text-[10px] text-white/50 font-mono mb-1">Chain {detected && <span className="text-emerald-400">(auto: {detected.toUpperCase()})</span>}</label>
            <select className={inputCls} value={form.chain} onChange={(e) => setForm({ ...form, chain: e.target.value })}>
              <option value="">Auto</option>
              <option value="eth">ETH</option><option value="bsc">BSC</option><option value="polygon">POLYGON</option>
              <option value="arbitrum">ARBITRUM</option><option value="optimism">OPTIMISM</option><option value="avax">AVAX</option>
              <option value="tron">TRON</option><option value="btc">BTC</option><option value="solana">SOLANA</option>
            </select>
          </div>
          <div className="md:col-span-1">
            <label className="block text-[10px] text-white/50 font-mono mb-1">Catatan</label>
            <input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="opsional" />
          </div>
          <div>
            <button onClick={addWallet} className="w-full px-4 py-2 rounded-md text-xs font-bold font-mono border border-amber-500/60 text-amber-300 hover:bg-amber-600/20">
              💾 Simpan
            </button>
          </div>
        </div>
        <p className="text-[10px] text-white/50 font-mono mt-2">
          Deteksi otomatis: T… → TRON · 0x… → EVM (pilih chain: ETH/BSC/Polygon/Arbitrum/OP/AVAX) · bc1/1/3 → BTC · base58 → SOLANA.
        </p>
      </div>

      {/* ── Import CSV ── */}
      {showImport && (
        <div className={`${CARD} mb-4 border-sky-500/30`}>
          <div className="text-[11px] font-bold tracking-widest font-mono text-sky-400 mb-2">📥 Import CSV — format: label,address,chain?,note?</div>
          <textarea rows={5} className={`${inputCls} mb-2 font-mono`} value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={"Wallet Broker A,TJbN...rK8Zq,tron\nWallet Broker B,0x1234...abcd,eth,profit share\nWallet BTC 1,bc1q...xyz,btc"} />
          <div className="flex items-center gap-2">
            <button onClick={doImport} className="px-4 py-2 rounded-md text-xs font-bold font-mono border border-sky-500/60 text-sky-300 hover:bg-sky-600/20">Import</button>
            <button onClick={() => setShowImport(false)} className="px-3 py-2 rounded-md text-xs font-mono text-white/50 hover:text-white">Batal</button>
            <span className="text-[10px] text-white/50 font-mono">Satu alamat per baris · chain opsional (auto-detect) · 58+ wallet bisa langsung di-paste</span>
          </div>
        </div>
      )}

      {/* ── Tabel wallet ── */}
      {loading ? (
        <p className="text-sm text-white/50 font-mono">Memuat…</p>
      ) : wallets.length === 0 ? (
        <div className={`${CARD} text-center py-8`}>
          <div className="text-white/50 text-xs font-mono">Belum ada wallet.{data?.wallets?.length ? ` Filter "${filter}" tidak cocok.` : " Tambahkan wallet pertama atau import CSV di atas."}</div>
        </div>
      ) : (
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-white/50 uppercase text-[10px] border-b border-[#1a2332]">
                  <th className="text-left px-3 py-2.5 font-medium">Wallet</th>
                  <th className="text-left px-2 py-2.5 font-medium">Chain</th>
                  <th className="text-left px-2 py-2.5 font-medium">Alamat</th>
                  <th className="text-right px-2 py-2.5 font-medium">Native</th>
                  <th className="text-right px-2 py-2.5 font-medium">USDT</th>
                  <th className="text-right px-2 py-2.5 font-medium">≈ USD</th>
                  <th className="text-right px-2 py-2.5 font-medium">Status</th>
                  <th className="text-center px-2 py-2.5 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w) => (
                  <tr key={w.id} className="border-b border-[#0d1420] last:border-0 hover:bg-white/[0.02]">
                    <td className="px-3 py-2">
                      {editId === w.id ? (
                        <input className={`${inputCls} w-40`} value={editLabel} onChange={(e) => setEditLabel(e.target.value)} autoFocus />
                      ) : (
                        <div>
                          <div className="text-white font-medium">{w.label}</div>
                          {w.note && <div className="text-white/35 text-[10px]">{w.note}</div>}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {editId === w.id ? (
                        <select className={`${inputCls} w-28`} value={editChain} onChange={(e) => setEditChain(e.target.value)}>
                          <option value="eth">ETH</option><option value="bsc">BSC</option><option value="polygon">POLYGON</option>
                          <option value="arbitrum">ARBITRUM</option><option value="optimism">OPTIMISM</option><option value="avax">AVAX</option>
                          <option value="tron">TRON</option><option value="btc">BTC</option><option value="solana">SOLANA</option>
                        </select>
                      ) : (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border ${CHAIN_COLORS[w.chain] || "bg-white/10 text-white/60 border-white/20"}`}>
                          {w.chain.toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <button onClick={() => copyAddr(w.address)} className="text-white/70 hover:text-white flex items-center gap-1" title="Klik untuk salin">
                        {shortAddr(w.address, 10)}
                        <span className="text-white/50 text-[10px]">⧉</span>
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right text-white/85">
                      {w.balNative != null ? `${fmtCoin(w.balNative)}` : "—"}
                    </td>
                    <td className="px-2 py-2 text-right text-emerald-400">
                      {w.balUsdt != null ? fmtUsd(w.balUsdt) : "—"}
                    </td>
                    <td className={`px-2 py-2 text-right font-semibold ${w.usdTotal != null ? "text-white" : "text-white/50"}`}>
                      {w.usdTotal != null ? fmtUsd(w.usdTotal) : "—"}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {w.error ? (
                        <span className="text-[10px] text-red-400" title={w.error}>⚠</span>
                      ) : w.usdTotal != null ? (
                        <span className="text-[10px] text-emerald-400" title={w.lastOkAt ? `Terakhir OK: ${new Date(w.lastOkAt).toLocaleString("id-ID")}` : ""}>●</span>
                      ) : (
                        <span className="text-[10px] text-white/50" title="Belum di-refresh">○</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-center">
                      {editId === w.id ? (
                        <span className="flex gap-1 justify-center">
                          <button onClick={async () => { await api({ action: "update", id: w.id, label: editLabel, note: editNote, chain: editChain }); setEditId(null); }} className="text-emerald-400 hover:text-emerald-300">✓</button>
                          <button onClick={() => setEditId(null)} className="text-white/50 hover:text-white">✕</button>
                        </span>
                      ) : (
                        <span className="flex gap-1 justify-center">
                          <button onClick={() => { setEditId(w.id); setEditLabel(w.label); setEditNote(w.note || ""); setEditChain(w.chain); }}
                            className="text-white/50 hover:text-white text-xs" title="Edit">✎</button>
                          <button onClick={async () => { if (window.confirm(`Hapus wallet "${w.label}"?`)) await api({ action: "remove", id: w.id }); }}
                            className="text-red-400 hover:text-red-300 text-xs" title="Hapus">🗑</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-3 py-2 border-t border-[#1a2332] text-[10px] text-white/50 font-mono flex flex-wrap justify-between gap-2">
            <span>Saldo native + USDT per wallet · harga ≈ USD dari CoinGecko (cache 5 menit)</span>
            <span>{wallets.length} wallet ditampilkan</span>
          </div>
        </div>
      )}
    </div>
  );
}
