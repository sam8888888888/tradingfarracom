"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  SlidersHorizontal,
  ShieldCheck,
  Wallet,
  ScrollText,
  FileText,
  Lock,
  Fingerprint,
  History,
  Users,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Zap,
  LayoutDashboard,
  Globe2,
} from "lucide-react";

// ============================================================
// LANDING PAGE — Command Center (tradingcenter.site)
// Redesign UI premium (Sep 2026) — copy jualan & struktur asli
// dipertahankan 100%; emoji diganti ikon Lucide; font premium
// (Space Grotesk/Inter/JetBrains Mono via next/font).
// - CTA Order → link AFFILIATE dari Settings admin (API /api/public/affiliate)
// - Logo = teks "TheDonLabs Command Center"
// ============================================================

const THE_DON_LABS_FALLBACK = "https://thedonlabs.com/produk";

export default function LandingPage() {
  const [affiliateLink, setAffiliateLink] = useState("");

  useEffect(() => {
    fetch("/api/public/affiliate")
      .then((res) => res.json())
      .then((data) => {
        if (data.affiliateLink) setAffiliateLink(data.affiliateLink);
      })
      .catch(() => {});
  }, []);

  function getOrderUrl() {
    return affiliateLink || THE_DON_LABS_FALLBACK;
  }

  const features = [
    {
      icon: BarChart3,
      title: "Summary",
      desc: "Ringkasan seluruh akun dalam 5 detik: siapa untung, siapa bahaya, margin terancam atau aman. Tanpa buka satu pun terminal MT5.",
    },
    {
      icon: SlidersHorizontal,
      title: "Control EA",
      desc: "Pause, resume, close all, hingga kill switch — semua dari browser atau HP. EA patuh dalam hitungan detik, di mana pun Anda berada.",
    },
    {
      icon: ShieldCheck,
      title: "Risk Center",
      desc: "Broker quality score, slippage tracker, deteksi EA zombie, correlation matrix. Bukti, bukan curiga. Preservasi modal diutamakan.",
    },
    {
      icon: Wallet,
      title: "Profit Vault",
      desc: "Pembukuan withdraw otomatis: NAV, fee, harvest, multi-currency (USD/IDR/MYR). Rapi seperti laporan keuangan perusahaan.",
    },
    {
      icon: ScrollText,
      title: "Audit Trading",
      desc: "Setiap transaksi tercatat lengkap: alasan close (SL/TP/HC), slippage per order, profit per transaksi. Forensik penuh, bukan tebakan.",
    },
    {
      icon: FileText,
      title: "Laporan PDF / CSV",
      desc: "Laporan performance dan keuangan siap kirim ke investor atau partner. Filter per zona, per broker, per periode.",
    },
  ];

  const security = [
    { icon: Lock, text: "Enkripsi API key (AES-256) + HMAC-SHA256 signing" },
    { icon: Fingerprint, text: "Anti-replay, login lockout, captcha berlapis" },
    { icon: History, text: "Audit trail immutable (hash-chain SHA-256)" },
    { icon: Users, text: "Role-based access: Admin / Sekretaris / Investor" },
  ];

  const faqs = [
    {
      q: "Saya tidak pakai EA TheDonLabs, bisa?",
      a: "Belum bisa. Command Center dirancang khusus untuk EA produk TheDonLabs (Tante Hedon series). Ini disengaja — kualitas dan keamanan protokol terjamin. Kalau Anda bukan pengguna EA TheDonLabs, produk ini belum untuk Anda.",
    },
    {
      q: "Butuh VPS atau server khusus?",
      a: "Tidak wajib. Command Center cukup diakses lewat browser. (VPS dan server bisa disiapkan sebagai layanan tambahan kalau Anda mau.)",
    },
    {
      q: "Bisa untuk berapa akun?",
      a: "Tidak dibatasi. Satu akun sampai 100+ akun — semua terpantau dari satu layar.",
    },
    {
      q: "Data trading saya aman?",
      a: "Aman. API key dienkripsi, semua komunikasi ditandatangani HMAC-SHA256 + timestamp anti-replay, dan ada audit trail immutable. Standar institusional.",
    },
    {
      q: "Kalau EA update, Command Center ikut update?",
      a: "Ya — update fitur gratis seumur lisensi. Anda beli sekali, dapat semua perbaikan dan fitur baru.",
    },
  ];

  const stats = [
    { num: "58+", label: "Broker Terkelola", icon: Globe2 },
    { num: "46", label: "EA Live", icon: Zap },
    { num: "6", label: "Zona Server", icon: LayoutDashboard },
    { num: "1", label: "Dashboard", icon: BarChart3 },
  ];

  return (
    <main className="min-h-screen bg-[#05080F] text-slate-200 font-sans">
      {/* JSON-LD structured data — SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: "Command Center — White-Label Trading Dashboard",
            description:
              "Dashboard komando institusional untuk pengguna EA TheDonLabs: monitoring real-time, risk engine, kill switch, pembukuan profit, dan audit trading. Sekali bayar, tanpa langganan.",
            brand: { "@type": "Brand", name: "TheDonLabs" },
            offers: {
              "@type": "Offer",
              price: "599",
              priceCurrency: "USD",
              availability: "https://schema.org/InStock",
              url: THE_DON_LABS_FALLBACK,
            },
          }),
        }}
      />

      {/* ═══ NAVBAR ═══ */}
      <nav className="sticky top-0 z-50 border-b border-white/5 bg-[#05080F]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <span className="font-display text-sm font-bold tracking-wider text-slate-100">
            TheDonLabs <span className="text-gradient-gold">Command Center</span>
          </span>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-amber-400/40 hover:text-amber-300"
            >
              Login
            </Link>
            <a
              href={getOrderUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="glow-amber rounded-lg bg-gradient-to-b from-amber-400 to-amber-500 px-4 py-2 text-sm font-bold text-black transition hover:from-amber-300 hover:to-amber-400"
            >
              Order Now
            </a>
          </div>
        </div>
      </nav>

      {/* ═══ HERO ═══ */}
      <section className="relative overflow-hidden">
        {/* latar: grid halus + glow */}
        <div className="bg-grid-faint pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -top-32 left-1/2 h-[520px] w-[860px] -translate-x-1/2 rounded-full bg-amber-500/[0.13] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -right-24 h-[380px] w-[380px] rounded-full bg-emerald-500/[0.07] blur-3xl" />

        <div className="relative mx-auto max-w-5xl px-4 pb-16 pt-16 text-center md:pt-24">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-xs font-semibold tracking-wider text-amber-300">
            <Zap className="h-3.5 w-3.5" />
            PRODUK EKSKLUSIF TheDonLabs
          </div>
          <h1 className="font-display mx-auto max-w-4xl text-3xl font-extrabold leading-[1.12] tracking-tight text-white md:text-5xl">
            Inilah kunci rahasia saya bisa mengendalikan{" "}
            <span className="text-gradient-gold">58 EA dan akun trading</span> dari
            satu layar HP — tanpa buka VPS dan MetaTrader sekalipun.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-400 md:text-xl">
            Capek buka satu-satu terminal MetaTrader hanya untuk cek dan
            periksa status EA Anda? Ini solusi cerdas dan terbaik yang pernah
            saya temukan.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href={getOrderUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="glow-amber group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 px-8 py-4 text-base font-bold text-black transition hover:from-amber-300 hover:to-amber-400 sm:w-auto"
            >
              Order Sekarang — $599 Sekali Bayar
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
            </a>
            <a
              href="#fitur"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-8 py-4 text-base font-semibold text-slate-300 transition hover:border-amber-400/40 hover:text-amber-300 sm:w-auto"
            >
              Lihat Fitur
            </a>
          </div>

          {/* Stats */}
          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map((s) => (
              <div
                key={s.label}
                className="glass-card group rounded-xl p-4 transition hover:border-amber-400/30"
              >
                <s.icon className="mx-auto h-5 w-5 text-amber-400/80" />
                <div className="font-display mt-2 text-2xl font-extrabold text-amber-400">
                  {s.num}
                </div>
                <div className="mt-1 text-xs text-slate-500">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ KOMPATIBILITAS (WAJIB) ═══ */}
      <section className="mx-auto max-w-4xl px-4 pb-10">
        <div className="glass-card rounded-2xl border-amber-400/25 bg-amber-400/[0.05] p-6">
          <div className="flex items-start gap-4">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-amber-300">
                PENTING — Baca Dulu
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Command Center dirancang <strong>khusus</strong> untuk EA produk{" "}
                <strong>TheDonLabs</strong> (Tante Hedon series). EA dari pihak
                lain <strong>belum didukung</strong> — protokol komunikasinya
                proprietary dan terenkripsi. Kalau Anda bukan pengguna EA
                TheDonLabs, produk ini belum untuk Anda.
              </p>
              <a
                href={THE_DON_LABS_FALLBACK}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-amber-300 underline decoration-amber-300/40 underline-offset-4 transition hover:text-amber-200"
              >
                Pelajari EA TheDonLabs <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ FITUR ═══ */}
      <section id="fitur" className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="font-display text-center text-2xl font-extrabold text-white md:text-3xl">
          Satu Dashboard untuk Semua.
          <span className="mt-1 block text-lg font-medium text-slate-500">
            Bukan 58 jendela.
          </span>
        </h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="glass-card group rounded-2xl p-6 transition duration-300 hover:-translate-y-1 hover:border-amber-400/30"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/10 text-amber-400 transition group-hover:bg-amber-400/20">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-4 text-lg font-bold text-white">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ KEAMANAN ═══ */}
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.04] p-8 md:p-10">
          <h2 className="font-display text-center text-xl font-extrabold text-white md:text-2xl">
            Standar Keamanan Institusional
          </h2>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            {security.map((s) => (
              <div
                key={s.text}
                className="glass-card flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-slate-300"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-400">
                  <s.icon className="h-4 w-4" />
                </span>
                {s.text}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ HARGA + CTA ═══ */}
      <section className="mx-auto max-w-3xl px-4 py-12">
        <div className="glass-card relative overflow-hidden rounded-3xl border-amber-400/30 bg-gradient-to-b from-amber-400/[0.09] to-transparent p-8 text-center md:p-12">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-amber-500/20 blur-3xl" />
          <h2 className="font-display relative text-2xl font-extrabold text-white md:text-3xl">
            Command Center — Lisensi White-Label
          </h2>
          <div className="relative mt-4 flex items-center justify-center gap-3">
            <span className="text-lg text-slate-500 line-through">$999</span>
            <span className="font-display text-4xl font-extrabold text-gradient-gold">
              $599
            </span>
          </div>
          <p className="relative mt-2 text-sm font-semibold text-emerald-400">
            SEKALI BAYAR — tanpa langganan, tanpa biaya bulanan
          </p>
          <ul className="relative mx-auto mt-6 max-w-md space-y-2.5 text-left text-sm text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Lisensi penuh white-label
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Panduan instalasi &amp; setup
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Update fitur gratis seumur lisensi
            </li>
          </ul>
          <a
            href={getOrderUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="glow-amber relative mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 px-8 py-4 text-lg font-bold text-black transition hover:from-amber-300 hover:to-amber-400 sm:w-auto"
          >
            ORDER SEKARANG <ArrowRight className="h-5 w-5" />
          </a>
          <p className="relative mt-4 text-xs text-slate-500">
            Pesanan diproses di thedonlabs.com — aman &amp; terverifikasi.
          </p>
        </div>
      </section>

      {/* ═══ GARANSI ═══ */}
      <section className="mx-auto max-w-3xl px-4 pb-12">
        <div className="glass-card rounded-2xl p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h3 className="font-display mt-3 text-lg font-bold text-white">
            Garansi 14 Hari — Uang Kembali 100%
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Pasang, jalankan, dan rasakan perbedaannya. Kalau dalam 14 hari Anda
            merasa tidak cocok — kirim email, kami kembalikan uang Anda.{" "}
            <strong className="text-slate-200">Risiko ada di kami, bukan Anda.</strong>
          </p>
        </div>
      </section>

      {/* ═══ FAQ ═══ */}
      <section className="mx-auto max-w-3xl px-4 pb-12">
        <h2 className="font-display text-center text-xl font-extrabold text-white md:text-2xl">
          Pertanyaan Umum
        </h2>
        <div className="mt-6 space-y-3">
          {faqs.map((f) => (
            <details
              key={f.q}
              className="glass-card group rounded-xl p-4 transition open:border-amber-400/25"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-slate-200 transition [&::-webkit-details-marker]:hidden group-open:text-amber-300">
                {f.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 group-open:text-amber-300" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="border-t border-white/5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 md:flex-row">
          <div className="text-xs text-slate-500">
            © 2026 TheDonLabs.com · Dibuat dengan ♥ di Surabaya, Indonesia
          </div>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/login" className="text-slate-400 transition hover:text-amber-300">
              Login
            </Link>
            <Link href="/contact" className="text-slate-400 transition hover:text-amber-300">
              Contact
            </Link>
            <a
              href={THE_DON_LABS_FALLBACK}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 transition hover:text-amber-300"
            >
              TheDonLabs.com
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
