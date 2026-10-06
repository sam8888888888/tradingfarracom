// ITEM 6 — FIX LOGO DI PDF
// File: app/laporan/LaporanClient.jsx atau komponen PDF generator
// 
// MASALAH: Logo teks putih tidak muncul di PDF karena background PDF putih
// SOLUSI: Wrap logo dengan div background gelap + text-shadow
//
// Cari bagian render logo di komponen laporan, ganti dengan ini:

// ❌ SEBELUM (logo tidak muncul di PDF):
// <img src={logoUrl} className="h-12 w-auto" />
// atau
// <span className="text-white font-bold">⚡ Command Center</span>

// ✅ SESUDAH (logo muncul di PDF):
// 
// Untuk logo gambar:
export function LogoPDFSafe({ logoUrl, companyName, size = "h-12" }) {
  if (logoUrl) {
    return (
      <div style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: '#0A0F1A',          // background gelap di belakang logo
        padding: '6px 12px',
        borderRadius: '6px',
        border: '1px solid #D4AF37',
      }}>
        <img
          src={logoUrl}
          alt={companyName || "Logo"}
          style={{
            height: '40px',
            width: 'auto',
            maxWidth: '160px',
            objectFit: 'contain',
            filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.6))',  // shadow putih
          }}
        />
      </div>
    );
  }

  // Fallback: teks logo dengan background gelap
  return (
    <div style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '8px',
      background: '#0A0F1A',
      padding: '8px 16px',
      borderRadius: '6px',
      border: '1px solid #D4AF37',
    }}>
      <span style={{ fontSize: '20px' }}>⚡</span>
      <div>
        <div style={{
          color: '#D4AF37',
          fontWeight: 'bold',
          fontFamily: 'monospace',
          fontSize: '14px',
          textShadow: '0 0 8px rgba(212,175,55,0.8)',  // shadow emas
        }}>
          {companyName || 'Command Center'}
        </div>
        <div style={{
          color: '#888',
          fontSize: '10px',
          fontFamily: 'monospace',
        }}>
          Trading System
        </div>
      </div>
    </div>
  );
}

// CARA PAKAI di komponen PDF/Laporan:
// import { LogoPDFSafe } from './LogoPDFSafe';
// <LogoPDFSafe logoUrl={settings?.reportLogoUrl || settings?.logoUrl} companyName={settings?.companyName} />
//
// CATATAN untuk Rena:
// Cari file PDF generator di /opt/command-center/app/laporan/
// Ganti semua <img logo> dengan komponen LogoPDFSafe ini
// Pastikan settings?.reportLogoUrl diambil dari settingsStore
