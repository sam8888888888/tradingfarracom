import { NextResponse } from 'next/server';
import { verifyStaffSession } from '@/lib/auth';
import { getAllAccountsWithId } from '@/lib/accountStore';
import { getSnapshotsInRange } from '@/lib/dailySnapshot';

/**
 * GET /api/insight — P&L EXPLAIN + KOMENTAR (5 Des 2026, permintaan Boss)
 * =======================================================================
 * Menu BARU /insight. Fitur #1 (kenapa P&L bergerak) dan #5 (komentar
 * laporan otomatis) dari riset dashboard hedge fund (Bloomberg MARS /
 * FactSet / SimCorp Neo).
 *
 * ATURAN: tidak menyentuh halaman lama — endpoint ini berdiri sendiri.
 * Semua angka dari data live EA (accountStore) + snapshot harian.
 * Komentar dibangun RULE-BASED transparan (pola dailyPostMortem),
 * bukan halusinasi model — angkanya selalu bisa dicek ulang.
 * Admin & sekretaris (verifyStaffSession, konsisten /api/executive).
 */
export const dynamic = "force-dynamic";

const OFFLINE_MS = 5 * 60 * 1000;

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const r2 = (v) => Math.round(v * 100) / 100;
const usd = (v) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const pct = (v) => `${Math.round(v * 10) / 10}%`;

function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function groupBy(accounts, keyFn) {
  const map = new Map();
  for (const a of accounts) {
    const k = keyFn(a) || '—';
    if (!map.has(k)) map.set(k, { name: k, tpl: 0, flt: 0, count: 0 });
    const g = map.get(k);
    g.tpl += n(a.tpl);
    g.flt += n(a.flt);
    g.count += 1;
  }
  return [...map.values()].sort((a, b) => b.tpl - a.tpl);
}

