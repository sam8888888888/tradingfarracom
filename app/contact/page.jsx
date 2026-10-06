"use client";
import { useState } from "react";
import GlobalHeader from "@/components/GlobalHeader";
import GlobalFooter from "@/components/GlobalFooter";

// FIX (3 Agu 2026, atas permintaan Boss): satu halaman Contact Us,
// yang dibedakan HANYA kategori pesan (dropdown) — kotak pesan tetap
// satu. English untuk white label.
const CATEGORIES = [
  { value: "bug",     label: "🐛 Bug Reports" },
  { value: "error",   label: "❌ Report Error" },
  { value: "feature", label: "💡 Add Feature" },
  { value: "other",   label: "💬 Others" },
];

export default function ContactPage() {
  const [form, setForm]     = useState({ category: "bug", subject: "", message: "", email: "", wa: "" });
  const [loading, setLoading] = useState(false);
  const [sent, setSent]     = useState(false);
  const [error, setError]   = useState("");

  const handleSubmit = async () => {
    if (!form.subject || !form.message) { setError("Subject and message are required!"); return; }
    setLoading(true);
    setError("");
    try {
      const res  = await fetch("/api/kontak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, submittedAt: new Date().toISOString() }),
      });
      if (res.ok) setSent(true);
      else { const d = await res.json(); setError(d.error || "Failed to send"); }
    } catch (e) {
      setError("Error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#05080F] flex flex-col">
      <GlobalHeader role="admin" />
      <div className="flex-1 p-6 max-w-2xl mx-auto w-full">

        <h1 className="text-white font-bold font-mono text-lg mb-1">📬 Contact Us</h1>
        <p className="text-white/50 text-xs font-mono mb-6">
          Report bugs, errors, or send a feature request to the support team.
        </p>

        {sent ? (
          <div className="bg-green-900/20 border border-green-700/40 rounded-xl p-8 text-center">
            <div className="text-4xl mb-3">✅</div>
            <h2 className="text-green-400 font-bold font-mono text-lg mb-2">Message Sent!</h2>
            <p className="text-white/60 text-sm font-mono mb-4">
              The support team will respond within 1x24 working hours.
            </p>
            <button
              onClick={() => { setSent(false); setForm({ category: "bug", subject: "", message: "", email: "", wa: "" }); }}
              className="px-4 py-2 text-xs font-mono rounded bg-green-600 text-white hover:bg-green-500"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <div className="space-y-4">

            {/* Kategori — SATU dropdown, bukan 4 tombol besar */}
            <div>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>{cat.label}</option>
                ))}
              </select>
            </div>

            {/* Email */}
            <div>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Email (optional)</label>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="your email for reply"
                className="w-full bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
              />
            </div>

            {/* FIX (11 Agu 2026, permintaan Boss): WhatsApp — supaya admin
                bisa kontak langsung via WA. */}
            <div>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">WhatsApp Number (optional)</label>
              <input
                value={form.wa}
                onChange={(e) => setForm({ ...form, wa: e.target.value })}
                placeholder="+6281234567890"
                type="tel"
                className="w-full bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
              />
            </div>

            {/* Subject */}
            <div>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Subject *</label>
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Short summary of the issue / request"
                className="w-full bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
              />
            </div>

            {/* Pesan — SATU kotak */}
            <div>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Message *</label>
              <textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="Describe in detail — include reproduction steps for bugs, or a description of the feature you want"
                rows={6}
                className="w-full bg-[#0A0F1A] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50 resize-none"
              />
            </div>

            {error && <p className="text-red-400 text-xs font-mono">{error}</p>}

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full py-3 text-sm font-mono font-bold rounded-lg bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {loading ? "Sending..." : "📤 Send Message"}
            </button>

            <p className="text-white/30 text-[10px] font-mono text-center">
              Your message is saved & forwarded to our support team — we'll respond via the email/WhatsApp you provide above.
            </p>
          </div>
        )}
      </div>
      <GlobalFooter />
    </div>
  );
}
