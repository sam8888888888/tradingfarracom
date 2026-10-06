import PDFDocument from 'pdfkit';

// ── FIX #1: Currency USD, bukan Rupiah ────────────────────────────
function formatCurrency(num) {
  if (num === null || num === undefined) return '-';
  const val = Number(num);
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (val < 0 ? '-$' : '$') + formatted;
}

function formatPercent(num) {
  if (num === null || num === undefined) return '-';
  return Number(num).toFixed(2) + '%';
}

// FIX #1b: Tanggal tetap pakai format lokal tapi bukan id-ID yang force Rupiah
function formatDateID(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

// ── FIX #2 & #4: Fill tanggal kosong + carry-forward balance ──────
function fillDateGaps(snapshots, from, until) {
  const snapMap = {};
  for (const s of snapshots) snapMap[s.date] = s;

  const result = [];
  const start = new Date(from + 'T00:00:00');
  const end   = new Date(until + 'T00:00:00');
  let lastKnownBalance = 0;

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().slice(0, 10);

    if (snapMap[dateStr]) {
      const snap = snapMap[dateStr];
      lastKnownBalance = snap.overall?.totalBalance ?? lastKnownBalance;
      result.push(snap);
    } else {
      result.push({
        date: dateStr,
        timestamp: null,
        overall: {
          totalBalance:        lastKnownBalance,
          totalTodayPL:        0,
          totalTodayLot:       0,
          avgWinRate:          null,
          accountsOnline:      0,
          accountsOffline:     0,
          totalTodayWithdrawal: 0,
        },
        bySymbol: {},
        _noTrading: true,
      });
    }
  }
  return result;
}

