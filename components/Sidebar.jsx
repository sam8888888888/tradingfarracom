"use client";
import { useEffect, useState } from "react";
import GlobalHeader from "./GlobalHeader";

/* 4 Des 2026 - permintaan Boss: sidebar 240px diganti header atas.
   Komponen ini dulu me-render <aside> sidebar; sekarang meneruskan ke
   GlobalHeader supaya 15 halaman yang masih import "Sidebar" ikut berubah.
   role diambil dari prop; kalau kosong/guest, diambil dari /api/auth/me
   agar menu lengkap tetap tampil di semua halaman.
   Versi asli: components/SidebarLegacy.jsx */
export default function Sidebar({ role }) {
  const [r, setR] = useState(role && role !== "guest" ? role : null);
  useEffect(() => {
    if (r) return;
    let alive = true;
    fetch("/api/auth/me")
      .then((x) => (x.ok ? x.json() : null))
      .then((d) => { if (alive && d?.role) setR(d.role); })
      .catch(() => {});
    return () => { alive = false; };
  }, [r]);
  return <GlobalHeader role={r || "guest"} />;
}
