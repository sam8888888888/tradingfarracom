"use client";
/**
 * app/insight/InsightClient.jsx — MENU BARU "Insight" (5 Des 2026)
 * =================================================================
 * Fitur #1 (P&L Explain) dan #5 (Komentar AI) dari riset dashboard
 * hedge fund. Tab #2 Simulasi, #3 VaR, #4 Stress Test menyusul di
 * halaman yang sama. TIDAK menyentuh halaman lama.
 */
import { useCallback, useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";

const TABS = [
  { id: "explain", label: "📊 P&L Explain" },
  { id: "comment", label: "💬 Komentar AI" },
];

const money = (v) => {
  const x = Number(v) || 0;
  return `${x >= 0 ? "+" : "-"}$${Math.abs(x).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
};
const moneyRaw = (v) => {
  const x = Number(v) || 0;
  return `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
};
// umur data akun: menit → jam → hari (bukan "2457 JAM")
const ageText = (m) =>
  m == null
    ? "?"
    : m < 60
    ? `${m} MNT`
    : m < 48 * 60
    ? `${Math.round(m / 60)} JAM`
    : `${Math.round(m / 1440)} HARI`;

function Card({ title, subtitle, children }) {
  return (
    <div className="bg-[#080C14] border border-[#1a2332] rounded-lg p-4">
      <h2 className="text-white font-bold font-mono text-sm mb-0.5">{title}</h2>
      {subtitle ? (
        <p className="text-white/40 text-[11px] font-mono mb-3">{subtitle}</p>
      ) : (
        <div className="mb-3" />
      )}
      {children}
    </div>
  );
}

function BarRow({ name, value, max, count }) {
  const w = max > 0 ? Math.min(100, (Math.abs(value) / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="w-32 shrink-0 truncate text-white/70 text-[11px] font-mono" title={name}>
        {name}
      </div>
      <div className="flex-1 h-3 bg-[#0d1420] rounded overflow-hidden">
        <div
          className={`h-full rounded ${value >= 0 ? "bg-emerald-500/70" : "bg-red-500/70"}`}
          style={{ width: `${w}%` }}
        />
      </div>
      <div
        className={`w-24 shrink-0 text-right text-[11px] font-mono ${value >= 0 ? "text-emerald-400" : "text-red-400"}`}
      >
        {money(value)}
      </div>
      <div className="w-8 shrink-0 text-right text-white/30 text-[10px] font-mono">{count}</div>
    </div>
  );
}

function BreakdownCard({ title, subtitle, rows }) {
  const max = rows.length ? Math.max(...rows.map((r) => Math.abs(r.tpl))) : 0;
  return (
    <Card title={title} subtitle={subtitle}>
      {rows.map((r) => (
        <BarRow key={r.name} name={r.name} value={r.tpl} max={max} count={r.count} />
      ))}
    </Card>
  );
}

export default function InsightClient({ role }) {
  const [tab, setTab] = useState("explain");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setErr("");
    fetch("/api/insight")
      .then((r) => r.json())
      .then((d) => (d.ok ? setData(d) : setErr(d.message || "Gagal memuat data")))
      .catch(() => setErr("Gagal terhubung ke server"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;
  const c = data?.commentary;

  // urutan waterfall "kenapa P&L hari ini segini"
  const waterfall = t
    ? [
        { k: "Realized (kotor)", v: t.realized },
        { k: "− Spread", v: -t.spread },
        { k: "− Komisi", v: -t.commission },
        { k: "− Swap", v: -t.swap },
        { k: "− Slippage", v: -t.slippage },
        { k: "= Net realized", v: t.netRealized, bold: true },
        { k: "+ Floating posisi (belum terealisasi)", v: t.floating },
        { k: "= Net realized + floating", v: t.netWithFloat, bold: true },
        { k: "= Total P/L hari ini (Σ tpl EA)", v: t.totalTpl, bold: true },
      ]
    : [];

  const hist = data?.history || [];
  const histMax = hist.length ? Math.max(...hist.map((h) => Math.abs(h.pnl)), 1) : 1;

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F] flex flex-col">
      <Sidebar role={role} />
      <main className="flex-1 w-full">
        {/* header */}
        <div className="border-b border-[#1a2332] bg-[#080C14]">
          <div className="px-4 md:px-6 pt-4 pb-3 max-w-7xl mx-auto w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-white text-lg md:text-xl font-bold font-mono mb-1">Insight</h1>
                <p className="text-white/50 text-[11px] font-mono">
                  Kenapa P&L bergerak + komentar laporan otomatis. Semua angka dari data live EA.
                </p>
              </div>
              <button
                onClick={load}
                className="text-[11px] font-mono px-3 py-1.5 rounded border border-[#1a2332] text-white/70 hover:text-white hover:border-cyan-600"
              >
                ↻ Muat ulang
              </button>
            </div>
            {/* tab bar */}
            <div className="flex gap-1 mt-3">
              {TABS.map((tb) => (
                <button
                  key={tb.id}
                  onClick={() => setTab(tb.id)}
                  className={`text-[11px] md:text-xs font-mono px-3 py-1.5 rounded-t border-b-2 ${
                    tab === tb.id
                      ? "border-cyan-500 bg-[#0d1420] text-white"
                      : "border-transparent text-white/45 hover:text-white/80"
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* konten */}
        <div className="px-4 md:px-6 py-4 max-w-7xl mx-auto w-full flex-1">
          {err ? (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-300 text-xs font-mono">
              {err}
            </div>
          ) : !data ? (
            <div className="text-white/40 text-xs font-mono">Memuat…</div>
          ) : tab === "explain" ? (
            <>
            {t.liveCount === 0 && (
              <div className="mb-4 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 text-amber-200 text-[12px] font-mono">
                ⚠ Belum ada data live — EA tidak mengirim data saat ini. Angka di bawah adalah
                data terakhir tersimpan ({t.dataCount} akun terdaftar, semua dalam status basi).
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* waterfall */}
              <Card
                title="Kenapa P&L hari ini segini?"
                subtitle={`${t.liveCount} akun live · ${t.staleCount} data basi · disusun ${new Date(data.generatedAt).toLocaleTimeString("id-ID")}`}
              >
                {waterfall.map((row) => (
                  <div
                    key={row.k}
                    className={`flex justify-between py-1 border-b border-[#111a28] last:border-0 ${
                      row.bold ? "text-white font-bold" : "text-white/65"
                    } text-[12px] font-mono`}
                  >
                    <span>{row.k}</span>
                    <span className={row.v >= 0 ? "text-emerald-400" : "text-red-400"}>
                      {money(row.v)}
                    </span>
                  </div>
                ))}
                <p className="text-white/30 text-[10px] font-mono mt-2">
                  Realized = laporan riil EA (tplc). Floating ditampilkan terpisah karena belum
                  terealisasi — Total P/L (Σ tpl) mengikuti angka halaman Risk, jadi kedua baris
                  akhir boleh berbeda.
                </p>
              </Card>

              {/* ringkasan angka */}
              <Card title="Ringkasan" subtitle="Arah hari ini + kontributor">
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-[#0d1420] rounded p-2 text-center">
                    <div className={`text-lg font-bold font-mono ${t.totalTpl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {moneyRaw(t.totalTpl)}
                    </div>
                    <div className="text-white/40 text-[10px] font-mono">TOTAL P/L</div>
                  </div>
                  <div className="bg-[#0d1420] rounded p-2 text-center">
                    <div className="text-white text-lg font-bold font-mono">{t.profitAcc}</div>
                    <div className="text-white/40 text-[10px] font-mono">AKUN UNTUNG</div>
                  </div>
                  <div className="bg-[#0d1420] rounded p-2 text-center">
                    <div className="text-white text-lg font-bold font-mono">{t.lossAcc}</div>
                    <div className="text-white/40 text-[10px] font-mono">AKUN RUGI</div>
                  </div>
                </div>
                <div className="text-[11px] font-mono space-y-1">
                  <div className="flex justify-between text-white/60">
                    <span>Penyumbang terbesar</span>
                    <span className="text-emerald-400">
                      {data.top[0] ? `${data.top[0].label} ${money(data.top[0].tpl)}` : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Penekan terbesar</span>
                    <span className="text-red-400">
                      {data.bottom[0] ? `${data.bottom[0].label} ${money(data.bottom[0].tpl)}` : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Drawdown tertinggi</span>
                    <span className="text-white/80">
                      {t.maxDdAcc || "—"} {t.maxDd}%
                    </span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Margin terendah</span>
                    <span className="text-white/80">
                      {t.minMarginAcc || "—"}{" "}
                      {t.minMargin == null ? "" : t.minMargin > 0 ? `${t.minMargin}%` : "0% (tanpa posisi)"}
                    </span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Rata-rata 5 hari</span>
                    <span className={data.avg5 >= 0 ? "text-emerald-400" : "text-red-400"}>
                      {data.avg5 == null ? "—" : money(data.avg5)}
                    </span>
                  </div>
                </div>
              </Card>

              {/* breakdowns */}
              <BreakdownCard
                title="P&L per broker"
                subtitle="Siapa yang mendukung, siapa yang menekan"
                rows={data.breakdowns.byBroker}
              />
              <BreakdownCard
                title="P&L per kelompok akun"
                subtitle="STANDARD · PROPFIRM · CENT"
                rows={data.breakdowns.byGroup}
              />
              <BreakdownCard
                title="P&L per simbol"
                subtitle="Instrumen yang diperdagangkan EA"
                rows={data.breakdowns.bySymbol}
              />
              <BreakdownCard
                title="P&L per region"
                subtitle="Sebaran geografis akun"
                rows={data.breakdowns.byRegion}
              />

              {/* top / bottom akun */}
              <Card title="Top kontributor" subtitle="5 akun paling menguntungkan hari ini">
                {data.top.length ? (
                  data.top.map((r, i) => (
                    <div
                      key={`${r.label}-${i}`}
                      className="flex justify-between py-1 border-b border-[#111a28] last:border-0 text-[11px] font-mono"
                    >
                      <span className="text-white/70 truncate">
                        {r.label} <span className="text-white/35">· {r.broker} · {r.symbol}</span>
                      </span>
                      <span className="text-emerald-400 shrink-0 ml-2">{money(r.tpl)}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-white/35 text-[11px] font-mono">Belum ada akun profit hari ini.</div>
                )}
              </Card>
              <Card title="Bottom kontributor" subtitle="5 akun paling merugikan hari ini">
                {data.bottom.length ? (
                  data.bottom.map((r, i) => (
                    <div
                      key={`${r.label}-${i}`}
                      className="flex justify-between py-1 border-b border-[#111a28] last:border-0 text-[11px] font-mono"
                    >
                      <span className="text-white/70 truncate">
                        {r.label} <span className="text-white/35">· {r.broker} · {r.symbol}</span>
                      </span>
                      <span className="text-red-400 shrink-0 ml-2">{money(r.tpl)}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-white/35 text-[11px] font-mono">Tidak ada akun rugi hari ini.</div>
                )}
              </Card>

              {/* riwayat 7 hari */}
              <Card
                title="P&L 7 hari terakhir"
                subtitle="Selisih equity antar snapshot harian"
              >
                <div className="flex items-end gap-2 h-24">
                  {hist.length ? (
                    hist.map((h) => {
                      const barH = Math.max(4, (Math.abs(h.pnl) / histMax) * 100);
                      return (
                        <div key={h.date} className="flex-1 flex flex-col items-center justify-end h-full">
                          <div className="text-[9px] font-mono mb-1 text-white/50">{money(h.pnl)}</div>
                          <div
                            className={`w-full rounded-t ${h.pnl >= 0 ? "bg-emerald-500/70" : "bg-red-500/70"}`}
                            style={{ height: `${barH}%` }}
                          />
                          <div className="text-[9px] font-mono text-white/35 mt-1">
                            {String(h.date).slice(5)}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-white/35 text-[11px] font-mono">
                      Belum cukup snapshot harian untuk riwayat.
                    </div>
                  )}
                </div>
              </Card>

              <Card title="Top & bottom detail" subtitle="DD dan margin tiap akun">
                {[...data.top, ...data.bottom].map((r, i) => (
                  <div
                    key={`d-${r.label}-${i}`}
                    className="flex justify-between py-1 border-b border-[#111a28] last:border-0 text-[11px] font-mono"
                  >
                    <span className="text-white/70 truncate">{r.label}</span>
                    <span className="shrink-0 ml-2 text-white/50">
                      {r.group} · {r.state} ·{" "}
                      {r.fresh ? "LIVE" : `BASI ${ageText(r.ageMin)}`}
                    </span>
                    <span className="text-white/40 shrink-0 ml-2">
                      DD {r.dd}%{r.mgn != null ? ` · MGN ${r.mgn}%` : ""}
                    </span>
                    <span className={`shrink-0 ml-2 ${r.tpl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {money(r.tpl)}
                    </span>
                  </div>
                ))}
                {hist.length > 0 && hist.every((h) => h.pnl === 0) && (
                  <div className="text-amber-300/80 text-[10px] font-mono mt-2">
                    Equity datar — EA belum mengirim data; snapshot tetap dicatat tiap hari.
                  </div>
                )}
              </Card>
            </div>
            </>
          ) : (
            /* ── TAB KOMENTAR AI ── */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-4">
                <Card
                  title="💬 Komentar laporan otomatis"
                  subtitle={`Disusun ${new Date(data.generatedAt).toLocaleString("id-ID")} dari data live — aturan transparan, bukan prediksi`}
                >
                  <div className="space-y-3">
                    {c.paragraphs.map((p, i) => (
                      <p key={i} className="text-white/75 text-[12px] leading-relaxed font-mono">
                        {p}
                      </p>
                    ))}
                  </div>
                </Card>
                <Card title="⚠ Catatan" subtitle="Kondisi yang perlu perhatian">
                  <ul className="space-y-1.5">
                    {c.notes.map((x, i) => (
                      <li key={i} className="text-amber-300/90 text-[12px] font-mono flex gap-2">
                        <span className="text-amber-500">▸</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
              <div className="space-y-4">
                <Card title="✅ Rekomendasi" subtitle="Tindakan yang bisa diambil">
                  <ul className="space-y-2">
                    {c.recommendations.map((x, i) => (
                      <li key={i} className="text-white/75 text-[12px] font-mono flex gap-2">
                        <span className="text-cyan-400">▸</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card title="Angka rujukan" subtitle="Basis komentar di atas">
                  <div className="space-y-1 text-[11px] font-mono">
                    {[
                      ["Total P/L hari ini", money(t.totalTpl)],
                      ["Realized kotor", money(t.realized)],
                      ["Biaya trading", money(t.friction)],
                      ["Net realized", money(t.netRealized)],
                      ["Floating", money(t.floating)],
                      ["Akun live / basi", `${t.liveCount} / ${t.staleCount}`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-white/50">{k}</span>
                        <span className="text-white/80">{v}</span>
                      </div>
                    ))}
                  </div>
                </Card>
                <div className="text-white/30 text-[10px] font-mono leading-relaxed">
                  Komentar disusun dari aturan tetap pada data nyata (pola laporan post-mortem yang
                  sudah ada) — setiap kalimat bisa dicek ke angka rujukannya.
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <GlobalFooter />
    </div>
  );
}