// ── FIX #3: Deduplicate snapshots by date ─────────────────────────
function deduplicateSnapshots(snapshots) {
  const seen = new Map();
  for (const snap of snapshots) {
    if (!seen.has(snap.date)) {
      seen.set(snap.date, snap);
    } else {
      const existing = seen.get(snap.date);
      if ((snap.timestamp || 0) > (existing.timestamp || 0)) seen.set(snap.date, snap);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.date.localeCompare(b.date));
}

// FIX (3 Agu 2026, atas permintaan Boss — laporan per jenis akun):
// transform snapshot asli → snapshot untuk 1 kelompok (ambil byGroup).
// Kalau kelompok tidak ada di snapshot itu, return null (skip).
function snapshotsForGroup(snapshots, group) {
  const out = [];
  for (const snap of snapshots) {
    const agg = snap.byGroup?.[group];
    if (!agg) continue;
    out.push({
      date: snap.date,
      timestamp: snap.timestamp,
      overall: agg,
      bySymbol: {},
      _noTrading: false,
    });
  }
  return out;
}

// ── FIX #6: Grafik dengan semua tanggal merata ────────────────────
function drawTrendChart(doc, snapshots) {
  if (snapshots.length < 2) return;

  const chartWidth    = doc.page.width - doc.page.margins.left - doc.page.margins.right - 70;
  const startX        = doc.page.margins.left;
  const plotHeight    = 130;
  const plBarHeight   = 40;
  const totalBlockH   = 20 + plotHeight + 15 + plBarHeight + 20;

  if (doc.y + totalBlockH > doc.page.height - doc.page.margins.bottom) doc.addPage();

  doc.fontSize(13).font('Helvetica-Bold').fillColor('#000000').text('Balance & Daily P/L Trend');
  doc.fontSize(8).font('Helvetica').fillColor('#3b82f6')
    .text('— Line: Total Balance', { continued: true });
  doc.fillColor('#22c55e').text('   Green bar: profit', { continued: true });
  doc.fillColor('#ef4444').text('   Red bar: loss');
  doc.fillColor('#000000');
  doc.moveDown(0.5);

  const chartTop = doc.y;
  const balances = snapshots.map((s) => s.overall?.totalBalance ?? 0);
  const pls      = snapshots.map((s) => s.overall?.totalTodayPL ?? 0);

  const minBal   = Math.min(...balances);
  const maxBal   = Math.max(...balances);
  const balRange = maxBal - minBal || 1;
  const maxAbsPL = Math.max(...pls.map((v) => Math.abs(v)), 1);

  const n     = snapshots.length;
  const stepX = n > 1 ? chartWidth / (n - 1) : 0;

  doc.strokeColor('#cccccc').lineWidth(1)
    .moveTo(startX, chartTop)
    .lineTo(startX, chartTop + plotHeight)
    .lineTo(startX + chartWidth, chartTop + plotHeight)
    .stroke();

  doc.strokeColor('#3b82f6').lineWidth(1.5);
  let pathStarted = false;
  balances.forEach((bal, i) => {
    if (snapshots[i]._noTrading && bal === 0) {
      pathStarted = false;
      return;
    }
    const x = startX + i * stepX;
    const y = chartTop + plotHeight - ((bal - minBal) / balRange) * plotHeight;
    if (!pathStarted) { doc.moveTo(x, y); pathStarted = true; }
    else doc.lineTo(x, y);
  });
  doc.stroke();

  doc.fillColor('#3b82f6');
  balances.forEach((bal, i) => {
    if (snapshots[i]._noTrading) return;
    const x = startX + i * stepX;
    const y = chartTop + plotHeight - ((bal - minBal) / balRange) * plotHeight;
    doc.circle(x, y, 2).fill();
  });

  doc.fillColor('#888888').fontSize(7);
  doc.text(formatCurrency(maxBal), startX + chartWidth + 5, chartTop - 3,      { width: 80 });
  doc.text(formatCurrency(minBal), startX + chartWidth + 5, chartTop + plotHeight - 6, { width: 80 });

  const plBarTop = chartTop + plotHeight + 15;
  const plZeroY  = plBarTop + plBarHeight / 2;
  doc.strokeColor('#dddddd').lineWidth(1)
    .moveTo(startX, plZeroY).lineTo(startX + chartWidth, plZeroY).stroke();

  pls.forEach((pl, i) => {
    if (pl === 0 && snapshots[i]._noTrading) return;
    const x    = startX + i * stepX;
    const barH = (Math.abs(pl) / maxAbsPL) * (plBarHeight / 2);
    const barW = Math.max(stepX * 0.5, 2);
    doc.fillColor(pl >= 0 ? '#22c55e' : '#ef4444');
    if (pl >= 0) doc.rect(x - barW / 2, plZeroY - barH, barW, barH).fill();
    else         doc.rect(x - barW / 2, plZeroY, barW, barH).fill();
  });

  doc.fillColor('#888888').fontSize(6);
  const maxLabels  = 10;
  const labelEvery = Math.max(1, Math.ceil(n / maxLabels));
  snapshots.forEach((snap, i) => {
    const isFirst = i === 0;
    const isLast  = i === n - 1;
    if (i % labelEvery !== 0 && !isFirst && !isLast) return;
    const x = startX + i * stepX;
    doc.text(snap.date.slice(5), x - 12, plBarTop + plBarHeight + 5, { width: 30, align: 'center' });
  });

  doc.fillColor('#000000');
  doc.y = plBarTop + plBarHeight + 22;
}

// ── FIX #5: Load logo dari settings atau uploads ───────────────────
async function fetchLogoBuffer(settingsLogoUrl) {
  try {
    if (!settingsLogoUrl) return null;

    if (settingsLogoUrl.startsWith('http://') || settingsLogoUrl.startsWith('https://')) {
      const res = await fetch(settingsLogoUrl, { timeout: 5000 });
      if (!res.ok) return null;
      const buffer = await res.buffer();
      return buffer;
    }

    if (settingsLogoUrl.startsWith('/uploads/') || settingsLogoUrl.startsWith('/api/')) {
      const { readFileSync } = await import('fs');
      const { join } = await import('path');
      const uploadsDir = process.env.UPLOADS_DIR || '/app/data/uploads';
      const filename   = settingsLogoUrl.split('/').pop();
      const filepath   = join(uploadsDir, filename);
      return readFileSync(filepath);
    }
  } catch (e) {
    console.warn('[pdfReport] Logo fetch failed:', e.message);
  }
  return null;
}

// FIX (3 Agu 2026): label kelompok — dipakai judul bagian PDF
const GROUP_LABELS = {
  standard: 'STANDARD ACCOUNTS',
  cent: 'CENT ACCOUNTS',
  propfirm: 'PROPFIRM ACCOUNTS',
};

/**
 * Render SATU bagian laporan (ringkasan + grafik + tabel harian).
 * FIX (3 Agu 2026, atas permintaan Boss): diekstrak dari body utama
 * supaya bisa dipanggil berulang — 3× kalau filter jenis akun = ALL
 * (Standard/Cent/PropFirm terpisah), 1× kalau filter spesifik.
 */
function renderSection(doc, filled, from, until, title) {
  const tradingDays  = filled.filter((s) => !s._noTrading);
  const totalPL      = tradingDays.reduce((sum, s) => sum + (s.overall?.totalTodayPL || 0), 0);
  const totalLot     = tradingDays.reduce((sum, s) => sum + (s.overall?.totalTodayLot || 0), 0);
  const totalWD      = tradingDays.reduce((sum, s) => sum + (s.overall?.totalTodayWithdrawal || 0), 0);
  const withWinRate  = tradingDays.filter((s) => s.overall?.avgWinRate != null);
  const avgWinRate   = withWinRate.length > 0
    ? withWinRate.reduce((sum, s) => sum + s.overall.avgWinRate, 0) / withWinRate.length
    : null;
  const latestSnap   = [...filled].reverse().find((s) => !s._noTrading);
  const latestBal    = latestSnap?.overall?.totalBalance ?? 0;
  const symbolList   = Array.from(new Set(tradingDays.flatMap((s) => Object.keys(s.bySymbol || {}))));

  doc.fontSize(13).font('Helvetica-Bold').fillColor('#000000').text(title || 'Period Summary (All Accounts)');
  doc.moveDown(0.3);
  doc.fontSize(10).font('Helvetica');

  const summaryRows = [
    ['Total Profit/Loss',                  formatCurrency(totalPL)],
    ['Total Lots Traded',                  totalLot.toFixed(2) + ' lots'],
    ['Total Withdrawal',                   formatCurrency(totalWD)],
    ['Average Daily Win Rate',             avgWinRate !== null ? formatPercent(avgWinRate) : '-'],
    ['Total Balance (latest)',             formatCurrency(latestBal)],
    ['Days with Data',                     `${filled.length} days (${tradingDays.length} trading days)`],
    ['Instruments Traded',                 symbolList.join(', ') || 'XAUUSD'],
  ];

  for (const [label, value] of summaryRows) {
    doc.font('Helvetica').text(`${label}:`, { continued: true, width: 300 });
    doc.font('Helvetica-Bold').text(`  ${value}`, { align: 'right' });
    doc.font('Helvetica');
  }
  doc.moveDown(1);

  // ── GRAFIK TREN ──────────────────────────────────────────────
  drawTrendChart(doc, filled);
  doc.moveDown(1);

  // ── TABEL DETAIL HARIAN ──────────────────────────────────────
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#000000')
     .text('Daily Detail (All Instruments)');
  doc.moveDown(0.5);

  const colW    = [72, 68, 70, 48, 58, 42, 42];
  const headers = ['Date', 'Balance', 'P/L', 'Lots', 'Win Rate', 'Online', 'Offline'];
  const tableX  = doc.page.margins.left;
  const rowH    = 16;

  doc.fontSize(8).font('Helvetica-Bold').fillColor('#ffffff');
  doc.rect(tableX, doc.y, colW.reduce((a, b) => a + b, 0), rowH).fill('#334155');
  let cx = tableX;
  headers.forEach((h, i) => {
    doc.fillColor('#ffffff').text(h, cx + 3, doc.y - rowH + 4, { width: colW[i] - 6, align: i > 0 ? 'right' : 'left' });
    cx += colW[i];
  });
  doc.moveDown(0.1);

  doc.font('Helvetica').fontSize(8);
  filled.forEach((row, idx) => {
    if (doc.y + rowH > doc.page.height - doc.page.margins.bottom - 30) {
      doc.addPage();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#ffffff');
      doc.rect(tableX, doc.y, colW.reduce((a, b) => a + b, 0), rowH).fill('#334155');
      cx = tableX;
      headers.forEach((h, i) => {
        doc.fillColor('#ffffff').text(h, cx + 3, doc.y - rowH + 4, { width: colW[i] - 6, align: i > 0 ? 'right' : 'left' });
        cx += colW[i];
      });
      doc.font('Helvetica').fontSize(8);
    }

    const rowY      = doc.y;
    const isNoTrade = row._noTrading;
    const pl        = row.overall?.totalTodayPL ?? 0;

    const bgColor = isNoTrade
      ? '#1a1a2e'
      : idx % 2 === 0 ? '#f8fafc' : '#ffffff';
    doc.rect(tableX, rowY, colW.reduce((a, b) => a + b, 0), rowH).fill(bgColor);

    const cells = [
      { val: formatDateID(row.date),                         align: 'left',  color: isNoTrade ? '#6b7280' : '#000000' },
      { val: formatCurrency(row.overall?.totalBalance),      align: 'right', color: isNoTrade ? '#6b7280' : '#000000' },
      { val: isNoTrade ? '$0.00' : formatCurrency(pl),      align: 'right', color: isNoTrade ? '#6b7280' : pl >= 0 ? '#16a34a' : '#dc2626' },
      { val: isNoTrade ? '0.00' : (row.overall?.totalTodayLot ?? 0).toFixed(2), align: 'right', color: isNoTrade ? '#6b7280' : '#0369a1' },
      { val: isNoTrade ? '-'   : formatPercent(row.overall?.avgWinRate),    align: 'right', color: isNoTrade ? '#6b7280' : '#555555' },
      { val: isNoTrade ? '-'   : String(row.overall?.accountsOnline ?? 0),  align: 'right', color: isNoTrade ? '#6b7280' : '#16a34a' },
      { val: isNoTrade ? '-'   : String(row.overall?.accountsOffline ?? 0), align: 'right', color: isNoTrade ? '#6b7280' : '#dc2626' },
    ];

    cx = tableX;
    cells.forEach((cell, i) => {
      doc.fillColor(cell.color).text(cell.val, cx + 3, rowY + 4, {
        width: colW[i] - 6,
        align: cell.align,
        lineBreak: false,
      });
      cx += colW[i];
    });

    doc.y = rowY + rowH;
  });

  doc.moveDown(0.5);
  doc.fontSize(7).fillColor('#6b7280')
     .text('* Dark grey row = no trading activity on that day (balance carried forward from previous day)', { align: 'left' });
}

// ── MAIN EXPORT ────────────────────────────────────────────────────
export async function generatePerformanceReportPDF(snapshots, from, until, options = {}) {
  const deduped = deduplicateSnapshots(snapshots);

  // FIX (3 Agu 2026, atas permintaan Boss): filter jenis akun.
  //   groupFilter = 'ALL'        → 3 bagian terpisah (Standard/Cent/PropFirm)
  //   groupFilter = 'standard'/'cent'/'propfirm' → 1 bagian saja
  const groupFilter = options.groupFilter || 'ALL';
  const groupTitle  = options.groupTitle || (GROUP_LABELS[groupFilter] || 'All Accounts');
  // WHITE LABEL (5 Agu 2026): branding dinamis dari settings (route export)
  const companyName  = options.companyName  || 'SAM CAPITAL GROUP';
  const directorName = options.directorName || "Dato' Dr. Haji Sami'an, M.B.A";

  return new Promise(async (resolve, reject) => {
    const doc    = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end',  () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const logoBuffer = options.logoBuffer ?? await fetchLogoBuffer(options.logoUrl).catch(() => null);
    const pageW      = doc.page.width;
    const marginL    = doc.page.margins.left;
    const usableW    = pageW - marginL - doc.page.margins.right;

    if (logoBuffer) {
      const logoMaxH = 52;
      const logoMaxW = 180;
      try {
        doc.image(logoBuffer, marginL + (usableW - logoMaxW) / 2, doc.y, {
          fit:   [logoMaxW, logoMaxH],
          align: 'center',
        });
        doc.moveDown(3.5);
      } catch (e) {
        console.warn('[pdfReport] Logo render failed:', e.message);
        doc.fontSize(18).font('Helvetica-Bold').text(companyName, { align: 'center' });
        doc.moveDown(0.3);
      }
    } else {
      doc.fontSize(18).font('Helvetica-Bold').text(companyName, { align: 'center' });
      doc.moveDown(0.3);
    }

    // Sub-header
    doc.fontSize(12).font('Helvetica').fillColor('#000000')
       .text('Trading Performance Report — Command Center', { align: 'center' });
    doc.fontSize(9).fillColor('#888888')
       .text('(Consolidated summary of all instruments — for per-instrument breakdown see Chart page)', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#555555')
       .text(`Period: ${formatDateID(from)} — ${formatDateID(until)}`, { align: 'center' })
       .text(`Printed: ${new Date().toLocaleString('en-GB')}`, { align: 'center' });
    doc.fillColor('#000000');
    doc.moveDown(1.5);

    // ── KASUS: filter spesifik (1 bagian) ──────────────────────
    if (groupFilter !== 'ALL') {
      const filled = fillDateGaps(deduped, from, until);
      if (filled.length === 0) {
        doc.fontSize(12).text('No snapshot data for this period.', { align: 'center' });
        finalizePDF(doc);
        return;
      }
      renderSection(doc, filled, from, until, groupTitle);
      finalizePDF(doc);
      return;
    }

    // ── KASUS: ALL — 3 bagian terpisah ─────────────────────────
    // FIX (3 Agu 2026, atas permintaan Boss — penting): STANDARD,
    // CENT, PROPFIRM masing-masing laporan SENDIRI, bukan dicampur.
    const groups = ['standard', 'cent', 'propfirm'];
    let anyRendered = false;

    for (const group of groups) {
      const groupSnaps = snapshotsForGroup(deduped, group);
      if (groupSnaps.length === 0) continue; // kelompok ini belum punya data
      const filled = fillDateGaps(groupSnaps, from, until);
      if (filled.length === 0) continue;

      // Halaman baru antar kelompok (kecuali yang pertama)
      if (anyRendered) doc.addPage();
      anyRendered = true;

      renderSection(doc, filled, from, until, GROUP_LABELS[group]);
      doc.moveDown(1);
    }

    if (!anyRendered) {
      // Tidak ada data sama sekali untuk semua kelompok — fallback ke
      // agregat overall (kompatibel snapshot lama yang belum punya byGroup)
      const filled = fillDateGaps(deduped, from, until);
      if (filled.length > 0) {
        renderSection(doc, filled, from, until, 'All Accounts');
      } else {
        doc.fontSize(12).text('No snapshot data for this period.', { align: 'center' });
      }
    }

    finalizePDF(doc, { companyName, directorName });
  });
}

function finalizePDF(doc, brand = {}) {
  const companyName = brand.companyName || 'SAM CAPITAL GROUP';
  const directorName = brand.directorName || "Dato' Dr. Haji Sami'an, M.B.A";
  doc.moveDown(2);
  // WHITE LABEL (5 Agu 2026): footer SOP — nama direktur dinamis
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000').text(`Disusun oleh ${directorName}`, { align: 'center' });
  doc.moveDown(0.5);
  // JEJAK PEMBUAT (5 Agu 2026, permintaan Boss — anti-ubah, selalu tampil)
  doc.fontSize(8).fillColor('#666666').text(
    'Designed and Developed by TheDonLabs.com · Made with Love in Surabaya, Indonesia',
    { align: 'center' }
  );
  doc.moveDown(0.5);
  doc.fontSize(8).fillColor('#888888').text(
    `This report was generated automatically by Command Center — ${companyName}. Data is internal and confidential.`,
    { align: 'center' }
  );
  doc.end();
}
