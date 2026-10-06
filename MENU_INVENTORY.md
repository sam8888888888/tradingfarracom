# MENU_INVENTORY.md — Semua route & fitur existing (source live)
# Digunakan sebagai basis desain trading.farraha.com.
# TIDAK ADA fitur yang dihapus, dipindahkan, atau disederhanakan.

## Halaman (route)
| Route | Komponen | Keterangan |
|---|---|---|
| / | app/page.js | Landing |
| /home | app/home/HomeClient.jsx | Dashboard utama (FleetGrid) |
| /kontrol | app/kontrol/KontrolClient.jsx | Broker Control Panel |
| /ringkasan | app/ringkasan/RingkasanClient.jsx | Executive Summary (gabungan Summary+Cockpit) |
| /laporan | app/laporan/LaporanClient.jsx | Laporan |
| /reporting | app/reporting/ReportingClient.jsx | Reporting (tab Summary+Reports) |
| /risk | app/risk/RiskClient.jsx | Risk Engine |
| /vault | app/vault/VaultClient.jsx | Crypto Wallets |
| /wealth | app/wealth/WealthClient.jsx | Wealth |
| /investor | app/investor/InvestorClient.jsx | Investor Center |
| /audit-trading | app/audit-trading/AuditTradingClient.jsx | Audit Trading |
| /analytics | app/analytics/AnalyticsClient.jsx | Analytics |
| /connections | app/connections/ConnectionsClient.jsx | Connections |
| /monitoring | app/monitoring/MonitoringClient.jsx | Monitoring |
| /presentasi | app/presentasi/PresentationClient.jsx | Presentation |
| /roadmap | app/roadmap/RoadmapClient.jsx | Roadmap |
| /settings | app/pengaturan/PengaturanClient.jsx | Settings (Pengaturan) |
| /setup | app/setup/SetupClient.jsx | Setup Awal |
| /contact | app/contact/page.jsx | Contact |
| /login | app/login/page.js | Login |
| /performance/[zone] | app/performance/[zone]/page.js | Performance by zone |
| /pengaturan | app/pengaturan/AktivasiClient.jsx | Aktivasi (legacy route, tetap ada) |

## Menu nav GlobalHeader (semua route, tanpa dropdown)
/home, /reporting, /roadmap, /audit-trading, /control, /risk, /vault,
/investor, /connections, /settings, /performance/{cent,propfirm,...}
+ zona performance dinamis dari lib/zoneStore.js

## Role akses
- admin: semua menu
- sekretaris: semua kecuali /settings
- investor: /investor, /roadmap, /reporting
- guest: /home, /reporting (summary)

## API (80 route) — tidak diubah
/lihat semua route di app/api/ — lihat inventory sebelumnya