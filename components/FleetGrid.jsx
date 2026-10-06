"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

// ============================================================
// LOGIKA PEWARNAAN — fungsi murni, terpisah dari markup
// FIX (12 Jul 2026, atas permintaan Boss): SEMUA teks jadi PUTIH MURNI
// (text-white) kecuali yang memang punya arti fungsional (status
// online/offline, Hardwork/Santai/Puasa, profit/loss, margin kritis,
// dll). Offline TETAP abu-abu (dikonfirmasi Boss — itu sinyal visual
// yang sudah benar, beda dari label biasa).
// ============================================================
function fmtAgeShort(ms) {
  if (ms === null || ms === undefined) return "";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
function netColor(a) {
  if (a.netStatus === "offline") return "text-slate-500 font-semibold";
  if (a.ping < 0) return "text-slate-500";
  if (a.ping <= 30) return "text-emerald-400";
  if (a.ping <= 80) return "text-yellow-400";
  return "text-orange-400";
}
function netLabel(a) {
  // FIX (3 Agu 2026, atas permintaan Boss — akurasi saldo): tampilkan
  // umur data (ageMs) supaya jelas data basi atau live.
  if (a.netStatus === "offline") return `🔴 STALE ${a.ageMs != null ? fmtAgeShort(a.ageMs) : ""}`;
  if (a.ping < 0) return "— ms";
  return `🟢 ${a.ping}ms`;
}
function stateBadge(state) {
  const map = {
    active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    freeze: "bg-red-500/15 text-red-400 border-red-500/30",
    standby: "bg-white/10 text-white border-white/20",
  };
  return `px-2 py-0.5 rounded text-[11px] font-medium border ${map[state] || map.standby}`;
}
function modeBadge(mode) {
  const map = {
    hardwork: "bg-red-500/15 text-red-400 border-red-500/30",
    santai: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    puasa: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  };
  const label = { hardwork: "HARDWORK", santai: "SANTAI", puasa: "PUASA" };
  return {
    className: `px-2 py-0.5 rounded text-[11px] font-bold border ${map[mode] || map.hardwork}`,
    label: label[mode] || (mode || "-").toUpperCase(),
  };
}
function achievedColor(ach, tgt) {
  if (ach === null || ach === undefined) return "text-white/40";
  if (ach < 0) return "text-red-500 font-semibold";
  if (ach >= (tgt || 0)) return "text-emerald-400 font-bold";
  return "text-white";
}
function tierColor(tier) {
  const level = parseInt(String(tier || "").replace("L", ""), 10);
  return level >= 6 ? "text-red-500 font-bold" : "text-white";
}
function moneyColor(v) {
  if (v === null || v === undefined) return "text-white/40";
  return v >= 0 ? "text-emerald-400" : "text-red-500";
}
function ddColor(dd) {
  return (dd || 0) > 10 ? "text-red-500 font-semibold" : "text-white";
}
function marginColor(mgn) {
  if (mgn === null || mgn === undefined) return "text-white/40";
  if (mgn >= 500) return "text-emerald-400";
  if (mgn >= 200) return "text-yellow-400";
  return "text-red-500 font-semibold";
}
function growthColor(g) {
  if (g === null || g === undefined) return "text-white/40";
  return g >= 0 ? "text-emerald-400 font-bold" : "text-red-500 font-bold";
}
function fmtUsd(v) {
  if (v === null || v === undefined) return "***";
  return `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function fmtPct(v) {
  if (v === null || v === undefined) return "-";
  return `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`;
}
function fmtLot(v) {
  if (v === null || v === undefined) return "-";
  return `${Number(v).toFixed(2)} lot`;
}

/**
 * FIX (12 Jul 2026, atas permintaan Boss): Daily Growth PER AKUN,
 * dihitung LIVE dari tpl (P/L hari ini) vs modal awal hari ini
 * (bal - tpl) — BUKAN "Growth Lifetime" seperti sebelumnya (field
 * a.grw lama itu growth sejak modal awal akun, salah untuk laporan
 * per-periode). Tidak butuh field EA baru — dihitung dari data yang
 * SUDAH dikirim.
 */
function calcDailyGrowth(a) {
  if (a.bal === null || a.bal === undefined || a.tpl === null || a.tpl === undefined) return null;
  const startBal = a.bal - a.tpl;
  if (startBal === 0) return null;
  return (a.tpl / startBal) * 100;
}

// ============================================================
// KOMPONEN UTAMA
// ============================================================
export default function FleetGrid({ zoneValue, role }) {
  const [accounts, setAccounts] = useState([]);
  const [connState, setConnState] = useState("connecting");
  const [zoneLabel, setZoneLabel] = useState(zoneValue);
  const [memberRegions, setMemberRegions] = useState([]); // region VALUES yang tergabung di zona ini
  // FIX (11 Agu 2026, permintaan Boss — otomatis per-region): simpan objek
  // region LENGKAP (value+label+zoneValue) supaya FleetGrid bisa render
  // grup per-region dinamis dari data Settings, bukan hardcode.
  const [regionsList, setRegionsList] = useState([]);
  const reconnectAttempt = useRef(0);

  // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
  // zoneValue "cent" / "propfirm" = kelompok khusus (bukan zona geografis).
  // Filter-nya: isCent / isPropFirm, bukan memberRegions.
  const isGroupMode = zoneValue === "cent" || zoneValue === "propfirm";
  const groupLabel = zoneValue === "cent" ? "Cent" : zoneValue === "propfirm" ? "Propfirm" : null;

  // FIX (12 Jul 2026, sistem ZONA): ambil label zona + daftar region
  // yang tergabung di zona ini (dari /api/zones + /api/regions) —
  // 1 zona bisa gabung BANYAK region jadi 1 layar/halaman.
  // FIX (11 Agu 2026, permintaan Boss): cent/propfirm JUGA fetch
  // regionsList — dipakai untuk label grup per-region asli akun.
  useEffect(() => {
    if (isGroupMode) {
      setZoneLabel(groupLabel);
      setMemberRegions([]);
      // tetap ambil regionsList (untuk label region akun cent/propfirm)
      fetch("/api/regions")
        .then((res) => res.json())
        .then((data) => setRegionsList(data.regions || []))
        .catch(() => {});
      return;
    }
    Promise.all([
      fetch("/api/zones").then((res) => res.json()),
      fetch("/api/regions").then((res) => res.json()),
    ])
      .then(([zonesData, regionsData]) => {
        const foundZone = zonesData.zones?.find((z) => z.value === zoneValue);
        if (foundZone) setZoneLabel(foundZone.label);

        const regionsInZone = (regionsData.regions || [])
          .filter((r) => r.zoneValue === zoneValue)
          .map((r) => r.value);
        setMemberRegions(regionsInZone);
        // FIX (11 Agu 2026): simpan SEMUA region (untuk grup per-region dinamis)
        setRegionsList(regionsData.regions || []);
      })
      .catch(() => {});
  }, [zoneValue, isGroupMode, groupLabel]);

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
      setAccounts((prev) => prev.filter((a) => a.slot !== payload.slot));
    }
  }, []);

  useEffect(() => {
    let es;
    let reconnectTimer;
    function connect() {
      es = new EventSource("/api/stream");
      es.onopen = () => {
        setConnState("connected");
        reconnectAttempt.current = 0;
      };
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
    return () => {
      es?.close();
      clearTimeout(reconnectTimer);
    };
  }, [handleMessage]);


  const filtered = isGroupMode
    ? accounts.filter((a) => (zoneValue === "cent" ? a.isCent === true : a.isPropFirm === true))
    : accounts.filter((a) => memberRegions.includes(a.region));

  // FIX (11 Agu 2026, permintaan Boss — OTOMATIS per-region): SEBELUMNYA
  // pemecahan per-region di-harcode khusus zona asia (ASIA_GROUPS).
  // SEKARANG SEMUA zone otomatis render 1 grup PER REGION (diambil dari
  // /api/regions + assign broker di Settings). Tambah/pecah region baru
  // di Settings → langsung muncul di halaman fleet TANPA edit kode.
  // CATATAN: TIDAK difilter rows>0 — region selalu tampil (walau 0 akun)
  // supaya struktur zona terlihat konsisten (FRANKFURT, AMSTERDAM, dst).
  //
  // FIX (11 Agu 2026, permintaan Boss — CENT & PROPFIRM ikut pola zona):
  // untuk group mode (cent/propfirm), grup dibuat dari REGION ASLI AKUN
  // (a.region) — mis. KCM TRADE (isCent) region hongkong → grup HONG KONG,
  // SWISSQUOTE (isPropFirm) region frankfurt → grup FRANKFURT. Otomatis
  // mengikuti assign region akun di Settings, seperti zona lain.
  let regionGroups;
  if (isGroupMode) {
    const regionValues = [...new Set(filtered.map((a) => a.region).filter(Boolean))];
    regionGroups = regionValues.map((rv) => {
      const meta = (regionsList || []).find((rg) => rg.value === rv);
      return {
        key: rv,
        label: (meta?.label || rv).toUpperCase(),
        regions: [rv],
        rows: filtered.filter((a) => a.region === rv),
      };
    });
    // Safety: akun cent/propfirm yang region-nya KOSONG tidak boleh hilang
    // — tampilkan dalam grup UNASSIGNED.
    const unassigned = filtered.filter((a) => !a.region);
    if (unassigned.length > 0) {
      regionGroups.push({
        key: "__unassigned__",
        label: "UNASSIGNED",
        regions: [],
        rows: unassigned,
      });
    }
  } else {
    const zoneRegions = (regionsList || []).filter((rg) => rg.zoneValue === zoneValue);
    regionGroups = zoneRegions.map((rg) => ({
      key: rg.value,
      label: (rg.label || rg.value).toUpperCase(),
      regions: [rg.value],
      rows: filtered.filter((a) => a.region === rg.value),
    }));
  }

  // Jika TIDAK ada region terdefinisi untuk zone ini → fallback 1 grup
  // kosong (tabel utama dengan label zone) supaya halaman tidak blank.
  const useRegionGroups = regionGroups.length > 0;

  function renderFleetTable(rows, emptyLabel) {
    return (
      <div className="overflow-auto px-2" style={{ maxHeight: "calc(100vh - 200px)" }}>
        <table className="w-full text-sm border-collapse font-mono">
          <thead className="sticky top-0 z-10 bg-[#05080F]">
            <tr className="text-white/70 text-[11px] uppercase tracking-wider border-b border-[#1a2332]">
              <th className="text-left px-3 py-3 font-medium">Account</th>
              <th className="text-left px-2 py-3 font-medium">Server Location</th>
              <th className="text-left px-2 py-3 font-medium">VPS</th>
              <th className="text-left px-2 py-3 font-medium">Asset</th>
              <th className="text-center px-2 py-3 font-medium">Leverage</th>
              <th className="text-left px-2 py-3 font-medium">Net</th>
              <th className="text-left px-2 py-3 font-medium">State</th>
              <th className="text-left px-2 py-3 font-medium">EA Mode</th>
              <th className="text-center px-2 py-3 font-medium">Tier</th>
              <th className="text-right px-2 py-3 font-medium">Target %</th>
              <th className="text-right px-2 py-3 font-medium">Achieved %</th>
              <th className="text-right px-2 py-3 font-medium">Balance</th>
              <th className="text-right px-2 py-3 font-medium">Floating</th>
              <th className="text-right px-2 py-3 font-medium">Live DD %</th>
              <th className="text-right px-2 py-3 font-medium">Max DD %</th>
              <th className="text-right px-2 py-3 font-medium">Margin %</th>
              <th className="text-right px-2 py-3 font-medium">Daily Growth</th>
              <th colSpan={3} className="text-center px-2 py-1 font-medium border-l border-[#1a2332]">Daily</th>
              <th colSpan={3} className="text-center px-2 py-1 font-medium border-l border-[#1a2332]">Monthly</th>
            </tr>
            <tr className="text-white/50 text-[10px] uppercase tracking-wider border-b border-[#1a2332]">
              <th colSpan={17}></th>
              <th className="text-right px-2 py-1 font-medium border-l border-[#1a2332]">Net P/L</th>
              <th className="text-right px-2 py-1 font-medium">WD</th>
              <th className="text-right px-2 py-1 font-medium">Lot Daily</th>
              <th className="text-right px-2 py-1 font-medium border-l border-[#1a2332]">Net P/L</th>
              <th className="text-right px-2 py-1 font-medium">WD</th>
              <th className="text-right px-3 py-1 font-medium">Lot Monthly</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const mb = modeBadge(a.mode);
              const showPauseReason = a.state !== "active" && a.pauseReason;
              const dailyGrowth = calcDailyGrowth(a);
              return (
                <tr key={a.slot} className="border-b border-[#0d1420] hover:bg-white/[0.02] transition-colors">
                  <td className="px-3 py-2.5">
                    <div className="text-white font-medium">{a.label}</div>
                    <div className="text-white/40 text-[11px]">Slot #{a.slot}</div>
                  </td>
                  <td className="px-2 py-2.5 text-white">{a.serverLocation || "-"}</td>
                  <td className="px-2 py-2.5 text-white">{a.vpsName || "—"}</td>
                  <td className="px-2 py-2.5 text-white font-semibold">{a.symbol || "-"}</td>
                  <td className="px-2 py-2.5 text-center text-white">{a.leverage ? `1:${a.leverage}` : "-"}</td>
                  <td className={`px-2 py-2.5 ${netColor(a)}`}>{netLabel(a)}</td>
                  <td className="px-2 py-2.5">
                    <span className={stateBadge(a.state)}>
                      {a.state === "active" ? "Active" : a.state === "freeze" ? "Freeze" : "Standby"}
                    </span>
                    {showPauseReason && (
                      <div className="text-[10px] text-white/50 mt-1 max-w-[160px]" title={a.pauseReason}>
                        {a.pauseReason.length > 40 ? a.pauseReason.slice(0, 40) + "…" : a.pauseReason}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2.5">
                    <span className={mb.className}>{mb.label}</span>
                  </td>
                  <td className={`px-2 py-2.5 text-center ${tierColor(a.tier)}`}>{a.tier || "-"}</td>
                  <td className="px-2 py-2.5 text-right text-white">{fmtPct(a.tgt)}</td>
                  <td className={`px-2 py-2.5 text-right ${achievedColor(a.ach, a.tgt)}`}>{fmtPct(a.ach)}</td>
                  <td className={`px-2 py-2.5 text-right ${a.netStatus === "offline" ? "text-white/40 line-through" : "text-white"}`} title={a.netStatus === "offline" ? "Balance is STALE — EA not sending data" : "Live balance"}>{fmtUsd(a.bal)}</td>
                  <td className={`px-2 py-2.5 text-right ${moneyColor(a.flt)}`}>{fmtUsd(a.flt)}</td>
                  <td className={`px-2 py-2.5 text-right ${ddColor(a.dd)}`}>{fmtPct(a.dd)}</td>
                  <td className="px-2 py-2.5 text-right text-white">{fmtPct(a.maxdd)}</td>
                  <td className={`px-2 py-2.5 text-right ${marginColor(a.mgn)}`}>{a.mgn != null ? a.mgn.toFixed(0) + "%" : "-"}</td>
                  <td className={`px-2 py-2.5 text-right ${growthColor(dailyGrowth)}`}>{fmtPct(dailyGrowth)}</td>
                  <td className={`px-2 py-2.5 text-right border-l border-[#0d1420] ${moneyColor(a.tpl)}`}>{fmtUsd(a.tpl)}</td>
                  <td className="px-2 py-2.5 text-right text-amber-400 font-semibold">{a.wd === null ? "***" : a.wd > 0 ? fmtUsd(a.wd) : "-"}</td>
                  <td className="px-2 py-2.5 text-right text-white">{fmtLot(a.dlot)}</td>
                  <td className={`px-2 py-2.5 text-right border-l border-[#0d1420] ${moneyColor(a.mtpl)}`}>{fmtUsd(a.mtpl)}</td>
                  <td className="px-3 py-2.5 text-right text-amber-400 font-semibold">{a.mwd === null ? "***" : a.mwd > 0 ? fmtUsd(a.mwd) : "-"}</td>
                  <td className="px-3 py-2.5 text-right text-white">{fmtLot(a.mlot)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={23} className="text-center py-16 text-white/40">
                  {emptyLabel || `Waiting for EA data (zone: ${zoneLabel})...`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#05080F]">
      <GlobalHeader role={role} />
      <div className="px-6 py-3 flex items-center justify-between">
        <h2 className="text-white font-semibold text-sm uppercase tracking-wide font-mono">
          Fleet Monitor — {zoneLabel}
        </h2>
        <div className={`flex items-center gap-1.5 text-xs font-mono ${connState === "connected" ? "text-emerald-400" : "text-amber-500"}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${connState === "connected" ? "bg-emerald-400" : "bg-amber-500 animate-pulse"}`} />
          {connState === "connected" ? "LIVE" : "CONNECTING..."}
        </div>
      </div>

      {/* FIX (11 Agu 2026, permintaan Boss — OTOMATIS): SEMUA zone render
          grup per-region dinamis (data dari Settings). Kalau tidak ada
          region terdefinisi → fallback 1 tabel utama. */}
      {useRegionGroups ? (
        <div className="space-y-8">
          {regionGroups.map((g) => (
            <div key={g.key}>
              <div className="px-4 py-2.5 bg-[#0A0F1A] border border-[#1a2332] rounded-t-xl border-b-0">
                <div className="flex items-center justify-between">
                  <span className="text-white font-bold text-sm tracking-widest font-mono">{g.label}</span>
                  <span className="text-white/40 text-[11px] font-mono">{g.rows.length} accounts</span>
                </div>
              </div>
              <div className="rounded-b-xl overflow-hidden border border-[#1a2332] border-t-0">
                {renderFleetTable(g.rows, `No data yet for ${g.label} — waiting for EA...`)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        renderFleetTable(filtered)
      )}

      <div className="px-6 py-4 border-t border-[#1a2332] mt-2">
        <div className="text-[10px] text-white/50 uppercase tracking-widest font-mono mb-2">Legenda EA Mode</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] font-mono">
          <div className="flex items-start gap-2">
            <span className="px-2 py-0.5 rounded font-bold border bg-red-500/15 text-red-400 border-red-500/30 shrink-0">HARDWORK</span>
            <span className="text-white/60">Working hard to chase profit.</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="px-2 py-0.5 rounded font-bold border bg-blue-500/15 text-blue-400 border-blue-500/30 shrink-0">SANTAI</span>
            <span className="text-white/60">Main target reached — now chasing the daily bonus.</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="px-2 py-0.5 rounded font-bold border bg-purple-500/15 text-purple-400 border-purple-500/30 shrink-0">PUASA</span>
            <span className="text-white/60">Target utama dan bonus sudah tercapai — akan reset tengah malam, mulai kerja lagi besok pagi.</span>
          </div>
        </div>
      </div>
      <GlobalFooter />
    </div>
  );
}
