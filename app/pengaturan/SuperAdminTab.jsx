"use client";
import { useEffect, useState } from "react";

/**
 * SUPER ADMIN TAB — Manajemen Multi Super User
 * =====================================================================
 * Item 7: Minimal 2 Super User, bisa saling reset password
 * Dipasang sebagai tab baru di PengaturanClient.jsx
 * 
 * Cara pasang:
 * 1. Import: import SuperAdminTab from './SuperAdminTab';
 * 2. Tambah ke TABS: { key: "superadmin", label: "👑 Super Admin" }
 * 3. Tambah render: {activeTab === "superadmin" && <SuperAdminTab />}
 */

function UserRow({ user, onResetPassword, onChangeRole, onDelete, onToggleSuspend, currentUser }) {
  const [newPass, setNewPass]   = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);

  const handleReset = async () => {
    if (newPass.length < 8) { alert("Password must be at least 8 characters!"); return; }
    if (!confirm(`Reset password untuk "${user.username}"?`)) return;
    setLoading(true);
    await onResetPassword(user.username, newPass);
    setNewPass("");
    setShowPass(false);
    setLoading(false);
  };

  const roleColor = {
    admin:       "bg-amber-900/40 text-amber-400 border-amber-700/40",
    sekretaris:  "bg-sky-900/40 text-sky-400 border-sky-700/40",
    guest:       "bg-gray-900/40 text-gray-400 border-gray-700/40",
  };

  return (
    <div className="bg-[#05080F] border border-[#1a2332] rounded-lg p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">

        {/* Info User */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-white font-mono font-bold">{user.username}</span>
            {user.isProtected && (
              <span className="text-[10px] bg-amber-900/40 text-amber-400 border border-amber-700/40 px-2 py-0.5 rounded font-mono">
                🔒 PROTECTED
              </span>
            )}
            {user.suspended && (
              <span className="text-[10px] bg-orange-900/40 text-orange-400 border border-orange-700/40 px-2 py-0.5 rounded font-mono">
                ⛔ SUSPENDED
              </span>
            )}
            <span className={`text-[10px] border px-2 py-0.5 rounded font-mono ${roleColor[user.role] || roleColor.guest}`}>
              {user.role.toUpperCase()}
            </span>
          </div>
          <div className="text-white/40 text-xs font-mono">{user.email || "—"}</div>
          <div className="text-white/30 text-[10px] font-mono mt-1">
            Created: {user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-US") : "—"}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2 min-w-[200px]">

          {/* Reset Password */}
          {showPass ? (
            <div className="flex gap-1">
              <input
                type="password"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="New password (min 8)"
                className="flex-1 bg-[#0A0F1A] border border-[#1a2332] rounded px-2 py-1 text-white font-mono text-xs focus:outline-none focus:border-sky-600/50"
              />
              <button
                onClick={handleReset}
                disabled={loading}
                className="px-2 py-1 text-xs font-mono rounded bg-green-700/40 text-green-400 border border-green-700/40 hover:bg-green-700/60 disabled:opacity-50"
              >
                {loading ? "..." : "✓"}
              </button>
              <button
                onClick={() => { setShowPass(false); setNewPass(""); }}
                className="px-2 py-1 text-xs font-mono rounded bg-gray-700/40 text-gray-400 border border-gray-700/40"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowPass(true)}
              className="px-3 py-1 text-xs font-mono rounded border border-sky-700/40 text-sky-400 hover:bg-sky-900/20 transition-colors"
            >
              🔑 Reset Password
            </button>
          )}

          {/* Change Role — tidak bisa ubah role user yang protected */}
          {!user.isProtected && user.username !== currentUser && (
            <select
              value={user.role}
              onChange={e => onChangeRole(user.username, e.target.value)}
              className="bg-[#0A0F1A] border border-[#1a2332] rounded px-2 py-1 text-white font-mono text-xs focus:outline-none"
            >
              <option value="admin">👑 Super User (admin)</option>
              <option value="sekretaris">📋 Secretary</option>
              <option value="guest">👁 Guest</option>
            </select>
          )}

          {/* Delete — tidak bisa hapus yang protected atau diri sendiri */}
          {!user.isProtected && user.username !== currentUser && (
            <button
              onClick={() => onDelete(user.username)}
              className="px-3 py-1 text-xs font-mono rounded border border-red-900/40 text-red-400 hover:bg-red-900/20 transition-colors"
            >
              🗑️ Hapus User
            </button>
          )}

          {/* FIX (11 Agu 2026, gabung User+SuperAdmin): tombol SUSPEND —
              user di-suspend tidak bisa login. Tidak bisa suspend diri
              sendiri atau user protected (anti lockout). */}
          {!user.isProtected && user.username !== currentUser && (
            <button
              onClick={() => onToggleSuspend(user.username, user.suspended)}
              className={`px-3 py-1 text-xs font-mono rounded border transition-colors ${
                user.suspended
                  ? "border-emerald-700/40 text-emerald-400 hover:bg-emerald-900/20"
                  : "border-orange-700/40 text-orange-400 hover:bg-orange-900/20"
              }`}
            >
              {user.suspended ? "🟢 Unsuspend" : "⛔ Suspend"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminTab({ currentUser }) {
  const [users, setUsers]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [showAdd, setShowAdd]   = useState(false);
  const [error, setError]       = useState("");
  const [success, setSuccess]   = useState("");
  const [newUser, setNewUser]   = useState({
    username: "", password: "", email: "", fullName: "", role: "admin"
  });

  // FIX (11 Agu 2026, gabung User+SuperAdmin): ambil user login saat ini
  // dari /api/auth/me (kalau parent tidak kasih prop currentUser).
  const [sessionUser, setSessionUser] = useState(currentUser || "");
  useEffect(() => {
    if (sessionUser) return;
    fetch("/api/auth/me")
      .then((res) => res.ok ? res.json() : null)
      .then((d) => { if (d?.username) setSessionUser(d.username); })
      .catch(() => {});
  }, [sessionUser]);
  const me = sessionUser || currentUser || "";

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res  = await fetch("/api/settings/users");
      const data = await res.json();
      setUsers(data.users || []);
    } catch (e) {
      setError("Failed to load users: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  const showMsg = (msg, isError = false) => {
    if (isError) setError(msg); else setSuccess(msg);
    setTimeout(() => { setError(""); setSuccess(""); }, 3000);
  };

  const handleResetPassword = async (username, newPassword) => {
    const res  = await fetch("/api/settings/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: newPassword }),
    });
    const data = await res.json();
    if (res.ok) { showMsg(`✅ Password for "${username}" reset successfully.`); }
    else showMsg(data.error || "Failed to reset password", true);
  };

  const handleChangeRole = async (username, role) => {
    const res  = await fetch("/api/settings/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, role }),
    });
    const data = await res.json();
    if (res.ok) { showMsg(`✅ Role for "${username}" changed to ${role}.`); fetchUsers(); }
    else showMsg(data.error || "Failed to change role", true);
  };

  const handleDelete = async (username) => {
    if (!confirm(`Delete user "${username}"? This action cannot be undone.`)) return;
    const res  = await fetch(`/api/settings/users?username=${username}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) { showMsg(`✅ User "${username}" deleted.`); fetchUsers(); }
    else showMsg(data.error || "Failed to delete user", true);
  };

  // FIX (11 Agu 2026, gabung User+SuperAdmin): suspend/unsuspend user.
  const handleToggleSuspend = async (username, currentlySuspended) => {
    const action = currentlySuspended ? "Unsuspend" : "Suspend";
    if (!confirm(`${action} user "${username}"? Suspended users cannot log in.`)) return;
    const res  = await fetch("/api/settings/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, suspended: !currentlySuspended }),
    });
    const data = await res.json();
    if (res.ok) { showMsg(`✅ User "${username}" ${currentlySuspended ? "unsuspended" : "suspended"}.`); fetchUsers(); }
    else showMsg(data.error || `Failed to ${action.toLowerCase()} user`, true);
  };

  const handleAddUser = async () => {
    if (!newUser.username || !newUser.password) {
      showMsg("Username and password are required!", true); return;
    }
    const res  = await fetch("/api/settings/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const data = await res.json();
    if (res.ok) {
      showMsg(`✅ User "${newUser.username}" created successfully.`);
      setNewUser({ username: "", password: "", email: "", fullName: "", role: "admin" });
      setShowAdd(false);
      fetchUsers();
    } else showMsg(data.error || "Failed to create user", true);
  };

  const adminCount = users.filter(u => u.role === "admin").length;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-white font-bold font-mono text-sm">👑 Super Admin Management</h2>
          <p className="text-white/50 text-xs font-mono mt-1">
            {adminCount} Super User active · Minimum 2 for access safety
          </p>
        </div>
        <button
          onClick={() => setShowAdd(s => !s)}
          className="px-4 py-2 text-xs font-mono rounded bg-amber-500/20 text-amber-400 border border-amber-700/40 hover:bg-amber-500/30 transition-colors"
        >
          + Add User
        </button>
      </div>

      {/* Warning kalau admin kurang dari 2 */}
      {adminCount < 2 && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-lg p-3 mb-4">
          <p className="text-red-400 text-xs font-mono">
            ⚠️ <strong>Warning:</strong> Hanya ada {adminCount} Super User. 
            Sangat disarankan minimal 2 Super User — sebagai cadangan jika salah satu lupa password.
          </p>
        </div>
      )}

      {/* Info box — FIX (11 Agu 2026, gabung User+SuperAdmin) */}
      <div className="bg-[#05080F] border border-[#1a2332] rounded-lg p-3 mb-4 text-xs font-mono text-white/50">
        <p className="text-amber-400 font-bold mb-1">📋 Users & Roles — Satu Tempat Kelola</p>
        <p>➕ Tambah user · 🔑 Reset password · 🔄 Ganti role · ⛔ Suspend/Unsuspend · 🗑️ Hapus</p>
        <p className="mt-1">👑 <strong className="text-white">Super User (admin)</strong> — full access, can manage all users and settings</p>
        <p>📋 <strong className="text-white">Secretary</strong> — can view reports, cannot change settings</p>
        <p>👁 <strong className="text-white">Guest</strong> — can only view the dashboard, cannot do anything</p>
      </div>

      {/* Form tambah user */}
      {showAdd && (
        <div className="bg-[#0A0F1A] border border-amber-700/30 rounded-lg p-4 mb-4">
          <h3 className="text-amber-400 font-mono text-xs font-bold mb-3">Add New User</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-white/50 mb-1 font-mono uppercase">Username *</label>
              <input value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})}
                placeholder="e.g. admin2" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-sky-600/50" />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 mb-1 font-mono uppercase">Password * (min 8 characters)</label>
              <input type="password" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})}
                placeholder="••••••••" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-sky-600/50" />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 mb-1 font-mono uppercase">Email</label>
              <input value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})}
                placeholder="e.g. user@example.com" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-sky-600/50" />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 mb-1 font-mono uppercase">Nama Lengkap</label>
              <input value={newUser.fullName} onChange={e => setNewUser({...newUser, fullName: e.target.value})}
                placeholder="e.g. John Smith" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-sky-600/50" />
            </div>
            <div>
              <label className="block text-[10px] text-white/50 mb-1 font-mono uppercase">Role</label>
              <select value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})}
                className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-xs focus:outline-none">
                <option value="admin">👑 Super User (admin)</option>
                <option value="sekretaris">📋 Secretary</option>
                <option value="guest">👁 Guest</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 mt-3 justify-end">
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-mono text-white/50 hover:text-white">Cancel</button>
            <button onClick={handleAddUser} className="px-4 py-2 text-xs font-mono rounded bg-amber-500 text-black hover:bg-amber-400">Add User</button>
          </div>
        </div>
      )}

      {/* Messages */}
      {error   && <p className="text-red-400 text-xs font-mono mb-3">{error}</p>}
      {success && <p className="text-green-400 text-xs font-mono mb-3">{success}</p>}

      {/* User list */}
      {loading ? (
        <p className="text-white/40 text-xs font-mono">Memuat...</p>
      ) : (
        <div className="space-y-3">
          {users.map(user => (
            <UserRow
              key={user.username}
              user={user}
              currentUser={me}
              onResetPassword={handleResetPassword}
              onChangeRole={handleChangeRole}
              onDelete={handleDelete}
              onToggleSuspend={handleToggleSuspend}
            />
          ))}
        </div>
      )}
    </div>
  );
}