const groupLabel = (a) => (a.isPropFirm ? 'PROPFIRM' : a.isCent ? 'CENT' : 'STANDARD');

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const accounts = getAllAccountsWithId();
    const now = Date.now();
    const isLive = (a) =>
      a.netStatus === 'online' && (a.lastUpdate == null || now - a.lastUpdate <= OFFLINE_MS);
    const live = accounts.filter(isLive);
    const stale = accounts.length - live.length;
    // CATATAN (5 Des 2026): live bisa 0 saat EA tidak feed. Halaman tetap
    // menampilkan SEMUA akun terdaftar dengan penanda kesegaran (ageMin),
    // supaya tidak kosong dan tidak menyesatkan — angka basi ditandai jelas.
    const dataRows = accounts;

    const ageMinOf = (a) =>
      a.lastUpdate == null ? null : Math.round((now - a.lastUpdate) / 60000);

    // ── KOMPONEN P&L HARI INI ──
    // realized: tplc (riil dari EA v6.11) kalau ada, fallback tpl — pola frictionStore.
    let realized = 0, spread = 0, commission = 0, swap = 0, slippage = 0;
    let floating = 0, totalTpl = 0, maxDd = 0, minMargin = null, maxDdAcc = null, minMarginAcc = null;
    let profitAcc = 0, lossAcc = 0, flatAcc = 0;

    for (const a of dataRows) {
      realized += a.tplc != null ? n(a.tplc) : n(a.tpl);
      spread += Math.abs(n(a.sc));
      commission += Math.abs(n(a.cm));
      swap += Math.abs(n(a.sw));
      slippage += Math.abs(n(a.slipUsd));
      floating += n(a.flt);
      const t = n(a.tpl);
      totalTpl += t;
      if (t > 0) profitAcc += 1;
      else if (t < 0) lossAcc += 1;
      else flatAcc += 1;

      const dd = n(a.dd);
      if (maxDdAcc === null || dd > maxDd) { maxDd = dd; maxDdAcc = a.label || a.broker || '—'; }
      if (a.mgn != null && (minMarginAcc === null || n(a.mgn) < minMargin)) {
        minMargin = n(a.mgn); minMarginAcc = a.label || a.broker || '—';
      }
    }

    const friction = spread + commission + swap + slippage;
    const netRealized = realized - friction;
    const netWithFloat = netRealized + floating;

    // ── BREAKDOWN ──
    const byBroker = groupBy(dataRows, (a) => a.broker);
    const bySymbol = groupBy(dataRows, (a) => a.symbol);
    const byGroup = groupBy(dataRows, groupLabel);
    const byRegion = groupBy(dataRows, (a) => a.region);

    const rows = dataRows
      .map((a) => ({
        label: a.label || '—', broker: a.broker || '—', symbol: a.symbol || '—',
        group: groupLabel(a), region: a.region || '—',
        tpl: r2(n(a.tpl)), flt: r2(n(a.flt)), dd: r2(n(a.dd)),
        mgn: a.mgn != null ? r2(n(a.mgn)) : null, state: a.state || '—',
        fresh: isLive(a), ageMin: ageMinOf(a),
      }))
      .sort((a, b) => b.tpl - a.tpl);
    const top = rows.filter((r) => r.tpl > 0).slice(0, 5);
    const bottom = rows.filter((r) => r.tpl < 0).slice(-5).reverse();

    // ── RIWAYAT 7 HARI (selisih equity antar snapshot) ──
    const from = dateStr(new Date(Date.now() - 8 * 86400000));
    const until = dateStr(new Date());
    const snaps = (getSnapshotsInRange(from, until) || [])
      .filter((s) => s && s.overall && (s.overall.totalAccounts || 0) > 0)
      .map((s) => ({
        date: s.date,
        equity: n(s.overall.totalBalance) + n(s.overall.totalFloating),
      }))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const history = [];
    for (let i = 1; i < snaps.length; i++) {
      history.push({ date: snaps[i].date, pnl: r2(snaps[i].equity - snaps[i - 1].equity), equity: r2(snaps[i].equity) });
    }
    const last5 = history.slice(-5).map((h) => h.pnl);
    const avg5 = last5.length ? last5.reduce((s, v) => s + v, 0) / last5.length : null;

    // ── KOMENTAR (rule-based, transparan) ──
    const paras = [];
    const notes = [];
    const recs = [];
    const today = new Date();
    const tgl = today.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    const liveLabel = live.length
      ? `${live.length} akun live`
      : `0 akun live — EA tidak mengirim data, angka dari ${accounts.length} akun terakhir tersimpan`;
    paras.push(
      `Pada ${tgl}, total P/L ${usd(totalTpl)} — ${liveLabel}; ` +
      `${profitAcc} untung, ${lossAcc} rugi, ${flatAcc} datar.`
    );

    paras.push(
      `Rincian: realized ${usd(realized)} dikurangi biaya trading ${usd(friction)} ` +
      `(spread ${usd(spread)}, komisi ${usd(commission)}, swap ${usd(swap)}, slippage ${usd(slippage)}) ` +
      `→ net realized ${usd(netRealized)}; floating posisi terbuka ${usd(floating)}.`
    );

    if (top.length) {
      paras.push(
        `Penyumbang terbesar: ${top[0].label} (${top[0].broker}) ${usd(top[0].tpl)}.` +
        (bottom.length ? ` Penekan terbesar: ${bottom[0].label} (${bottom[0].broker}) ${usd(bottom[0].tpl)}.` : '')
      );
    }

    const gStd = byGroup.find((g) => g.name === 'STANDARD');
    const gProp = byGroup.find((g) => g.name === 'PROPFIRM');
    const gCent = byGroup.find((g) => g.name === 'CENT');
    const gParts = [];
    if (gStd) gParts.push(`STANDARD ${usd(gStd.tpl)}`);
    if (gProp) gParts.push(`PROPFIRM ${usd(gProp.tpl)}`);
    if (gCent) gParts.push(`CENT ${usd(gCent.tpl)}`);
    if (gParts.length) paras.push(`Per kelompok akun: ${gParts.join(' · ')}.`);
    if (bySymbol.length) {
      paras.push(`Per simbol: ${bySymbol.map((s) => `${s.name} ${usd(s.tpl)}`).join(' · ')}.`);
    }

    if (avg5 != null) {
      const selisih = totalTpl - avg5;
      paras.push(
        `Rata-rata P/L 5 hari terakhir ${usd(avg5)} — hari ini ${selisih >= 0 ? 'di atas' : 'di bawah'} ` +
        `rata-rata sebesar ${usd(Math.abs(selisih))}.`
      );
    }

    // ── ATURAN CATATAN ──
    if (realized > 0 && friction > 0.25 * realized) {
      const p = Math.round((friction / realized) * 100);
      notes.push(`Biaya trading memakan ${p}% dari realized — pantau spread, swap, dan slippage akun besar.`);
      recs.push('Cek broker dengan spread/swap tertinggi; pertimbangkan pindah sesi atau kurangi frekuensi.');
    }
    if (realized > 0 && netRealized < 0) {
      notes.push('Biaya mengubah keuntungan kotor menjadi kerugian bersih hari ini.');
      recs.push('Prioritaskan pemangkasan biaya sebelum menambah volume trading.');
    }
    const grossPos = top.reduce((s, r) => s + r.tpl, 0);
    if (grossPos > 0 && top.length && top[0].tpl > 0.5 * grossPos) {
      notes.push(`Konsentrasi: ${top[0].label} menyumbang ${pct((top[0].tpl / grossPos) * 100)} dari keuntungan akun positif.`);
      recs.push('Pantau akun dominan ini — bila berhenti, kontribusi harian langsung jatuh.');
    }
    if (totalTpl < 0) {
      notes.push('Hari merah — pastikan masih dalam batas daily loss limit, bukan anomali EA.');
      recs.push('Bandingkan dengan laporan Audit Trade untuk memastikan bukan kesalahan eksekusi.');
    }
    if (stale > 0) {
      notes.push(`${stale} akun tidak mengirim data selama lebih dari 5 menit.`);
      recs.push('Cek status EA/VPS pada menu Monitoring.');
    }
    if (maxDdAcc && maxDd >= 25) {
      notes.push(`Drawdown tertinggi ${maxDdAcc} ${maxDd}% — mendekati batas aman.`);
      recs.push('Tinjau posisi terbuka akun tersebut di menu Risk.');
    }
    if (minMarginAcc && minMargin != null && minMargin > 0 && minMargin < 100) {
      notes.push(`Margin terendah ${minMarginAcc} ${minMargin}% — rawan margin call.`);
      recs.push('Kurangi exposure akun tersebut atau tambah dana.');
    }
    if (live.length === 0) {
      const ages = dataRows.map(ageMinOf).filter((v) => v != null).sort((a, b) => a - b);
      const newest = ages.length ? ages[0] : null;
      const umur =
        newest == null ? 'tidak diketahui'
        : newest < 120 ? `${newest} menit lalu`
        : newest < 48 * 60 ? `${Math.round(newest / 60)} jam lalu`
        : `${Math.round(newest / 1440)} hari lalu`;
      notes.push(`Belum ada data live — update terakhir akun ${umur}.`);
      recs.push('Pastikan EA/VPS mengirim data ke Command Center (cek menu Monitoring).');
    }
    if (!notes.length) {
      notes.push('Tidak ada anomali pada komponen utama hari ini.');
      recs.push('Pertahankan parameter berjalan; tinjau ulang setelah tutup sesi.');
    }

    return NextResponse.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      totals: {
        totalTpl: r2(totalTpl), realized: r2(realized), friction: r2(friction),
        spread: r2(spread), commission: r2(commission), swap: r2(swap), slippage: r2(slippage),
        netRealized: r2(netRealized), floating: r2(floating), netWithFloat: r2(netWithFloat),
        profitAcc, lossAcc, flatAcc, liveCount: live.length, staleCount: stale,
        dataCount: accounts.length,
        maxDd, maxDdAcc, minMargin, minMarginAcc,
      },
      breakdowns: { byBroker, bySymbol, byGroup, byRegion },
      top, bottom, history,
      avg5: avg5 == null ? null : r2(avg5),
      commentary: { paragraphs: paras, notes, recommendations: recs },
    });
  } catch (e) {
    console.error('[api/insight] gagal:', e);
    return NextResponse.json({ ok: false, message: 'Gagal menghitung insight' }, { status: 500 });
  }
}
