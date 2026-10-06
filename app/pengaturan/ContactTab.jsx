"use client";
import { useState } from "react";

// FIX (11 Agu 2026, atas permintaan Boss): Contact Us dipindah dari menu
// utama KE DALAM Settings (tab). Form sama dengan /contact, tapi tanpa
// GlobalHeader/Footer — karena sudah di dalam halaman Settings.
const CATEGORIES = [
  { value: "bug",     label: "🐛 Bug Reports" },
  { value: "error",   label: "❌ Report Error" },
  { value: "feature", label: "💡 Add Feature" },
  { value: "other",   label: "💬 Others" },
];

export default function ContactTab() {
  const [form, setForm]     = useState({ category: "bug", subject: "", message: "", email: "", wa: "" });
  const [loading, setLoading] = useState(false);
  const [sent, setSent]     = useState(false);
  const [error, setError]   = useState("");

  const handleSubmit = async () => {
    if (!form.subject || !form.message) { setError("Subject and message are required!"); return; }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/kontak", {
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

  if (sent) {
    return (
      <div className="border border-emerald-800/50 bg-emerald-900/20 rounded-xl p-8 text-center">
        <p className="text-emerald-400 font-mono font-bold text-sm mb-2">✅ Message Sent!</p>
        <p className="text-white/60 text-xs font-mono">Thank you — the team will get back to you soon.</p>
      </div>
    );
  }

  const inputCls = "w-full bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-3 py-2 text-sm text-white placeholder-white/25 outline-none focus:border-amber-500/50";
  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xl">📬</span>
        <h2 className="text-white font-bold font-mono text-base">Contact Us</h2>
      </div>
      <p className="text-white/50 text-xs font-mono mb-6">
        Report bugs, errors, or send a feature request to the support team.
      </p>

      {error && (
        <p className="bg-red-900/30 border border-red-800/50 text-red-400 text-xs font-mono rounded-lg px-3 py-2 mb-4">{error}</p>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-white/60 text-[10px] uppercase tracking-wider font-mono mb-1.5">Category</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className={inputCls}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-white/60 text-[10px] uppercase tracking-wider font-mono mb-1.5">Subject</label>
          <input
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Short summary of the issue"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-white/60 text-[10px] uppercase tracking-wider font-mono mb-1.5">Message</label>
          <textarea
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="Details — what happened, when, and what you expected."
            rows={5}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-white/60 text-[10px] uppercase tracking-wider font-mono mb-1.5">Email (optional)</label>
          <input
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="you@example.com"
            type="email"
            className={inputCls}
          />
        </div>
        {/* FIX (11 Agu 2026, permintaan Boss): field WhatsApp — supaya
            admin bisa kontak langsung user via WA. */}
        <div>
          <label className="block text-white/60 text-[10px] uppercase tracking-wider font-mono mb-1.5">WhatsApp Number (optional)</label>
          <input
            value={form.wa}
            onChange={(e) => setForm({ ...form, wa: e.target.value })}
            placeholder="+6281234567890"
            type="tel"
            className={inputCls}
          />
        </div>
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-mono font-bold px-5 py-2.5 rounded-lg transition-colors"
        >
          {loading ? "Sending..." : "Send Message"}
        </button>
      </div>
    </div>
  );
}
