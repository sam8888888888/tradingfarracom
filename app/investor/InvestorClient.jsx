"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";
import RiskTab from "@/components/RiskTab";

const inputCls =
  "w-full bg-[#05080F] border border-[#1a2332] rounded px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-600 focus:border-amber-600/50 outline-none";
const btnGold =
  "px-3 py-1.5 rounded text-xs font-bold font-mono border border-amber-500/60 text-amber-300 hover:bg-amber-600/20 transition";
const btnGreen =
  "px-3 py-1.5 rounded text-xs font-bold font-mono bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/40 transition";
const btnRed =
  "px-3 py-1.5 rounded text-xs font-bold font-mono bg-red-600/10 border border-red-500/50 text-red-300 hover:bg-red-600/30 transition";

function fmtUsd(n) {
  const v = Number(n) || 0;
  return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
}
function fmtMoney(n) {
  return `$${fmtUsd(n)}`;
}
function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
}

function Section({ title, children }) {
  return (
    <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-4">
      <div className="px-5 py-3 border-b border-[#1a2332]">
        <div className="text-xs font-bold tracking-widest font-mono text-amber-400">{title}</div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Kpi({ label, value, color = "text-white" }) {
  return (
    <div className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
      <div className={`text-lg font-mono font-bold ${color}`}>{value}</div>
      <div className="text-[10px] text-slate-400 uppercase tracking-wide mt-1">{label}</div>
    </div>
  );
}

// ── Grafik equity (SVG murni — tanpa library tambahan) ──
function EquityChart({ series, height = 120 }) {
  if (!series || series.length < 2) return null;
  const W = 560;
  const H = height;
  const pad = 6;
  const values = series.map((p) => Number(p.equity || p.balance || 0));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (W - pad * 2);
      const y = H - pad - ((v - min) / range) * (H - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const up = values[values.length - 1] >= values[0];
  const color = up ? "#34d399" : "#f87171";
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ background: "#080E1C", borderRadius: 8 }}>
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2" />
        <polygon points={`${pad},${H - pad} ${pts} ${W - pad},${H - pad}`} fill={color} opacity="0.08" />
      </svg>
      <div className="flex justify-between text-[10px] font-mono text-white/50 mt-1">
        <span>{series[0]?.date}</span>
        <span className={up ? "text-emerald-400" : "text-red-400"}>
          {up ? "▲" : "▼"} {fmtMoney(values[values.length - 1])}
        </span>
        <span>{series[series.length - 1]?.date}</span>
      </div>
    </div>
  );
}

