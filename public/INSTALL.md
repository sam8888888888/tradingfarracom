# ZIP 1 — Jam Sesi Dunia (Header) + Halaman HOME
Tanggal: 13 Juli 2026

## Isi paket
- components/GlobalHeader.jsx   (GANTI file lama — sudah backup dulu di server)
- app/home/page.js              (BARU)
- app/home/HomeClient.jsx       (BARU)

## Langkah instalasi di server (Contabo, /opt/command-center)

1. Backup dulu (wajib):
   cd /opt/command-center
   cp components/GlobalHeader.jsx components/GlobalHeader.jsx.bak_13jul

2. Upload zip ini ke server (via WinSCP/Termius), lalu extract ke folder sementara:
   mkdir -p /tmp/zip1_extract
   unzip zip1_batch.zip -d /tmp/zip1_extract

3. Salin file ke lokasi final (PERHATIKAN ada folder "zip1_package/" di
   dalam hasil extract -- ini folder pembungkus, wajib disertakan di path):
   cp /tmp/zip1_extract/zip1_package/components/GlobalHeader.jsx /opt/command-center/components/GlobalHeader.jsx
   mkdir -p /opt/command-center/app/home
   cp /tmp/zip1_extract/zip1_package/app/home/page.js /opt/command-center/app/home/page.js
   cp /tmp/zip1_extract/zip1_package/app/home/HomeClient.jsx /opt/command-center/app/home/HomeClient.jsx

4. Verifikasi file masuk dengan benar:
   ls -la /opt/command-center/app/home/
   wc -l /opt/command-center/components/GlobalHeader.jsx

5. Rebuild:
   cd /opt/command-center
   docker compose down
   docker compose up -d --build
   docker compose logs --tail=50 | grep -i error

6. Tes di browser:
   - Buka /ringkasan -> pastikan baris jam 6 kota muncul rapi di bawah header
   - Klik logo/judul -> harus ke /home (bukan /ringkasan lagi)
   - Buka /home langsung -> pastikan sapaan + status online/offline + kartu menu muncul
   - Cek di HP: jam harus wrap 3 kolom x 2 baris, kartu menu collapse 1 kolom

## Catatan penting
- Menu nav "Laporan" dan "Pengaturan" di header SEKARANG mengarah ke
  /laporan dan /pengaturan yang BELUM DIBUAT (menunggu Zip 2). Klik ke
  situ akan 404 sementara -- ini NORMAL, bukan bug.
- Route lama (/admin, /admin/settings, /admin/users, /admin/reports,
  /admin/chart) TIDAK disentuh sama sekali di zip ini, semua masih
  aktif seperti biasa.
