import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getSnapshotsInRange, pickSource } from '@/lib/dailySnapshot';
import { generatePerformanceReportPDF } from '@/lib/pdfReport';
import { readFileSync } from 'fs';
import { join } from 'path';

// FIX (#5 Logo): Load logo dari settings atau uploads folder
async function getLogoBuffer() {
  try {
    // Coba baca dari settings (logo yang diupload via Pengaturan > Branding)
    const settingsPath = process.env.SETTINGS_DATA_PATH || '/app/data/settings.json';
    const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    const logoUrl  = settings?.logoUrl || settings?.branding?.logoUrl || null;

    if (logoUrl) {
      // Logo disimpan di uploads folder
      const uploadsDir = process.env.UPLOADS_DIR || '/app/data/uploads';
      const filename   = logoUrl.split('/').pop();
      const filepath   = join(uploadsDir, filename);
      return readFileSync(filepath);
    }
  } catch (e) {
    // Tidak ada logo — tidak apa-apa, PDF tetap generate tanpa logo
    console.warn('[export] Logo tidak ditemukan:', e.message);
  }
  return null;
}

async function requireViewAccess() {
  const token   = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (session.role !== 'admin' && session.role !== 'sekretaris')) return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET(request) {
  const session = await requireViewAccess();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const from   = searchParams.get('from');
  const until  = searchParams.get('until');
  const zone   = searchParams.get('zone');
  const broker = searchParams.get('broker');
  // FIX (3 Agu 2026, atas permintaan Boss — laporan per jenis akun):
  // filter kelompok standard/cent/propfirm. 'ALL' = semua digabung.
  const group  = searchParams.get('group') || 'ALL';

  if (!from || !until)
    return NextResponse.json({ error: 'parameter from dan until wajib diisi' }, { status: 400 });

  try {
    const rawSnapshots = getSnapshotsInRange(from, until);

    const hasFilter = (zone && zone !== 'ALL') || (broker && broker !== 'ALL') || (group && group !== 'ALL');
    const filters   = { zoneFilter: zone, brokerFilter: broker, groupFilter: group };
    const snapshots = hasFilter
      ? rawSnapshots.map((snap) => {
          const source = pickSource(snap, filters);
          if (!source) return null;
          return { date: snap.date, timestamp: snap.timestamp, overall: source, bySymbol: {} };
        }).filter(Boolean)
      : rawSnapshots;

    // FIX #5: Load logo dan pass ke generator
    const logoBuffer = await getLogoBuffer();

    // WHITE LABEL (5 Agu 2026): baca branding dari settings.json — nama
    // perusahaan & nama direktur (footer "Disusun oleh ...") dinamis.
    let brand = { companyName: 'SAM CAPITAL GROUP', directorName: "Dato' Dr. Haji Sami'an, M.B.A" };
    try {
      const settingsPath = process.env.SETTINGS_DATA_PATH || '/app/data/settings.json';
      const s = JSON.parse(readFileSync(settingsPath, 'utf-8'));
      if (s.companyName) brand.companyName = s.companyName;
      if (s.directorName) brand.directorName = s.directorName;
    } catch (e) { /* fallback default */ }

    const pdfBuffer = await generatePerformanceReportPDF(
      snapshots,
      from,
      until,
      { logoBuffer, groupFilter: group, ...brand } // options — logo, filter kelompok & branding
    );

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type':        'application/pdf',
        'Content-Disposition': `attachment; filename="laporan-performa_${from}_${until}.pdf"`,
      },
    });
  } catch (err) {
    console.error('[export] Error generate PDF:', err.message);
    return NextResponse.json({ error: 'gagal_generate_pdf' }, { status: 500 });
  }
}
