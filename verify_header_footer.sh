#!/bin/bash
cd /opt/command-center || exit 1

FILES=(
  "app/ringkasan/RingkasanClient.jsx"
  "components/FleetGrid.jsx"
  "app/admin/AdminClient.jsx"
  "app/admin/reports/ReportsClient.jsx"
  "app/admin/chart/ChartClient.jsx"
  "app/admin/users/UsersClient.jsx"
  "app/admin/settings/SettingsClient.jsx"
)

echo "=========================================="
echo "  VERIFIKASI HEADER & FOOTER — SEMUA HALAMAN"
echo "=========================================="
echo ""

ALL_OK=true

for f in "${FILES[@]}"; do
  if [ ! -f "$f" ]; then
    echo "❌ FILE TIDAK ADA: $f"
    ALL_OK=false
    continue
  fi

  has_header=$(grep -c "GlobalHeader" "$f")
  has_footer=$(grep -c "GlobalFooter" "$f")

  if [ "$has_header" -ge 2 ] && [ "$has_footer" -ge 2 ]; then
    echo "✅ $f — Header OK, Footer OK"
  else
    echo "❌ $f — Header:$has_header Footer:$has_footer"
    ALL_OK=false
  fi
done

echo ""
if [ "$ALL_OK" = true ]; then
  echo "✅ SEMUA HALAMAN LENGKAP"
else
  echo "⚠️  ADA YANG BELUM LENGKAP"
fi

echo ""
echo "=== Bonus checks ==="
if [ -f "components/GlobalFooter.jsx" ]; then
  echo "✅ GlobalFooter.jsx ADA"
else
  echo "❌ GlobalFooter.jsx TIDAK ADA"
fi

if grep -q "api/zones" components/GlobalHeader.jsx 2>/dev/null; then
  echo "✅ Sistem Zona terpasang"
else
  echo "❌ Sistem Zona BELUM terpasang"
fi
