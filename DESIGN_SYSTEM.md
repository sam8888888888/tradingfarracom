# Design System — Command Center Redesign (trading.farraha.com)
# Sumber: mockup Mami (Dashboard + EA Fleet) + source live.
# Diterapkan HANYA pada instalasi baru trading.farraha.com.
# tradingcenter.site TIDAK DIUBAH.

## 1. Warna
- bg app        : #0B0E14
- sidebar bg    : #0E131A
- header bg     : #0B0E14
- card bg       : #111827
- card hover    : #1A2332
- border        : #1F2A37
- teks primer   : #F8FAFC
- teks sekunder : #94A3B8
- teks muted     : #64748B
- aksen utama   : #2DD4BF (teal)
- aksen gelap   : #14B8A6
- sukses hijau  : #10B981
- peringatan amber: #F59E0B
- kritis merah  : #EF4444
- info biru     : #3B82F6
- offline abu   : #64748B

## 2. Tipografi
- Sans: Inter / system-ui, weight 400/500/600/700
- Mono: JetBrains Mono (angka & KPI)
- Judul halaman 28-32px bold, kartu 16-18px 600, body 13-14px, label 10-11px uppercase tracking 0.05em

## 3. Layout
- Sidebar kiri tetap 240px (menu lengkap, semua route)
- Header atas 3 baris: logo | judul gold | info institusi ; jam sesi pasar ; navigasi
- Konten grid responsif, card border-radius 12px, padding 20-24px, gap 24px
- Table: header uppercase, row hover #1A2332, status pill, aksi teal

## 4. Efek
- Glow halus pada aksen: box-shadow 0 0 8px rgba(45,212,191,0.5)
- Active nav: border kiri 2px teal + background teal tint
- Count-up animasi requestAnimationFrame (tanpa dependency baru)
- Chart: area fill gradient teal, line drop-shadow

## 5. Prinsip
- Semua fitur & route existing WAJIB ADA (lihat MENU_INVENTORY.md)
- Hanya CSS/komponen wrapper yang diubah — logika & API tidak diubah
- Label CONCEPT/DEMO/SAMPLE pada data ilustratif, data live jelas beda
- tradingcenter.site TIDAK DIUBAH, TIDAK DIRESTART