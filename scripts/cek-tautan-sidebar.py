#!/usr/bin/env python3
"""Pemeriksa tautan menu Sidebar — cegah kejadian /kontrol (tautan 404 di sidebar
sehingga menu terasa "kosong").

Pakai:
    python3 scripts/cek-tautan-sidebar.py http://127.0.0.1:3001 [th_session=<cookie>]
Kode keluar 1 kalau ada tautan yang mati (404).
CATATAN: lewat domain publik (Cloudflare) skrip ini kena 403 karena UA bukan
browser — untuk pemeriksaan pakai origin 127.0.0.1, atau tambahkan UA browser.
"""
import re
import sys
import urllib.request
import urllib.error
import pathlib

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3001").rstrip("/")
COOKIE = sys.argv[2] if len(sys.argv) > 2 else None

src = pathlib.Path(__file__).resolve().parent.parent / "components" / "Sidebar.jsx"
hrefs = sorted(set(re.findall(r'href:\s*"([^"]+)"', src.read_text())))
assert hrefs, "tidak ada tautan terbaca dari Sidebar.jsx — pola berubah?"

mati = []
for h in hrefs:
    req = urllib.request.Request(BASE + h)
    if COOKIE:
        req.add_header("Cookie", COOKIE)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    except Exception as e:  # jaringan
        code = f"ERR {e}"
    tanda = ""
    if code == 404:
        mati.append(h)
        tanda = "   <-- MATI"
    print(f"  {h:<24} {code}{tanda}")

print(f"\n{len(hrefs)} tautan diperiksa, {len(mati)} mati")
sys.exit(1 if mati else 0)
