"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";
// FIX (24 Agu 2026, permintaan Boss — Exposure digabung ke Risk):
// section Open Exposure (posisi terbuka per akun) dari data SSE.
import ExposureSection from "./ExposureSection";
// FIX (24 Agu 2026, optimasi menu — permintaan Boss): Stress Test,
// Broker Health & Slippage dari Analytics dipindah ke Risk Center.
import RiskAnalyticsSections from "./RiskAnalyticsSections";

// ============================================================
// RISK CENTER — FIX (3 Agu 2026, atas permintaan Boss)
// Pengamatan FOKUS RISIKO: 3 kelompok akun (STANDARD / PROPFIRM /
// CENT), urutan adaptif — kelompok "hidup" tampil di atas.
// Kriteria aktif (kesepakatan Boss, 3 Agu 2026 — opsi D):
//   online ATAU ada posisi ATAU P/L hari ini != 0.
// Tampilan: total exposure, margin terendah, DD terbesar,
// daily loss % vs limit (bila tersedia), HC count, status lock.
// ============================================================
function fmtUsd(v) {
  if (v === null || v === undefined) return "—";
  return `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function fmtPct(v) {
  if (v === null || v === undefined) return "-";
  return `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`;
}
// PRIORITAS 2 (4 Agu 2026): DD dari puncak (HWM) per akun.
// DD = (HWM - equity sekarang) / HWM * 100. Kalau HWM belum ada → null.
function ddPeakPct(a) {
  if (a.hwm == null || a.hwm <= 0) return null;
  const eq = (a.bal ?? 0) + (a.flt ?? 0);
  return ((a.hwm - eq) / a.hwm) * 100;
}
// Position Limit (4 Agu 2026): resolve max lot dari config.
function getAccountLimit(a, posLimits) {
  const accountId = String(a.accountId ?? a.acc ?? "");
  const slotKey = (a.accSlot ?? a.slot) != null ? `slot:${a.accSlot ?? a.slot}` : null;  // FIX: slot= sell lot
  const limits = posLimits?.limits || {};
  if (limits[accountId]?.maxLot != null) return { maxLot: limits[accountId].maxLot, source: "account" };
  if (slotKey && limits[slotKey]?.maxLot != null) return { maxLot: limits[slotKey].maxLot, source: "slot" };
  if (posLimits?.defaultMaxLot != null) return { maxLot: posLimits.defaultMaxLot, source: "default" };
  return { maxLot: null, source: null };
}

function groupOf(a) {
  if (a.isPropFirm === true) return "propfirm";
  if (a.isCent === true) return "cent";
  return "standard";
}
function isActive(a) {
  // Kriteria D: online ATAU ada posisi ATAU P/L hari ini != 0
  return a.netStatus === "online" || (a.tpl !== null && a.tpl !== undefined && a.tpl !== 0);
}
const GROUP_META = {
  standard: { label: "STANDARD", color: "text-emerald-400", badge: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" },
  propfirm: { label: "PROPFIRM", color: "text-purple-400", badge: "bg-purple-500/10 border-purple-500/30 text-purple-400" },
  cent:     { label: "CENT",     color: "text-amber-400", badge: "bg-amber-500/10 border-amber-500/30 text-amber-400" },
};
const GROUP_ORDER = ["standard", "propfirm", "cent"];

function GroupSection({ groupKey, accounts, posLimits }) {
  const meta = GROUP_META[groupKey];
  const totalBal = accounts.reduce((s, a) => s + (a.bal || 0), 0);
  const totalTodayPL = accounts.reduce((s, a) => s + (a.tpl || 0), 0);
  const minMargin = accounts.length ? Math.min(...accounts.map((a) => (a.mgn ?? 999999))) : null;
  const maxDD = accounts.length ? Math.max(...accounts.map((a) => a.dd ?? 0)) : 0;
  const frozen = accounts.filter((a) => a.state === "freeze").length;
  // FIX (4 Agu 2026, Fitur 4 — Exposure Matrix):
  // Agregat exposure per grup — blot (BUY), slot (SELL), net. Kalau net
  // condong jauh ke satu arah, grup over-exposed (risiko korelasi).
  const totalBlot = accounts.reduce((s, a) => s + (a.blot || 0), 0);
  const totalSlot = accounts.reduce((s, a) => s + (a.slot || 0), 0);
  const totalNet  = totalBlot - totalSlot;
  // Zombie EA: offline tapi masih ada posisi terbuka (ops > 0) — EA mati
  // tapi posisi masih floating tanpa kontrol.
  const zombies = accounts.filter((a) => a.netStatus === "offline" && (a.ops ?? 0) > 0);
  // Slippage terburuk di grup (slpm = max rolling 24 jam)
  const maxSlip = accounts.length ? Math.max(...accounts.map((a) => a.slpm ?? 0)) : 0;
  const threats = accounts
    .filter((a) => (a.mgn !== null && a.mgn < 200) || (a.dd ?? 0) > 10 || a.state === "freeze"
      || (a.netStatus === "offline" && (a.ops ?? 0) > 0)   // zombie
      || (a.slpm ?? 0) > 1.0                               // slippage parah > 1%
      || (() => {                                          // over position limit
          const lim = getAccountLimit(a, posLimits);
          return lim.maxLot != null && ((a.blot || 0) + (a.slot || 0)) > lim.maxLot;
        })())
    .sort((a, b) => (a.mgn ?? 9999) - (b.mgn ?? 9999));

  return (
    <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-y-2 px-5 py-3 border-b border-[#1a2332]">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold tracking-widest font-mono ${meta.color}`}>{meta.label}</span>
          <span className="text-[11px] text-white/50 font-mono">{accounts.length} account(s)</span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono">
          <span className="text-white/60">Balance <span className="text-white font-semibold">{fmtUsd(totalBal)}</span></span>
          <span className={totalTodayPL >= 0 ? "text-emerald-400" : "text-red-400"}>P/L Today {fmtUsd(totalTodayPL)}</span>
          <span className="text-white/60">Min Margin <span className="text-white font-semibold">{minMargin != null && minMargin < 999999 ? minMargin.toFixed(0) + "%" : "—"}</span></span>
          <span className={maxDD > 10 ? "text-red-400 font-semibold" : "text-white/60"}>Max DD {maxDD.toFixed(1)}%</span>
          {/* Fitur 4: Net Exposure agregat grup */}
          <span className="text-white/60">Net Exp <span className={`font-semibold ${Math.abs(totalNet) < 0.001 ? "text-white" : totalNet > 0 ? "text-emerald-400" : "text-red-400"}`}>
            {totalBlot > 0 || totalSlot > 0 ? `${totalNet > 0 ? "▲BUY" : totalNet < 0 ? "▼SELL" : "="} ${Math.abs(totalNet).toFixed(2)}` : "—"}
          </span></span>
          {zombies.length > 0 && <span className="text-red-400 font-semibold">🧟 {zombies.length} Zombie</span>}
          {maxSlip > 1.0 && <span className="text-yellow-400 font-semibold">⚠ Slip {maxSlip.toFixed(2)}%</span>}
          {frozen > 0 && <span className="text-red-400 font-semibold">🔒 {frozen} Locked</span>}
        </div>
      </div>

      {accounts.length === 0 ? (
        <div className="px-5 py-6 text-center text-white/50 text-sm font-mono">
          No {meta.label} accounts yet.
        </div>
      ) : (
        <div className="overflow-auto">
          <table className="w-full text-sm border-collapse font-mono">
            <thead className="bg-[#080C14]">
              <tr className="text-white/60 text-[11px] uppercase tracking-wider">
                <th className="text-left px-4 py-2.5 font-medium">Account</th>
                <th className="text-left px-2 py-2.5 font-medium">Server</th>
                <th className="text-left px-2 py-2.5 font-medium">Status</th>
                <th className="text-left px-2 py-2.5 font-medium">Mode</th>
                <th className="text-right px-2 py-2.5 font-medium">Balance</th>
                <th className="text-right px-2 py-2.5 font-medium">Floating</th>
                <th className="text-right px-2 py-2.5 font-medium">Today P/L</th>
                <th className="text-right px-2 py-2.5 font-medium">DD %</th>
                <th className="text-right px-2 py-2.5 font-medium">Margin %</th>
                <th className="text-right px-2 py-2.5 font-medium">Net Exp</th>
                <th className="text-right px-2 py-2.5 font-medium">Ops</th>
                <th className="text-right px-2 py-2.5 font-medium">Slip %</th>
                {/* FIX (4 Agu 2026): kolom ping — latency highlight */}
                <th className="text-right px-2 py-2.5 font-medium">Ping</th>
                {/* Position Limit (4 Agu 2026): batas lot per akun */}
                <th className="text-right px-2 py-2.5 font-medium">Max Lot</th>
                {/* PRIORITAS 2: HWM & DD dari puncak per akun */}
                <th className="text-right px-2 py-2.5 font-medium">HWM</th>
                <th className="text-right px-2 py-2.5 font-medium">DD Peak</th>
                <th className="text-right px-2 py-2.5 font-medium">Tier</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const isZombie = a.netStatus === "offline" && (a.ops ?? 0) > 0;
                const netExp = (a.blot || 0) - (a.slot || 0);
                const hasExp = (a.blot ?? null) !== null || (a.slot ?? null) !== null;
                return (
                <tr key={a.accSlot ?? a.slot} className={`border-b border-[#0d1420] hover:bg-white/[0.02] transition-colors ${isZombie ? "bg-red-500/[0.04]" : ""}`}>
                  <td className="px-4 py-2.5">
                    <div className="text-white font-medium">{a.label}</div>
                    <div className="text-white/50 text-[11px]">Slot #{a.slot}</div>
                  </td>
                  <td className="px-2 py-2.5 text-white/70">{a.serverLocation || "-"}</td>
                  <td className="px-2 py-2.5">
                    {isZombie ? (
                      <span className="text-red-400 font-semibold">🧟 Zombie</span>
                    ) : a.netStatus === "offline" ? (
                      <span className="text-slate-500">🔴 Offline</span>
                    ) : a.state === "freeze" ? (
                      <span className="text-red-400">🔒 Locked</span>
                    ) : (
                      <span className="text-emerald-400">🟢 Online</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-white/80">{(a.mode || "-").toUpperCase()}</td>
                  <td className="px-2 py-2.5 text-right text-white">{fmtUsd(a.bal)}</td>
                  <td className={`px-2 py-2.5 text-right ${(a.flt ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtUsd(a.flt)}</td>
                  <td className={`px-2 py-2.5 text-right ${(a.tpl ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtUsd(a.tpl)}</td>
                  <td className={`px-2 py-2.5 text-right ${(a.dd ?? 0) > 10 ? "text-red-400 font-semibold" : "text-white/80"}`}>{(a.dd ?? 0).toFixed(1)}%</td>
                  <td className={`px-2 py-2.5 text-right ${a.mgn == null ? "text-white/50" : a.mgn < 200 ? "text-red-400 font-semibold" : a.mgn < 500 ? "text-yellow-400" : "text-emerald-400"}`}>
                    {a.mgn != null ? a.mgn.toFixed(0) + "%" : "—"}
                  </td>
                  {/* Fitur 4: Net Exposure per akun */}
                  <td className={`px-2 py-2.5 text-right ${!hasExp ? "text-white/50" : netExp > 0.001 ? "text-emerald-400" : netExp < -0.001 ? "text-red-400" : "text-white/60"}`}>
                    {hasExp ? `${netExp > 0 ? "▲" : netExp < 0 ? "▼" : "="} ${Math.abs(netExp).toFixed(2)}` : "—"}
                  </td>
                  {/* Fitur 4: Open positions + zombie flag */}
                  <td className={`px-2 py-2.5 text-right ${(a.ops ?? 0) > 0 ? "text-white" : "text-white/50"}`}>
                    {a.ops != null ? a.ops : "—"}{isZombie ? " 🧟" : ""}
                  </td>
                  {/* Fitur 4: Slippage avg/max */}
                  <td className={`px-2 py-2.5 text-right ${(a.slpm ?? 0) > 1.0 ? "text-yellow-400 font-semibold" : "text-white/60"}`}>
                    {a.slpa != null ? `${a.slpa.toFixed(2)}${(a.slpm ?? 0) > 1.0 ? `/${a.slpm.toFixed(2)}` : ""}` : "—"}
                  </td>
                  {/* FIX (4 Agu 2026): Ping — latency highlight (merah >300ms, kuning >150ms) */}
                  <td className={`px-2 py-2.5 text-right ${(a.ping ?? 0) > 300 ? "text-red-400 font-semibold" : (a.ping ?? 0) > 150 ? "text-yellow-400" : "text-white/60"}`}>
                    {a.ping != null && a.ping >= 0 ? `${Math.round(a.ping)}ms` : "—"}
                  </td>
                  {/* Position Limit (4 Agu 2026): Max Lot + warning over-limit */}
                  {(() => {
                    const lim = getAccountLimit(a, posLimits);
                    const openLot = (a.blot || 0) + (a.slot || 0);
                    const over = lim.maxLot != null && openLot > lim.maxLot;
                    return (
                      <td className={`px-2 py-2.5 text-right ${lim.maxLot == null ? "text-white/50" : over ? "text-red-400 font-semibold" : "text-white/70"}`}>
                        {lim.maxLot != null ? `${lim.maxLot}${over ? ` 🚨(${openLot.toFixed(1)})` : ""}` : "—"}
                      </td>
                    );
                  })()}
                  {/* PRIORITAS 2: HWM & DD dari puncak per akun */}
                  <td className="px-2 py-2.5 text-right text-white/70">
                    {a.hwm != null ? fmtUsd(a.hwm) : "—"}
                  </td>
                  <td className={`px-2 py-2.5 text-right ${a.hwm == null ? "text-white/50" : ddPeakPct(a) > 10 ? "text-red-400 font-semibold" : ddPeakPct(a) > 5 ? "text-yellow-400" : "text-emerald-400"}`}>
                    {a.hwm != null ? ddPeakPct(a).toFixed(1) + "%" : "—"}
                  </td>
                  <td className="px-2 py-2.5 text-right text-white/80">{a.tier || "-"}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {threats.length > 0 && (
        <div className="px-5 py-3 bg-red-500/5 border-t border-red-900/30">
          <div className="text-[11px] text-red-400 uppercase tracking-wide font-semibold mb-2 font-mono">
            ⚠ Threats in {meta.label}
          </div>
          <div className="flex flex-wrap gap-2">
            {threats.map((a) => (
              <span key={a.accSlot ?? a.slot} className="bg-red-500/10 border border-red-500/20 rounded px-2 py-1 text-[11px] font-mono text-white">
                {a.label} — {a.mgn != null ? `Margin ${a.mgn.toFixed(0)}%` : "—"}
                {(a.dd ?? 0) > 10 ? ` · DD ${a.dd.toFixed(1)}%` : ""}
                {a.netStatus === "offline" && (a.ops ?? 0) > 0 ? " · 🧟 ZOMBIE" : ""}
                {(a.slpm ?? 0) > 1.0 ? ` · Slip ${a.slpm.toFixed(2)}%` : ""}
                {(() => { const lim = getAccountLimit(a, posLimits); const ol = (a.blot || 0) + (a.slot || 0); return lim.maxLot != null && ol > lim.maxLot ? ` · ⛔ OVER LIMIT (${ol.toFixed(1)}/${lim.maxLot})` : ""; })()}
                {a.state === "freeze" ? " · LOCKED" : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RiskClient({ role }) {
  // FIX (5 Agu 2026, RBAC): non-admin = read-only — panel eksekusi
  // (Auto De-risking, Position Limit, Post-Mortem) disembunyikan.
  const isAdmin = role === "admin";
  const [accounts, setAccounts] = useState([]);
  const [connState, setConnState] = useState("connecting");
  const reconnectAttempt = useRef(0);
  // Fitur 5a lanjutan: konfigurasi Auto De-risking (bisa di-set sendiri)
  const [deRiskCfg, setDeRiskCfg] = useState(null);
  const [deRiskThreshold, setDeRiskThreshold] = useState("20000");
  const [deRiskEnabled, setDeRiskEnabled] = useState(true);
  const [deRiskSaving, setDeRiskSaving] = useState(false);
  const [deRiskMsg, setDeRiskMsg] = useState(null);
  // Prioritas 4: Correlation Matrix antar akun/broker
  const [corrData, setCorrData] = useState(null);
  const [corrLoading, setCorrLoading] = useState(true);
  // Audit Trail (4 Agu 2026): log immutable aksi command
  const [auditEntries, setAuditEntries] = useState([]);
  const [auditLoading, setAuditLoading] = useState(true);
  // Position Limit (4 Agu 2026): batas lot per akun
  const [posLimits, setPosLimits] = useState({ limits: {}, defaultMaxLot: null });
  const [posLimitKey, setPosLimitKey] = useState("");
  const [posLimitVal, setPosLimitVal] = useState("");
  const [posLimitMsg, setPosLimitMsg] = useState(null);
  // FIX (24 Agu 2026, Arm Risk Engine — permintaan Boss): Default Max Lot
  // untuk SEMUA akun (tanpa perlu set satu-satu), diisi di panel yang sama.
  const [defaultMaxLot, setDefaultMaxLot] = useState("");
  const [defaultMaxLotMsg, setDefaultMaxLotMsg] = useState(null);
  // Daily Loss Limit (24 Agu 2026, Arm Risk Engine — permintaan Boss):
  // batas rugi harian per akun — set dari UI tanpa restart.
  const [dlCfg, setDlCfg] = useState(null);
  const [dlEnabled, setDlEnabled] = useState(true);
  const [dlUsd, setDlUsd] = useState("5000");
  const [dlSaving, setDlSaving] = useState(false);
  const [dlMsg, setDlMsg] = useState(null);
  // Manual Post-Mortem (5 Agu 2026)
  const [pmSending, setPmSending] = useState(false);
  const [pmMsg, setPmMsg] = useState(null);
  // Point 1 (5 Agu 2026): News Countdown — news high-impact terdekat
  const [newsData, setNewsData] = useState({ next: null, upcoming: [], passed24h: [], totalEvents: 0 });

  // Fetch news countdown (refresh tiap 60 detik biar countdown update)
  useEffect(() => {
    let alive = true;
    const loadNews = async () => {
      try {
        const res = await fetch("/api/news-countdown?impact=HIGH");
        const data = await res.json();
        if (data.ok && alive) setNewsData(data.news);
      } catch (e) { /* diam */ }
    };
    loadNews();
    const iv = setInterval(loadNews, 60000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  // Ambil position limits
  const fetchPosLimits = useCallback(async () => {
    try {
      const res = await fetch("/api/risk/position-limits");
      const data = await res.json();
      if (data.ok) {
        setPosLimits(data.config);
        setDefaultMaxLot(data.config.defaultMaxLot != null ? String(data.config.defaultMaxLot) : "");
      }
    } catch (e) {
      console.error("Fetch position limits error:", e);
    }
  }, []);

  useEffect(() => { fetchPosLimits(); }, [fetchPosLimits]);

  // Ambil daily loss limit config (24 Agu 2026)
  useEffect(() => {
    fetch("/api/risk/daily-limit")
      .then((res) => res.json())
      .then((d) => {
        if (d.ok) {
          setDlCfg(d.config);
          setDlEnabled(d.config.enabled !== false);
          setDlUsd(String(d.config.usdLimit || 5000));
        }
      })
      .catch(() => {});
  }, []);

  // Kirim Post-Mortem manual (5 Agu 2026)
  const sendPostMortemNow = async () => {
    setPmSending(true);
    setPmMsg(null);
    try {
      const res = await fetch("/api/risk/post-mortem", { method: "POST" });
      const data = await res.json();
      setPmMsg(data.ok ? `📊 Post-Mortem terkirim (${data.online}/${data.total} akun, P/L ${fmtUsd(data.pnl)})` : `❌ ${data.message}`);
    } catch {
      setPmMsg("❌ Server connection failed");
    } finally {
      setPmSending(false);
      setTimeout(() => setPmMsg(null), 5000);
    }
  };

  // Simpan position limit (key = accountId atau slot:N)
  const savePosLimit = async (key, maxLot) => {
    try {
      const res = await fetch("/api/risk/position-limits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, maxLot }),
      });
      const data = await res.json();
      setPosLimitMsg(data.ok ? `✅ Limit ${key} = ${maxLot} tersimpan` : `❌ ${data.message}`);
      if (data.ok) fetchPosLimits();
      setTimeout(() => setPosLimitMsg(null), 3500);
    } catch {
      setPosLimitMsg("❌ Server connection failed");
    }
  };

  // Simpan Default Max Lot (semua akun) — 24 Agu 2026
  const saveDefaultMaxLot = async () => {
    try {
      const res = await fetch("/api/risk/position-limits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultMaxLot: defaultMaxLot === "" ? null : Number(defaultMaxLot) }),
      });
      const data = await res.json();
      setDefaultMaxLotMsg(data.ok ? `✅ Default max lot ${defaultMaxLot === "" ? "dihapus (tanpa batas)" : `= ${defaultMaxLot} lot`}` : `❌ ${data.message}`);
      if (data.ok) fetchPosLimits();
      setTimeout(() => setDefaultMaxLotMsg(null), 3500);
    } catch {
      setDefaultMaxLotMsg("❌ Server connection failed");
    }
  };

  // Simpan Daily Loss Limit — 24 Agu 2026
  const saveDailyLimit = async () => {
    setDlSaving(true);
    setDlMsg(null);
    try {
      const res = await fetch("/api/risk/daily-limit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: dlEnabled, usdLimit: Number(dlUsd) }),
      });
      const data = await res.json();
      setDlMsg(data.ok ? `✅ ${data.message} — $${dlUsd}` : `❌ ${data.message}`);
      if (data.ok) setDlCfg(data.config);
      setTimeout(() => setDlMsg(null), 3500);
    } catch {
      setDlMsg("❌ Server connection failed");
    } finally {
      setDlSaving(false);
    }
  };

  // Ambil audit log
  const fetchAudit = useCallback(async () => {
    try {
      const res = await fetch("/api/audit?limit=30");
      const data = await res.json();
      if (data.ok) setAuditEntries(data.entries);
    } catch (e) {
      console.error("Fetch audit error:", e);
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => { fetchAudit(); }, [fetchAudit]);

  // Ambil correlation matrix dari snapshot harian
  const fetchCorr = useCallback(async () => {
    try {
      const res = await fetch("/api/risk/correlation?minDays=5");
      const data = await res.json();
      if (data.ok) setCorrData(data);
    } catch (e) {
      console.error("Fetch correlation error:", e);
    } finally {
      setCorrLoading(false);
    }
  }, []);

  useEffect(() => { fetchCorr(); }, [fetchCorr]);

  // Ambil config auto de-risk dari server
  const fetchDeRisk = useCallback(async () => {
    try {
      const res = await fetch("/api/risk/derisk");
      const data = await res.json();
      if (data.ok && data.config) {
        setDeRiskCfg(data.config);
        setDeRiskThreshold(String(data.config.usdThreshold));
        setDeRiskEnabled(data.config.enabled);
      }
    } catch (e) {
      console.error("Fetch de-risk config error:", e);
    }
  }, []);

  useEffect(() => { fetchDeRisk(); }, [fetchDeRisk]);

  const saveDeRisk = async () => {
    setDeRiskSaving(true);
    setDeRiskMsg(null);
    try {
      const res = await fetch("/api/risk/derisk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: deRiskEnabled,
          usdThreshold: Number(deRiskThreshold),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setDeRiskCfg(data.config);
        setDeRiskMsg({ ok: true, text: "✅ Auto De-risking tersimpan — berlaku langsung" });
      } else {
        setDeRiskMsg({ ok: false, text: `❌ ${data.message}` });
      }
    } catch {
      setDeRiskMsg({ ok: false, text: "❌ Server connection failed" });
    } finally {
      setDeRiskSaving(false);
      setTimeout(() => setDeRiskMsg(null), 4000);
    }
  };

  const handleMessage = useCallback((event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === "full_refresh") {
      setAccounts(payload.accounts);
    } else if (payload.type === "update") {
      setAccounts((prev) => {
        const idx = prev.findIndex((a) => a.slot === payload.account.slot);
        if (idx === -1) return [...prev, payload.account].sort((a, b) => a.slot - b.slot);
        const next = [...prev];
        next[idx] = payload.account;
        return next;
      });
    } else if (payload.type === "remove") {
      setAccounts((prev) => prev.filter((a) => (a.accSlot ?? a.slot) !== payload.slot));
    }
  }, []);

  useEffect(() => {
    let es;
    let reconnectTimer;
    function connect() {
      es = new EventSource("/api/stream");
      es.onopen = () => { setConnState("connected"); reconnectAttempt.current = 0; };
      es.onmessage = handleMessage;
      es.onerror = () => {
        setConnState("disconnected");
        es.close();
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempt.current);
        reconnectAttempt.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    }
    connect();
    return () => { es?.close(); clearTimeout(reconnectTimer); };
  }, [handleMessage]);

  // Kelompokkan + urut adaptif: yang punya akun aktif tampil di atas.
  const groups = useMemo(() => {
    const byGroup = { standard: [], propfirm: [], cent: [] };
    for (const a of accounts) byGroup[groupOf(a)].push(a);
    for (const k of Object.keys(byGroup)) byGroup[k].sort((a, b) => a.slot - b.slot);
    const order = [...GROUP_ORDER].sort((a, b) => {
      const aActive = byGroup[a].some(isActive);
      const bActive = byGroup[b].some(isActive);
      if (aActive !== bActive) return aActive ? -1 : 1;
      return 0;
    });
    return order.map((k) => ({ key: k, accounts: byGroup[k] }));
  }, [accounts]);

  const totalBal = accounts.reduce((s, a) => s + (a.bal || 0), 0);
  const totalTodayPL = accounts.reduce((s, a) => s + (a.tpl || 0), 0);
  const activeCount = accounts.filter(isActive).length;
  const offlineCount = accounts.filter((a) => a.netStatus === "offline").length;
  const frozenCount = accounts.filter((a) => a.state === "freeze").length;
  // Fitur 4: agregat exposure & zombie SEMUA akun
  const totalBlotAll = accounts.reduce((s, a) => s + (a.blot || 0), 0);
  const totalSlotAll = accounts.reduce((s, a) => s + (a.slot || 0), 0);
  const totalNetAll  = totalBlotAll - totalSlotAll;
  const zombieCount  = accounts.filter((a) => a.netStatus === "offline" && (a.ops ?? 0) > 0).length;
  // PRIORITAS 2 (4 Agu 2026): MARGIN UTILIZATION AGREGAT.
  // margin terpakai per akun ≈ equity / (mgn% / 100). Total dipakai vs total equity.
  const marginUsedTotal = accounts.reduce((s, a) => {
    const eq = (a.bal ?? 0) + (a.flt ?? 0);
    const mgnPct = a.mgn;
    if (mgnPct != null && mgnPct > 0 && eq > 0) {
      // margin level = equity / margin * 100 → margin = equity * 100 / mgnPct
      return s + (eq * 100) / mgnPct;
    }
    return s;
  }, 0);
  const totalEquityAll = accounts.reduce((s, a) => s + (a.bal ?? 0) + (a.flt ?? 0), 0);
  const marginUtilPct = totalEquityAll > 0 ? (marginUsedTotal / totalEquityAll) * 100 : null;
  // HWM agregat: hanya akun yang SUDAH punya HWM (jangan campur akun baru
  // yang hwm=null — itu bikin DD agregat negatif palsu). DD dari puncak
  // agregat = (sum HWM - sum equity akun ber-HWM) / sum HWM * 100.
  const hwmAccounts = accounts.filter(a => a.hwm != null && a.hwm > 0);
  const totalHwmAll = hwmAccounts.reduce((s, a) => s + a.hwm, 0);
  const totalEquityHwm = hwmAccounts.reduce((s, a) => s + (a.bal ?? 0) + (a.flt ?? 0), 0);
  const ddFromPeakAll = totalHwmAll > 0 ? ((totalHwmAll - totalEquityHwm) / totalHwmAll) * 100 : null;
  // Fitur 5b: Broker Exposure Split — agregasi balance per broker/VPS/region
  // untuk melihat konsentrasi dana (kalau broker X bangkrut, berapa exposure).
  const brokerExposure = Object.values(
    accounts.reduce((m, a) => {
      const key = a.broker || "Unknown";
      if (!m[key]) m[key] = { broker: key, accounts: 0, balance: 0, floating: 0, regions: new Set(), vps: new Set() };
      m[key].accounts++;
      m[key].balance += a.bal || 0;
      m[key].floating += a.flt || 0;
      if (a.region) m[key].regions.add(a.region);
      if (a.vps) m[key].vps.add(a.vps);
      return m;
    }, {})
  ).map(e => ({ ...e, regions: [...e.regions].join(","), vps: [...e.vps].join(",") }))
   .sort((a, b) => b.balance - a.balance);
  const maxBrokerBal = Math.max(...brokerExposure.map(b => b.balance), 1);
  // Fitur 6 (4 Agu 2026): FACTOR EXPOSURE PER ASET — bukan cuma XAUUSD.
  // User/white-label bisa trading XAGUSD, USDJPY, dll. Agregasi exposure
  // per symbol: net lot (blot-slot), balance, floating, konsentrasi.
  const assetExposure = Object.values(
    accounts.reduce((m, a) => {
      const key = a.symbol || "Unknown";
      if (!m[key]) m[key] = { symbol: key, accounts: 0, balance: 0, floating: 0, blot: 0, slot: 0, net: 0 };
      m[key].accounts++;
      m[key].balance += a.bal || 0;
      m[key].floating += a.flt || 0;
      m[key].blot += a.blot || 0;
      m[key].slot += a.slot || 0;
      m[key].net += (a.blot || 0) - (a.slot || 0);
      return m;
    }, {})
  ).sort((a, b) => b.balance - a.balance);
  const maxAssetBal = Math.max(...assetExposure.map(x => x.balance), 1);
  const totalAllBalance = assetExposure.reduce((s, x) => s + x.balance, 0);
  // PRIORITAS 1 (4 Agu 2026): LP TOXICITY SCORE / RANKING KUALITAS BROKER.
  // Gabung slippage (avg+max) + latency (ping) → score 0-100 per broker.
  // FIX (4 Agu 2026): tambah reject rate (rejr) sebagai kolom — 3 dimensi
  // kualitas eksekusi: slippage, latency, fill rate.
  // Formula (rule-based, transparan) — KALIBRASI 4 Agu 2026 (revisi):
  //   slipScore  = 100 - slpa*100    (avg slippage % → skor; 0.01%=99, 0.15%=85, 0.8%=20)
  //   maxSlipPnl = 100 - slpm*50     (penalti max slippage; 0.03%=98, 0.4%=80, 2.5%=0)
  //   pingScore  = 100 - ping/5      (latency ms → skor; 25ms=95, 120ms=76, 400ms=20)
  //   final = 0.7*(0.7*slipScore+0.3*maxSlipPnl) + 0.3*pingScore
  // Grade: A≥85, B≥70, C≥50, D<50.
  // Acuan: slippage <0.1% wajar (B+), 0.1-0.5% sedang (C/B), >0.5% nakal (D).
  const brokerQuality = Object.values(
    accounts.reduce((m, a) => {
      const key = a.broker || "Unknown";
      if (!m[key]) m[key] = { broker: key, accounts: 0, slpaSum: 0, slpmMax: 0, pingSum: 0, rejrMax: 0, hasSlip: false };
      m[key].accounts++;
      if (a.slpa != null) { m[key].slpaSum += a.slpa; m[key].hasSlip = true; }
      if (a.slpm != null) m[key].slpmMax = Math.max(m[key].slpmMax, a.slpm);
      if (a.ping != null) m[key].pingSum += a.ping;
      if (a.rejr != null) m[key].rejrMax = Math.max(m[key].rejrMax, a.rejr);
      return m;
    }, {})
  ).map(e => {
    const avgSlip = e.hasSlip ? e.slpaSum / e.accounts : null;
    const avgPing = e.pingSum / e.accounts;
    let score = null;
    if (e.hasSlip) {
      const slipScore  = Math.max(0, Math.min(100, 100 - avgSlip * 100));
      const maxSlipPnl = Math.max(0, Math.min(100, 100 - e.slpmMax * 50));
      const pingScore  = Math.max(0, Math.min(100, 100 - avgPing / 5));
      score = Math.round(0.7 * (0.7 * slipScore + 0.3 * maxSlipPnl) + 0.3 * pingScore);
    }
    const grade = score == null ? null : score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
    return { broker: e.broker, accounts: e.accounts, avgSlip, slpmMax: e.slpmMax, avgPing, rejrMax: e.rejrMax, score, grade };
  })
  .filter(e => e.score != null)
  .sort((a, b) => b.score - a.score);

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F]">
      <Sidebar role={role} />
      <div className="px-6 py-3 flex items-center justify-between">
        <h2 className="text-white font-semibold text-sm uppercase tracking-wide font-mono">🛡 Risk Center</h2>
        <div className="flex items-center gap-2">
          {/* Manual Post-Mortem (5 Agu 2026) — admin only */}
          {isAdmin && (
          <button
            onClick={sendPostMortemNow}
            disabled={pmSending}
            className="border border-purple-500/60 text-purple-300 hover:bg-purple-600/20 px-2.5 py-1 rounded text-[11px] font-mono transition disabled:opacity-50"
            title="Kirim AI Daily Post-Mortem ke Telegram sekarang"
          >
            {pmSending ? "Mengirim..." : "📊 Post-Mortem"}
          </button>
          )}
          {pmMsg && <span className={`text-[11px] font-mono ${pmMsg.startsWith("📊") ? "text-emerald-400" : "text-red-400"}`}>{pmMsg}</span>}
          <div className={`flex items-center gap-1.5 text-xs font-mono ${connState === "connected" ? "text-emerald-400" : "text-amber-500"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${connState === "connected" ? "bg-emerald-400" : "bg-amber-500 animate-pulse"}`} />
            {connState === "connected" ? "LIVE" : "CONNECTING..."}
          </div>
        </div>
      </div>

      {/* Point 1 (5 Agu 2026): NEWS COUNTDOWN — news high-impact terdekat */}
      {newsData.next && (
        <div className="px-6 pb-3">
          <div className="bg-[#0A0F1A] border border-amber-500/30 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#1a2332] flex items-center justify-between">
              <div className="text-[11px] font-bold tracking-widest font-mono text-amber-400">📰 NEWS COUNTDOWN — NEXT HIGH IMPACT</div>
              <div className="text-[10px] font-mono text-white/50">{newsData.totalEvents} events recorded · refreshes every 60 seconds</div>
            </div>
            <div className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-2xl font-mono font-bold text-amber-300">{newsData.next.countdownLabel}</div>
                <div className="flex-1 min-w-[200px]">
                  <div className="text-xs font-mono text-white/85 font-bold">{newsData.next.name}</div>
                  <div className="text-[11px] font-mono text-white/50 mt-0.5">
                    {newsData.next.currency} · {newsData.next.country || ""} · {new Date(newsData.next.timeMs).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" })} WIB
                    {newsData.next.forecast != null ? ` · Forecast: ${newsData.next.forecast}` : ""}
                  </div>
                </div>
                <div className="text-[10px] font-mono text-white/50">⚠️ Spread melebar & slippage tinggi ±1-2 jam sebelum news — pertimbangkan tutup/hedge posisi</div>
              </div>
              {newsData.upcoming.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {newsData.upcoming.slice(1, 6).map((n, i) => (
                    <div key={i} className="bg-[#080E1C] border border-[#1a2332] rounded px-2.5 py-1.5 text-[10px] font-mono">
                      <span className="text-amber-300 font-bold">{n.countdownLabel}</span>
                      <span className="text-white/60 ml-1.5">{n.currency}</span>
                      <span className="text-white/50 ml-1">{n.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="px-6 pb-2">
        <div className="flex gap-3 mb-6 flex-wrap">
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
            Total Balance: <span className="font-bold">{fmtUsd(totalBal)}</span>
          </div>
          <div className={`bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono ${totalTodayPL >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            P/L Today: {fmtUsd(totalTodayPL)}
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-emerald-400">
            🟢 Active: {activeCount}
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-red-400">
            🔒 Locked: {frozenCount}
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-slate-500">
            ⚫ Offline: {offlineCount}
          </div>
          {/* Fitur 4: Net Exposure agregat semua akun */}
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
            🌐 Net Exp: <span className={`font-bold ${Math.abs(totalNetAll) < 0.001 ? "text-white" : totalNetAll > 0 ? "text-emerald-400" : "text-red-400"}`}>
              {totalBlotAll > 0 || totalSlotAll > 0 ? `${totalNetAll > 0 ? "▲BUY" : totalNetAll < 0 ? "▼SELL" : "="} ${Math.abs(totalNetAll).toFixed(2)}` : "—"}
            </span>
            <span className="text-white/50 text-[10px] ml-1">(B {totalBlotAll.toFixed(1)} / S {totalSlotAll.toFixed(1)})</span>
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-red-400">
            🧟 Zombie: {zombieCount}
          </div>
          {/* PRIORITAS 2: Margin Utilization + DD dari puncak (HWM) */}
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
            📊 Margin Used: <span className={`font-bold ${marginUtilPct == null ? "text-white/50" : marginUtilPct > 50 ? "text-red-400" : marginUtilPct > 25 ? "text-yellow-400" : "text-emerald-400"}`}>
              {marginUtilPct != null ? marginUtilPct.toFixed(1) + "%" : "—"}
            </span>
            <span className="text-white/50 text-[10px] ml-1">of equity</span>
          </div>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
            📉 DD from Peak: <span className={`font-bold ${ddFromPeakAll == null ? "text-white/50" : ddFromPeakAll > 10 ? "text-red-400" : ddFromPeakAll > 5 ? "text-yellow-400" : "text-emerald-400"}`}>
              {ddFromPeakAll != null ? ddFromPeakAll.toFixed(1) + "%" : "—"}
            </span>
          </div>
        </div>

        {/* ── OPEN EXPOSURE (24 Agu 2026, permintaan Boss — Exposure
            digabung ke Risk): kondisi posisi terbuka per akun — langsung
            terbaca kondisi EA dalam hitungan detik. ── */}
        <ExposureSection accounts={accounts} />

        {/* ── LEADERBOARD AKUN (5 Agu 2026): top/bottom performa hari ini ── */}
        {(() => {
          const withTpl = accounts.filter(a => a.tpl != null);
          if (withTpl.length === 0) return null;
          const top = [...withTpl].sort((a, b) => (b.tpl || 0) - (a.tpl || 0)).slice(0, 5);
          const bottom = [...withTpl].sort((a, b) => (a.tpl || 0) - (b.tpl || 0)).slice(0, 5);
          const row = (a, i, isTop) => (
            <div key={a.accountId ?? i} className="flex items-center justify-between px-3 py-1.5 border-b border-[#0d1420] last:border-0">
              <span className="flex items-center gap-2 text-[11px] font-mono text-white/70 truncate">
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${isTop ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}`}>
                  {isTop ? "▲" : "▼"}
                </span>
                {a.label || `Account ${a.accountId || a.slot || "?"}`}
                <span className="text-white/50">({a.mode || "?"})</span>
              </span>
              <span className={`text-[11px] font-mono font-bold ${(a.tpl || 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {(a.tpl || 0) >= 0 ? "+" : ""}{fmtUsd(a.tpl || 0)}
              </span>
            </div>
          );
          return (
            <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-emerald-400">
                  🏆 TOP PROFIT TODAY
                </div>
                {top.map((a, i) => row(a, i, true))}
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-red-400">
                  📉 TOP LOSS TODAY
                </div>
                {bottom.map((a, i) => row(a, i, false))}
              </div>
            </div>
          );
        })()}

        {/* ── FITUR 5a: AUTO DE-RISKING SETTINGS (set sendiri via UI) — admin only (RBAC 5 Agu 2026) */}
        {isAdmin && (
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332]">
            <div className="text-xs font-bold tracking-widest font-mono text-red-400">🚨 Auto De-risking Circuit Breaker</div>
            <div className="text-[11px] text-white/50 font-mono mt-1">
              Total floating loss seluruh akun menembus ambang → otomatis pause + close semua broker + notifikasi Telegram. Set sendiri sesuai kondisi.
            </div>
          </div>
          <div className="px-5 py-4 flex flex-wrap items-end gap-4 font-mono">
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Status</label>
              <button
                onClick={() => setDeRiskEnabled(!deRiskEnabled)}
                className={`px-4 py-2 rounded-md text-xs font-bold transition border ${
                  deRiskEnabled
                    ? "bg-red-600/20 border-red-500/60 text-red-300 hover:bg-red-600/30"
                    : "bg-slate-700/20 border-slate-600 text-slate-400 hover:bg-slate-700/30"
                }`}
              >
                {deRiskEnabled ? "🟢 AKTIF" : "⚪ NONAKTIF"}
              </button>
            </div>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Ambang Floating Loss ($)</label>
              <input
                type="number"
                min="100"
                step="500"
                value={deRiskThreshold}
                onChange={(e) => setDeRiskThreshold(e.target.value)}
                className="bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-red-400/40 w-40"
              />
            </div>
            <div className="text-[11px] text-white/50 pb-2">
              {deRiskCfg && (
                <div>
                  <div>Reset when recovered above <span className="text-white/70">{Math.round((deRiskCfg.resetPct || 0.6) * 100)}%</span> ambang</div>
                  <div className="mt-1">Last changed: {deRiskCfg.updatedBy || "—"} {deRiskCfg.updatedAt ? `· ${new Date(deRiskCfg.updatedAt).toLocaleString("id-ID")}` : ""}</div>
                </div>
              )}
            </div>
            <button
              onClick={saveDeRisk}
              disabled={deRiskSaving}
              className="px-4 py-2 rounded-md text-xs font-bold transition border border-red-500 bg-red-600/20 text-red-300 hover:bg-red-600/40 disabled:opacity-50"
            >
              {deRiskSaving ? "Menyimpan..." : "💾 Simpan"}
            </button>
            {deRiskMsg && (
              <span className={`text-[11px] font-mono ${deRiskMsg.ok ? "text-emerald-400" : "text-red-400"}`}>
                {deRiskMsg.text}
              </span>
            )}
          </div>
        </div>
        )}

        {/* ── DAILY LOSS LIMIT (24 Agu 2026, Arm Risk Engine — permintaan Boss) */}
        {isAdmin && (
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332]">
            <div className="text-xs font-bold tracking-widest font-mono text-orange-400">📉 Daily Loss Limit per Account</div>
            <div className="text-[11px] text-white/50 font-mono mt-1">
              Batas rugi harian per akun — alert otomatis ke Telegram saat dcl (daily cut loss dari EA) menembus ambang. Bisa diset sendiri, tanpa restart.
            </div>
          </div>
          <div className="px-5 py-4 flex flex-wrap items-end gap-4 font-mono">
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Status</label>
              <button
                onClick={() => setDlEnabled(!dlEnabled)}
                className={`px-4 py-2 rounded-md text-xs font-bold transition border ${
                  dlEnabled
                    ? "bg-orange-600/20 border-orange-500/60 text-orange-300 hover:bg-orange-600/30"
                    : "bg-slate-700/20 border-slate-600 text-slate-400 hover:bg-slate-700/30"
                }`}
              >
                {dlEnabled ? "🟢 AKTIF" : "⚪ NONAKTIF"}
              </button>
            </div>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Batas Rugi Harian ($)</label>
              <input
                type="number"
                min="50"
                step="100"
                value={dlUsd}
                onChange={(e) => setDlUsd(e.target.value)}
                className="bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-orange-400/40 w-40"
              />
            </div>
            <button
              onClick={saveDailyLimit}
              disabled={dlSaving}
              className="px-4 py-2 rounded-md text-xs font-bold transition border border-orange-500 bg-orange-600/20 text-orange-300 hover:bg-orange-600/40 disabled:opacity-50"
            >
              {dlSaving ? "Menyimpan..." : "💾 Simpan"}
            </button>
            {dlMsg && (
              <span className={`text-[11px] font-mono ${dlMsg.startsWith("✅") ? "text-emerald-400" : "text-red-400"}`}>
                {dlMsg}
              </span>
            )}
            {dlCfg && (
              <div className="text-[11px] text-white/50 pb-2 w-full">
                Last changed: {dlCfg.updatedBy || "—"} {dlCfg.updatedAt ? `· ${new Date(dlCfg.updatedAt).toLocaleString("id-ID")}` : ""}
              </div>
            )}
          </div>
        </div>
        )}

        {/* ── POSITION LIMIT SETTINGS (set sendiri via UI) — admin only (RBAC 5 Agu 2026) */}
        {isAdmin && (
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332]">
            <div className="text-xs font-bold tracking-widest font-mono text-lime-400">⛔ Position Limit per Account</div>
            <div className="text-[11px] text-white/50 font-mono mt-1">
              Open lot limit per account/broker (compliance) — key = accountId ("109881663") or slot ("slot:12"). Leave the value empty then Save = remove the limit.
            </div>
          </div>
          <div className="px-5 py-4 flex flex-wrap items-end gap-4 font-mono">
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Key (accountId / slot:N)</label>
              <input
                value={posLimitKey}
                onChange={(e) => setPosLimitKey(e.target.value)}
                placeholder="109881663 atau slot:12"
                className="bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-lime-400/40 w-52"
              />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Max Lot (empty = remove)</label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={posLimitVal}
                onChange={(e) => setPosLimitVal(e.target.value)}
                placeholder="5.0"
                className="bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-lime-400/40 w-28"
              />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1.5">Default Max Lot (semua akun)</label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={defaultMaxLot}
                onChange={(e) => setDefaultMaxLot(e.target.value)}
                placeholder="5.0"
                className="bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-lime-400/40 w-28"
              />
            </div>
            <button
              onClick={() => savePosLimit(posLimitKey.trim(), posLimitVal === "" ? null : Number(posLimitVal))}
              className="px-4 py-2 rounded-md text-xs font-bold transition border border-lime-500 bg-lime-600/20 text-lime-300 hover:bg-lime-600/40"
            >
              💾 Save Limit
            </button>
            <button
              onClick={saveDefaultMaxLot}
              className="px-4 py-2 rounded-md text-xs font-bold transition border border-lime-500 bg-lime-600/20 text-lime-300 hover:bg-lime-600/40"
            >
              💾 Set Default
            </button>
            {defaultMaxLotMsg && (
              <span className={`text-[11px] font-mono ${defaultMaxLotMsg.startsWith("✅") ? "text-emerald-400" : "text-red-400"}`}>
                {defaultMaxLotMsg}
              </span>
            )}
            {posLimitMsg && (
              <span className={`text-[11px] font-mono ${posLimitMsg.startsWith("✅") ? "text-emerald-400" : "text-red-400"}`}>
                {posLimitMsg}
              </span>
            )}
            {Object.keys(posLimits?.limits || {}).length > 0 && (
              <div className="w-full mt-2 flex flex-wrap gap-2">
                {Object.entries(posLimits.limits).map(([k, v]) => (
                  <span key={k} className="bg-[#080E1C] border border-lime-500/30 rounded px-2 py-1 text-[11px] font-mono text-white/80">
                    {k} = {v.maxLot}
                    <button onClick={() => savePosLimit(k, null)} className="ml-2 text-red-400 hover:text-red-300" title="Hapus limit">✕</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {groups.map((g) => (
          <GroupSection key={g.key} groupKey={g.key} accounts={g.accounts} posLimits={posLimits} />
        ))}

        {/* ── FITUR 5b: BROKER EXPOSURE SPLIT ─────────────────────── */}
        {brokerExposure.length > 0 && (
          <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1a2332]">
              <div className="text-xs font-bold tracking-widest font-mono text-sky-400">🏦 Broker Exposure Split</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Konsentrasi dana per broker — kalau satu broker krisis/bangkrut, berapa exposure yang terdampak (anti systemic risk)
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm border-collapse font-mono">
                <thead className="bg-[#080C14]">
                  <tr className="text-white/60 text-[11px] uppercase tracking-wider">
                    <th className="text-left px-4 py-2.5 font-medium">Broker</th>
                    <th className="text-right px-2 py-2.5 font-medium">Accounts</th>
                    <th className="text-right px-2 py-2.5 font-medium">Balance</th>
                    <th className="text-right px-2 py-2.5 font-medium">% Total</th>
                    <th className="text-right px-2 py-2.5 font-medium">Floating</th>
                    <th className="text-left px-2 py-2.5 font-medium">Regions</th>
                    <th className="text-left px-2 py-2.5 font-medium">VPS</th>
                  </tr>
                </thead>
                <tbody>
                  {brokerExposure.map((b, i) => (
                    <tr key={b.broker} className="border-b border-[#0d1420] hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="text-white font-medium">{b.broker}</div>
                        <div className="mt-1 h-1 w-full max-w-[200px] bg-[#0d1420] rounded">
                          <div
                            className={`h-1 rounded ${b.balance / maxBrokerBal > 0.25 ? "bg-yellow-400" : "bg-sky-500"}`}
                            style={{ width: `${Math.max(3, (b.balance / maxBrokerBal) * 100)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right text-white/80">{b.accounts}</td>
                      <td className="px-2 py-2.5 text-right text-white">{fmtUsd(b.balance)}</td>
                      <td className="px-2 py-2.5 text-right text-white/80">
                        {brokerExposure.reduce((s, x) => s + x.balance, 0) > 0
                          ? ((b.balance / brokerExposure.reduce((s, x) => s + x.balance, 0)) * 100).toFixed(1) + "%"
                          : "—"}
                      </td>
                      <td className={`px-2 py-2.5 text-right ${(b.floating ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtUsd(b.floating)}</td>
                      <td className="px-2 py-2.5 text-white/70">{b.regions || "—"}</td>
                      <td className="px-2 py-2.5 text-white/70">{b.vps || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* ── PRIORITAS 1: BROKER QUALITY RANKING (LP TOXICITY) ──── */}
        {brokerQuality.length > 0 && (
          <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1a2332]">
              <div className="text-xs font-bold tracking-widest font-mono text-teal-400">📡 Broker Quality Ranking</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                LP Toxicity Score — kualitas eksekusi per broker (slippage avg/max + latency). A = eksekusi bersih, D = broker "nakal" (slippage tinggi)
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm border-collapse font-mono">
                <thead className="bg-[#080C14]">
                  <tr className="text-white/60 text-[11px] uppercase tracking-wider">
                    <th className="text-left px-4 py-2.5 font-medium">#</th>
                    <th className="text-left px-2 py-2.5 font-medium">Broker</th>
                    <th className="text-right px-2 py-2.5 font-medium">Accounts</th>
                    <th className="text-right px-2 py-2.5 font-medium">Avg Slip %</th>
                    <th className="text-right px-2 py-2.5 font-medium">Max Slip %</th>
                    <th className="text-right px-2 py-2.5 font-medium">Reject %</th>
                    <th className="text-right px-2 py-2.5 font-medium">Ping ms</th>
                    <th className="text-right px-2 py-2.5 font-medium">Score</th>
                    <th className="text-center px-2 py-2.5 font-medium">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {brokerQuality.map((b, i) => (
                    <tr key={b.broker} className="border-b border-[#0d1420] hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-2.5 text-white/50">{i + 1}</td>
                      <td className="px-2 py-2.5">
                        <span className="text-white font-medium">{b.broker}</span>
                        {b.grade === "D" && <span className="ml-2 text-[10px] text-red-400 font-bold">🚨 NAKAL</span>}
                        {b.grade === "A" && <span className="ml-2 text-[10px] text-emerald-400 font-bold">⭐ BERSIH</span>}
                      </td>
                      <td className="px-2 py-2.5 text-right text-white/80">{b.accounts}</td>
                      <td className="px-2 py-2.5 text-right text-white/80">{b.avgSlip != null ? b.avgSlip.toFixed(3) : "—"}</td>
                      <td className={`px-2 py-2.5 text-right ${(b.slpmMax ?? 0) > 1.0 ? "text-yellow-400 font-semibold" : "text-white/60"}`}>
                        {b.slpmMax > 0 ? b.slpmMax.toFixed(3) : "—"}
                      </td>
                      {/* FIX (4 Agu 2026): Reject Rate — kolom fill rate broker */}
                      <td className={`px-2 py-2.5 text-right ${(b.rejrMax ?? 0) > 5 ? "text-red-400 font-semibold" : (b.rejrMax ?? 0) > 1 ? "text-yellow-400" : "text-white/60"}`}>
                        {b.rejrMax > 0 ? b.rejrMax.toFixed(1) + "%" : "—"}
                      </td>
                      {/* FIX (4 Agu 2026): Latency highlight — ping membengkak */}
                      <td className={`px-2 py-2.5 text-right ${(b.avgPing ?? 0) > 300 ? "text-red-400 font-semibold" : (b.avgPing ?? 0) > 150 ? "text-yellow-400" : "text-white/80"}`}>
                        {b.avgPing != null ? Math.round(b.avgPing) : "—"}
                      </td>
                      <td className={`px-2 py-2.5 text-right font-bold ${b.score >= 85 ? "text-emerald-400" : b.score >= 70 ? "text-teal-300" : b.score >= 50 ? "text-yellow-400" : "text-red-400"}`}>
                        {b.score}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span className={`inline-flex w-6 h-6 items-center justify-center rounded text-xs font-bold ${
                          b.grade === "A" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40" :
                          b.grade === "B" ? "bg-teal-500/20 text-teal-300 border border-teal-500/40" :
                          b.grade === "C" ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/40" :
                          "bg-red-500/20 text-red-400 border border-red-500/40"
                        }`}>{b.grade}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── FITUR 6: FACTOR EXPOSURE PER ASET ──────────────────── */}
        {assetExposure.length > 0 && (
          <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1a2332]">
              <div className="text-xs font-bold tracking-widest font-mono text-violet-400">🧩 Factor Exposure per Asset</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Konsentrasi & exposure per instrumen (XAUUSD / XAGUSD / USDJPY / dll) — kalau satu aset over-exposed, seluruh portfolio ikut sensitif ke pergerakan aset itu
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm border-collapse font-mono">
                <thead className="bg-[#080C14]">
                  <tr className="text-white/60 text-[11px] uppercase tracking-wider">
                    <th className="text-left px-4 py-2.5 font-medium">Asset</th>
                    <th className="text-right px-2 py-2.5 font-medium">Accounts</th>
                    <th className="text-right px-2 py-2.5 font-medium">Net Lot</th>
                    <th className="text-right px-2 py-2.5 font-medium">Buy / Sell</th>
                    <th className="text-right px-2 py-2.5 font-medium">Balance</th>
                    <th className="text-right px-2 py-2.5 font-medium">% Portfolio</th>
                    <th className="text-right px-2 py-2.5 font-medium">Floating</th>
                    <th className="text-left px-2 py-2.5 font-medium w-[180px]">Concentration</th>
                  </tr>
                </thead>
                <tbody>
                  {assetExposure.map((x) => (
                    <tr key={x.symbol} className="border-b border-[#0d1420] hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-2.5">
                        <span className="text-white font-medium">{x.symbol}</span>
                      </td>
                      <td className="px-2 py-2.5 text-right text-white/80">{x.accounts}</td>
                      <td className={`px-2 py-2.5 text-right ${x.net > 0.001 ? "text-emerald-400" : x.net < -0.001 ? "text-red-400" : "text-white/60"}`}>
                        {x.blot > 0 || x.slot > 0 ? `${x.net > 0 ? "▲" : x.net < 0 ? "▼" : "="} ${Math.abs(x.net).toFixed(2)}` : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right text-white/50 text-[11px]">
                        {x.blot > 0 || x.slot > 0 ? `${x.blot.toFixed(1)} / ${x.slot.toFixed(1)}` : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right text-white">{fmtUsd(x.balance)}</td>
                      <td className="px-2 py-2.5 text-right text-white/80">
                        {totalAllBalance > 0 ? ((x.balance / totalAllBalance) * 100).toFixed(1) + "%" : "—"}
                      </td>
                      <td className={`px-2 py-2.5 text-right ${(x.floating ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtUsd(x.floating)}</td>
                      <td className="px-2 py-2.5">
                        <div className="h-1.5 w-full bg-[#0d1420] rounded overflow-hidden">
                          <div
                            className={`h-full rounded ${x.balance / maxAssetBal > 0.5 ? "bg-red-400" : x.balance / maxAssetBal > 0.25 ? "bg-yellow-400" : "bg-violet-500"}`}
                            style={{ width: `${Math.max(3, (x.balance / maxAssetBal) * 100)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* ── PRIORITAS 4: CORRELATION MATRIX ────────────────────── */}
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332]">
            <div className="text-xs font-bold tracking-widest font-mono text-cyan-400">🔗 Correlation Matrix</div>
            <div className="text-[11px] text-white/50 font-mono mt-1">
              Korelasi floating antar akun/broker dari snapshot harian — kalau banyak akun bergerak sama (merah), portofolio rentan saat regime shift
            </div>
          </div>
          <div className="px-5 py-4 font-mono">
            {corrLoading ? (
              <div className="text-white/50 text-xs">Calculating correlation...</div>
            ) : corrData?.warning ? (
              <div className="text-white/50 text-xs">{corrData.warning}</div>
            ) : corrData?.labels?.length >= 2 ? (
              <div className="overflow-auto max-h-[420px]">
                <table className="border-collapse">
                  <thead>
                    <tr>
                      <th className="text-[10px] text-white/50 px-1 py-0.5 text-right sticky left-0 bg-[#0A0F1A]">AKUN</th>
                      {corrData.labels.map((l, i) => (
                        <th key={i} className="text-[10px] text-white/50 px-1 py-0.5 text-center max-w-[28px] truncate" title={l}>
                          {l.length > 6 ? l.slice(0, 5) + "…" : l}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {corrData.matrix.map((row, i) => (
                      <tr key={i}>
                        <td className="text-[10px] text-white/50 px-1 py-0.5 text-right sticky left-0 bg-[#0A0F1A] max-w-[60px] truncate" title={corrData.labels[i]}>
                          {corrData.labels[i].length > 8 ? corrData.labels[i].slice(0, 7) + "…" : corrData.labels[i]}
                        </td>
                        {row.map((v, j) => {
                          const r = v ?? 0;
                          const bg = r > 0.7 ? "bg-red-500/80" : r > 0.3 ? "bg-orange-500/70" : r > -0.3 ? "bg-slate-600/50" : r > -0.7 ? "bg-teal-600/60" : "bg-emerald-500/70";
                          return (
                            <td key={j} className={`px-1 py-0.5 text-center text-[10px] ${r > 0.3 ? "text-white" : "text-white/70"} ${bg}`} title={`${corrData.labels[i]} vs ${corrData.labels[j]}: ${r.toFixed(2)}`}>
                              {r.toFixed(1)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-white/50 text-xs">No correlation data yet.</div>
            )}
            {corrData?.days && (
              <div className="mt-2 text-[10px] text-white/50">
                Based on {corrData.days} days of snapshots · <span className="text-red-400">■</span> &gt;0.7 strong correlation (risk) · <span className="text-emerald-500">■</span> &lt;-0.7 berlawanan (hedge)
              </div>
            )}
          </div>
        </div>

        {/* ── FITUR 5c + 6: SHOCK SIMULATOR MULTI-ASET ───────────── */}
        {assetExposure.some(x => Math.abs(x.net) > 0.001) && (
          <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1a2332]">
              <div className="text-xs font-bold tracking-widest font-mono text-amber-400">⚡ Shock Simulator</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Dampak pergerakan harga terhadap floating seluruh akun — per aset, berdasarkan net exposure saat ini (lot BUY − lot SELL)
              </div>
            </div>
            <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono">
              {assetExposure
                .filter(x => Math.abs(x.net) > 0.001)
                .flatMap((x) => {
                  // Konfigurasi kontrak per aset (simulasi kasar)
                  const isXAU = x.symbol.toUpperCase().startsWith("XAU");
                  const isXAG = x.symbol.toUpperCase().startsWith("XAG");
                  // Skenario shock per aset: XAU (100 oz/lot), XAG (5000 oz/lot), FX (~$10/pip/lot)
                  const shockList = isXAU
                    ? [
                        { label: `${x.symbol} −$30`,  shock: -30,  mult: 100 },
                        { label: `${x.symbol} −$50`,  shock: -50,  mult: 100 },
                        { label: `${x.symbol} −$100`, shock: -100, mult: 100 },
                      ]
                    : isXAG
                    ? [
                        { label: `${x.symbol} −$0.5`, shock: -0.5, mult: 5000 },
                        { label: `${x.symbol} −$1`,   shock: -1,   mult: 5000 },
                        { label: `${x.symbol} −$2`,   shock: -2,   mult: 5000 },
                      ]
                    : [
                        { label: `${x.symbol} −30 pips`, shock: -30, mult: 10 },
                        { label: `${x.symbol} −50 pips`, shock: -50, mult: 10 },
                        { label: `${x.symbol} −100 pips`, shock: -100, mult: 10 },
                      ];
                  return shockList.map((s) => ({ ...s, net: x.net }));
                })
                .map((s, idx) => {
                  const netPnl = s.net * s.shock * s.mult;
                  const neg = netPnl < 0;
                  return (
                    <div key={`${s.label}-${idx}`} className={`border rounded-lg px-4 py-3 ${neg ? "border-red-500/30 bg-red-500/5" : "border-emerald-500/30 bg-emerald-500/5"}`}>
                      <div className="text-[11px] text-white/50 uppercase tracking-wide">{s.label}</div>
                      <div className={`text-lg font-bold mt-1 ${neg ? "text-red-400" : "text-emerald-400"}`}>
                        {netPnl >= 0 ? "+" : ""}{fmtUsd(netPnl)}
                      </div>
                      <div className="text-[10px] text-white/50 mt-1">
                        Net lot {s.net.toFixed(2)}
                      </div>
                    </div>
                  );
                })}
            </div>
            <div className="px-5 pb-3">
              <div className="text-[10px] text-white/50 font-mono">
                Simulasi kasar (net exposure, belum termasuk margin/spread). XAU 1 lot = 100 oz, XAG 1 lot = 5.000 oz, FX 1 lot ≈ $10/pip. Posisi BUY & SELL bersamaan saling mengurangi exposure.
              </div>
            </div>
          </div>
        )}
        {/* ── ANALISIS RISIKO LANJUTAN (24 Agu 2026 — Broker Health &
            Slippage dari Analytics dipindah ke sini) ── */}
        <RiskAnalyticsSections />
        {/* ── AUDIT TRAIL (4 Agu 2026): IMMUTABLE LOG ────────────── */}
        <div className="mb-6 bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1a2332]">
            <div className="text-xs font-bold tracking-widest font-mono text-rose-400">🕵️ Audit Trail</div>
            <div className="text-[11px] text-white/50 font-mono mt-1">
              Log immutable setiap aksi command — siapa, kapan, dari IP mana, hasilnya (pertanggungjawaban investor/kustomer)
            </div>
          </div>
          <div className="overflow-auto max-h-[380px]">
            {auditLoading ? (
              <div className="px-5 py-4 text-white/50 text-xs font-mono">Loading audit log...</div>
            ) : auditEntries.length === 0 ? (
              <div className="px-5 py-4 text-white/50 text-xs font-mono">No command actions recorded yet.</div>
            ) : (
              <table className="w-full text-xs font-mono">
                <thead className="bg-[#080C14] sticky top-0">
                  <tr className="text-white/50 text-[10px] uppercase tracking-wider">
                    <th className="text-left px-4 py-2 font-medium">Time</th>
                    <th className="text-left px-2 py-2 font-medium">User</th>
                    <th className="text-left px-2 py-2 font-medium">IP</th>
                    <th className="text-left px-2 py-2 font-medium">Aksi</th>
                    <th className="text-left px-2 py-2 font-medium">Target</th>
                    <th className="text-left px-2 py-2 font-medium">Status</th>
                    <th className="text-left px-2 py-2 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {auditEntries.map((e, i) => (
                    <tr key={i} className="border-b border-[#0d1420] hover:bg-white/[0.02]">
                      <td className="px-4 py-2 text-white/50 whitespace-nowrap">
                        {new Date(e.ts).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-2 py-2 text-white/80">{e.user}</td>
                      <td className="px-2 py-2 text-white/50">{e.ip === "ea" ? "EA" : e.ip || "—"}</td>
                      <td className="px-2 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          e.action === "killall" ? "bg-red-500/20 text-red-300" :
                          e.action === "closeall" ? "bg-orange-500/20 text-orange-300" :
                          e.action === "pause" ? "bg-yellow-500/20 text-yellow-300" :
                          e.action === "resume" ? "bg-emerald-500/20 text-emerald-300" :
                          "bg-sky-500/20 text-sky-300"
                        }`}>{e.action}</span>
                      </td>
                      <td className="px-2 py-2 text-white/60">{e.brokerId}{e.targets > 1 ? ` (${e.targets})` : ""}</td>
                      <td className="px-2 py-2">
                        <span className={e.status === "ok" ? "text-emerald-400" : e.status === "failed" ? "text-red-400 font-bold" : "text-yellow-400"}>
                          {e.status}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-white/50 truncate max-w-[220px]" title={e.message}>{e.message || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
      <GlobalFooter />
    </div>
  );
}
