"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Users, Wifi, WifiOff, Activity } from "lucide-react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

// ── GRAFIK HARGA EMAS LIVE (TradingView) ──────────────────────────
function GoldChartWidget() {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = "";
    const widgetDiv = document.createElement("div");
    widgetDiv.className = "tradingview-widget-container__widget";
    container.appendChild(widgetDiv);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: "OANDA:XAUUSD",
      interval: "60",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "rgba(5, 8, 15, 1)",
      gridColor: "rgba(26, 35, 50, 0.6)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      support_host: "https://www.tradingview.com",
    });
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, []);

  return (
    <div className="mb-6">
      <h2 className="text-white text-xs uppercase tracking-widest font-mono mb-2 flex items-center gap-2">
        <span className="w-1 h-4 bg-amber-500/80 rounded-full"></span>
        Live Gold Price (XAUUSD)
      </h2>
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden" style={{ height: 450 }}>
        <div ref={containerRef} className="tradingview-widget-container w-full h-full" />
      </div>
      <p className="text-white/30 text-[10px] font-mono mt-1.5">
        Price data by TradingView. Not part of the 58 broker account data.
      </p>
    </div>
  );
}

function useAccountStatusCounts() {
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
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  if (hour < 21) return "Good Evening";
  return "Good Night";
}

// ── ANIMASI ANGKA COUNT-UP (tanpa dependency — requestAnimationFrame) ──
function useCountUp(target, duration = 700) {
  const [val, setVal] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef(null);

  useEffect(() => {
    const from = fromRef.current;
    if (from === target) {
      setVal(target);
      return;
    }
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      const cur = from + (target - from) * eased;
      setVal(cur);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return val;
}

// ── KPI STAT CARD — modern, ikon lucide + count-up ──
function KpiCard({ icon: Icon, label, value, accent = "emerald", live = false }) {
  const anim = useCountUp(value, 700);
  const accentMap = {
    emerald: {
      icon: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
      glow: "hover:border-emerald-500/40",
      dot: "bg-emerald-400",
    },
    slate: {
      icon: "text-slate-300 bg-slate-400/10 border-slate-400/25",
      glow: "hover:border-slate-400/40",
      dot: "bg-slate-400",
    },
    red: {
      icon: "text-red-400 bg-red-500/10 border-red-500/25",
      glow: "hover:border-red-500/40",
      dot: "bg-red-400",
    },
    amber: {
      icon: "text-amber-400 bg-amber-500/10 border-amber-500/25",
      glow: "hover:border-amber-500/40",
      dot: "bg-amber-400",
    },
  };
  const a = accentMap[accent] || accentMap.emerald;

  return (
    <div className={`group bg-[#0A0F1A] border border-[#1a2332] rounded-xl px-4 py-3 min-w-[150px] transition-all duration-200 ${a.glow} hover:-translate-y-0.5`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] uppercase tracking-wider text-white/50 font-mono">{label}</span>
        <span className={`flex items-center justify-center w-7 h-7 rounded-lg border ${a.icon}`}>
          <Icon size={14} strokeWidth={2.2} />
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold font-mono tabular-nums text-white">
          {Math.round(anim).toLocaleString()}
        </span>
        {live && (
          <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider">
            <span className={`w-1.5 h-1.5 rounded-full ${a.dot} animate-pulse`} />
            <span className={a.icon.split(" ")[0]}>LIVE</span>
          </span>
        )}
      </div>
    </div>
  );
}

// FIX (11 Agu 2026, Boss): waktu feeder MT5 dalam ZONA LOKAL USER (browser)
// + label zona — user di Jerman lihat jam Jerman, di KL jam KL, di Surabaya
// jam WIB. Data EA = Unix UTC, new Date(t*1000) otomatis konversi;
// timeZoneName: "short" menampilkan label (mis. GMT+8 / CEST / WIB).
function fmtTime(t) {
  if (!t) return "-";
  try {
    return new Date(t * 1000).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  } catch {
    return "-";
  }
}

// ── KALENDER TRADINGVIEW (FIX 11 Agu 2026, permintaan Boss — merger
// dari /calendar ke Home): widget events — user login langsung lihat
// event hari ini. Lebar SAMA dengan chart gold (full width). ──
function CalendarWidget() {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";
    const widgetDiv = document.createElement("div");
    widgetDiv.className = "tradingview-widget-container__widget";
    container.appendChild(widgetDiv);
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-events.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      colorTheme: "dark",
      isTransparent: false,
      width: "100%",
      height: "100%",
      locale: "en",
      importanceFilter: "0,1",
      currencyFilter: "USD,EUR,GBP,JPY,AUD,CAD,CHF,NZD,CNY",
    });
    container.appendChild(script);
    return () => { container.innerHTML = ""; };
  }, []);

  return (
    <div className="mb-6">
      <h2 className="text-white text-xs uppercase tracking-widest font-mono mb-2 flex items-center gap-2">
        <span className="w-1 h-4 bg-amber-500/80 rounded-full"></span>
        Today&apos;s Economic Events
      </h2>
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden" style={{ height: 480 }}>
        <div ref={containerRef} className="tradingview-widget-container w-full h-full" />
      </div>
      <p className="text-white/30 text-[10px] font-mono mt-1.5">
        Live economic calendar by TradingView.
      </p>
    </div>
  );
}

