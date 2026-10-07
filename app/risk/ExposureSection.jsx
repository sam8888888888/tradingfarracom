"use client";

// ── OPEN EXPOSURE — SECTION di dalam Risk Center (24 Agu 2026,
//    permintaan Boss: "Exposure lebih cocok digabung dengan Risk").
//    Menampilkan kondisi terkini: siapa buka posisi, berapa lot
//    buy/sell, net exposure, floating — dari data SSE (accounts).
//    Kompak & langsung terbaca dalam hitungan detik.

function fmtUsd(v) {
  if (v === null || v === undefined) return "—";
  return `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function fmtLot(v) {
  if (v === null || v === undefined) return "—";
  return `${Number(v).toFixed(2)}`;
}
function moneyColor(v) {
  if (v === null || v === undefined) return "text-white/50";
  return v >= 0 ? "text-emerald-400" : "text-red-500";
}

export default function ExposureSection({ accounts = [] }) {
  // Hanya akun dengan posisi nyata: ada posisi (ops>0), lot buy/sell,
  // net exposure, atau floating ≠ 0.
  const rows = accounts
    .filter((a) => a.bal != null && ((a.ops || 0) > 0 || (a.blot || 0) !== 0 || (a.slot || 0) !== 0 || (a.net || 0) !== 0 || (a.flt || 0) !== 0))
    .map((a) => ({
      label: a.label,
      slot: a.accSlot ?? a.slot,
      symbol: a.symbol,
      ops: a.ops || 0,
      blot: a.blot || 0,
      slot: a.slot || 0,
      net: a.net || 0,
      flt: a.flt || 0,
      bal: a.bal || 0,
      mgn: a.mgn,
      state: a.state,
    }))
    .sort((a, b) => Math.abs(b.net || 0) - Math.abs(a.net || 0));

  const totalNet = rows.reduce((s, r) => s + (r.net || 0), 0);
  const totalLotBuy = rows.reduce((s, r) => s + (r.blot || 0), 0);
  const totalLotSell = rows.reduce((s, r) => s + (r.slot || 0), 0);
  const totalFloating = rows.reduce((s, r) => s + (r.flt || 0), 0);
  const totalPositions = rows.reduce((s, r) => s + (r.ops || 0), 0);

  return (
    <div className="mb-6">
      {/* Header section */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
        <h3 className="text-white text-xs uppercase tracking-widest font-mono flex items-center gap-2">
          <span className="w-1 h-4 bg-cyan-500/80 rounded-full"></span>
          Open Exposure — Posisi Terbuka
        </h3>
        <span className="text-[10px] font-mono text-white/50">
          {rows.length} akun berposisi · {totalPositions} posisi
        </span>
      </div>

      {/* KPI ringkas */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2">
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Akun Berposisi</div>
          <div className="text-lg font-bold font-mono text-white">{rows.length}</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2">
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Net Exposure</div>
          <div className={`text-lg font-bold font-mono ${moneyColor(totalNet)}`}>
            {rows.length ? `${totalNet > 0 ? "▲" : totalNet < 0 ? "▼" : "="} ${fmtLot(Math.abs(totalNet))}` : "—"}
          </div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2">
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Lot Buy / Sell</div>
          <div className="text-lg font-bold font-mono">
            <span className="text-sky-400">{fmtLot(totalLotBuy)}</span>
            <span className="text-white/50 mx-1">/</span>
            <span className="text-rose-400">{fmtLot(totalLotSell)}</span>
          </div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2">
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Floating P/L</div>
          <div className={`text-lg font-bold font-mono ${moneyColor(totalFloating)}`}>{fmtUsd(totalFloating)}</div>
        </div>
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2">
          <div className="text-[10px] text-white/50 uppercase tracking-wider font-mono">Status</div>
          <div className={`text-lg font-bold font-mono ${rows.length ? "text-amber-400" : "text-emerald-400"}`}>
            {rows.length ? "⚠ AKTIF" : "✅ AMAN"}
          </div>
        </div>
      </div>

      {/* Tabel detail */}
      {rows.length === 0 ? (
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl px-4 py-5 text-center">
          <div className="text-white/50 text-xs font-mono">
            Tidak ada posisi terbuka — seluruh akun bersih. ✅
          </div>
        </div>
      ) : (
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-white/50 uppercase text-[10px] border-b border-[#1a2332]">
                  <th className="text-left px-3 py-2 font-medium">Account</th>
                  <th className="text-left px-2 py-2 font-medium">Asset</th>
                  <th className="text-center px-2 py-2 font-medium">Pos</th>
                  <th className="text-right px-2 py-2 font-medium">Lot Buy</th>
                  <th className="text-right px-2 py-2 font-medium">Lot Sell</th>
                  <th className="text-right px-2 py-2 font-medium">Net</th>
                  <th className="text-right px-2 py-2 font-medium">Floating</th>
                  <th className="text-right px-2 py-2 font-medium">Margin</th>
                  <th className="text-center px-2 py-2 font-medium">State</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.slot ?? r.label} className="border-b border-[#0d1420] last:border-0">
                    <td className="px-3 py-2">
                      <div className="text-white font-medium">{r.label}</div>
                      <div className="text-white/35 text-[10px]">Slot #{r.slot}</div>
                    </td>
                    <td className="px-2 py-2 text-white font-semibold">{r.symbol || "-"}</td>
                    <td className="px-2 py-2 text-center">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${r.ops > 0 ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-white/5 text-white/50 border-white/10"}`}>
                        {r.ops}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right text-sky-400">{fmtLot(r.blot)}</td>
                    <td className="px-2 py-2 text-right text-rose-400">{fmtLot(r.slot)}</td>
                    <td className={`px-2 py-2 text-right font-semibold ${moneyColor(r.net)}`}>{fmtUsd(r.net)}</td>
                    <td className={`px-2 py-2 text-right ${moneyColor(r.flt)}`}>{fmtUsd(r.flt)}</td>
                    <td className={`px-2 py-2 text-right ${r.mgn != null && r.mgn < 200 ? "text-red-500 font-semibold" : "text-white/70"}`}>
                      {r.mgn != null ? r.mgn.toFixed(0) + "%" : "-"}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        r.state === "active" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : r.state === "freeze" ? "bg-red-500/15 text-red-400 border-red-500/30"
                        : "bg-white/10 text-white border-white/20"
                      }`}>
                        {r.state === "active" ? "Active" : r.state === "freeze" ? "Freeze" : "Standby"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-white/25 text-[10px] font-mono mt-1.5">
        Net = lot buy − lot sell (positif = net long, negatif = net short) · Data agregat dari EA, update live.
      </p>
    </div>
  );
}
