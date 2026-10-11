"use client";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Settings, ShieldCheck, LockKeyhole, BarChart3, ChartSpline, FileCheck, FileText, Globe, TrendingUp, ChevronRight, Building2, Server, Zap } from "lucide-react";

/* ════════════════════════════════════════════════════════════════
   SIDEBAR — Menu kiri lengkap (tidak ada fitur yang hilang)
   Brand: TheDonLabs | Theme: Institutional Dark Navy / Teal
   ════════════════════════════════════════════════════════════════ */

export default function Sidebar({ role = "guest" }) {
  const pathname = usePathname();
  const isAdmin = role === "admin";
  const isStaff = isAdmin || role === "sekretaris" || role === "investor";

  // ZONA diambil dari API (sama seperti header lama) — JANGAN di-hardcode.
  // Sebelumnya uk/euro ditulis mati, jadi US & ASIA hilang dari menu.
  const [zones, setZones] = useState([]);

  // MENU MOBILE: CSS .mobile-menu-btn sudah ada sejak awal tapi tidak ada
  // tombol yang memakainya — di HP sidebar tersembunyi tanpa cara membuka.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    fetch("/api/zones")
      .then((r) => r.json())
      .then((d) => setZones(d.zones || []))
      .catch(() => {});
  }, []);

  const navSections = [
    {
      label: "WORKSPACE",
      items: [
        { href: "/home", label: "Dashboard", icon: LayoutDashboard, exact: true, show: true },
        { href: "/control", label: "Control EA", icon: Zap, show: isStaff },
        { href: "/monitoring", label: "Monitoring", icon: Server, show: isStaff },
      ],
    },
    {
      label: "PERFORMANCE",
      items: [
        // Semua zona dari API: UK ZONE, EU ZONE, US ZONE, ASIA ZONE (label
        // " ZONE" dipangkas supaya rapi di sidebar).
        ...zones.map((z) => ({
          href: `/performance/${z.value}`,
          label: z.label.replace(/\s*ZONE\s*$/i, ""),
          icon: Globe,
          show: true,
        })),
        { href: "/performance/cent", label: "Cent", icon: BarChart3, show: true },
        { href: "/performance/propfirm", label: "Propfirm", icon: TrendingUp, show: true },
      ],
    },
    {
      label: "MANAGEMENT",
      items: [
        { href: "/reporting", label: "Summary", icon: ChartSpline, show: true },
        { href: "/reports", label: "Reports", icon: FileText, show: isStaff },
        { href: "/analytics", label: "Analytics", icon: BarChart3, show: isStaff },
        { href: "/audit-trading", label: "Audit Trade", icon: FileCheck, show: isStaff },
        { href: "/risk", label: "Risk Engine", icon: ShieldCheck, show: isStaff },
        { href: "/roadmap", label: "Roadmap", icon: TrendingUp, show: isAdmin || role === "sekretaris" || role === "investor" },
        { href: "/vault", label: "Vault", icon: LockKeyhole, show: isStaff },
        { href: "/investor", label: "Investor", icon: Building2, show: isAdmin || role === "sekretaris" || role === "investor" },
        { href: "/connections", label: "Connect", icon: ChevronRight, show: isStaff },
        { href: "/presentasi", label: "Presentasi", icon: TrendingUp, show: true },
        { href: "/contact", label: "Contact", icon: Globe, show: true },
      ],
    },
    {
      label: "ADMIN",
      items: [
        { href: "/settings", label: "Settings", icon: Settings, show: isAdmin },
        { href: "/setup", label: "Setup", icon: Zap, show: isAdmin },
      ],
    },
  ];

  return (
    <>
      {!open && (
        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Buka menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          ☰
        </button>
      )}
    <aside className={`sidebar-container${open ? " open" : ""}`}>
      {open && (
        <button type="button" className="sidebar-close" aria-label="Tutup menu" onClick={() => setOpen(false)}>
          ✕
        </button>
      )}
      {/* Brand */}
      <div className="sidebar-brand">
        <a href="/home" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2DD4BF] via-[#14B8A6] to-[#0D9488] flex items-center justify-center shadow-[0_0_20px_rgba(45,212,191,0.25)] group-hover:shadow-[0_0_30px_rgba(45,212,191,0.35)] transition-shadow">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#0B0F14]"><polygon points="12 2 2 7 2 17 12 22 22 17 22 7"/></svg>
          </div>
          <div className="flex flex-col">
            <span className="text-gradient-gold text-sm font-extrabold tracking-wide font-display leading-none">THEDONLABS</span>
            <span className="text-[10px] text-[#6B7280] font-mono tracking-[0.15em] uppercase leading-none mt-0.5">Command Center</span>
          </div>
        </a>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav flex flex-col gap-2">
        {navSections.map((section) => (
          <div key={section.label}>
            <div className="text-[10px] font-mono font-semibold text-[#64748B] uppercase tracking-[0.1em] px-3 py-1">
              {section.label}
            </div>
            <div className="flex flex-col gap-0.5 px-1">
              {section.items.map((item) => {
                if (!item.show) return null;
                const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`nav-link ${active ? "active" : ""}`}
                    title={item.label}
                  >
                    <Icon size={16} className="nav-icon" strokeWidth={2} />
                    <span className="truncate">{item.label}</span>
                    {active && <span className="ml-auto w-1 h-1 rounded-full bg-[#2DD4BF] glow-teal shrink-0" />}
                  </a>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom profile / system */}
      <div className="sidebar-bottom">
        <div className="glass-card rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-[10px] text-[#64748B] font-mono uppercase tracking-wider">Role</div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1F2937] text-[#F8FAFC] border border-[#2F3A4A]">
              {role === "admin" ? "ADMIN" : role === "sekretaris" ? "STAFF" : role === "investor" ? "INV" : "GUEST"}
            </span>
          </div>
          <div className="text-[10px] text-[#475569] font-mono mt-1">TheDonLabs Command OS v2</div>
        </div>
      </div>
    </aside>
    </>
  );
}
