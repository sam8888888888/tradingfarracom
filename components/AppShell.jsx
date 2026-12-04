"use client";
import GlobalHeader from "./GlobalHeader";
import GlobalFooter from "./GlobalFooter";

/* ════════════════════════════════════════════════════════════════
   APP SHELL — header atas + main full width + footer
   Diubah 4 Des 2026 (permintaan Boss): sidebar 240px memakan lebar
   konten → kembali ke top-nav header seperti desain sebelumnya.
   ════════════════════════════════════════════════════════════════ */
export default function AppShell({ children, role = "guest" }) {
  return (
    <div className="bg-[#0B0F14] min-h-screen flex flex-col">
      <GlobalHeader role={role} />
      <main className="flex-1 w-full px-4 md:px-8 py-6 md:py-8">
        {children}
      </main>
      <GlobalFooter />
    </div>
  );
}
