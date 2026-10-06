# IMPLEMENTATION PLAN — trading.farraha.com redesign
# Tujuan: terapkan desain baru (dark navy/teal, sidebar kiri, premium) tanpa mengubah fitur.

## FASE 1 — Siapkan repo baru (BELUM DIAKSES)
1. Buat repo privat GitHub: sam8888888888/trading-farraha-com (atau nama yang Boss pilih)
2. Clone ke /home/farraha/.hermes/cache/scratch/trading-farraha-com
3. Copy source dari tradingcentersite (tanpa credential) → repo baru
4. Ganti referensi "TheDonLabs" / "Command Center" sesuai brand Baru (jika Boss tentukan)

## FASE 2 — Desain CSS (tanpa ubah logika)
1. Tambah app/globals.css: variabel warna + utility classes (DESIGN_SYSTEM.md)
2. Buat components/Sidebar.jsx: sidebar kiri lengkap (semua route, role-based show)
3. Buat components/AppShell.jsx: wrapper (sidebar + header + main + footer)
4. Ubah components/GlobalHeader.jsx: header 3 baris (logo|title|institution, jam sesi, nav)
5. Ubah components/GlobalFooter.jsx: footer sesuai brand baru
6. Tambah animasi count-up (requestAnimationFrame, tanpa dependency)

## FASE 3 — Terapkan ke tiap halaman (HANYA wrapper, bukan logika)
Untuk tiap Client component:
- Ganti <GlobalHeader> → <AppShell> (sidebar + header)
- Tambah className pada card sesuai desain
- Tambahkan label CONCEPT/DEMO/SAMPLE pada data ilustratif

## FASE 4 — Deploy
1. Konfigurasi domain trading.farraha.com (DNS, TLS)
2. Build & deploy ke hosting baru (BUKAN tradingcenter.site)
3. Verifikasi semua route & fitur

## PRINSIP
- TIDAK ADA fitur yang diubah, dihilangkan, atau disederhanakan
- Hanya CSS, className, wrapper component, animasi
- Logika, API, route, role tetap sama
- tradingcenter.site TIDAK DISENTUH
