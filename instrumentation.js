/**
 * INSTRUMENTATION HOOK (Next.js 14+, dijalankan sekali saat server start)
 * =====================================================================
 * (Riwayat v1 & v2 dipertahankan di komentar file backup terpisah.)
 *
 * FIX v3 (14 Jul 2026, atas masukan second opinion / ChatGPT): v2 tidak
 * menangkap APA PUN saat restart terjadi -- kemungkinan besar karena
 * Next.js standalone (server.js auto-generated) sudah punya SIGTERM
 * handler SENDIRI yang memanggil process.exit() SINKRON duluan, sebelum
 * listener 'SIGTERM'/'beforeExit'/'exit' kita sempat jalan (begitu salah
 * satu listener panggil process.exit() secara sinkron, proses langsung
 * mati -- listener lain yang terdaftar untuk event sama tidak sempat
 * dieksekusi).
 *
 * Solusinya: MONKEY-PATCH process.exit itu sendiri (bukan cuma pasang
 * listener event) -- ini mencegat SIAPA PUN yang memanggilnya, dari mana
 * pun asalnya (kode kita, Next.js internal, atau dependency), dan catat
 * stack trace persis di titik itu dipanggil, SEBELUM proses benar-benar
 * keluar. Ditambah log berkala jumlah "active handles" (koneksi/timer
 * yang menahan event loop tetap hidup) untuk melihat pola menjelang exit.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    console.error('[instrumentation] register() dipanggil, siap pantau proses. Waktu:', new Date().toISOString());

    // PENCABUTAN SESI (audit login 5 Des 2026): pasang pemeriksa token yang
    // sudah di-logout ke globalThis — berlaku untuk SEMUA route API & halaman
    // server di proses ini (jaring pengaman kedua selain lib/auth.js).
    try {
      const { installRevocation } = await import('./lib/revokedStore');
      installRevocation();
      console.error('[instrumentation] revocation checker terpasang.');
    } catch (e) {
      console.error('[instrumentation] revocation GAGAL dipasang:', e && e.message);
    }

    // MONKEY-PATCH process.exit -- taruh di baris paling awal register(),
    // supaya mencegat SEMUA pemanggilan exit, dari mana pun asalnya,
    // termasuk kalau Next.js internal sendiri yang memanggilnya duluan.
    const originalExit = process.exit.bind(process);
    process.exit = function patchedExit(code) {
      console.error('[MONKEY-PATCH process.exit DIPANGGIL] code:', code, '| waktu:', new Date().toISOString());
      console.error(new Error('Stack trace pemanggil process.exit').stack);
      try {
        const handles = process._getActiveHandles ? process._getActiveHandles() : [];
        console.error('[MONKEY-PATCH] Jumlah active handles saat exit dipanggil:', handles.length,
          '| jenis:', handles.map((h) => h && h.constructor ? h.constructor.name : typeof h));
      } catch (e) {
        console.error('[MONKEY-PATCH] Gagal baca active handles:', e.message);
      }
      return originalExit(code);
    };

    process.on('uncaughtException', (err) => {
      console.error('[FATAL uncaughtException]', err && err.stack ? err.stack : err);
    });
    process.on('unhandledRejection', (reason) => {
      console.error('[FATAL unhandledRejection]', reason);
    });
    process.on('beforeExit', (code) => {
      let handleInfo = 'n/a';
      try {
        const handles = process._getActiveHandles ? process._getActiveHandles() : [];
        handleInfo = `count=${handles.length}, types=${handles.map((h) => h && h.constructor ? h.constructor.name : typeof h).join(',')}`;
      } catch (e) {}
      console.error('[DEBUG beforeExit] Event loop kosong, proses akan keluar ALAMI. code:', code, '| handles:', handleInfo, '| waktu:', new Date().toISOString());
    });
    process.on('exit', (code) => {
      console.error('[DEBUG exit] Proses benar-benar keluar, code:', code, '| waktu:', new Date().toISOString());
    });
    process.on('SIGTERM', () => {
      console.error('[DEBUG SIGTERM] Proses menerima sinyal SIGTERM | waktu:', new Date().toISOString());
      // SENGAJA TIDAK exit() di sini lagi -- biar kita lihat urutan asli:
      // kalau ada handler lain (misal punya Next.js sendiri) yang lebih
      // dulu terdaftar dan langsung exit, baris exit di sini bisa jadi
      // tidak akan pernah tercapai -- itu sendiri adalah bukti penting.
    });

    // Log berkala jumlah active handles, supaya kelihatan pola PENURUNAN
    // menjelang proses keluar sendiri (misal: 46 koneksi -> 10 -> 0).
    setInterval(() => {
      try {
        const handles = process._getActiveHandles ? process._getActiveHandles() : [];
        console.error('[MONITOR active handles]', handles.length, '| waktu:', new Date().toISOString());
      } catch (e) {}
    }, 60_000);

    // FIX (11 Agu 2026, audit Reports — K1 KRITIS): Scheduler Daily Snapshot
    // SEBELUMNYA ada di module scope accountStore.js, yang HANYA di-load saat
    // route /api/ingest dipanggil (EA kirim data). Akibatnya: EA mati/MT5
    // tidak dibuka → /api/ingest tidak pernah dipanggil → module tidak di-load
    // → interval TIDAK PERNAH jalan → snapshot harian MATI berhari-hari
    // (contoh nyata: 07-10 Agu 2026 TIDAK ADA snapshot sama sekali).
    // Solusi: pasang scheduler DI SINI (instrumentation register() dipanggil
    // SEKALI saat server start, terlepas dari lalu lintas EA) — dijamin hidup
    // selama proses server jalan. Gunakan dynamic import supaya tidak membebani
    // startup & tidak memicu circular dependency.
    let snapshotTimerStarted = false;
    function ensureDailySnapshotScheduler() {
      if (snapshotTimerStarted) return;
      snapshotTimerStarted = true;
      try {
        // Path RELATIVE dari file instrumentation (root project) — lebih aman
        // daripada /app/... absolut yang bisa gagal di bundle standalone.
        import('./lib/dailySnapshot.js')
          .then(async (mod) => {
            const accountStore = await import('./lib/accountStore.js');
            setInterval(() => {
              try {
                mod.checkAndTakeDailySnapshot(accountStore.getAllAccountsPublicView);
              } catch (e) {
                console.error('[snapshot-scheduler] Gagal:', e.message);
              }
            }, 60_000);
            console.error('[snapshot-scheduler] ✅ Scheduler snapshot harian AKTIF (independen dari EA).');
          })
          .catch((e) => console.error('[snapshot-scheduler] Gagal import:', e.message));
      } catch (e) {
        console.error('[snapshot-scheduler] Init error:', e.message);
      }
    }
    // Mulai scheduler segera (tidak menunggu request pertama)
    ensureDailySnapshotScheduler();

    // FIX (22 Agu 2026 — notifikasi berhenti): Scheduler post-mortem
    // SEBELUMNYA numpang di module scope dailyPostMortem.js yang HANYA
    // di-load kalau route /api/ingest dipanggil (EA kirim data). EA diam
    // → route tidak pernah di-load → scheduler tidak pernah hidup →
    // notifikasi Telegram berhenti total walau CC sehat. Solusi sama
    // seperti snapshot: pasang di instrumentation (startup), independen EA.
    let postMortemTimerStarted = false;
    function ensurePostMortemScheduler() {
      if (postMortemTimerStarted) return;
      postMortemTimerStarted = true;
      try {
        import('./lib/dailyPostMortem.js')
          .then((mod) => {
            setInterval(() => {
              try {
                mod.checkPostMortemSchedule();
              } catch (e) {
                console.error('[postMortem-scheduler] Gagal:', e.message);
              }
            }, 60_000);
            console.error('[postMortem-scheduler] ✅ Scheduler post-mortem AKTIF (independen dari EA).');
          })
          .catch((e) => console.error('[postMortem-scheduler] Gagal import:', e.message));
      } catch (e) {
        console.error('[postMortem-scheduler] Init error:', e.message);
      }
    }
    ensurePostMortemScheduler();

    // WATCHDOG (22 Agu 2026 — whitelabel-friendly): monitoring EA otomatis
    // + notifikasi Telegram, diatur dari dashboard /monitoring. Juga
    // dipasang di sini supaya hidup terlepas dari lalu lintas EA.
    let watchdogTimerStarted = false;
    function ensureWatchdogScheduler() {
      if (watchdogTimerStarted) return;
      watchdogTimerStarted = true;
      try {
        import('./lib/watchdog.js')
          .then((mod) => {
            mod.startWatchdogScheduler();
          })
          .catch((e) => console.error('[watchdog-scheduler] Gagal import:', e.message));
      } catch (e) {
        console.error('[watchdog-scheduler] Init error:', e.message);
      }
    }
    ensureWatchdogScheduler();
    // FITUR BARU (23 Agu 2026 — audit Aaron poin #7): laporan PDF bulanan
    // terjadwal + Telegram notify. Config dari /analytics → tab Schedule.
    let scheduledReportTimerStarted = false;
    function ensureScheduledReportScheduler() {
      if (scheduledReportTimerStarted) return;
      scheduledReportTimerStarted = true;
      try {
        import("./lib/scheduledReportsStore.js")
          .then(async (mod) => {
            const { getSnapshotsInRange } = await import("./lib/dailySnapshot.js");
            const { generatePerformanceReportPDF } = await import("./lib/pdfReport.js");
            const { sendTelegramAlert } = await import("./lib/telegramAlert.js");
            const { sendReportEmail } = await import("./lib/emailSender.js");
            async function genPdf(from, until) {
              const snapshots = getSnapshotsInRange(from, until);
              return generatePerformanceReportPDF(snapshots, from, until, {});
            }
            setInterval(async () => {
              try {
                const res = await mod.runScheduledSend({
                  generatePdfFn: genPdf,
                  sendTelegramFn: (msg) => sendTelegramAlert(msg),
                  sendEmailFn: (opts) => sendReportEmail(opts),
                });
                if (res.sent) console.error("[scheduledReport-scheduler] OK:", res.monthKey);
              } catch (e) {
                console.error("[scheduledReport-scheduler] Gagal:", e.message);
              }
            }, 10 * 60_000);
            console.error("[scheduledReport-scheduler] Scheduler laporan terjadwal AKTIF.");
          })
          .catch((e) => console.error("[scheduledReport-scheduler] Gagal import:", e.message));
      } catch (e) {
        console.error("[scheduledReport-scheduler] Init error:", e.message);
      }
    }
    ensureScheduledReportScheduler();

    // FIX (24 Agu 2026, lisensi CC): phone-home checker tiap 60 menit
    // (lebih sering dari interval 24 jam untuk catch early).
    let ccLicenseTimerStarted = false;
    function ensureCcLicenseScheduler() {
      if (ccLicenseTimerStarted) return;
      ccLicenseTimerStarted = true;
      try {
        import("./lib/ccLicenseStore.js")
          .then(async (mod) => {
            async function runCheck() {
              try {
                const res = await mod.checkLicenseIfNeeded();
                if (res.checked) {
                  console.error("[ccLicense-scheduler]", res.ok ? "OK" : "FAIL", ":", res.message, "| status:", res.status);
                }
              } catch (e) {
                console.error("[ccLicense-scheduler] Gagal:", e.message);
              }
            }
            // Jalankan sekali di startup + tiap 60 menit
            await runCheck();
            setInterval(runCheck, 60 * 60_000);
            console.error("[ccLicense-scheduler] Scheduler lisensi CC AKTIF (check tiap 60m).");
          })
          .catch((e) => console.error("[ccLicense-scheduler] Gagal import:", e.message));
      } catch (e) {
        console.error("[ccLicense-scheduler] Init error:", e.message);
      }
    }
    ensureCcLicenseScheduler();

    // FIX (25 Agu 2026, #10 — permintaan Boss): heartbeat uptime/SLA.
    // Catat tiap 5 menit ke uptime.log — bukti dashboard tidak down.
    const { appendUptimeHeartbeat } = await import("@/lib/uptimeStore");
    appendUptimeHeartbeat();
    const uptimeTimer = setInterval(() => {
      try {
        appendUptimeHeartbeat();
      } catch {}
    }, 5 * 60 * 1000);
    if (uptimeTimer.unref) uptimeTimer.unref();

    // FIX (25 Agu 2026, #4 — permintaan Boss): laporan terjadwal INVESTOR.
    // Cek tiap 30 menit: jika sudah waktunya (tanggal+jam GMT+8) & belum
    // terkirim bulan ini → kirim PDF ke email tiap investor aktif.
    let investorReportTimerStarted = false;
    function ensureInvestorReportScheduler() {
      if (investorReportTimerStarted) return;
      investorReportTimerStarted = true;
      try {
        import("./lib/investorScheduleStore.js")
          .then(async (mod) => {
            async function runCheck() {
              try {
                const due = mod.isInvestorReportDue(new Date());
                if (!due) return;
                console.error("[investor-report-scheduler] Jadwal jatuh tempo — mulai kirim...");
                const { sendAllInvestorReports } = await import("./app/api/investors/schedule/route.js").catch(() => ({ sendAllInvestorReports: null }));
                if (!sendAllInvestorReports) return;
                const r = await sendAllInvestorReports();
                console.error("[investor-report-scheduler] Selesai: sent=" + r.sent + " skipped=" + r.skipped + " bulan=" + r.monthLabel);
              } catch (e) {
                console.error("[investor-report-scheduler] Gagal:", e.message);
              }
            }
            // cek setiap 30 menit (tidak perlu jalankan di startup agar tidak spam)
            setInterval(runCheck, 30 * 60_000);
            console.error("[investor-report-scheduler] Scheduler laporan investor AKTIF (cek tiap 30m).");
          })
          .catch((e) => console.error("[investor-report-scheduler] Gagal import:", e.message));
      } catch (e) {
        console.error("[investor-report-scheduler] Init error:", e.message);
      }
    }
    ensureInvestorReportScheduler();
  }
}
