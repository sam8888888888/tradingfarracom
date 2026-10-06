# ZIP 2 — Grafik Live Ringkasan + Laporan (Zona/Broker) + Pengaturan
Tanggal: 13 Juli 2026

## ⚠️ URUTAN INSTALASI — PASANG ZIP 1 DULU (atau bersamaan)
Zip 2 ini TIDAK akan error/gagal build walau Zip 1 belum terpasang
(karena components/GlobalHeader.jsx versi LAMA yang masih ada di server
tetap cukup untuk memuaskan `import GlobalHeader from "@/components/
GlobalHeader"` di semua file baru Zip 2). TAPI kalau Zip 1 belum
dipasang, menu navigasi "Laporan" dan "Pengaturan" belum akan muncul di
header -- halaman ini cuma bisa diakses lewat ketik URL manual
(/laporan, /pengaturan), bukan lewat klik menu. Rekomendasi: pasang
Zip 1 dulu, verifikasi jalan, baru lanjut pasang Zip 2 ini.

## Isi paket
FILE YANG DIGANTI (backup dulu, sudah ada di server):
- app/ringkasan/RingkasanClient.jsx   (tambah Grafik Live Balance+P/L)
- middleware.js                       (tambah proteksi /laporan, /pengaturan)
- lib/dailySnapshot.js                (tambah breakdown byZone + byBroker)
- app/api/admin/reports/history/route.js  (tambah filter zone & broker)
- app/api/admin/reports/export/route.js   (tambah filter zone & broker)

FILE BARU:
- app/api/laporan/brokers/route.js    (endpoint daftar broker+zona utk Laporan)
- app/laporan/page.js
- app/laporan/LaporanClient.jsx
- app/pengaturan/page.js
- app/pengaturan/PengaturanClient.jsx

## ⚠️ ASUMSI YANG WAJIB DICEK SETELAH DEPLOY
`export/route.js` yang baru memakai pendekatan "adapter": data yang
sudah difilter Zona/Broker dibungkus ke bentuk {date, overall, bySymbol}
yang PERSIS SAMA seperti sebelumnya, supaya lib/pdfReport.js TIDAK PERLU
disentuh. Ini aman SELAMA generator PDF cuma baca snap.overall/bySymbol.
MOHON DICEK: download 1 PDF dengan filter broker aktif di halaman
Laporan, pastikan angkanya benar cuma broker itu (bukan gabungan semua).
Kalau salah, laporkan -- kemungkinan pdfReport.js baca field lain yang
belum di-adapt di sini.

## PENTING — Breakdown Zona/Broker di data historis
Snapshot LAMA (sebelum zip ini di-deploy) TIDAK PUNYA breakdown Zona/
Broker -- cuma overall+bySymbol. Breakdown baru muncul di snapshot
BARU mulai deploy ini (snapshot pertama jam 23:55 setelah rebuild).
Halaman Laporan sudah otomatis kasih catatan kuning kalau rentang yang
dipilih melebihi tanggal breakdown mulai ada -- ini SESUAI KEPUTUSAN
Boss (Opsi A), bukan bug.

## Langkah instalasi di server (Contabo, /opt/command-center)

1. Backup dulu SEMUA file yang akan diganti:
   cd /opt/command-center
   cp app/ringkasan/RingkasanClient.jsx app/ringkasan/RingkasanClient.jsx.bak_13jul
   cp middleware.js middleware.js.bak_13jul
   cp lib/dailySnapshot.js lib/dailySnapshot.js.bak_13jul
   cp app/api/admin/reports/history/route.js app/api/admin/reports/history/route.js.bak_13jul
   cp app/api/admin/reports/export/route.js app/api/admin/reports/export/route.js.bak_13jul

2. Extract zip ini:
   mkdir -p /tmp/zip2_extract
   unzip zip2_batch.zip -d /tmp/zip2_extract

3. Salin file yang DIGANTI ke lokasi final:
   cp /tmp/zip2_extract/zip2_package/app/ringkasan/RingkasanClient.jsx /opt/command-center/app/ringkasan/RingkasanClient.jsx
   cp /tmp/zip2_extract/zip2_package/middleware.js /opt/command-center/middleware.js
   cp /tmp/zip2_extract/zip2_package/lib/dailySnapshot.js /opt/command-center/lib/dailySnapshot.js
   cp /tmp/zip2_extract/zip2_package/app/api/admin/reports/history/route.js /opt/command-center/app/api/admin/reports/history/route.js
   cp /tmp/zip2_extract/zip2_package/app/api/admin/reports/export/route.js /opt/command-center/app/api/admin/reports/export/route.js

4. Salin file BARU (buat folder dulu kalau belum ada):
   mkdir -p /opt/command-center/app/api/laporan/brokers
   mkdir -p /opt/command-center/app/laporan
   mkdir -p /opt/command-center/app/pengaturan
   cp /tmp/zip2_extract/zip2_package/app/api/laporan/brokers/route.js /opt/command-center/app/api/laporan/brokers/route.js
   cp /tmp/zip2_extract/zip2_package/app/laporan/page.js /opt/command-center/app/laporan/page.js
   cp /tmp/zip2_extract/zip2_package/app/laporan/LaporanClient.jsx /opt/command-center/app/laporan/LaporanClient.jsx
   cp /tmp/zip2_extract/zip2_package/app/pengaturan/page.js /opt/command-center/app/pengaturan/page.js
   cp /tmp/zip2_extract/zip2_package/app/pengaturan/PengaturanClient.jsx /opt/command-center/app/pengaturan/PengaturanClient.jsx

5. Verifikasi semua file masuk:
   find /opt/command-center/app/laporan /opt/command-center/app/pengaturan /opt/command-center/app/api/laporan -type f

6. Rebuild:
   cd /opt/command-center
   docker compose down
   docker compose up -d --build
   docker compose logs --tail=80 | grep -i error

7. Tes di browser (URUTAN PENTING):
   a. Buka /ringkasan -> cek Grafik Live (Balance+P/L) muncul di atas Growth,
      tunggu ~10 detik lihat apakah grafik mulai bergerak
   b. Buka /laporan -> cek filter Periode/Zona/Broker berfungsi, grafik +
      tabel muncul, coba klik "Unduh Laporan PDF" dengan broker tertentu
      dan VERIFIKASI ISI PDF-nya (lihat catatan ASUMSI di atas)
   c. Buka /pengaturan -> cek 3 tab (Broker&Infrastruktur/User/Branding)
      semua data & tombol CRUD masih berfungsi seperti di /admin lama
   d. Login sebagai Sekretaris -> pastikan BISA akses /laporan, TIDAK BISA
      akses /pengaturan (redirect ke /home)
   e. Login sebagai Guest -> pastikan TIDAK BISA akses /laporan maupun
      /pengaturan sama sekali (redirect ke /home)
   f. Cek tampilan di HP untuk /laporan dan /pengaturan (tabel harus bisa
      di-scroll horizontal, form tetap rapi)

## Catatan
- Route lama (/admin, /admin/reports, /admin/chart, /admin/users,
  /admin/settings) TIDAK dihapus, masih aktif di belakang layar. Setelah
  Zip 1+2 ini terverifikasi jalan semua, beri tahu saya kalau Boss mau
  saya bantu hapus/redirect route lama tsb.
- Dropdown Aset/Instrumen di Laporan sengaja disembunyikan (cari komentar
  "ASET_HIDDEN" di LaporanClient.jsx) -- disiapkan untuk multi-instrumen
  mendatang, jangan dihapus.