// ── Export CSV (sederhana, bisa dibuka Excel) ──
function exportCsv(rows, filename) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════════════════
// DASHBOARD — admin/sekretaris: semua investor; investor: sendiri
// ═══════════════════════════════════════════════════════════
function DashboardView({ investors, role, me }) {
  const isInvestorRole = role === "investor";
  const list = isInvestorRole && me ? [me] : investors;
  const [detail, setDetail] = useState(null);

  const totalEquity = list.reduce((s, inv) => s + (inv.nav?.totalEquity || 0), 0);
  const totalDeposit = list.reduce((s, inv) => s + (inv.nav?.totalDeposit || 0), 0);
  const totalPnl = list.reduce((s, inv) => s + (inv.nav?.pnl || 0), 0);

  // FIX (25 Agu 2026, permintaan Boss — privasi & kesan):
  // - User investor TIDAK melihat "Daftar Investor" sama sekali.
  // - Pengelola: ringkasan angka tetap; tabel nama hanya jika ada data.
  // - Teks "Belum ada investor terdaftar" DIHAPUS — section kosong
  //   tidak dirender (tidak menimbulkan kesan tidak ada investor).
  return (
    <>
      {!isInvestorRole && (
        <Section title="Ringkasan Dana Investor (TERPISAH dari dana perusahaan)">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Kpi label="Total Investor" value={list.length} />
            <Kpi label="Total Equity Investor" value={fmtMoney(totalEquity)} color="text-emerald-400" />
            <Kpi label="Total Modal Masuk" value={fmtMoney(totalDeposit)} />
            <Kpi label="Total Profit Investor" value={`${totalPnl >= 0 ? "+" : ""}${fmtMoney(totalPnl)}`} color={totalPnl >= 0 ? "text-emerald-400" : "text-red-400"} />
          </div>
        </Section>
      )}

      {isInvestorRole && me && (
        <Section title={`💰 Portofolio Anda — ${me.name}`}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <Kpi label="Equity Anda" value={fmtMoney(me.nav?.totalEquity)} color="text-emerald-400" />
            <Kpi label="Profit / Rugi" value={`${me.nav?.pnl >= 0 ? "+" : ""}${fmtMoney(me.nav?.pnl)}`} color={me.nav?.pnl >= 0 ? "text-emerald-400" : "text-red-400"} />
            <Kpi label="NAV" value={fmtMoney(me.nav?.nav)} />
            <Kpi label="Akun Di-assign" value={me.accounts?.length || 0} />
          </div>
          {(!me.accounts || me.accounts.length === 0) && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 text-[11px] font-mono text-amber-300">
              ⚠️ Belum ada akun di-assign ke Anda — hubungi pengelola untuk mengaktifkan akun trading Anda.
            </div>
          )}
        </Section>
      )}

      {isInvestorRole && (
        <Section title="Akun Trading Saya">
          {(me?.accounts || []).length === 0 ? (
            <p className="text-white/50 text-xs font-mono py-4">Data akun akan muncul setelah pengelola meng-assign akun ke Anda.</p>
          ) : (
            <>
                <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 border-b border-[#1a2332]">
                      <th className="py-2 pr-3">Akun</th>
                      <th className="py-2 pr-3">Alokasi</th>
                      <th className="py-2 pr-3">Balance</th>
                      <th className="py-2 pr-3">Equity</th>
                      <th className="py-2 pr-3">P/L Hari Ini</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(me?.accounts || []).map((acc) => (
                      <tr key={acc.accountId} className="border-b border-[#121a28]">
                        <td className="py-2 pr-3 text-white/70">
                          #{acc.accountId}
                          {acc.demo && <span className="ml-1 text-[10px] text-amber-400/70">(demo)</span>}
                        </td>
                        <td className="py-2 pr-3 text-amber-400">{acc.pct != null ? acc.pct + "%" : "—"}</td>
                        <td className="py-2 pr-3">{fmtMoney(acc.balance)}</td>
                        <td className="py-2 pr-3 text-emerald-400">{fmtMoney(acc.equity)}</td>
                        <td className={`py-2 pr-3 ${acc.floating >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {acc.floating >= 0 ? "+" : ""}
                          {fmtMoney(acc.floating)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {(me?.accounts || []).map((acc) =>
                  acc.series && acc.series.length > 1 ? (
                    <div key={acc.accountId} className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
                      <div className="text-[10px] font-mono text-white/50 mb-1">Equity Curve — Akun #{acc.accountId}</div>
                      <EquityChart series={acc.series} />
                    </div>
                  ) : null
                )}
              </div>
            </>
          )}
        </Section>
      )}

      {!isInvestorRole && list.length > 0 && (
        <Section title="Daftar Investor">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-white/50 border-b border-[#1a2332]">
                  <th className="py-2 pr-3">Investor</th>
                  <th className="py-2 pr-3">Curr</th>
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2 pr-3">Akun</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2 pr-3">Equity</th>
                  <th className="py-2 pr-3">P/L Hari Ini</th>
                  <th className="py-2 pr-3">Max DD</th>
                  <th className="py-2 pr-3">NAV</th>
                  <th className="py-2">Status</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((inv) =>
                  (inv.accounts || []).map((acc, i) => (
                    <tr key={inv.id + acc.accountId} className="border-b border-[#121a28]">
                      {i === 0 && (
                        <td className="py-2 pr-3 text-white" rowSpan={Math.max(inv.accounts?.length || 1, 1)}>
                          <div className="font-bold">{inv.name}</div>
                          <div className="text-white/50 text-[10px]">{inv.email || inv.username}</div>
                          {inv.demo && <span className="text-[10px] text-amber-400/70">DEMO</span>}
                        </td>
                      )}
                      {i === 0 && (
                        <td className="py-2 pr-3 text-amber-400/90 text-[11px]">{inv.currency || "USD"}</td>
                      )}
                      {i === 0 && (
                        <td className="py-2 pr-3 text-white/50 text-[11px]">{inv.entity || "—"}</td>
                      )}
                      <td className="py-2 pr-3 text-white/70">
                        #{acc.accountId}
                        {acc.demo && <span className="ml-1 text-[10px] text-amber-400/70">(demo)</span>}
                      </td>
                      <td className="py-2 pr-3">{fmtMoney(acc.balance)}</td>
                      <td className="py-2 pr-3 text-emerald-400">{fmtMoney(acc.equity)}</td>
                      <td className={`py-2 pr-3 ${acc.floating >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {acc.floating >= 0 ? "+" : ""}
                        {fmtMoney(acc.floating)}
                      </td>
                      <td className="py-2 pr-3 text-amber-400">{acc.maxDrawdownPct != null ? acc.maxDrawdownPct.toFixed(1) + "%" : "—"}</td>
                      <td className="py-2 pr-3 text-white">{fmtMoney(inv.nav?.nav)}</td>
                      <td className="py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${inv.active ? "bg-emerald-900/40 text-emerald-400" : "bg-red-900/40 text-red-400"}`}>
                          {inv.active ? "AKTIF" : "NONAKTIF"}
                        </span>
                      </td>
                      {i === 0 && (
                        <td className="py-2" rowSpan={Math.max(inv.accounts?.length || 1, 1)}>
                          <button onClick={() => setDetail(inv)} className="border border-sky-500/50 text-sky-300 hover:bg-sky-600/20 px-2 py-0.5 rounded text-[10px] font-mono">
                            👁 Detail
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {detail && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setDetail(null)}>
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-white font-bold font-mono text-sm">👁 Detail Investor — {detail.name}</div>
                <div className="text-[10px] font-mono text-white/50">{detail.email || detail.username} {detail.demo ? "· DEMO" : ""}</div>
              </div>
              <button onClick={() => setDetail(null)} className="text-white/50 hover:text-white text-lg">✕</button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <Kpi label="Total Equity" value={fmtMoney(detail.nav?.totalEquity)} color="text-emerald-400" />
              <Kpi label="NAV" value={fmtMoney(detail.nav?.nav)} />
              <Kpi label="Modal Masuk" value={fmtMoney(detail.nav?.totalDeposit)} />
              <Kpi label="Profit / Rugi" value={`${detail.nav?.pnl >= 0 ? "+" : ""}${fmtMoney(detail.nav?.pnl)}`} color={detail.nav?.pnl >= 0 ? "text-emerald-400" : "text-red-400"} />
            </div>

            {(detail.accounts || []).map((acc) => (
              <div key={acc.accountId} className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3 mb-3">
                <div className="flex justify-between text-[10px] font-mono text-white/50 mb-1">
                  <span>Akun #{acc.accountId}</span>
                  <span>Balance {fmtMoney(acc.balance)} · Equity {fmtMoney(acc.equity)}</span>
                </div>
                {acc.series && acc.series.length > 1 && <EquityChart series={acc.series} />}
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
                <div className="text-[10px] font-mono text-emerald-400 mb-2">💰 Deposit ({detail.ledger?.deposits?.length || 0})</div>
                {(detail.ledger?.deposits || []).slice(-5).map((d) => (
                  <div key={d.id} className="text-[10px] font-mono text-white/60 flex justify-between py-0.5">
                    <span>{fmtDate(d.date)}</span>
                    <span className="text-emerald-400">+{fmtMoney(d.amount)}</span>
                  </div>
                ))}
              </div>
              <div className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
                <div className="text-[10px] font-mono text-red-400 mb-2">💸 Withdrawal ({detail.ledger?.withdrawals?.length || 0})</div>
                {(detail.ledger?.withdrawals || []).slice(-5).map((w) => (
                  <div key={w.id} className="text-[10px] font-mono text-white/60 flex justify-between py-0.5">
                    <span>{fmtDate(w.date)}</span>
                    <span className={w.status === "done" ? "text-red-400" : "text-amber-400"}>−{fmtMoney(w.amount)} {w.status === "done" ? "✅" : "⏳"}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════
// LAPORAN — per investor: ringkasan + export CSV
// ═══════════════════════════════════════════════════════════
function LaporanView({ investors, role, me }) {
  const list = role === "investor" && me ? [me] : investors;
  const [sel, setSel] = useState(list[0]?.id || "");
  const [sched, setSched] = useState(null);
  const [sMsg, setSMsg] = useState("");
  const [sending, setSending] = useState(false);

  const loadSched = async () => {
    try {
      const r = await fetch("/api/investors/schedule").then((res) => res.json());
      if (r.ok) setSched(r.schedule);
    } catch (e) {
      console.error("load schedule error", e);
    }
  };
  useEffect(() => {
    if (role !== "investor") loadSched();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const saveSched = async (updates) => {
    const r = await fetch("/api/investors/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", ...updates }),
    }).then((res) => res.json());
    if (r.ok) setSched(r.schedule);
    setSMsg(r.ok ? "✅ Jadwal tersimpan" : r.error || "❌ Gagal");
    setTimeout(() => setSMsg(""), 3000);
  };

  const sendNow = async () => {
    setSending(true);
    const r = await fetch("/api/investors/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send-now" }),
    }).then((res) => res.json());
    setSending(false);
    setSMsg(r.ok ? `✅ Terkirim: ${r.sent} investor (${r.skipped} dilewati — email kosong/SMTP)` : r.error || "❌ Gagal");
    setTimeout(() => setSMsg(""), 5000);
  };

  const inv = list.find((x) => x.id === sel) || list[0];

  const exportReport = () => {
    if (!inv) return;
    const rows = [
      ["LAPORAN INVESTOR", inv.name, inv.email],
      [],
      ["Akun", "Balance", "Equity", "P/L Hari Ini"],
      ...(inv.accounts || []).map((a) => [a.accountId, a.balance, a.equity, a.floating]),
      [],
      ["Total Equity", inv.nav?.totalEquity || 0],
      ["Total Deposit", inv.nav?.totalDeposit || 0],
      ["Total Withdrawal", inv.nav?.totalWithdrawal || 0],
      ["NAV", inv.nav?.nav || 0],
      ["Profit / Rugi", inv.nav?.pnl || 0],
    ];
    exportCsv(rows, `laporan_investor_${(inv.name || "x").replace(/\s+/g, "_").toLowerCase()}.csv`);
  };

  if (!inv) {
    return (
      <Section title="Laporan Investor">
        <p className="text-white/50 text-xs font-mono py-4">Laporan akan tersedia setelah investor terdaftar dan akun di-assign.</p>
      </Section>
    );
  }

  return (
    <>
      {role !== "investor" && (
        <Section title="📅 Laporan Terjadwal Investor — PDF Bulanan Otomatis">
          {sMsg && <div className="text-[11px] font-mono text-emerald-400 mb-3">{sMsg}</div>}
          {sched ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[10px] text-white/50 font-mono mb-1">Status</label>
                <button
                  onClick={() => saveSched({ enabled: !sched.enabled })}
                  className={`px-4 py-1.5 rounded text-xs font-bold font-mono transition ${sched.enabled ? "bg-emerald-600 text-white hover:bg-emerald-500" : "bg-white/10 text-white/70 hover:bg-white/20"}`}
                >
                  {sched.enabled ? "🟢 AKTIF" : "⚪ NONAKTIF"}
                </button>
              </div>
              <div>
                <label className="block text-[10px] text-white/50 font-mono mb-1">Kirim tiap tanggal (1–28)</label>
                <input type="number" min="1" max="28" defaultValue={sched.dayOfMonth} onBlur={(e) => saveSched({ dayOfMonth: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className="block text-[10px] text-white/50 font-mono mb-1">Jam (GMT+8 — zona server)</label>
                <input type="number" min="0" max="23" defaultValue={sched.hourMyt} onBlur={(e) => saveSched({ hourMyt: e.target.value })} className={inputCls} />
              </div>
            </div>
          ) : (
            <p className="text-white/50 text-xs font-mono">Memuat jadwal...</p>
          )}
          {sched && (
            <p className="text-[10px] text-white/50 font-mono mt-2">
              ⏰ {String(sched.hourMyt).padStart(2, "0")}:00 MYT (GMT+8) = {String((sched.hourMyt + 7) % 24).padStart(2, "0")}:00 WIB — PDF dikirim otomatis ke email masing-masing investor (investor tanpa email dilewati).
              {sched.lastSentAt && <> · Terakhir terkirim: {fmtDate(sched.lastSentAt)}</>}
            </p>
          )}
          <div className="mt-3">
            <button onClick={sendNow} disabled={sending} className={btnGreen}>
              {sending ? "⏳ Mengirim..." : "📤 Kirim Sekarang (ke semua investor)"}
            </button>
            <span className="text-[10px] text-white/50 font-mono ml-3">Butuh SMTP aktif (Settings → Email/SMTP) agar email terkirim.</span>
          </div>
        </Section>
      )}

      <Section title="Pilih Investor">
        <select value={sel} onChange={(e) => setSel(e.target.value)} className={inputCls + " max-w-xs"}>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({x.username})
            </option>
          ))}
        </select>
      </Section>

      <Section title={`📄 Laporan — ${inv.name}`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <Kpi label="Total Equity" value={fmtMoney(inv.nav?.totalEquity)} color="text-emerald-400" />
          <Kpi label="NAV" value={fmtMoney(inv.nav?.nav)} />
          <Kpi label="Modal Masuk" value={fmtMoney(inv.nav?.totalDeposit)} />
          <Kpi label="Profit / Rugi" value={`${inv.nav?.pnl >= 0 ? "+" : ""}${fmtMoney(inv.nav?.pnl)}`} color={inv.nav?.pnl >= 0 ? "text-emerald-400" : "text-red-400"} />
        </div>
        <p className="text-[11px] text-white/50 font-mono mb-4">
          Laporan mencakup hanya akun yang di-assign ke investor ini — data terisolasi, tidak bercampur dengan investor lain atau dana perusahaan.
        </p>
        {(inv.accounts || []).map((acc) =>
          acc.series && acc.series.length > 1 ? (
            <div key={acc.accountId} className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3 mb-3">
              <div className="text-[10px] font-mono text-white/50 mb-1">Equity Curve — Akun #{acc.accountId}</div>
              <EquityChart series={acc.series} />
            </div>
          ) : null
        )}
        <button onClick={exportReport} className={btnGold}>
          ⬇️ Export CSV
        </button>
        <button
          onClick={async () => {
            const res = await fetch(`/api/investors/factsheet?investorId=${inv.id}`);
            if (!res.ok) return setSMsg("Gagal membuat fact sheet");
            const blob = await res.blob();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `factsheet_${inv.name.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}.pdf`;
            a.click();
          }}
          className="px-3 py-1.5 rounded text-[10px] font-mono font-bold bg-violet-600/25 border border-violet-500/50 text-violet-300 hover:bg-violet-600/40"
        >
          📊 Fact Sheet (1 hlm)
        </button>
        <button
          onClick={async () => {
            const res = await fetch(`/api/investors/pdf?investorId=${inv.id}`);
            if (!res.ok) return alert("Gagal membuat PDF");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `laporan_investor_${(inv.username || "x").toLowerCase()}.pdf`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className={btnGreen + " ml-2"}
        >
          📄 Download PDF
        </button>
        <span className="text-[10px] text-white/50 font-mono ml-3">PDF investor-grade: KPI, rincian akun, kurva ekuitas, footer nama pengelola.</span>
      </Section>
    </>
  );
}

// ═══════════════════════════════════════════════════════════
// MANAJEMEN — admin: CRUD investor + assign akun
// ═══════════════════════════════════════════════════════════
function ManajemenView({ investors, reload, brokers }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // FIX (25 Agu 2026, #6 multi-currency & multi-entity):
  const [currency, setCurrency] = useState("USD");
  const [entity, setEntity] = useState("");
  const [msg, setMsg] = useState("");
  const [assignFor, setAssignFor] = useState("");
  const [assignAcc, setAssignAcc] = useState("");
  const [assignPct, setAssignPct] = useState("100");

  const api = async (body) => {
    const res = await fetch("/api/investors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    setMsg(j.error || (j.ok ? "✅ Berhasil" : "❌ Gagal"));
    if (j.ok) reload();
    setTimeout(() => setMsg(""), 3000);
  };

  const addInvestor = () => {
    if (!username) return setMsg("Username wajib");
    if (password.length < 8) return setMsg("Password minimal 8 karakter");
    api({ action: "create", name: name || username, email, username, password, currency, entity });
    setName(""); setEmail(""); setUsername(""); setPassword("");
  };

  const toggleActive = (inv) => api({ action: "update", id: inv.id, active: !inv.active });
  const delInvestor = (inv) => {
    if (window.confirm(`Hapus investor "${inv.name}"? Data terkait ikut terhapus.`)) api({ action: "delete", id: inv.id });
  };
  const doAssign = () => {
    if (!assignFor || !assignAcc) return setMsg("Pilih investor & akun");
    const pct = Number(assignPct);
    if (!pct || pct < 1 || pct > 100) return setMsg("Persen alokasi 1–100");
    api({ action: "assign", id: assignFor, accountId: assignAcc, pct });
    setAssignAcc(""); setAssignPct("100");
  };
  const doUnassign = (invId, accId) => api({ action: "unassign", id: invId, accountId: accId });
  const doUpdatePct = (invId, accId, pct) => {
    const p = Number(pct);
    if (!p || p < 1 || p > 100) return setMsg("Persen alokasi 1–100");
    api({ action: "update-allocation", id: invId, accountId: accId, pct: p });
  };

  return (
    <>
      {msg && <div className="text-[11px] font-mono text-emerald-400 mb-3">{msg}</div>}

      <Section title="➕ Tambah Investor Baru (otomatis buat akun login)">
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2 mb-2">
          <input className={inputCls} placeholder="Nama (mis. Budi Santoso)" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={inputCls} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={inputCls} placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className={inputCls} type="password" placeholder="Password (min 8)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <select className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="USD">$ USD</option>
            <option value="EUR">€ EUR</option>
            <option value="SGD">S$ SGD</option>
            <option value="MYR">RM MYR</option>
            <option value="IDR">Rp IDR</option>
            <option value="GBP">£ GBP</option>
          </select>
          <input className={inputCls} placeholder="Entity (mis. PT Maju Jaya)" value={entity} onChange={(e) => setEntity(e.target.value)} />
          <button onClick={addInvestor} className="px-3 py-2 rounded text-xs font-mono font-bold bg-amber-600/25 border border-amber-500/50 text-amber-300 hover:bg-amber-600/40">
            + Tambah
          </button>
        </div>
        <p className="text-[10px] font-mono text-white/50">
          Currency: mata uang laporan investor (angka otomatis dikonversi dari USD). Entity: label badan hukum untuk konsolidasi multi-entity.
        </p>
        <p className="text-[10px] text-white/50 font-mono mt-2">
          Investor langsung bisa login dengan username &amp; password ini (role investor). Setelah dibuat, assign akun trading-nya di bawah.
        </p>
      </Section>

      <Section title="👥 Daftar Investor & Assign Akun">
        {investors.length === 0 ? (
          <p className="text-white/50 text-xs font-mono py-3">Belum ada investor.</p>
        ) : (
          <div className="space-y-3">
            {investors.map((inv) => (
              <div key={inv.id} className="bg-[#080E1C] border border-[#0F1E36] rounded-lg p-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <span className="text-xs font-bold font-mono text-white">{inv.name}</span>
                    <span className="text-[10px] text-white/50 font-mono ml-2">{inv.email || inv.username}</span>
                    {inv.demo && <span className="ml-2 text-[10px] text-amber-400/70">DEMO</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => toggleActive(inv)} className={inv.active ? btnGreen : btnGold}>
                      {inv.active ? "🟢 AKTIF" : "⚪ NONAKTIF"}
                    </button>
                    <button onClick={() => delInvestor(inv)} className={btnRed}>
                      🗑 Hapus
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] text-white/50 font-mono">Akun (alokasi):</span>
                  {(inv.allocations || []).length === 0 && <span className="text-[10px] text-amber-400/80 font-mono">Belum ada akun di-assign</span>}
                  {(inv.allocations || []).map((alloc) => (
                    <span key={alloc.accountId} className="inline-flex items-center gap-1 bg-[#0A0F1A] border border-[#1a2332] rounded px-2 py-0.5 text-[10px] font-mono text-white/80">
                      #{alloc.accountId}
                      <input
                        type="number" min="1" max="100" defaultValue={alloc.pct}
                        onBlur={(e) => doUpdatePct(inv.id, alloc.accountId, e.target.value)}
                        className="w-12 bg-[#05080F] border border-[#1a2332] rounded px-1 py-0 text-[10px] font-mono text-amber-300 text-center focus:outline-none focus:border-amber-600/50"
                        title="Ubah persen alokasi (1–100)"
                      />
                      <span className="text-white/50">%</span>
                      <button onClick={() => doUnassign(inv.id, alloc.accountId)} className="text-red-400 hover:text-red-300" title="Lepas akun">
                        ✕
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1 ml-2">
                    <select value={assignFor === inv.id ? assignAcc : ""} onChange={(e) => { setAssignFor(inv.id); setAssignAcc(e.target.value); }} className={inputCls + " max-w-[180px]"}>
                      <option value="">+ Assign akun…</option>
                      {(brokers || []).map((b) => (
                        <option key={b.id} value={b.id}>
                          #{b.id} · {b.label} · {b.regionLabel || b.region}
                        </option>
                      ))}
                    </select>
                    {assignFor === inv.id && assignAcc && (
                      <>
                        <input type="number" min="1" max="100" value={assignPct} onChange={(e) => setAssignPct(e.target.value)} className={inputCls + " w-16"} title="Persen alokasi" />
                        <span className="text-[10px] text-white/50">%</span>
                        <button onClick={doAssign} className={btnGold}>
                          ✔
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-white/25 font-mono mt-1">
                  Satu akun bisa dibagi ke beberapa investor (total ≤ 100% — sisanya milik pengelola). Equity/P/L investor = nilai akun × persen alokasi.
                </p>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

// ═══════════════════════════════════════════════════════════
// AKUNTANSI — admin: deposit / withdraw / NAV per investor
// ═══════════════════════════════════════════════════════════
function AkuntansiView({ investors, reload }) {
  const [sel, setSel] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [mode, setMode] = useState("deposit"); // deposit | withdraw

  const inv = investors.find((x) => x.id === sel);
  const ledger = inv?.ledger;

  const api = async (body) => {
    const res = await fetch("/api/investors/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    setMsg(j.error || (j.ok ? "✅ Tersimpan" : "❌ Gagal"));
    if (j.ok) reload();
    setTimeout(() => setMsg(""), 3000);
  };

  const submit = () => {
    if (!sel) return setMsg("Pilih investor");
    const amt = Number(amount);
    if (!amt || amt <= 0) return setMsg("Jumlah tidak valid");
    api({ action: mode, investorId: sel, amount: amt, note });
    setAmount(""); setNote("");
  };

  return (
    <>
      {msg && <div className="text-[11px] font-mono text-emerald-400 mb-3">{msg}</div>}

      <Section title="Pilih Investor">
        <select value={sel} onChange={(e) => setSel(e.target.value)} className={inputCls + " max-w-xs"}>
          <option value="">— Pilih investor —</option>
          {investors.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({x.username})
            </option>
          ))}
        </select>
      </Section>

      {inv && (
        <>
          <Section title={`NAV — ${inv.name}`}>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Kpi label="Equity Akun" value={fmtMoney(inv.nav?.totalEquity)} color="text-emerald-400" />
              <Kpi label="Total Deposit" value={fmtMoney(inv.nav?.totalDeposit)} />
              <Kpi label="Total Withdraw" value={fmtMoney(inv.nav?.totalWithdrawal)} />
              <Kpi label="NAV" value={fmtMoney(inv.nav?.nav)} />
              <Kpi label="Profit / Rugi" value={`${inv.nav?.pnl >= 0 ? "+" : ""}${fmtMoney(inv.nav?.pnl)}`} color={inv.nav?.pnl >= 0 ? "text-emerald-400" : "text-red-400"} />
            </div>
            <p className="text-[10px] text-white/50 font-mono mt-2">
              NAV = equity akun + deposit − withdrawal (dana investor terpisah dari Vault perusahaan).
            </p>
          </Section>

          <Section title="💾 Catat Transaksi Dana Investor">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <select value={mode} onChange={(e) => setMode(e.target.value)} className={inputCls}>
                <option value="deposit">💰 Deposit (dana masuk)</option>
                <option value="withdraw">💸 Withdrawal (dana keluar)</option>
              </select>
              <input className={inputCls} type="number" placeholder="Jumlah (USD)" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <input className={inputCls + " md:col-span-2"} placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button onClick={submit} className={mode === "deposit" ? btnGreen : btnGold}>
                {mode === "deposit" ? "💾 Record Deposit" : "💸 Record Withdraw"}
              </button>
            </div>
          </Section>

          <Section title="📒 Riwayat Deposit">
            {(!ledger?.deposits || ledger.deposits.length === 0) ? (
              <p className="text-white/50 text-[11px] font-mono">Belum ada deposit.</p>
            ) : (
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-[10px] uppercase text-white/50 border-b border-[#1a2332]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Jumlah</th>
                    <th className="py-2">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {(ledger.deposits || []).map((d) => (
                    <tr key={d.id} className="border-b border-[#121a28]">
                      <td className="py-2 pr-3 text-white/60">{fmtDate(d.date)}</td>
                      <td className="py-2 pr-3 text-emerald-400">+{fmtMoney(d.amount)}</td>
                      <td className="py-2 text-white/60">{d.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section title="💸 Riwayat Withdrawal">
            {(!ledger?.withdrawals || ledger.withdrawals.length === 0) ? (
              <p className="text-white/50 text-[11px] font-mono">Belum ada penarikan.</p>
            ) : (
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-[10px] uppercase text-white/50 border-b border-[#1a2332]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Jumlah</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(ledger.withdrawals || []).map((w) => (
                    <tr key={w.id} className="border-b border-[#121a28]">
                      <td className="py-2 pr-3 text-white/60">{fmtDate(w.date)}</td>
                      <td className="py-2 pr-3 text-red-400">−{fmtMoney(w.amount)}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${w.status === "done" ? "bg-emerald-900/40 text-emerald-400" : "bg-amber-900/40 text-amber-400"}`}>
                          {w.status === "done" ? "✅ DONE" : "⏳ PENDING"}
                        </span>
                      </td>
                      <td className="py-2">
                        {w.status === "pending" ? (
                          <button onClick={() => api({ action: "mark_done", investorId: inv.id, wdId: w.id })} className={btnGreen + " !py-0.5"}>
                            ✅ Tandai Done
                          </button>
                        ) : (
                          <button onClick={() => api({ action: "revert", investorId: inv.id, wdId: w.id })} className="border border-slate-700 text-slate-500 hover:text-amber-400 px-2 py-0.5 rounded-md text-[10px] font-mono" title="Kembalikan ke pending">
                            ↩
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════
export default function InvestorClient({ role }) {
  const [tab, setTab] = useState("dashboard");
  const [investors, setInvestors] = useState([]);
  const [me, setMe] = useState(null);
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      if (role === "investor") {
        const m = await fetch("/api/investors/me").then((r) => r.json());
        setMe(m.ok ? m.investor : null);
      } else {
        const r = await fetch("/api/investors").then((res) => res.json());
        setInvestors(r.investors || []);
      }
      const b = await fetch("/api/brokers/status").then((r) => r.json()).catch(() => ({}));
      setBrokers(b.brokers || b.data || []);
    } catch (e) {
      console.error("load investor error", e);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const tabs = [
    { key: "dashboard", label: "📊 Dashboard" },
    { key: "laporan", label: "📄 Laporan" },
    { key: "risiko", label: "📉 Risiko" },
    ...(role === "investor" ? [] : [{ key: "manajemen", label: "👥 Manajemen" }, { key: "akuntansi", label: "🏦 Akuntansi" }]),
  ];

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F]">
      <Sidebar role={role} />
      <div className="px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl md:text-2xl font-bold font-mono text-white">🏦 Investor Center</h1>
            <p className="text-[11px] font-mono text-white/50 mt-1">
              Pengelolaan dana investor terpisah dari dana perusahaan — performa, laporan, manajemen &amp; akuntansi per investor
            </p>
            {role === "investor" && me ? (
              <p className="text-[11px] font-mono text-amber-400/80 mt-1">
                👋 Halo, {me.name} — ini portofolio Anda
              </p>
            ) : (
              <p className="text-[10px] font-mono text-white/25 mt-1">
                Data terisolasi per investor · pembukuan terpisah (investorLedger) · akses sesuai peran
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-1 rounded bg-emerald-900/40 border border-emerald-600/40 text-emerald-400 text-[10px] font-mono font-bold">
              ● LIVE
            </span>
            <span className={`px-2 py-1 rounded border text-[10px] font-mono font-bold ${
              role === "admin" ? "bg-amber-900/40 border-amber-600/40 text-amber-300" :
              role === "sekretaris" ? "bg-sky-900/40 border-sky-600/40 text-sky-300" :
              role === "investor" ? "bg-violet-900/40 border-violet-600/40 text-violet-300" :
              "bg-white/5 border-white/10 text-white/60"
            }`}>
              {role === "admin" ? "👑 ADMIN" : role === "sekretaris" ? "🗂 SEKRETARIS" : role === "investor" ? "💎 INVESTOR" : "👁 GUEST"}
            </span>
            <span className="text-[10px] font-mono text-white/50 hidden sm:inline">
              {new Date().toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex flex-wrap gap-2 mb-5">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded text-xs font-bold font-mono transition ${
                tab === t.key ? "bg-amber-600/30 border border-amber-500/60 text-amber-300" : "bg-white/5 border border-white/10 text-white/60 hover:bg-white/10"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-white/50 text-sm font-mono py-16 text-center">Memuat data investor...</p>
        ) : (
          <>
            {tab === "dashboard" && <DashboardView investors={investors} role={role} me={me} />}
            {tab === "laporan" && <LaporanView investors={investors} role={role} me={me} />}
            {tab === "risiko" && <RiskTab role={role} />}
            {tab === "manajemen" && <ManajemenView investors={investors} reload={load} brokers={brokers} />}
            {tab === "akuntansi" && <AkuntansiView investors={investors} reload={load} />}
          </>
        )}
      </div>
      <GlobalFooter />
    </div>
  );
}
