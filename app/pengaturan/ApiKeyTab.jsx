"use client";

import { useEffect, useState, useCallback } from "react";
import ExportSection from "./ExportSection";

/**
 * TAB API KEY — Manajemen API Key untuk Command Center
 * =====================================================================
 * Dibuat: 27 Jul 2026
 * 
 * Dipakai oleh:
 * - Boss sendiri: generate 1 key, pakai di semua 55 EA
 * - Aaron (white-label $599): generate key sendiri, pakai di EA-nya
 * 
 * Key hanya tampil SEKALI saat generate — setelah itu di-mask.
 * User WAJIB copy sebelum tutup modal.
 */

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button
      onClick={copy}
      className="px-3 py-1 text-xs font-mono rounded bg-sky-700/40 text-sky-300 hover:bg-sky-600/50 transition-colors border border-sky-700/40"
    >
      {copied ? "✓ Copied!" : "Copy"}
    </button>
  );
}

function NewKeyModal({ onClose, onCreated }) {
  const [name, setName]       = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult]   = useState(null);
  const [error, setError]     = useState("");

  const generate = async () => {
    if (!name.trim()) { setError("Key name is required."); return; }
    setLoading(true);
    setError("");
    try {
      const res  = await fetch("/api/settings/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to generate key."); return; }
      setResult(data.key);
      onCreated();
    } catch (e) {
      setError("Network error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
      <div className="bg-[#0A0F1A] border border-sky-900/40 rounded-xl p-6 max-w-lg w-full">
        <h3 className="text-sky-400 font-bold font-mono text-sm mb-4">
          🔑 Generate New API Key
        </h3>

        {!result ? (
          <>
            <p className="text-white/60 text-xs font-mono mb-4 leading-relaxed">
              API Key dipakai untuk autentikasi EA ke Command Center ini.
              Isi nama label yang mudah diingat (contoh: "Production Boss", "Aaron Server").
            </p>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">
              Nama Label
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && generate()}
              placeholder="contoh: Production Boss"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm mb-4 focus:outline-none focus:border-sky-600/50"
            />
            {error && <p className="text-red-400 text-xs font-mono mb-3">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={generate}
                disabled={loading}
                className="px-4 py-2 text-xs font-mono rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-50 transition-colors"
              >
                {loading ? "Generating..." : "Generate Key"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="bg-amber-900/20 border border-amber-700/40 rounded-lg p-4 mb-4">
              <p className="text-amber-300 text-xs font-mono font-bold mb-2">
                ⚠️ IMPORTANT — Copy your key now!
              </p>
              <p className="text-white/60 text-xs font-mono leading-relaxed">
                Key ini hanya ditampilkan SEKALI. Setelah modal ditutup,
                key cannot be viewed again. Store it in a safe place.
              </p>
            </div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">
              API Key Baru
            </label>
            <div className="flex items-center gap-2 mb-4">
              <code className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-green-400 font-mono text-xs break-all">
                {result.key}
              </code>
              <CopyButton text={result.key} />
            </div>
            <div className="bg-[#05080F] border border-[#1a2332] rounded p-3 mb-4 text-xs font-mono text-white/50 space-y-1">
              <div>Nama: <span className="text-white/80">{result.name}</span></div>
              <div>ID: <span className="text-white/80">{result.id}</span></div>
              <div>Dibuat: <span className="text-white/80">{new Date(result.createdAt).toLocaleString("id-ID")}</span></div>
            </div>
            <p className="text-white/50 text-xs font-mono mb-4">
              Isi di EA: <code className="text-sky-300">InpCmdCenterAPIKey = &quot;{result.key}&quot;</code>
            </p>
            <div className="flex justify-end">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-mono rounded bg-sky-600 text-white hover:bg-sky-500 transition-colors"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function ApiKeyTab({ onGoContact }) {
  const [keys, setKeys]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [showNew, setShowNew]   = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [error, setError]       = useState("");

  const fetchKeys = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch("/api/settings/api-keys");
      const data = await res.json();
      setKeys(data.keys || []);
    } catch (e) {
      setError("Failed to load API keys: " + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchKeys(); }, [fetchKeys]);

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete API key "${name}"? All EAs using this key will no longer be able to send data.`)) return;
    setDeleting(id);
    try {
      await fetch(`/api/settings/api-keys?id=${id}`, { method: "DELETE" });
      fetchKeys();
    } finally {
      setDeleting(null);
    }
  };

  const handleToggle = async (id, currentActive) => {
    await fetch(`/api/settings/api-keys?id=${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !currentActive }),
    });
    fetchKeys();
  };

  return (
    <div>
      {showNew && (
        <NewKeyModal
          onClose={() => { setShowNew(false); fetchKeys(); }}
          onCreated={fetchKeys}
        />
      )}

      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-white font-bold font-mono text-sm">API Key Management</h2>
          <p className="text-white/50 text-xs font-mono mt-1">
            Key untuk autentikasi EA → Command Center. Satu key bisa dipakai di banyak broker.
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="px-4 py-2 text-xs font-mono rounded bg-sky-600 text-white hover:bg-sky-500 transition-colors flex items-center gap-2"
        >
          + Generate New Key
        </button>
      </div>

      {/* Info box - diperjelas untuk user awam */}
      <div className="bg-[#05080F] border border-sky-900/30 rounded-lg p-4 mb-4 text-xs font-mono text-white/60 leading-relaxed">
        <p className="text-sky-400 font-bold mb-3 text-sm">📋 Cara Menghubungkan EA ke Dashboard Ini</p>
        
        <div className="space-y-3">
          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">1.</span>
            <div>
              <p className="text-white">Generate your API key here — only once.</p>
              <p className="text-white/50 text-[10px] mt-0.5">Click the &quot;+ Generate New Key&quot; button above, give it a name, click Generate.</p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">2.</span>
            <div>
              <p className="text-white">Copy the API key that appears. ⚠️ It is shown only ONCE!</p>
              <p className="text-white/50 text-[10px] mt-0.5">Save it in Notepad or a secure note on your PC. This key cannot be viewed again after you close it.</p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">3.</span>
            <div>
              <p className="text-white">Open MetaTrader 5 → right-click chart → EA Properties → Input tab</p>
              <p className="text-white/50 text-[10px] mt-0.5">Cari parameter bernama <code className="text-green-400">[COMMAND CENTER] API Key Command Center</code></p>
              <code className="block bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-green-400 text-[10px] mt-1">
                InpCmdCenterAPIKey = &quot;cc_live_xxx...&quot;  ← paste key di sini
              </code>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">4.</span>
            <div>
              <p className="text-white">Make sure data sending is enabled</p>
              <code className="block bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-green-400 text-[10px] mt-1">
                InpEnableCmdCenter = true  ← make sure this is true (checked)
              </code>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">5.</span>
            <div>
              <p className="text-white">Make sure the dashboard URL is correct</p>
              <code className="block bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-green-400 text-[10px] mt-1">
                InpCmdCenterURL = &quot;https://[domain-anda]/api/ingest&quot;
              </code>
              <p className="text-white/50 text-[10px] mt-1">Ganti [domain-anda] dengan alamat dashboard ini. Contoh: https://tantehedon.coblai.com/api/ingest</p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="text-amber-400 font-bold min-w-[20px]">6.</span>
            <div>
              <p className="text-white">Click OK in MT5 — done! Data will arrive within 60 seconds.</p>
              <p className="text-white/50 text-[10px] mt-0.5">Satu API Key bisa dipakai untuk SEMUA akun broker Anda. Tidak perlu generate key berbeda untuk setiap akun.</p>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#1a2332]">
          <p className="text-amber-400 font-bold mb-1">❓ Butuh bantuan?</p>
          {/* FIX (11 Agu 2026, permintaan Boss): JANGAN cantumkan email
              support langsung — arahkan user ke Contact Us yang sudah
              disediakan (tab di Settings). */}
          <p className="text-white/50 text-sm">
            Gunakan menu <button onClick={onGoContact} className="text-sky-400 hover:underline">📬 Contact Us</button> di tab Settings ini — pesan akan diteruskan ke tim kami.
          </p>
        </div>
      </div>

      {error && <p className="text-red-400 text-xs font-mono mb-3">{error}</p>}

      {loading ? (
        <p className="text-white/50 text-xs font-mono">Memuat...</p>
      ) : keys.length === 0 ? (
        <div className="text-center py-12 text-white/50 font-mono text-sm">
          No API keys yet. Generate your first key.
        </div>
      ) : (
        <div className="space-y-2">
          {keys.map((k) => (
            <div
              key={k.id}
              className={`bg-[#05080F] border rounded-lg p-4 flex items-center gap-4 ${
                k.isActive ? "border-[#1a2332]" : "border-red-900/30 opacity-60"
              }`}
            >
              {/* Status dot */}
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${k.isActive ? "bg-green-400" : "bg-red-500"}`} />

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-white font-mono text-sm font-bold">{k.name}</span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                    k.isActive ? "bg-green-900/40 text-green-400" : "bg-red-900/40 text-red-400"
                  }`}>
                    {k.isActive ? "AKTIF" : "NONAKTIF"}
                  </span>
                </div>
                <code className="text-white/50 text-xs font-mono">{k.keyPreview}</code>
                <div className="text-white/50 text-[11px] font-mono mt-1 space-x-4">
                  <span>Dibuat: {new Date(k.createdAt).toLocaleString("id-ID")}</span>
                  {k.lastUsedAt && (
                    <span>Last used: {new Date(k.lastUsedAt).toLocaleString("id-ID")}</span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={() => handleToggle(k.id, k.isActive)}
                  className={`px-3 py-1 text-xs font-mono rounded border transition-colors ${
                    k.isActive
                      ? "border-amber-700/40 text-amber-400 hover:bg-amber-900/20"
                      : "border-green-700/40 text-green-400 hover:bg-green-900/20"
                  }`}
                >
                  {k.isActive ? "Deactivate" : "Activate"}
                </button>
                <button
                  onClick={() => handleDelete(k.id, k.name)}
                  disabled={deleting === k.id}
                  className="px-3 py-1 text-xs font-mono rounded border border-red-900/40 text-red-400 hover:bg-red-900/20 transition-colors disabled:opacity-50"
                >
                  {deleting === k.id ? "..." : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ExportSection role={role} />
    </div>
  );
}
