"use client";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Settings, ShieldCheck, LockKeyhole, BarChart3, ChartSpline, FileCheck, FileText, Globe, TrendingUp, ChevronRight, Building2, Server, Zap, ArrowLeft, LogOut } from "lucide-react";

/* ════════════════════════════════════════════════════════════════
   SIDEBAR — Menu kiri lengkap (tidak ada fitur yang hilang)
   Brand: TheDonLabs | Theme: Institutional Dark Navy / Teal
   ════════════════════════════════════════════════════════════════ */

export default function Sidebar({ role = "guest", activeItem = null }) {
  const pathname = usePathname();
  const isAdmin = role === "admin";
  const isStaff = isAdmin || role === "sekretaris";
  const isInvestor = role === "investor";

  const [zones, setZones] = useState([]);
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [backPath, setBackPath] = useState("/home");
  const [logoutError, setLogoutError] = useState("");
  const asideRef = useRef(null);
  const closeButtonRef = useRef(null);
  const menuButtonRef = useRef(null);

  useEffect(() => {
    fetch("/api/zones")
      .then((r) => r.json())
      .then((d) => setZones(d.zones || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1024px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const excluded = new Set(["/login", "/setup", "/wealth", "/presentasi"]);
    if (!pathname || excluded.has(pathname)) return;
    try {
      const history = JSON.parse(sessionStorage.getItem("cc-sidebar-history") || "[]");
      const stack = Array.isArray(history) ? history.filter((path) => typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) : [];
      const current = stack[stack.length - 1];
      const before = stack[stack.length - 2];
      if (current !== pathname) {
        if (before === pathname) stack.pop();
        else stack.push(pathname);
      }
      if (stack.length > 40) stack.splice(0, stack.length - 40);
      sessionStorage.setItem("cc-sidebar-history", JSON.stringify(stack));
      const previous = stack[stack.length - 2];
      const target = previous ? new URL(previous, window.location.origin) : null;
      setBackPath(target?.origin === window.location.origin ? `${target.pathname}${target.search}` : "/home");
    } catch {
      setBackPath("/home");
    }
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open || !isMobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.classList.add("drawer-open");
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = asideRef.current?.querySelectorAll('a[href], button:not([disabled])');
      const focusable = [...(nodes || [])].filter((node) => node.offsetWidth || node.offsetHeight);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("drawer-open");
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      requestAnimationFrame(() => menuButtonRef.current?.focus());
    };
  }, [open, isMobile]);

  function goBack() {
    try {
      const history = JSON.parse(sessionStorage.getItem("cc-sidebar-history") || "[]");
      if (Array.isArray(history) && history.length > 1) {
        history.pop();
        sessionStorage.setItem("cc-sidebar-history", JSON.stringify(history));
      }
    } catch {}
    window.location.assign(backPath || "/home");
  }

  async function logout() {
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Logout gagal");
      try { sessionStorage.removeItem("cc-sidebar-history"); } catch {}
      window.location.assign("/login");
    } catch {
      setLogoutError("Tidak bisa keluar. Coba lagi.");
    }
  }

  const navSections = [
    {
      label: "WORKSPACE",
      items: [
        { href: "/home", label: "Dashboard", icon: LayoutDashboard, exact: true, show: true },
        { href: "/control", label: "Control EA", icon: Zap, show: isStaff },
        { href: "/monitoring", label: "Monitoring", icon: Server, show: isAdmin },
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
        { href: "/wealth", label: "Wealth", icon: TrendingUp, show: isStaff, activeKey: "wealth" },
        { href: "/vault", label: "Vault", icon: LockKeyhole, show: isStaff, activeKey: "vault" },
        { href: "/investor", label: "Investor", icon: Building2, show: isAdmin || role === "sekretaris" || isInvestor },
        { href: "/connections", label: "Connect", icon: ChevronRight, show: isStaff },
        { href: "/presentasi", label: "Presentasi", icon: TrendingUp, show: isStaff, activeKey: "presentasi" },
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

  const menuItems = navSections.flatMap((section) => section.items);
  const currentItem = activeItem
    ? menuItems.find((item) => item.activeKey === activeItem)
    : menuItems.find((item) => item.show && (item.exact ? pathname === item.href : pathname?.startsWith(item.href)));
  const headerTitle = currentItem?.label || "Command Center";

  return (
    <>
      <header className="mobile-app-header" aria-label="Header aplikasi">
        <span className="text-gradient-gold text-xs font-extrabold tracking-wide">THEDONLABS</span>
        <span className="mx-2 text-white/30" aria-hidden="true">·</span>
        <span className="mobile-app-title" title={headerTitle}>{headerTitle}</span>
      </header>
      <button
        ref={menuButtonRef}
        type="button"
        className={`mobile-menu-btn${open ? " is-hidden" : ""}`}
        aria-label="Buka menu"
        aria-expanded={open}
        aria-controls="primary-sidebar"
        tabIndex={open ? -1 : 0}
        onClick={() => setOpen(true)}
      >
        ☰
      </button>
      {isMobile && open && (
        <button type="button" className="sidebar-scrim show" aria-label="Tutup menu" onClick={() => setOpen(false)} />
      )}
      <aside
        ref={asideRef}
        id="primary-sidebar"
        className={`sidebar-container${open ? " open" : ""}`}
        role={isMobile && open ? "dialog" : undefined}
        aria-label="Menu utama"
        aria-modal={isMobile && open ? "true" : undefined}
        aria-hidden={isMobile && !open ? "true" : undefined}
      >
      {open && isMobile && (
        <button ref={closeButtonRef} type="button" className="sidebar-close" aria-label="Tutup menu" onClick={() => setOpen(false)}>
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
                const active = activeItem
                  ? item.activeKey === activeItem
                  : item.exact ? pathname === item.href : pathname?.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`nav-link ${active ? "active" : ""}`}
                    title={item.label}
                    aria-current={active ? "page" : undefined}
                    onClick={() => { if (isMobile) setOpen(false); }}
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
        <div className="sidebar-actions">
          <button type="button" className="sidebar-action" onClick={goBack}>
            <ArrowLeft size={16} aria-hidden="true" /> Kembali
          </button>
          <button type="button" className="sidebar-action sidebar-action-logout" onClick={logout}>
            <LogOut size={16} aria-hidden="true" /> Keluar
          </button>
          {logoutError && <p className="sidebar-action-error" role="alert">{logoutError}</p>}
        </div>
      </div>
    </aside>
    </>
  );
}