export default function HomeClient({ role }) {
  const [zones, setZones] = useState([]);
  const [directorName, setDirectorName] = useState("");
  const { counts, connState } = useAccountStatusCounts();
  // FIX (11 Agu 2026, permintaan Boss — EA Feeder MT5 DIKEMBALIKAN):
  // data calendar dari EA Tante Hedon (CalendarValueHistory MT5 native)
  // lewat GET /api/calendar — poll tiap 60 dtk, tampil di Home.
  const [feedEvents, setFeedEvents] = useState([]);
  const [feedReady, setFeedReady] = useState(false);

  useEffect(() => {
    fetch("/api/zones")
      .then((res) => res.json())
      .then((data) => setZones(data.zones || []))
      .catch(() => {});
  }, []);

  // ── EA Feeder (MT5 native) — poll tiap 60 dtk ──
  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const res = await fetch("/api/calendar");
        if (res.ok) {
          const data = await res.json();
          if (alive) {
            setFeedEvents(data.events || []);
            setFeedReady(true);
          }
        }
      } catch {
        // endpoint belum siap — diam saja
      }
    }
    poll();
    const id = setInterval(poll, 60000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // FIX (11 Agu 2026, permintaan Boss — WHITE LABEL): sapaan halaman depan
  // pakai Director Name dari Settings → Branding (bukan nama Boss).
  // Pembeli white label atur nama sendiri di area branding. Kalau kosong,
  // tampil TANPA nama (netral) — nama Boss TIDAK pernah di-hardcode.
  useEffect(() => {
    fetch("/api/public/branding")
      .then((res) => res.json())
      .then((data) => setDirectorName(data.directorName || ""))
      .catch(() => {});
  }, []);

  const canSeeReports = role === "admin" || role === "sekretaris";
  const canSeeSettings = role === "admin";

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col">
      <GlobalHeader role={role} />

      <div className="px-4 md:px-6 py-6 flex-1 max-w-7xl mx-auto w-full">
      {/* FIX (11 Agu 2026, permintaan Boss): chart gold FULL WIDTH —
          SAMA dengan lebar kalender TradingView di bawahnya (estetika
          serasi). Potongan 80% sebelumnya dihapus. */}
      <GoldChartWidget />

        {/* ── HERO — GREETING + STATUS SUMMARY ── */}
        <div className="mb-8">
          <h1 className="text-white text-xl md:text-2xl font-bold font-mono mb-1">
            {/* FIX (11 Agu 2026, white label): sapaan + directorName dari
                Settings → Branding. Kalau kosong → tanpa nama (netral). */}
            {directorName ? `${getGreeting()}, ${directorName}` : getGreeting()}
          </h1>
          <p className="text-white/50 text-xs md:text-sm font-mono mb-4">
            Quick overview of the current Command Center status.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full md:w-auto md:flex md:flex-wrap">
            <KpiCard icon={Users} label="Total Accounts" value={counts.total} accent="emerald" />
            <KpiCard icon={Wifi} label="Online" value={counts.online} accent="emerald" />
            <KpiCard icon={WifiOff} label="Offline" value={counts.offline} accent={counts.offline > 0 ? "red" : "slate"} />
            <div className="group bg-[#0A0F1A] border border-[#1a2332] rounded-xl px-4 py-3 min-w-[150px] flex flex-col justify-center transition-all duration-200 hover:border-amber-500/40 hover:-translate-y-0.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] uppercase tracking-wider text-white/50 font-mono">Stream</span>
                <span className={`flex items-center justify-center w-7 h-7 rounded-lg border ${
                  connState === "connected"
                    ? "text-amber-400 bg-amber-500/10 border-amber-500/25"
                    : "text-white/50 bg-white/5 border-white/10"
                }`}>
                  <Activity size={14} strokeWidth={2.2} />
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    connState === "connected" ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-amber-500 animate-pulse"
                  }`}
                />
                <span className={`text-sm font-bold font-mono ${
                  connState === "connected" ? "text-emerald-400" : "text-amber-500"
                }`}>
                  {connState === "connected" ? "LIVE" : "CONNECTING"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── KALENDER (FIX 11 Agu 2026, permintaan Boss): kotak-kotak
            navigasi DIHAPUS — diganti kalender TradingView, supaya user
            login langsung lihat event hari ini. Lebar SAMA dengan chart. ── */}
        <CalendarWidget />

        {/* ── EA FEEDER MT5 (FIX 11 Agu 2026, permintaan Boss — DIPULANGKAN
            setelah sempat terhapus): data calendar white-label dari EA
            Tante Hedon (CalendarValueHistory MT5 native) — poll tiap 60 dtk.
            Keterangan kenapa hanya USD: EA trading XAUUSD, filter
            News_CurrencyFilter="USD" by design; pair lain lihat kalender
            TradingView di atas. ── */}
        {feedReady && (
          <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-4">
            <h2 className="text-white text-xs uppercase tracking-widest font-mono mb-3 flex items-center gap-2">
              <span className="w-1 h-4 bg-amber-500/80 rounded-full"></span>
              EA Feeder (MT5 Native) — White Label Data
            </h2>
            <p className="text-white/40 text-[10px] font-mono mb-3 leading-relaxed">
              💡 Kenapa hanya USD? Hampir semua pair trading dipasangkan dengan USD (XAUUSD, EURUSD, GBPUSD, dll) — jadi berita USD adalah yang paling relevan untuk EA. Untuk berita pair/mata uang lain, lihat kalender TradingView di atas.
            </p>
            {feedEvents.length === 0 ? (
              <p className="text-white/40 text-xs font-mono">
                Waiting for EA feeder data... Update your EA to v6.6 to send calendar events here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 pr-3">Time (Local)</th>
                      <th className="py-2 pr-3">Currency</th>
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Impact</th>
                      <th className="py-2 pr-3">Forecast</th>
                      <th className="py-2">Actual</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {feedEvents.map((ev, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 pr-3 text-white/70">{fmtTime(ev.time)}</td>
                        <td className="py-2 pr-3 text-sky-400">{ev.currency || "-"}</td>
                        <td className="py-2 pr-3 text-white">{ev.name || ev.event || "-"}</td>
                        <td className="py-2 pr-3">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                            (ev.impact === 3 || ev.importance === 3) ? "bg-red-900/40 text-red-400"
                            : (ev.impact === 2 || ev.importance === 2) ? "bg-amber-900/40 text-amber-400"
                            : "bg-sky-900/40 text-sky-400"
                          }`}>
                            {(ev.impact === 3 || ev.importance === 3) ? "HIGH"
                              : (ev.impact === 2 || ev.importance === 2) ? "MEDIUM"
                              : "LOW"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-white/70">{ev.forecast ?? "-"}</td>
                        <td className="py-2 text-white/70">{ev.actual ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <GlobalFooter />
    </div>
  );
}
