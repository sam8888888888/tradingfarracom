/**
 * GET /api/analytics — endpoint gabungan fitur audit 23 Agu 2026:
 *   ?section=metrics   → Sharpe/Sortino/PF/expectancy/VaR/ES (#1)
 *   ?section=stress    → stress test skenario gap harga (#6)
 *   ?section=slippage  → tren & alarm slippage per broker (#9)
 *   ?section=broker-health → skor komposit kesehatan broker (#5)
 *   ?section=schedule  → config laporan terjadwal (GET/POST) (#7)
 *
 * POST { action:"generate-report", from, until }  → generate PDF langsung
 * POST { action:"run-scheduled-now" }             → force kirim jadwal
 * POST { ... }                                    → update config schedule
 *
 * Admin + sekretaris (data read-only; POST schedule admin-only).
 * MENGIKUTI pola auth route existing (verifyStaffSession).
 */
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { verifyStaffSession } from '@/lib/auth';
import { getSnapshotsInRange } from '@/lib/dailySnapshot';
import { computeRiskMetrics } from '@/lib/analyticsMetrics';
import { runStressTest, runScenarioSuite } from '@/lib/stressTest';
import { buildSlippageTrend, flagSlippageBreaches } from '@/lib/slippageTrend';
import { computeBrokerHealth } from '@/lib/brokerHealth';
import {
  getScheduledReportConfig,
  setScheduledReportConfig,
  getPreviousMonthRange,
  shouldSendNow,
  runScheduledSend,
} from '@/lib/scheduledReportsStore';
// FIX (24 Agu 2026, permintaan Boss — transparansi pengiriman email):
// status SMTP AWS SES + kirim test email dari UI Laporan Terjadwal.
// Status kini dibaca dari smtpConfigStore (setup via menu Pengaturan).
import { isSmtpConfigured, sendTestEmail } from '@/lib/emailSender';
import { getSmtpPublicStatus } from '@/lib/smtpConfigStore';
import { generatePerformanceReportPDF } from '@/lib/pdfReport';

export const dynamic = "force-dynamic";

export const runtime = 'nodejs';

export async function GET(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const section = url.searchParams.get('section') || 'metrics';

  try {
    if (section === 'metrics') {
      const from = url.searchParams.get('from');
      const until = url.searchParams.get('until');
      const today = new Date().toISOString().slice(0, 10);
      const snapshots = getSnapshotsInRange(
        from || `${new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10)}`,
        until || today
      );
      const metrics = computeRiskMetrics(snapshots);
      return NextResponse.json({ ok: true, metrics });
    }

    // Section yang butuh akun live
    const { getAllAccountsPublicView } = await import('@/lib/accountStore');
    const accounts = getAllAccountsPublicView() || [];

    if (section === 'stress') {
      const pct = parseFloat(url.searchParams.get('pct') || '-2');
      const detail = runStressTest(accounts, { pct: isFinite(pct) ? pct : -2 });
      const suite = runScenarioSuite(accounts);
      return NextResponse.json({ ok: true, detail, suite });
    }

    if (section === 'slippage') {
      const fxRates = {}; // frictionStore punya fallback internal kurs
      const trend = buildSlippageTrend(accounts, fxRates);
      const breaches = flagSlippageBreaches(trend, parseFloat(url.searchParams.get('threshold') || '1'));
      return NextResponse.json({ ok: true, trend, breaches });
    }

    if (section === 'broker-health') {
      const health = computeBrokerHealth(accounts, {});
      return NextResponse.json({ ok: true, brokers: health });
    }

    if (section === 'schedule') {
      const schedule = getScheduledReportConfig();
      // Status SMTP dikirim ke UI supaya user tahu laporan akan dikirim
      // dari email mana & apakah sudah siap kirim (24 Agu 2026).
      const smtp = getSmtpPublicStatus();
      return NextResponse.json({ ok: true, schedule, smtp });
    }

    return NextResponse.json({ ok: false, message: `Section tidak dikenal: ${section}` }, { status: 400 });
  } catch (e) {
    console.error('[api/analytics] Error:', e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 500 });
  }
}

// POST — aksi: generate PDF manual, force-run schedule, atau update config
export async function POST(req) {
  const session = await verifyStaffSession(req);
  if (!session.ok || session.role !== 'admin') {
    return NextResponse.json({ ok: false, message: 'Admin only' }, { status: 403 });
  }
  try {
    const body = await req.json();
    const { action } = body;

    // ── Aksi: generate PDF manual ──
    if (action === 'generate-report') {
      const from = body.from;
      const until = body.until;
      if (!from || !until) {
        return NextResponse.json({ ok: false, message: 'Param from & until required (YYYY-MM-DD)' }, { status: 400 });
      }
      const snapshots = getSnapshotsInRange(from, until);
      if (!snapshots || snapshots.length === 0) {
        return NextResponse.json({ ok: false, message: 'Tidak ada snapshot di rentang tersebut' }, { status: 404 });
      }
      const pdfBuf = await generatePerformanceReportPDF(snapshots, from, until);
      return new Response(pdfBuf, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="performance_report_${from}_to_${until}.pdf"`,
        },
      });
    }

    // ── Aksi: force-run jadwal ──
    if (action === 'run-scheduled-now') {
      const { from, until, monthKey } = getPreviousMonthRange();
      const snapshots = getSnapshotsInRange(from, until);
      if (!snapshots || snapshots.length === 0) {
        return NextResponse.json({ ok: false, message: `Tidak ada snapshot untuk bulan ${monthKey}` }, { status: 404 });
      }
      const pdfBuf = await generatePerformanceReportPDF(snapshots, from, until);
      // Simpan ke volume
      const fs = await import('fs');
      const path = await import('path');
      const dataDir = process.env.DAILY_SNAPSHOT_PATH
        ? (await import('path')).dirname(process.env.DAILY_SNAPSHOT_PATH)
        : (await import('path')).join(process.cwd(), 'data');
      const pdfPath = path.join(dataDir, `monthly_report_${monthKey}.pdf`);
      fs.writeFileSync(pdfPath, pdfBuf);

      // Mark sent
      const cfg = getScheduledReportConfig();
      setScheduledReportConfig({ ...cfg, lastSentMonth: monthKey });

      return NextResponse.json({
        ok: true,
        message: `✅ Laporan ${monthKey} berhasil dibuat`,
        pdfPath,
        monthKey,
      });
    }

    // ── Aksi: test email (24 Agu 2026, permintaan Boss — verifikasi
    // SMTP + from address sebelum andalkan pengiriman bulanan) ──
    if (action === 'test-email') {
      const email = String(body.email || '').trim();
      if (!email.includes('@')) {
        return NextResponse.json({ ok: false, message: 'Email tujuan tidak valid' }, { status: 400 });
      }
      const result = await sendTestEmail(email);
      if (result.sent) {
        return NextResponse.json({ ok: true, message: `✅ Test email terkirim ke ${email}`, messageId: result.messageId });
      }
      return NextResponse.json({ ok: false, message: `❌ Gagal kirim: ${result.reason}` }, { status: 400 });
    }

    // ── Default: update config schedule ──
    const schedule = setScheduledReportConfig(body);
    return NextResponse.json({ ok: true, schedule });
  } catch (e) {
    console.error('[api/analytics] POST Error:', e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
  }
}