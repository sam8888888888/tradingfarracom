/**
 * app/roadmap/RoadmapClient.jsx
 * ROADMAP TRADING — "How to Be Billionaire" (2 Sep 2026, permintaan Boss).
 * Menu baru di Command Center: menampilkan skenario global (Fase 1 GOLD + Fase 2 TITAN),
 * angka hidup seperti Excel — ubah parameter, seluruh tabel & laporan ikut berubah.
 *
 * Struktur tab Model B (berjejer): F1 GOLD & F2 TITAN aktif; F2 STD/SAFE & F3 = SOON.
 * Akses: admin, sekretaris, investor (user) boleh lihat; guest TIDAK.
 * Ubah parameter: admin & sekretaris saja. Tersimpan global (server).
 *
 * Akun Anak F1 (di BAWAH tabel utama): lahir dari Treasury kumulatif semua akun
 * saat >= threshold ($100), main di aset berbeda (BTC), isolasi total.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";

const fmtUSD = (n) =>
  n == null || isNaN(n)
    ? "0.00"
    : Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtIDR = (n) =>
  n == null || isNaN(n)
    ? "0"
    : Math.round(Number(n)).toLocaleString("id-ID");

const round4 = (n) => Math.round(Number(n) * 10000) / 10000;

/* ── KALENDER OTOMATIS: skip Sabtu-Minggu, +1 hari panen ── */
function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function isWeekend(iso) {
  const d = new Date(iso + "T00:00:00Z");
  const wd = d.getUTCDay();
  return wd === 0 || wd === 6;
}
function buildCalendar(startISO, tradingDays) {
  const days = [];
  let cursor = startISO;
  while (days.length < tradingDays) {
    if (!isWeekend(cursor)) days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  // Panen = hari kerja berikutnya setelah hari trading terakhir
  let panen = addDays(days[days.length - 1], 1);
  while (isWeekend(panen)) panen = addDays(panen, 1);
  return { days, panen };
}

/* ── HITUNG 1 BARIS fase utama / anak ── */
function rowFrom(modal0, profitRate, alloc) {
  const profit = modal0 * profitRate;
  const compound = profit * alloc.compound;
  const wdp = profit * alloc.wdPribadi;
  const wdo = profit * alloc.wdOps;
  const wdd = profit * alloc.wdDarurat;
  const trs = profit * alloc.treasury;
  const modal1 = modal0 + compound;
  return { modal0, profit, compound, wdp, wdo, wdd, trs, modal1 };
}

/* ── HITUNG FASE UTAMA (per akun) + AKUMULASI ── */
function computeMain(ph) {
  const { days, panen } = buildCalendar(ph.startDate, ph.tradingDays);
  const rows = [];
  const ak = { wdp: 0, wdo: 0, wdd: 0, trs: 0 };
  let modal = ph.capitalPerAccount;

  days.forEach((date, i) => {
    const r = rowFrom(modal, ph.profitRate, ph.alloc);
    ak.wdp += r.wdp; ak.wdo += r.wdo; ak.wdd += r.wdd; ak.trs += r.trs;
    const totalKeluar = ak.wdp + ak.wdo + ak.wdd + ak.trs;
    rows.push({
      day: i + 1,
      date,
      ...r,
      akum: { wdp: ak.wdp, wdo: ak.wdo, wdd: ak.wdd, trs: ak.trs },
      totalKeluar,
      idr: totalKeluar * ph.idrRate,
      isPanen: false,
    });
    modal = r.modal1;
  });

  // Baris PANEN: profit penuh tanpa split → modal akhir
  const profitPanen = modal * ph.profitRate;
  const modalAkhir = modal + profitPanen;
  const grandPerAkun =
    ak.wdp + ak.wdo + ak.wdd + modalAkhir; // tanpa treasury (dipakai akun anak)

  const panenRow = {
    day: "🏆",
    date: panen,
    modal0: modal,
    profit: profitPanen,
    compound: 0, wdp: 0, wdo: 0, wdd: 0, trs: 0,
    modal1: modalAkhir,
    akum: { wdp: ak.wdp, wdo: ak.wdo, wdd: ak.wdd, trs: ak.trs },
    totalKeluar: grandPerAkun,
    idr: grandPerAkun * ph.idrRate,
    isPanen: true,
  };

  const n = ph.accounts;
  const summary = {
    modalAwalPerAkun: ph.capitalPerAccount,
    modalAkhirPerAkun: modalAkhir,
    totalPanen: modalAkhir * n,
    totalWdPribadi: ak.wdp * n,
    totalWdOps: ak.wdo * n,
    totalWdDarurat: ak.wdd * n,
    totalTreasury: ak.trs * n,
    grandTotal: grandPerAkun * n,
    grandTotalIdr: grandPerAkun * n * ph.idrRate,
  };

  return { rows, panenRow, summary, treasuryGlobal: ak.trs * n };
}

/* ── HITUNG AKUN ANAK ──
 * mode "born"  (F1, Excel sheet1 kolom U-AG): lahir dari treasury global >= threshold,
 *               modal awal = treasury terkumpul, main sisa hari fase, TANPA hari panen terpisah.
 * mode "fixed" (F2/F3, Excel sheet F2/F3 AKUN ANAK): modal awal TETAP ($100), main penuh
 *               tradingDays + 1 hari panen.
 * Grand Total Akun Anak (Excel) = Total WD Pribadi + Modal Akhir.
 */
function computeChild(ph) {
  const child = ph.child || {};
  const mode = child.mode === "fixed" ? "fixed" : "born";
  const { days, panen } = buildCalendar(ph.startDate, ph.tradingDays);
  const ak = { wdp: 0, wdo: 0, wdd: 0, trs: 0 };

  // ── mode "born": lahir dari treasury akumulasi fase utama ──
  if (mode === "born") {
    let kumulatif = 0;
    let bornIdx = -1;
    let modalMain = ph.capitalPerAccount;
    days.forEach((_d, i) => {
      const r = rowFrom(modalMain, ph.profitRate, ph.alloc);
      kumulatif += r.trs * ph.accounts;
      if (kumulatif >= (child.treasuryThreshold ?? 100) && bornIdx < 0) bornIdx = i;
      modalMain = r.modal1;
    });

    const notBorn = bornIdx < 0 || bornIdx + 1 >= days.length;
    if (notBorn) {
      return {
        born: false,
        bornIdx,
        message:
          kumulatif < (child.treasuryThreshold ?? 100)
            ? "⏳ Menunggu treasury terkumpul..."
            : "⏳ Treasury cukup di hari terakhir — akun anak menyusul di fase berikutnya",
        rows: [],
        panenRow: null,
        summary: null,
      };
    }

    // Anak lahir pada hari berikutnya setelah kumulatif tercapai (bornIdx+1),
    // modal awal = kumulatif treasury global saat itu (Excel AB37)
    const bornDayIdx = bornIdx + 1;
    const modalAwalChild = kumulatifTreasuryUpTo(days, ph, bornIdx);
    const childDays = days.slice(bornDayIdx);
    const rows = [];
    let modal = modalAwalChild;

    childDays.forEach((date, i) => {
      const r = rowFrom(modal, child.profitRate, child.alloc);
      ak.wdp += r.wdp; ak.wdo += r.wdo; ak.wdd += r.wdd; ak.trs += r.trs;
      const totalKeluar = ak.wdp + ak.wdo + ak.wdd + ak.trs;
      rows.push({
        day: i + 1,
        date,
        ...r,
        akum: { wdp: ak.wdp, wdo: ak.wdo, wdd: ak.wdd, trs: ak.trs },
        totalKeluar,
        idr: totalKeluar * ph.idrRate,
        isPanen: false,
      });
      modal = r.modal1;
    });

    // Excel F1: TANPA profit hari panen — berhenti di hari trading terakhir (AB38)
    const modalAkhir = modal;
    const grand = ak.wdp + modalAkhir; // R47 = AB39 + AB38
    return {
      born: true,
      bornIdx,
      bornDay: days[bornDayIdx],
      modalAwal: modalAwalChild,
      rows,
      panenRow: null,
      summary: {
        modalAkhir: modalAkhir,
        totalWdPribadi: ak.wdp,
        totalWdOps: ak.wdo,
        totalWdDarurat: ak.wdd,
        totalTreasury: ak.trs,
        totalCash: ak.wdp + ak.wdo + ak.wdd + ak.trs,
        grandTotal: grand,
        grandTotalIdr: grand * ph.idrRate,
      },
    };
  }

  // ── mode "fixed": modal awal tetap, main penuh tradingDays + panen ──
  const modalAwal = typeof child.modalAwal === "number" ? child.modalAwal : 100;
  const rows = [];
  let modal = modalAwal;

  days.forEach((date, i) => {
    const r = rowFrom(modal, child.profitRate, child.alloc);
    ak.wdp += r.wdp; ak.wdo += r.wdo; ak.wdd += r.wdd; ak.trs += r.trs;
    const totalKeluar = ak.wdp + ak.wdo + ak.wdd + ak.trs;
    rows.push({
      day: i + 1,
      date,
      ...r,
      akum: { wdp: ak.wdp, wdo: ak.wdo, wdd: ak.wdd, trs: ak.trs },
      totalKeluar,
      idr: totalKeluar * ph.idrRate,
      isPanen: false,
    });
    modal = r.modal1;
  });

  // PANEN (Excel F2/F3 AKUN ANAK): profit penuh tanpa split
  const profitPanen = modal * child.profitRate;
  const modalAkhir = modal + profitPanen;
  const grand = ak.wdp + modalAkhir; // I39 = I38 + I37
  const panenRow = {
    day: "🏆",
    date: panen,
    modal0: modal,
    profit: profitPanen,
    compound: 0, wdp: 0, wdo: 0, wdd: 0, trs: 0,
    modal1: modalAkhir,
    akum: { wdp: ak.wdp, wdo: ak.wdo, wdd: ak.wdd, trs: ak.trs },
    totalKeluar: grand,
    idr: grand * ph.idrRate,
    isPanen: true,
  };

  return {
    born: true,
    bornIdx: 0,
    bornDay: days[0],
    modalAwal,
    rows,
    panenRow,
    summary: {
      modalAkhir: modalAkhir,
      totalWdPribadi: ak.wdp,
      totalWdOps: ak.wdo,
      totalWdDarurat: ak.wdd,
      totalTreasury: ak.trs,
      totalCash: ak.wdp + ak.wdo + ak.wdd + ak.trs,
      grandTotal: grand,
      grandTotalIdr: grand * ph.idrRate,
    },
  };
}

function kumulatifTreasuryUpTo(days, ph, idx) {
  let modal = ph.capitalPerAccount;
  let kum = 0;
  for (let i = 0; i <= idx; i++) {
    const r = rowFrom(modal, ph.profitRate, ph.alloc);
    kum += r.trs * ph.accounts;
    modal = r.modal1;
  }
  return kum;
}

const CAN_EDIT = ["admin", "sekretaris"];
const PHASE_KEYS = ["f1", "f2titan", "f2std", "f2safe", "f3titan", "f3safe"];

const PHASE_META = {
  f1: {
    title: "FASE 1 — GOLD",
    emoji: "🥇",
    badge: "ROADMAP TRADING — HOW TO BE BILLIONAIRE",
    sub: "Ultra Compound 2.0 — Self-Funding Capital Flywheel · TradingCenter.site",
  },
  f2titan: {
    title: "FASE 2 — TITAN CLUSTER",
    emoji: "🥈",
    badge: "FASE 2 — TITAN CLUSTER · 10 AKUN",
    sub: "Metamorfosis — modal akhir F1 ($957.61) naik kelas · profit/hari 60%",
  },
  f2std: {
    title: "FASE 2 — STANDARD CLUSTER",
    emoji: "🥈",
    badge: "FASE 2 — STANDARD CLUSTER · 10 AKUN",
    sub: "Metamorfosis — modal akhir F1 ($957.61) · profit/hari 50%",
  },
  f2safe: {
    title: "FASE 2 — SAFE CLUSTER",
    emoji: "🥈",
    badge: "FASE 2 — SAFE CLUSTER · 10 AKUN",
    sub: "Metamorfosis — modal akhir F1 ($957.61) · profit/hari 40%",
  },
  f3titan: {
    title: "FASE 3 — TITAN CLUSTER (FINAL PUSH)",
    emoji: "🥉",
    badge: "FASE 3 — TITAN CLUSTER · FINAL PUSH 🚀",
    sub: "Final Push — modal segar $5.000/akun · profit/hari 30%",
  },
  f3safe: {
    title: "FASE 3 — SAFE CLUSTER (FINAL PUSH)",
    emoji: "🥉",
    badge: "FASE 3 — SAFE CLUSTER · FINAL PUSH 🚀",
    sub: "Final Push — modal segar $5.000/akun · profit/hari 30%",
  },
};

const TABS = [
  { key: "f1", label: "🥇 FASE 1 — GOLD", soon: false },
  { key: "f2titan", label: "🥈 F2 TITAN", soon: false },
  { key: "f2std", label: "🥈 F2 STANDARD", soon: false },
  { key: "f2safe", label: "🥈 F2 SAFE", soon: false },
  { key: "f3titan", label: "🥉 F3 TITAN", soon: false },
  { key: "f3safe", label: "🥉 F3 SAFE", soon: false },
  { key: "ringkasan", label: "📊 RINGKASAN", soon: false },
];

export default function RoadmapClient({ role }) {
  const [cfg, setCfg] = useState(null);
  const [draft, setDraft] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("f1");

  useEffect(() => {
    fetch("/api/roadmap/config")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.config) {
          setCfg(d.config);
          setDraft(JSON.parse(JSON.stringify(d.config)));
        } else setErr(d.message || "Gagal memuat config");
      })
      .catch(() => setErr("Gagal memuat config roadmap"));
  }, []);

  const canEdit = CAN_EDIT.includes(role);
  const phase = draft?.[tab] || cfg?.[tab];

  // Hitung SEMUA fase sekali — tab fase pakai computedAll[key], Ringkasan pakai semuanya
  const computedAll = useMemo(() => {
    const out = {};
    for (const key of PHASE_KEYS) {
      const p = draft?.[key] || cfg?.[key];
      if (p) out[key] = { main: computeMain(p), child: computeChild(p) };
    }
    return out;
  }, [draft, cfg]);

  const computed = computedAll[tab] || null;

  const num = (v) => {
    const x = parseFloat(v);
    return isNaN(x) ? 0 : x;
  };

  function setField(path, value) {
    if (!canEdit) return;
    setDraft((d) => {
      const next = JSON.parse(JSON.stringify(d));
      const keys = path.split(".");
      let o = next;
      for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
      o[keys[keys.length - 1]] = value;
      return next;
    });
  }

  async function save() {
    if (!canEdit || !draft || !tab) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const payload = { [tab]: draft[tab] };
      const r = await fetch("/api/roadmap/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (d.ok) {
        setCfg(d.config);
        setDraft(JSON.parse(JSON.stringify(d.config)));
        setMsg(`✅ Parameter ${PHASE_META[tab]?.title || tab} tersimpan — semua pengguna melihat angka baru`);
      } else setErr(d.message || "Gagal simpan");
    } catch {
      setErr("Gagal simpan — coba lagi");
    } finally {
      setSaving(false);
    }
  }

  async function resetAll() {
    if (!canEdit) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const r = await fetch("/api/roadmap/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      const d = await r.json();
      if (d.ok) {
        setCfg(d.config);
        setDraft(JSON.parse(JSON.stringify(d.config)));
        setMsg("✅ Dikembalikan ke default Excel");
      } else setErr(d.message || "Gagal reset");
    } catch {
      setErr("Gagal reset");
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    "w-full bg-[#0d1420] border border-[#1a2332] rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50 disabled:opacity-60 disabled:cursor-not-allowed";
  const labelCls = "block text-[10px] font-mono uppercase tracking-wider text-white/50 mb-1";

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F] flex flex-col">
      <Sidebar role={role} />
      <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
        {/* ── Judul ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold font-mono text-white">
              🗺 ROADMAP TRADING — HOW TO BE BILLIONAIRE
            </h1>
            <p className="text-[11px] font-mono text-white/50 mt-1">
              Ultra Compound 2.0 — Self-Funding Capital Flywheel · TradingCenter.site
            </p>
          </div>
          {cfg?.updatedBy && (
            <div className="text-[10px] font-mono text-white/50 text-right">
              <div>Update terakhir: {cfg.updatedBy}</div>
              {cfg.updatedAt && <div>{new Date(cfg.updatedAt).toLocaleString("id-ID")}</div>}
            </div>
          )}
        </div>

        {/* ── TAB MODEL B ── */}
        <div className="flex flex-wrap gap-2 mb-5">
          {TABS.map((t) =>
            t.soon ? (
              <button
                key={t.key}
                disabled
                title="Segera menyusul"
                className="px-3 py-2 rounded-lg border border-[#1a2332] bg-[#0A0F1A]/60 text-white/50 font-mono text-[11px] cursor-not-allowed"
              >
                {t.label} <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-amber-400/70">SOON</span>
              </button>
            ) : (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-2 rounded-lg border font-mono text-[11px] transition-colors ${
                  tab === t.key
                    ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-bold"
                    : "bg-[#0A0F1A] border-[#1a2332] text-white/70 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            )
          )}
        </div>

        {err && (
          <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-mono text-red-300">
            {err}
            <button className="ml-3 underline" onClick={() => setErr(null)}>tutup</button>
          </div>
        )}

        {!draft && !err && (
          <p className="font-mono text-xs text-white/50">Memuat roadmap...</p>
        )}

        {tab === "ringkasan" && draft && computedAll && Object.keys(computedAll).length > 0 && (
          <RingkasanView
            cfg={cfg}
            draft={draft}
            computedAll={computedAll}
            meta={PHASE_META}
          />
        )}

        {computed && tab !== "ringkasan" && PHASE_KEYS.includes(tab) && (
          <PhaseView
            phaseKey={tab}
            meta={PHASE_META[tab]}
            phase={phase}
            computed={computed}
            canEdit={canEdit}
            saving={saving}
            msg={msg}
            setField={setField}
            onSave={save}
            onReset={resetAll}
            showChild={tab === "f1"}
          />
        )}
      </main>
      <GlobalFooter />
    </div>
  );
}

function PhaseView({
  phaseKey,
  meta,
  phase,
  computed,
  canEdit,
  saving,
  msg,
  setField,
  onSave,
  onReset,
  showChild,
}) {
  const main = computed.main;
  const child = computed.child;
  const f = phase; // alias — objek fase aktif
  const inputCls =
    "w-full bg-[#0d1420] border border-[#1a2332] rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50 disabled:opacity-60 disabled:cursor-not-allowed";
  const labelCls = "block text-[10px] font-mono uppercase tracking-wider text-white/50 mb-1";
  const num = (v) => {
    const x = parseFloat(v);
    return isNaN(x) ? 0 : x;
  };
  const round4 = (n) => Math.round(Number(n) * 10000) / 10000;
  const set = (path, value) => setField(`${phaseKey}.${path}`, value);

  return (
    <>
      {/* ── PARAMETER ── */}
      <section className="mb-6 rounded-2xl border border-[#1a2332] bg-[#0A0F1A] p-4 md:p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold font-mono text-amber-300">⚙️ PARAMETER {meta.title}</h2>
          {!canEdit && (
            <span className="text-[10px] font-mono text-white/50">
              🔒 Hanya admin & sekretaris yang bisa mengubah
            </span>
          )}
        </div>
        {!canEdit && (
          <div className="mb-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] font-mono text-amber-200/80">
            Anda melihat angka global yang dikelola admin. Ubah parameter = lihat simulasi berubah.
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>Jumlah Akun</label>
            <input type="number" className={inputCls} disabled={!canEdit}
              value={f.accounts} onChange={(e) => set("accounts", num(e.target.value))} />
          </div>
          <div>
            <label className={labelCls}>Modal / Akun ($)</label>
            <input type="number" className={inputCls} disabled={!canEdit}
              value={f.capitalPerAccount} onChange={(e) => set("capitalPerAccount", num(e.target.value))} />
          </div>
          <div>
            <label className={labelCls}>🎯 Profit / Hari (%)</label>
            <input type="number" step="0.1" className={inputCls} disabled={!canEdit}
              value={round4(f.profitRate * 100)}
              onChange={(e) => set("profitRate", num(e.target.value) / 100)} />
          </div>
          <div>
            <label className={labelCls}>Rate IDR</label>
            <input type="number" className={inputCls} disabled={!canEdit}
              value={f.idrRate} onChange={(e) => set("idrRate", num(e.target.value))} />
          </div>
          <div>
            <label className={labelCls}>📅 Tanggal Mulai</label>
            <input type="date" className={inputCls} disabled={!canEdit}
              value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Hari Trading</label>
            <input type="number" className={inputCls} disabled={!canEdit}
              value={f.tradingDays} onChange={(e) => set("tradingDays", Math.max(1, Math.min(365, num(e.target.value))))} />
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Alokasi Profit (harus total 100%)</label>
            <div className="grid grid-cols-5 gap-2">
              <input type="number" step="1" className={inputCls} disabled={!canEdit} title="Compound"
                value={round4(f.alloc.compound * 100)}
                onChange={(e) => set("alloc.compound", num(e.target.value) / 100)} />
              <input type="number" step="1" className={inputCls} disabled={!canEdit} title="WD Pribadi"
                value={round4(f.alloc.wdPribadi * 100)}
                onChange={(e) => set("alloc.wdPribadi", num(e.target.value) / 100)} />
              <input type="number" step="1" className={inputCls} disabled={!canEdit} title="WD Operasional"
                value={round4(f.alloc.wdOps * 100)}
                onChange={(e) => set("alloc.wdOps", num(e.target.value) / 100)} />
              <input type="number" step="1" className={inputCls} disabled={!canEdit} title="WD Darurat"
                value={round4(f.alloc.wdDarurat * 100)}
                onChange={(e) => set("alloc.wdDarurat", num(e.target.value) / 100)} />
              <input type="number" step="1" className={inputCls} disabled={!canEdit} title="Treasury"
                value={round4(f.alloc.treasury * 100)}
                onChange={(e) => set("alloc.treasury", num(e.target.value) / 100)} />
            </div>
            <div className="mt-1 text-[10px] font-mono text-white/50">
              🔄 Compound · 👨‍👩‍👧 WD Pribadi · 🏢 WD Ops · 🔒 WD Darurat · ⚡ Treasury
            </div>
          </div>
        </div>
        {canEdit && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={onSave} disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors">
              {saving ? "Menyimpan..." : "💾 Simpan Parameter"}
            </button>
            <button onClick={onReset} disabled={saving}
              className="px-4 py-2 rounded-lg border border-white/10 hover:bg-white/5 text-white/60 text-xs font-mono transition-colors">
              ↺ Reset Default Excel
            </button>
          </div>
        )}
        {msg && <div className="mt-3 text-xs font-mono text-emerald-400">{msg}</div>}
      </section>

      {/* ── INFO FASE ── */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <InfoCard label="📅 Periode Fase" value={`${f.startDate} → ${main.panenRow.date}`} sub={`${f.tradingDays} hari trading + 1 hari panen · Sabtu-Minggu libur`} />
        <InfoCard label="💰 Modal Awal Total" value={`$${fmtUSD(f.capitalPerAccount * f.accounts)}`} sub={`${f.accounts} akun × $${fmtUSD(f.capitalPerAccount)}`} />
        <InfoCard label="🎯 Target Profit/Hari" value={`${(f.profitRate * 100).toFixed(0)}%`} sub={`Auto-compound ${(f.alloc.compound * 100).toFixed(0)}% · WD harian ${(f.alloc.wdPribadi * 100).toFixed(0)}%`} />
      </div>

      {/* ── TABEL PROYEKSI 20 HARI ── */}
      <section className="mb-6 rounded-2xl border border-[#1a2332] bg-[#0A0F1A] p-4 md:p-5 overflow-hidden">
        <h2 className="text-sm font-bold font-mono text-white mb-1">
          📈 PROYEKSI {f.tradingDays} HARI TRADING <span className="text-white/50 font-normal">(per akun)</span>
        </h2>
        <p className="text-[10px] font-mono text-white/50 mb-4">
          Kalender otomatis — tanggal berikutnya mengikuti tanggal mulai, Sabtu & Minggu dilewati.
        </p>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[11px] font-mono">
            <thead>
              <tr className="text-white/50 text-[10px] uppercase tracking-wider">
                <th className="text-left py-2 pr-2">Hari</th>
                <th className="text-left py-2 pr-2">Tanggal</th>
                <th className="text-right py-2 px-2">Modal Awal</th>
                <th className="text-right py-2 px-2 text-emerald-400/70">Profit</th>
                <th className="text-right py-2 px-2 text-sky-400/70">Compound</th>
                <th className="text-right py-2 px-2 text-amber-400/70">WD Pribadi</th>
                <th className="text-right py-2 px-2 text-white/50">WD Ops</th>
                <th className="text-right py-2 px-2 text-white/50">WD Darurat</th>
                <th className="text-right py-2 px-2 text-violet-400/70">Treasury</th>
                <th className="text-right py-2 px-2">Modal Besok</th>
                <th className="text-right py-2 px-2 text-white/60">Total Keluar</th>
                <th className="text-right py-2 pl-2">IDR</th>
              </tr>
            </thead>
            <tbody>
              {main.rows.map((r) => (
                <tr key={r.day} className="border-t border-[#0d1420] text-white/85 hover:bg-white/[0.02]">
                  <td className="py-1.5 pr-2 text-white/50">{r.day}</td>
                  <td className="py-1.5 pr-2 whitespace-nowrap">{r.date}</td>
                  <td className="py-1.5 px-2 text-right">{fmtUSD(r.modal0)}</td>
                  <td className="py-1.5 px-2 text-right text-emerald-300">+{fmtUSD(r.profit)}</td>
                  <td className="py-1.5 px-2 text-right text-sky-300">+{fmtUSD(r.compound)}</td>
                  <td className="py-1.5 px-2 text-right text-amber-300">{fmtUSD(r.wdp)}</td>
                  <td className="py-1.5 px-2 text-right">{fmtUSD(r.wdo)}</td>
                  <td className="py-1.5 px-2 text-right">{fmtUSD(r.wdd)}</td>
                  <td className="py-1.5 px-2 text-right text-violet-300">{fmtUSD(r.trs)}</td>
                  <td className="py-1.5 px-2 text-right text-white">{fmtUSD(r.modal1)}</td>
                  <td className="py-1.5 px-2 text-right text-white/70">{fmtUSD(r.totalKeluar)}</td>
                  <td className="py-1.5 pl-2 text-right text-amber-200/70">Rp{fmtIDR(r.idr)}</td>
                </tr>
              ))}
              {/* PANEN */}
              <tr className="border-t-2 border-amber-500/40 bg-amber-500/[0.06] text-amber-200">
                <td className="py-2 pr-2 font-bold">🏆 PANEN</td>
                <td className="py-2 pr-2 whitespace-nowrap font-bold">{main.panenRow.date}</td>
                <td className="py-2 px-2 text-right">{fmtUSD(main.panenRow.modal0)}</td>
                <td className="py-2 px-2 text-right text-emerald-300">+{fmtUSD(main.panenRow.profit)}</td>
                <td className="py-2 px-2 text-right text-white/50">—</td>
                <td className="py-2 px-2 text-right text-white/50">—</td>
                <td className="py-2 px-2 text-right text-white/50">—</td>
                <td className="py-2 px-2 text-right text-white/50">—</td>
                <td className="py-2 px-2 text-right text-white/50">—</td>
                <td className="py-2 px-2 text-right font-bold text-amber-100">{fmtUSD(main.panenRow.modal1)}</td>
                <td className="py-2 px-2 text-right font-bold">{fmtUSD(main.panenRow.totalKeluar)}</td>
                <td className="py-2 pl-2 text-right font-bold">Rp{fmtIDR(main.panenRow.idr)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── AKUN ANAK (DI BAWAH TABEL UTAMA) — khusus F1 ── */}
      {showChild && (
        <section className="mb-6 rounded-2xl border border-violet-500/20 bg-[#0A0F1A] p-4 md:p-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h2 className="text-sm font-bold font-mono text-violet-300">⚡ AKUN ANAK — {f.child.asset}</h2>
            <span className="text-[10px] font-mono px-2 py-1 rounded bg-violet-500/10 border border-violet-500/30 text-violet-300">
              Aset berbeda · Isolasi total
            </span>
          </div>
          <p className="text-[10px] font-mono text-white/50 mb-3">
            Lahir saat Treasury akun utama (semua akun) ≥ ${f.child.treasuryThreshold} · Modal = Treasury terkumpul · Profit {Math.round(f.child.profitRate * 100)}%/hari
          </p>

          {!child.born && (
            <div className="rounded-lg border border-white/10 bg-white/[0.02] px-4 py-4 text-center text-xs font-mono text-white/50">
              {child.message}
            </div>
          )}

          {child.born && (
            <>
              <div className="mb-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <MiniStat label={f.child.mode === "fixed" ? "Mulai Tanggal" : "Lahir Tanggal"} value={child.bornDay} />
                <MiniStat label="Modal Awal" value={`$${fmtUSD(child.modalAwal)}`} />
                <MiniStat label="Aset" value={f.child.asset} />
                <MiniStat label="Profit/Hari" value={`${Math.round(f.child.profitRate * 100)}%`} />
              </div>
              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full text-[11px] font-mono">
                  <thead>
                    <tr className="text-white/50 text-[10px] uppercase tracking-wider">
                      <th className="text-left py-2 pr-2">Hari</th>
                      <th className="text-left py-2 pr-2">Tanggal</th>
                      <th className="text-right py-2 px-2">Modal Awal</th>
                      <th className="text-right py-2 px-2 text-emerald-400/70">Profit</th>
                      <th className="text-right py-2 px-2 text-sky-400/70">Compound</th>
                      <th className="text-right py-2 px-2 text-amber-400/70">WD Pribadi</th>
                      <th className="text-right py-2 px-2 text-white/50">WD Ops</th>
                      <th className="text-right py-2 px-2 text-white/50">WD Darurat</th>
                      <th className="text-right py-2 px-2 text-violet-400/70">Treasury</th>
                      <th className="text-right py-2 px-2">Modal Besok</th>
                      <th className="text-right py-2 px-2 text-white/60">Total Keluar</th>
                      <th className="text-right py-2 pl-2">IDR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {child.rows.map((r) => (
                      <tr key={r.day} className="border-t border-[#0d1420] text-white/85 hover:bg-white/[0.02]">
                        <td className="py-1.5 pr-2 text-white/50">{r.day}</td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">{r.date}</td>
                        <td className="py-1.5 px-2 text-right">{fmtUSD(r.modal0)}</td>
                        <td className="py-1.5 px-2 text-right text-emerald-300">+{fmtUSD(r.profit)}</td>
                        <td className="py-1.5 px-2 text-right text-sky-300">+{fmtUSD(r.compound)}</td>
                        <td className="py-1.5 px-2 text-right text-amber-300">{fmtUSD(r.wdp)}</td>
                        <td className="py-1.5 px-2 text-right">{fmtUSD(r.wdo)}</td>
                        <td className="py-1.5 px-2 text-right">{fmtUSD(r.wdd)}</td>
                        <td className="py-1.5 px-2 text-right text-violet-300">{fmtUSD(r.trs)}</td>
                        <td className="py-1.5 px-2 text-right text-white">{fmtUSD(r.modal1)}</td>
                        <td className="py-1.5 px-2 text-right text-white/70">{fmtUSD(r.totalKeluar)}</td>
                        <td className="py-1.5 pl-2 text-right text-amber-200/70">Rp{fmtIDR(r.idr)}</td>
                      </tr>
                    ))}
                    {child.panenRow && (
                      <tr className="border-t-2 border-violet-400/40 bg-violet-500/[0.06] text-violet-200">
                        <td className="py-2 pr-2 font-bold">🏆 PANEN</td>
                        <td className="py-2 pr-2 whitespace-nowrap font-bold">{child.panenRow.date}</td>
                        <td className="py-2 px-2 text-right">{fmtUSD(child.panenRow.modal0)}</td>
                        <td className="py-2 px-2 text-right text-emerald-300">+{fmtUSD(child.panenRow.profit)}</td>
                        <td className="py-2 px-2 text-right text-white/50">—</td>
                        <td className="py-2 px-2 text-right text-white/50">—</td>
                        <td className="py-2 px-2 text-right text-white/50">—</td>
                        <td className="py-2 px-2 text-right text-white/50">—</td>
                        <td className="py-2 px-2 text-right text-white/50">—</td>
                        <td className="py-2 px-2 text-right font-bold text-violet-100">{fmtUSD(child.panenRow.modal1)}</td>
                        <td className="py-2 px-2 text-right font-bold">{fmtUSD(child.panenRow.totalKeluar)}</td>
                        <td className="py-2 pl-2 text-right font-bold">Rp{fmtIDR(child.panenRow.idr)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <MiniStat label="Modal Akhir" value={`$${fmtUSD(child.summary.modalAkhir)}`} />
                <MiniStat label="WD Pribadi Total" value={`$${fmtUSD(child.summary.totalWdPribadi)}`} />
                <MiniStat label="Total Cash" value={`$${fmtUSD(child.summary.totalCash)}`} />
                <MiniStat label="GRAND TOTAL" value={`$${fmtUSD(child.summary.grandTotal)}`} accent />
              </div>
            </>
          )}
        </section>
      )}

      {/* ── LAPORAN AKHIR ── */}
      <section className="mb-6 rounded-2xl border border-amber-500/25 bg-gradient-to-b from-[#101725] to-[#0b101b] p-4 md:p-5">
        <h2 className="text-sm font-bold font-mono text-amber-300 mb-3">📊 LAPORAN AKHIR {meta.title}</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] font-mono">
          <FinalStat label="Modal Akhir / Akun" value={`$${fmtUSD(main.summary.modalAkhirPerAkun)}`} />
          <FinalStat label="🏆 Total Panen" value={`$${fmtUSD(main.summary.totalPanen)}`} sub={`${f.accounts} akun`} accent />
          <FinalStat label="👨‍👩‍👧 WD Pribadi" value={`$${fmtUSD(main.summary.totalWdPribadi)}`} sub={`${(f.alloc.wdPribadi * 100).toFixed(0)}% × ${f.accounts} akun`} />
          <FinalStat label="⚡ Treasury" value={`$${fmtUSD(main.summary.totalTreasury)}`} sub="→ untuk Akun Anak" />
          <FinalStat label="🏢 WD Operasional" value={`$${fmtUSD(main.summary.totalWdOps)}`} />
          <FinalStat label="🔒 WD Darurat" value={`$${fmtUSD(main.summary.totalWdDarurat)}`} />
          <FinalStat label="🧾 GRAND TOTAL" value={`$${fmtUSD(main.summary.grandTotal)}`} accent />
          <FinalStat label="🇮🇩 GRAND TOTAL (IDR)" value={`Rp${fmtIDR(main.summary.grandTotalIdr)}`} accent />
        </div>
      </section>

      {/* ── GARIS PANDUAN KERJA & IRON RULES ── */}
      <section className="rounded-2xl border border-[#1a2332] bg-[#0A0F1A] p-4 md:p-5">
        <h2 className="text-sm font-bold font-mono text-white mb-3">📜 GARIS PANDUAN KERJA & IRON RULES</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[11px] font-mono leading-relaxed">
          <div>
            <div className="text-white/50 text-[10px] uppercase tracking-wider mb-2">Bagaimana Sistem Bekerja</div>
            <ul className="space-y-1.5 text-white/80">
              <li>💵 <b>Modal awal sekali</b> ({f.accounts} akun × ${fmtUSD(f.capitalPerAccount)} = ${fmtUSD(f.capitalPerAccount * f.accounts)}), <b>zero injection</b> — profit yang bekerja.</li>
              <li>📈 Target <b>{Math.round(f.profitRate * 100)}%/hari</b> per akun, {f.tradingDays} hari trading per fase, Sabtu & Minggu libur.</li>
              <li>🔄 <b>{Math.round(f.alloc.compound * 100)}% compound</b> → modal tumbuh eksponensial (modal besok = modal + compound).</li>
              <li>👨‍👩‍👧 <b>{Math.round(f.alloc.wdPribadi * 100)}% WD Pribadi</b> setiap hari trading — cashflow keluarga, tidak bisa dikurangi.</li>
              <li>🏢 {Math.round(f.alloc.wdOps * 100)}% operasional (server, VPS, kantor) · 🔒 {Math.round(f.alloc.wdDarurat * 100)}% darurat (brankas).</li>
              <li>⚡ <b>{Math.round(f.alloc.treasury * 100)}% Treasury</b> → mengumpul, saat ≥ ${f.child.treasuryThreshold} melahirkan <b>Akun Anak ({f.child.asset})</b>.</li>
              <li>🎯 <b>Multi-broker = keamanan</b> — 1 broker suspend tidak merobohkan sistem.</li>
            </ul>
          </div>
          <div>
            <div className="text-white/50 text-[10px] uppercase tracking-wider mb-2">⚖️ Iron Rules — Tidak Bisa Diganggu Gugat</div>
            <ol className="space-y-1.5 text-white/80 list-decimal list-inside">
              <li>WD wajib setiap hari trading — tidak ada hari tanpa WD.</li>
              <li>Zero injection dari luar — semua self-funding.</li>
              <li>Sabtu & Minggu libur — hanya {f.tradingDays} hari trading per fase.</li>
              <li>Total alokasi harus 100% (35+50+5+5+5).</li>
              <li>WD Pribadi 50% tidak bisa dikurangi untuk menaikkan compound.</li>
              <li>Treasury hanya untuk Akun Anak di aset berbeda.</li>
              <li>Multi broker = keamanan, bukan untuk menaikkan return.</li>
              <li>Isolasi total: Akun Anak runtuh ≠ Akun Utama terpengaruh.</li>
            </ol>
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-[#0d1420] text-center text-[10px] font-mono text-white/25">
          © TANTE HEDON TRADING SYSTEM · TradingCenter.site · ROADMAP: How to Be Billionaire · Proyeksi, bukan jaminan hasil
        </div>
      </section>
    </>
  );
}

function RingkasanView({ cfg, draft, computedAll, meta }) {
  // Ambil fase dari draft (nilai live yang sedang dilihat) — fallback cfg
  const getPhase = (key) => draft?.[key] || cfg?.[key];
  const getComp = (key) => computedAll?.[key];

  // ── 6 CLUSTER UTAMA (tabel ringkasan per cluster) ──
  const rows = PHASE_KEYS.map((key) => {
    const p = getPhase(key);
    const c = getComp(key);
    if (!p || !c) return null;
    const s = c.main.summary;
    const days = c.main.rows.length;
    const panen = c.main.panenRow?.date || "-";
    return {
      key,
      title: meta[key]?.title || key,
      accounts: p.accounts,
      modalAwal: p.capitalPerAccount * p.accounts,
      modalAkhirPerAkun: s.modalAkhirPerAkun,
      totalPanen: s.totalPanen,
      wdp: s.totalWdPribadi,
      wdo: s.totalWdOps,
      wdd: s.totalWdDarurat,
      trs: s.totalTreasury,
      grand: s.grandTotal,
      grandIdr: s.grandTotalIdr,
      start: p.startDate,
      panen,
      days,
    };
  }).filter(Boolean);

  // ── 3 AKUN ANAK per FASE BESAR (Excel RINGKASAN: F6 = "3 Akun Anak") ──
  // F2 & F3 diwakili cluster pertama fase tsb (child mode "fixed" identik antar cluster)
  const CHILD_GROUP = [
    { key: "f1", label: "FASE 1 (GOLD)" },
    { key: "f2titan", label: "FASE 2 (TITAN+STD+SAFE)" },
    { key: "f3titan", label: "FASE 3 (TITAN+SAFE)" },
  ];
  const childRows = CHILD_GROUP.map((g) => {
    const c = getComp(g.key);
    const p = getPhase(g.key);
    const ch = c?.child;
    if (!ch?.born || !ch.summary) {
      return { key: g.key, label: g.label, born: false, grand: 0, grandIdr: 0, message: "⏳ treasury belum cukup" };
    }
    return {
      key: g.key,
      label: g.label,
      born: true,
      mode: p?.child?.mode || "born",
      bornDay: ch.bornDay,
      modalAwal: ch.modalAwal,
      modalAkhir: ch.summary.modalAkhir,
      wdp: ch.summary.totalWdPribadi,
      grand: ch.summary.grandTotal,
      grandIdr: ch.summary.grandTotalIdr,
      message: "",
    };
  });

  if (!rows.length) {
    return <p className="font-mono text-xs text-white/50">Memuat ringkasan...</p>;
  }

  const TOT = rows.reduce(
    (a, r) => ({
      accounts: a.accounts + r.accounts,
      modalAwal: a.modalAwal + r.modalAwal,
      totalPanen: a.totalPanen + r.totalPanen,
      wdp: a.wdp + r.wdp,
      wdo: a.wdo + r.wdo,
      wdd: a.wdd + r.wdd,
      trs: a.trs + r.trs,
      grand: a.grand + r.grand,
      grandIdr: a.grandIdr + r.grandIdr,
    }),
    { accounts: 0, modalAwal: 0, totalPanen: 0, wdp: 0, wdo: 0, wdd: 0, trs: 0, grand: 0, grandIdr: 0 }
  );
  const CHILD_TOT = childRows.reduce(
    (a, r) => ({ grand: a.grand + r.grand, grandIdr: a.grandIdr + r.grandIdr }),
    { grand: 0, grandIdr: 0 }
  );
  const nChildBorn = childRows.filter((r) => r.born).length;

  const totalHari = rows.reduce((a, r) => a + r.days, 0);
  const gabunganGrand = TOT.grand + CHILD_TOT.grand;
  const gabunganIdr = TOT.grandIdr + CHILD_TOT.grandIdr;

  const thCls = "text-left py-2 pr-2 text-white/50 text-[10px] uppercase tracking-wider whitespace-nowrap";
  const tdCls = "py-1.5 pr-2 text-right font-mono whitespace-nowrap";
  const labelClsT = "py-1.5 pr-3 text-left font-mono text-white/60 whitespace-nowrap";

  return (
    <>
      {/* ── HEADER RINGKASAN ── */}
      <section className="mb-5 rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-[#0c131f] to-[#0A0F1A] p-4 md:p-6">
        <h2 className="text-sm md:text-base font-bold font-mono text-emerald-300 mb-1">
          📊 RINGKASAN GRAND TOTAL — ROADMAP HOW TO BE BILLIONAIRE
        </h2>
        <p className="text-[11px] font-mono text-white/50">
          {rows.length} cluster utama · {nChildBorn} akun anak · ±{totalHari} hari trading + panen · Ultra Compound 2.0 — Self-Funding Capital Flywheel
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <InfoCard label="👥 Total Akun Utama" value={`${TOT.accounts} akun`} sub={`${rows.length} cluster aktif`} />
          <InfoCard label="💰 Modal Awal Total" value={`$${fmtUSD(TOT.modalAwal)}`} sub="Semua fase — zero injection" />
          <InfoCard label="🧾 Grand Total Gabungan" value={`$${fmtUSD(gabunganGrand)}`} sub={`Termasuk ${nChildBorn} akun anak`} />
          <InfoCard label="🇮🇩 Grand Total (IDR)" value={`Rp${fmtIDR(gabunganIdr)}`} sub="Rate sesuai fase" />
        </div>
      </section>

      {/* ── TABEL RINGKASAN PER FASE ── */}
      <section className="mb-6 rounded-2xl border border-[#1a2332] bg-[#0A0F1A] p-4 md:p-5 overflow-hidden">
        <h3 className="text-sm font-bold font-mono text-white mb-1">📋 RINGKASAN PER CLUSTER (angka hidup)</h3>
        <p className="text-[10px] font-mono text-white/50 mb-3">
          Berubah otomatis saat parameter fase diubah · nilai = laporan akhir per fase
        </p>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[11px] font-mono">
            <thead>
              <tr className="border-b border-[#1a2332]">
                <th className={thCls}>Keterangan</th>
                {rows.map((r) => (
                  <th key={r.key} className="text-right py-2 px-2 whitespace-nowrap text-white/70">{r.title}</th>
                ))}
                <th className="text-right py-2 pl-2 pr-0 text-emerald-300 whitespace-nowrap">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>📅 Periode</td>
                {rows.map((r) => <td key={r.key} className="text-right py-1.5 px-2 whitespace-nowrap text-white/60">{r.start} → {r.panen}</td>)}
                <td className="text-right py-1.5 pl-2 pr-0 whitespace-nowrap text-emerald-200/80">±{totalHari} hr</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>👥 Jumlah Akun</td>
                {rows.map((r) => <td key={r.key} className="text-right py-1.5 px-2">{r.accounts}</td>)}
                <td className="text-right py-1.5 pl-2 pr-0 font-bold text-emerald-300">{TOT.accounts}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>💰 Modal Awal ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.modalAwal)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.modalAwal)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>📈 Modal Akhir/Akun ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.modalAkhirPerAkun)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 text-white/50`}>—</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>🏆 Total Panen ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.totalPanen)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.totalPanen)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>👨‍👩‍👧 WD Pribadi ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.wdp)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.wdp)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>🏢 WD Operasional ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.wdo)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.wdo)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>🔒 WD Darurat ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.wdd)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.wdd)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>⚡ Treasury ($)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>{fmtUSD(r.trs)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.trs)}</td>
              </tr>
              <tr className="border-t-2 border-emerald-500/30 bg-emerald-500/[0.05]">
                <td className={`${labelClsT} font-bold text-emerald-200`}>🧾 Grand Total Fase ($)</td>
                {rows.map((r) => <td key={r.key} className={`${tdCls} font-bold text-amber-200`}>{fmtUSD(r.grand)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>{fmtUSD(TOT.grand)}</td>
              </tr>
              <tr className="border-t border-[#0d1420]">
                <td className={labelClsT}>🇮🇩 Grand Total Fase (IDR)</td>
                {rows.map((r) => <td key={r.key} className={tdCls}>Rp{fmtIDR(r.grandIdr)}</td>)}
                <td className={`${tdCls} pl-2 pr-0 font-bold text-emerald-300`}>Rp{fmtIDR(TOT.grandIdr)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── AKUN ANAK ALL FASE ── */}
      <section className="mb-6 rounded-2xl border border-violet-500/25 bg-[#0A0F1A] p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h3 className="text-sm font-bold font-mono text-violet-300">⚡ AKUN ANAK — ALL FASE</h3>
          <span className="text-[10px] font-mono px-2 py-1 rounded bg-violet-500/10 border border-violet-500/30 text-violet-300">
            {nChildBorn} akun anak (F1 lahir treasury · F2/F3 modal $100)
          </span>
        </div>
        <p className="text-[10px] font-mono text-white/50 mb-3">
          Sesuai Excel: F1 lahir dari Treasury ($173,66) · F2/F3 dibuka modal tetap $100 & main penuh + panen · isolasi total.
        </p>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[11px] font-mono">
            <thead>
              <tr className="text-white/50 text-[10px] uppercase tracking-wider">
                <th className="text-left py-2 pr-2">Fase</th>
                <th className="text-left py-2 pr-2">Status</th>
                <th className="text-right py-2 px-2">Modal Awal ($)</th>
                <th className="text-right py-2 px-2">Grand Total Anak ($)</th>
                <th className="text-right py-2 pl-2">IDR</th>
              </tr>
            </thead>
            <tbody>
              {childRows.map((r) => (
                <tr key={r.key} className="border-t border-[#0d1420]">
                  <td className="py-1.5 pr-2 whitespace-nowrap">{r.label}</td>
                  <td className="py-1.5 pr-2">
                    {r.born ? (
                      <span className="text-violet-300">
                        {r.mode === "fixed" ? "✅ modal $100 · main penuh + panen" : `✅ lahir ${r.bornDay} (detail di tab F1)`}
                      </span>
                    ) : (
                      <span className="text-white/50">{r.message}</span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-right">{fmtUSD(r.modalAwal)}</td>
                  <td className="py-1.5 px-2 text-right">{fmtUSD(r.grand)}</td>
                  <td className="py-1.5 pl-2 text-right">Rp{fmtIDR(r.grandIdr)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-violet-400/40 bg-violet-500/[0.06] text-violet-200">
                <td className="py-2 pr-2 font-bold">TOTAL AKUN ANAK</td>
                <td className="py-2 pr-2" />
                <td className="py-2 px-2 text-right" />
                <td className="py-2 px-2 text-right font-bold">{fmtUSD(CHILD_TOT.grand)}</td>
                <td className="py-2 pl-2 text-right font-bold">Rp{fmtIDR(CHILD_TOT.grandIdr)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── GRAND TOTAL GABUNGAN ── */}
      <section className="mb-6 rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-[#0d1a14] to-[#0A0F1A] p-4 md:p-5">
        <h3 className="text-sm font-bold font-mono text-emerald-300 mb-3">🏆🏆 GRAND TOTAL GABUNGAN — ALL FASE + AKUN ANAK</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] font-mono">
          <FinalStat label="Fase Utama ($)" value={`$${fmtUSD(TOT.grand)}`} sub={`${rows.length} cluster`} />
          <FinalStat label="Akun Anak ($)" value={`$${fmtUSD(CHILD_TOT.grand)}`} sub={`${nChildBorn} akun anak`} />
          <FinalStat label="🏆 Gabungan ($)" value={`$${fmtUSD(gabunganGrand)}`} accent />
          <FinalStat label="🏆 Gabungan (IDR)" value={`Rp${fmtIDR(gabunganIdr)}`} accent />
        </div>
      </section>

      {/* ── IRON RULES ── */}
      <section className="rounded-2xl border border-[#1a2332] bg-[#0A0F1A] p-4 md:p-5">
        <h3 className="text-sm font-bold font-mono text-white mb-3">⚖️ IRON RULES — TIDAK BISA DIGANGGU GUGAT</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono text-white/80">
          {[
            "WD WAJIB setiap hari trading — tidak ada hari tanpa WD.",
            "Zero injection dari luar — semua self-funding.",
            "Sabtu & Minggu LIBUR — hanya 20 hari trading per fase.",
            "Total alokasi HARUS = 100% (35+50+5+5+5).",
            "WD Pribadi 50% TIDAK BISA DIKURANGI untuk naikkan compound.",
            "Treasury HANYA untuk Akun Anak di ASET BERBEDA.",
            "Multi broker = KEAMANAN, bukan untuk naikkan return.",
            "ISOLASI TOTAL: Akun Anak runtuh ≠ Akun Utama terpengaruh.",
          ].map((rule, i) => (
            <div key={i} className="flex items-start gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
              <span className="text-emerald-400">✅</span>
              <span>{rule}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 pt-3 border-t border-[#0d1420] text-center text-[10px] font-mono text-white/25">
          © TANTE HEDON TRADING SYSTEM · TradingCenter.site · ROADMAP: How to Be Billionaire · 3 Fase + Akun Anak Complete 🏆 · Proyeksi, bukan jaminan hasil
        </div>
      </section>
    </>
  );
}

function InfoCard({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-[#1a2332] bg-[#0A0F1A] p-4">
      <div className="text-[10px] font-mono uppercase tracking-wider text-white/50">{label}</div>
      <div className="mt-1 text-lg font-bold font-mono text-white">{value}</div>
      {sub && <div className="mt-1 text-[10px] font-mono text-white/50">{sub}</div>}
    </div>
  );
}

function MiniStat({ label, value, accent }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${accent ? "border-violet-400/40 bg-violet-500/[0.08]" : "border-white/5 bg-white/[0.02]"}`}>
      <div className="text-[10px] font-mono uppercase tracking-wider text-white/50">{label}</div>
      <div className={`text-sm font-bold font-mono ${accent ? "text-violet-200" : "text-white"}`}>{value}</div>
    </div>
  );
}

function FinalStat({ label, value, sub, accent }) {
  return (
    <div className={`rounded-xl border p-3 ${accent ? "border-amber-500/30 bg-amber-500/[0.06]" : "border-[#1a2332] bg-white/[0.02]"}`}>
      <div className="text-[10px] font-mono uppercase tracking-wider text-white/50">{label}</div>
      <div className={`mt-1 text-sm md:text-base font-bold font-mono ${accent ? "text-amber-300" : "text-white"}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] font-mono text-white/50">{sub}</div>}
    </div>
  );
}
