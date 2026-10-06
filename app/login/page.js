"use client";

import { useState, useEffect, useRef } from "react";

const COMPANY_NAME = process.env.NEXT_PUBLIC_COMPANY_NAME || "Command Center";

// ============================================================
// LOGIN PAGE + FORGOT PASSWORD/USERNAME — FIX (3 Agu 2026)
// - Login lambat diperbaiki: full page redirect (bukan router.push)
// - Fitur lupa password / lupa username dengan captcha + rate limit
// ============================================================
export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // ── Forgot modal state ──
  const [showForgot, setShowForgot] = useState(false);
  const [forgotMode, setForgotMode] = useState("password"); // "password" | "username"
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [captcha, setCaptcha] = useState(null); // { token, question }
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const formLoadedAt = useRef(Date.now());

  // ── FIX (25 Agu 2026, #9 2FA): step kedua setelah password benar ──
  const [show2fa, setShow2fa] = useState(false);
  const [tempToken, setTempToken] = useState("");
  const [code2fa, setCode2fa] = useState("");
  const [tfaUsername, setTfaUsername] = useState("");

  async function loadCaptcha() {
    try {
      const res = await fetch("/api/auth/captcha");
      const data = await res.json();
      setCaptcha(data);
    } catch {
      setCaptcha(null);
    }
  }

  useEffect(() => {
    if (showForgot) loadCaptcha();
  }, [showForgot]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }
      // FIX (25 Agu 2026, #9 2FA): password benar tapi butuh kode 2FA.
      if (data.twoFactorRequired) {
        setShow2fa(true);
        setTempToken(data.tempToken || "");
        setTfaUsername(data.username || username);
        setError("");
        setLoading(false);
        return;
      }
      // FIX (3 Agu 2026, atas permintaan Boss — bug login lambat):
      // router.push() TIDAK dipakai karena navigasi client-side tidak
      // menjamin cookie session sudah tersimpan saat halaman berikutnya
      // dimuat — middleware bisa redirect balik ke /login (kesan "tidak
      // masuk member area"). Full page redirect memastikan browser
      // mengirim cookie session di request baru.
      // FIX (24 Agu 2026, Item 3 white-label): kalau instance BELUM setup
      // (admin/lisensi/nama), arahkan dulu ke wizard /setup.
      try {
        const sres = await fetch("/api/setup/status");
        const sdata = await sres.json();
        if (sdata.ok && sdata.setup && !sdata.setup.done) {
          window.location.assign("/setup");
          return;
        }
      } catch {}
      window.location.assign("/reporting");
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleVerify2fa(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", tempToken, code: code2fa }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Kode salah");
        setLoading(false);
        return;
      }
      // redirect seperti login sukses (setup check + member area)
      try {
        const sres = await fetch("/api/setup/status");
        const sdata = await sres.json();
        if (sdata.ok && sdata.setup && !sdata.setup.done) {
          window.location.assign("/setup");
          return;
        }
      } catch {}
      window.location.assign("/reporting");
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    setForgotError("");
    setForgotMsg("");
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: forgotMode,
          identifier: forgotIdentifier,
          captchaToken: captcha?.token,
          captchaAnswer,
          honeypot,
          formLoadedAt: formLoadedAt.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setForgotError(data.error || "Request failed.");
        loadCaptcha(); // refresh captcha setelah gagal
        setCaptchaAnswer("");
        setForgotLoading(false);
        return;
      }
      setForgotMsg(data.message || "If the account exists, the administrator has been notified.");
      setForgotIdentifier("");
      setCaptchaAnswer("");
      setCaptcha(null);
    } catch {
      setForgotError("Network error. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  }

  return (
    <AppShell role={role}> className="min-h-screen flex flex-col items-center justify-center px-4 bg-[#05080F]">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="text-xl font-mono font-bold text-amber-500/90 tracking-widest">{COMPANY_NAME}</h1>
          <p className="text-[11px] text-slate-600 mt-2 uppercase tracking-widest font-mono">
            Institutional Trading Monitor
          </p>
        </div>

        <form onSubmit={show2fa ? handleVerify2fa : handleSubmit} className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-8">
          {show2fa ? (
            <>
              <div className="mb-6">
                <label className="block text-[11px] text-slate-600 mb-1.5 uppercase tracking-wide font-mono">
                  🔐 Kode 2FA — {tfaUsername}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code2fa}
                  onChange={(e) => setCode2fa(e.target.value.replace(/\D/g, ""))}
                  placeholder="6 digit"
                  className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none focus:border-amber-600/50 tracking-[0.4em] text-center"
                  autoFocus
                  required
                />
                <p className="text-[10px] text-slate-600 font-mono mt-1">
                  Masukkan kode dari aplikasi autentikator (Google Authenticator / Authy).
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="mb-4">
                <label className="block text-[11px] text-slate-600 mb-1.5 uppercase tracking-wide font-mono">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none focus:border-amber-600/50"
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>
              <div className="mb-6">
                <label className="block text-[11px] text-slate-600 mb-1.5 uppercase tracking-wide font-mono">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none focus:border-amber-600/50"
                  autoComplete="current-password"
                  required
                />
              </div>
            </>
          )}

          {error && (
            <div className="mb-4 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-600/90 text-black font-semibold py-2 rounded hover:bg-amber-500 transition-colors disabled:opacity-50 text-sm"
          >
            {loading ? "Verifying..." : "Sign In"}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowForgot(true);
              setForgotMode("password");
              setForgotMsg("");
              setForgotError("");
            }}
            className="w-full text-center text-[11px] text-slate-500 hover:text-amber-400 transition-colors mt-4 font-mono"
          >
            Forgot password or username?
          </button>
        </form>

        <p className="text-center text-slate-700 text-[11px] mt-6 font-mono">
          Restricted access — authorized personnel only.
        </p>
      </div>

      {/* ── FORGOT MODAL ── */}
      {showForgot && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="bg-[#0A0F1A] border border-amber-900/40 rounded-xl p-6 max-w-md w-full">
            <h3 className="text-amber-400 font-bold font-mono text-sm mb-1">
              {forgotMode === "username" ? "Forgot Username" : "Forgot Password"}
            </h3>
            <p className="text-white/50 text-[11px] font-mono mb-4">
              Enter your username or email. The administrator will be notified to restore access.
            </p>

            {/* Tab mode */}
            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => { setForgotMode("password"); setForgotMsg(""); setForgotError(""); }}
                className={`px-3 py-1.5 rounded text-[11px] font-mono border transition-colors ${
                  forgotMode === "password"
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
                    : "border-[#1a2332] text-white/50 hover:text-white"
                }`}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => { setForgotMode("username"); setForgotMsg(""); setForgotError(""); }}
                className={`px-3 py-1.5 rounded text-[11px] font-mono border transition-colors ${
                  forgotMode === "username"
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
                    : "border-[#1a2332] text-white/50 hover:text-white"
                }`}
              >
                Username
              </button>
            </div>

            <form onSubmit={handleForgotSubmit}>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">
                {forgotMode === "username" ? "Email address" : "Username or email"}
              </label>
              <input
                type="text"
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50 mb-4"
                required
              />

              {captcha ? (
                <div className="mb-4">
                  <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">
                    Security check: {captcha.question} = ?
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={captchaAnswer}
                      onChange={(e) => setCaptchaAnswer(e.target.value)}
                      className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
                      autoComplete="off"
                      required
                    />
                    <button
                      type="button"
                      onClick={loadCaptcha}
                      className="px-3 py-2 text-[11px] text-white/50 hover:text-white border border-[#1a2332] rounded font-mono"
                    >
                      ↻
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-white/40 font-mono mb-4">Loading security check...</div>
              )}

              {/* Honeypot — tersembunyi dari manusia, bot akan mengisinya */}
              <div className="hidden" aria-hidden="true">
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              {forgotError && (
                <div className="mb-3 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2">
                  {forgotError}
                </div>
              )}
              {forgotMsg && (
                <div className="mb-3 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded px-3 py-2">
                  {forgotMsg}
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading || !captcha}
                  className="px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-black disabled:opacity-40 hover:bg-amber-500 transition-colors"
                >
                  {forgotLoading ? "Submitting..." : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
    </AppShell>
}
