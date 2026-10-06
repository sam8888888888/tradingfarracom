"use client";
import Sidebar from "./Sidebar";
import GlobalFooter from "./GlobalFooter";

/* ════════════════════════════════════════════════════════════════
   APP SHELL — Wrapper main + sidebar + footer (desain baru)
   ════════════════════════════════════════════════════════════════ */
export default function AppShell({ children, role = "guest" }) {
  return (
    <>
      <Sidebar role={role} />
      <div className="main-offset bg-[#0B0F14] min-h-screen flex flex-col">
        <main className="flex-1 w-full px-4 md:px-8 py-6 md:py-8">
          {children}
        </main>
        <GlobalFooter />
      </div>
    </>
  );
}
