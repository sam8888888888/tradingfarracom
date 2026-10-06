"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

/**
 * HALAMAN HOME (BARU — 13 Jul 2026, atas permintaan Boss)
 * =====================================================================
 * Halaman "selamat datang" + navigasi utama, BUKAN halaman data detail.
 * Jam sesi pasar dunia SUDAH tidak diulang di sini — sudah tampil terus
 * menerus di GlobalHeader (baris 2), jadi Home cukup fokus ke sapaan +
 * status ringkas + kartu jalan pintas ke tiap bagian.
 *
 * CATATAN UNTUK PENGEMBANGAN SELANJUTNYA (belum dikerjakan, atas
 * permintaan Boss ditunda dulu): kalau halaman ini masih terasa lega,
 * Boss berminat tambah widget Kalender Ekonomi dan/atau Berita Feed
 * finansial di sini. Ini BUTUH sumber data pihak ketiga (API kalender
 * ekonomi / RSS berita) yang belum terhubung ke sistem — jangan
 * dikerjakan sebelum didiskusikan ulang sumber datanya.
 */

function useAccountStatusCounts() {
  // Reuse pola yang sama dengan RingkasanClient.jsx (SSE /api/stream),
  // supaya sumber data status online/offline konsisten di semua halaman.
  const [accounts, setAccounts] = useState([]);
  const [connState, setConnState] = useState("connecting");
  const reconnectAttempt = useRef(0);

  const handleMessage = useCallback((event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === "full_refresh") {
      setAccounts(payload.accounts);
    } else if (payload.type === "update") {
      setAccounts((prev) => {
        const idx = prev.findIndex((a) => a.slot === payload.account.slot);
        if (idx === -1) return [...prev, payload.account].sort((a, b) => a.slot - b.slot);
        const next = [...prev];
        next[idx] = payload.account;
        return next;
      });
    } else if (payload.type === "remove") {
      setAccounts((prev) => prev.filter((a) => a.slot !== payload.slot));
    }
  }, []);

  useEffect(() => {
    let es;
    let reconnectTimer;
    function connect() {
      es = new EventSource("/api/stream");
      es.onopen = () => {
        setConnState("connected");
        reconnectAttempt.current = 0;
      };
      es.onmessage = handleMessage;
      es.onerror = () => {
        setConnState("disconnected");
        es.close();
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempt.current);
        reconnectAttempt.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    }
    connect();
    return () => {
      es?.close();
      clearTimeout(reconnectTimer);
    };
  }, [handleMessage]);

  const counts = useMemo(() => {
    const total = accounts.length;
    const online = accounts.filter((a) => a.netStatus !== "offline").length;
    const offline = total - online;
    return { total, online, offline };
  }, [accounts]);

  return { counts, connState };
}

function MenuCard({ href, icon, title, desc, accent = "emerald" }) {
  const accentMap = {
    emerald: "hover:border-emerald-500/50 group-hover:text-emerald-400",
    amber: "hover:border-amber-500/50 group-hover:text-amber-400",
    sky: "hover:border-sky-500/50 group-hover:text-sky-400",
    rose: "hover:border-rose-500/50 group-hover:text-rose-400",
  };
  return (
    <a
      href={href}
      className={`group bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5 flex flex-col gap-2 transition-colors ${accentMap[accent]}`}
    >
      <div className="text-2xl">{icon}</div>
      <div className="text-white font-semibold font-mono text-sm">{title}</div>
      <div className="text-white/50 text-xs font-mono leading-relaxed">{desc}</div>
    </a>
  );
}

function getGreeting() {
  // Sapaan berdasarkan jam device (browser) Boss saat membuka halaman.
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat Pagi";
  if (hour < 15) return "Selamat Siang";
  if (hour < 19) return "Selamat Sore";
  return "Selamat Malam";
}

export default function HomeClient({ role }) {
  const [zones, setZones] = useState([]);
  const { counts, connState } = useAccountStatusCounts();

  useEffect(() => {
    fetch("/api/zones")
      .then((res) => res.json())
      .then((data) => setZones(data.zones || []))
      .catch(() => {});
  }, []);

  const canSeeLaporan = role === "admin" || role === "sekretaris";
  const canSeePengaturan = role === "admin";

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col">
      <GlobalHeader role={role} />

      <div className="px-4 md:px-6 py-6 flex-1">
        {/* ── HERO — SAPAAN + STATUS RINGKAS ── */}
        <div className="mb-8">
          <h1 className="text-white text-xl md:text-2xl font-bold font-mono mb-1">
            {getGreeting()}, Dato&apos; Samian
          </h1>
          <p className="text-white/50 text-xs md:text-sm font-mono mb-4">
            Ringkasan cepat kondisi Command Center saat ini.
          </p>

          <div className="flex flex-wrap gap-3">
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-white">
              Total Akun: <span className="font-bold">{counts.total}</span>
            </div>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-emerald-400">
              🟢 Online: {counts.online}
            </div>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-2 text-xs font-mono text-slate-400">
              ⚫ Offline: {counts.offline}
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-mono ${
                connState === "connected" ? "text-emerald-400" : "text-amber-500"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connState === "connected" ? "bg-emerald-400" : "bg-amber-500 animate-pulse"
                }`}
              />
              {connState === "connected" ? "LIVE" : "Menghubungkan..."}
            </div>
          </div>
        </div>

        {/* ── KARTU NAVIGASI ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <MenuCard
            href="/ringkasan"
            icon="📊"
            title="Ringkasan"
            desc="Growth 3-tingkat & grafik live performa gabungan 46 akun."
            accent="emerald"
          />

          {zones.map((z) => (
            <MenuCard
              key={z.value}
              href={`/kinerja/${z.value}`}
              icon="🌍"
              title={`Kinerja: ${z.label}`}
              desc={`Detail performa akun-akun di Zona ${z.label}.`}
              accent="sky"
            />
          ))}

          {canSeeLaporan && (
            <MenuCard
              href="/laporan"
              icon="📄"
              title="Laporan"
              desc="Grafik historis + export data, filter periode & broker."
              accent="amber"
            />
          )}

          {canSeePengaturan && (
            <MenuCard
              href="/pengaturan"
              icon="⚙️"
              title="Pengaturan"
              desc="Broker, VPS, Zona, Branding, dan manajemen User."
              accent="rose"
            />
          )}
        </div>
      </div>

      <GlobalFooter />
    </div>
  );
}
