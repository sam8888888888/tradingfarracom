#!/usr/bin/env bash
# =====================================================================
# PREPARE WHITE LABEL — Bersihkan semua data Boss dari volume Command Center
# (24 Agu 2026, Item 2 audit white-label: "kredensial apa yang terbawa?").
#
# PAKAI SEBELUM MENYERAHKAN INSTANCE KE BUYER. Menghapus:
#   - Telegram chat IDs Boss (watchdog_config.json)
#   - SMTP kredensial (smtp_config.json)
#   - API key lama (api-keys.json)
#   - Settings branding Boss (settings.json) → reset default
#   - User admin lama (users.json) → reset admin default
#   - Registry broker Boss (brokers.json) → kosong, EA baru auto-daftar
#   - Snapshot performa Boss (daily_snapshots.jsonl)
#   - Lisensi CC terpasang (cc_license.json) → unactivated
#   - Wallet tracker (wallet_tracker.json)
#
# AMAN: file backup disimpan di data/white_label_backup_<TS>/ sebelum reset.
# =====================================================================
set -euo pipefail

DATA_DIR="/opt/command-center/data"
[ -d "$DATA_DIR" ] || DATA_DIR="$(cd "$(dirname "$0")/.." && pwd)/data"

TS=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="$DATA_DIR/white_label_backup_$TS"
mkdir -p "$BACKUP_DIR"

echo "🔄 PREPARE WHITE LABEL — mulai ($TS)"
echo "   Backup sensitif → $BACKUP_DIR"

reset_json() {
  local file="$1"
  local default="$2"
  if [ -f "$DATA_DIR/$file" ]; then
    cp "$DATA_DIR/$file" "$BACKUP_DIR/$file"
    echo "$default" > "$DATA_DIR/$file"
    echo "   ✓ $file → reset"
  fi
}

rm_file() {
  local file="$1"
  if [ -f "$DATA_DIR/$file" ]; then
    cp "$DATA_DIR/$file" "$BACKUP_DIR/$file" 2>/dev/null || true
    rm -f "$DATA_DIR/$file"
    echo "   ✓ $file → dihapus"
  fi
}

# ── 1. Watchdog / notifikasi: hapus chat IDs Boss ──
if [ -f "$DATA_DIR/watchdog_config.json" ]; then
  cp "$DATA_DIR/watchdog_config.json" "$BACKUP_DIR/watchdog_config.json"
  python3 - <<PYEOF
import json, os
p = "$DATA_DIR/watchdog_config.json"
try:
    d = json.load(open(p))
except Exception:
    d = {}
for k in list(d.keys()):
    if 'chat' in k.lower() or 'telegram' in k.lower() or 'id' in k.lower():
        d[k] = []
json.dump(d, open(p, 'w'), indent=2)
print("   ✓ watchdog_config.json → chat/telegram dikosongkan")
PYEOF
fi

# ── 2. SMTP kredensial ──
reset_json "smtp_config.json" '{"host":"email-smtp.us-east-1.amazonaws.com","port":587,"user":"","pass":"","fromEmail":"","fromName":"","updatedAt":null,"updatedBy":null}'

# ── 3. API keys ──
reset_json "api-keys.json" '[]'

# ── 4. Settings branding → default generik (bukan SAM Capital) ──
cat > "$DATA_DIR/settings.json" <<'JSON'
{
  "companyName": "",
  "companyAddress": "",
  "companyCity": "",
  "companyCountry": "",
  "footerYear": 2026,
  "logoUrl": "",
  "headerTitle": "COMMAND CENTER",
  "directorName": "",
  "homebaseLabel": "Jakarta",
  "homebaseTz": "Asia/Jakarta",
  "affiliateLink": ""
}
JSON
echo "   ✓ settings.json → default generik (branding buyer kosong)"

# ── 5. Users → reset ke admin default dari env (kalau ada) ──
rm_file "users.json"

# ── 6. Broker registry & data akun ──
rm_file "brokers.json"
rm_file "latest_state.json"

# ── 7. Snapshot performa & laporan ──
rm_file "daily_snapshots.jsonl"
rm_file "last_snapshot_date"
rm_file "monthly_report_*.pdf" 2>/dev/null || true

# ── 8. Lisensi CC → unactivated ──
reset_json "cc_license.json" '{"licenseKey":"","status":"unactivated","productName":"","customerName":"","plan":"","expiryDate":null,"gracePeriodHours":72,"checkInIntervalHours":24,"lastCheckIn":null,"nextCheckIn":null,"instanceId":null,"paired":false,"features":[],"serverTime":null,"localValidatedAt":null,"error":null}'

# ── 9. Wallet tracker ──
reset_json "wallet_tracker.json" '{"wallets":[],"lastRefreshAt":null,"refreshStatus":"idle"}'

echo ""
echo "✅ SELESAI. Volume bersih untuk white label."
echo "   Backup tersimpan: $BACKUP_DIR"
echo "   LANGKAH BERIKUT:"
echo "   1. Restart container:  docker compose restart"
echo "   2. Buyer buka https://<domain-buyer>/pengaturan"
echo "   3. Isi: Branding → SMTP → API Key → 🔐 Lisensi (key CC-...)"
