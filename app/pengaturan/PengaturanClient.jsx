"use client";
import SuperAdminTab from './SuperAdminTab';
import ApiKeyTab from './ApiKeyTab';
import ContactTab from './ContactTab';
import SmtpTab from './SmtpTab';
// FIX (24 Agu 2026, optimasi menu — permintaan Boss): Monitoring
// dipindah jadi tab di Settings supaya menu utama ramping.
import MonitoringClient from '@/app/monitoring/MonitoringClient';
import SecurityTab from './SecurityTab';
import SlaTab from './SlaTab';
// FIX (24 Agu 2026, lisensi CC): tab Aktivasi Lisensi
import AktivasiClient from './AktivasiClient';

import { useEffect, useState, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";

/**
 * HALAMAN PENGATURAN (BARU — 13 Jul 2026, atas permintaan Boss)
 * =====================================================================
 * Gabungan 3 halaman lama jadi 1 pintu masuk bertab:
 *   - app/admin/AdminClient.jsx        -> Tab "Infrastruktur"
 *   - app/admin/users/UsersClient.jsx  -> Tab "User"
 *   - app/admin/settings/SettingsClient.jsx -> Tab "Branding"
 * Semua logic CRUD & handler DIPERTAHANKAN PERSIS (tidak diubah), cuma
 * dibungkus tab + direstyle ke Tailwind (2 tab terakhir sebelumnya masih
 * inline-style) supaya konsisten dengan komponen baru lainnya.
 * Admin-only -- proteksi ganda: middleware.js (server) + halaman ini
 * cuma di-render kalau lolos middleware (role selalu "admin" di sini).
 */

// ============================================================
// Modal konfirmasi hapus — WAJIB ketik ulang nama persis
// ============================================================
function ConfirmDeleteModal({ title, description, expectedText, onConfirm, onCancel }) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim().length > 0 && typed.trim() === expectedText;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
      <div className="bg-[#0A0F1A] border border-red-900/40 rounded-xl p-6 max-w-md w-full">
        <h3 className="text-red-400 font-bold font-mono text-sm mb-2">{title}</h3>
        <p className="text-white/70 text-xs font-mono mb-4 leading-relaxed">{description}</p>
        <p className="text-white/50 text-[11px] font-mono mb-2">
          Type it again exactly to confirm: <span className="text-white font-semibold">{expectedText}</span>
        </p>
        <input
          autoFocus
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches) onConfirm();
            if (e.key === "Escape") onCancel();
          }}
          className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm mb-4 focus:outline-none focus:border-red-600/50"
          placeholder={expectedText}
        />
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white transition-colors">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!matches}
            className="px-4 py-2 text-xs font-mono rounded bg-red-600/90 text-white disabled:opacity-30 disabled:cursor-not-allowed hover:bg-red-500 transition-colors"
          >
            Yes, Delete Permanently
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Modal Edit generik — dipakai VPS & Broker
// ============================================================
function EditModal({ title, fields, initialValues, onSave, onCancel, saving }) {
  const [values, setValues] = useState(initialValues);

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
      <div className="bg-[#0A0F1A] border border-sky-900/40 rounded-xl p-6 max-w-md w-full">
        <h3 className="text-sky-400 font-bold font-mono text-sm mb-4">{title}</h3>
        <div className="space-y-3 mb-4">
          {fields.map((f) => (
            <div key={f.name}>
              <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">{f.label}</label>
              {f.type === "select" ? (
                <select
                  value={values[f.name] || ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
                >
                  {f.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              ) : f.type === "checkbox" ? (
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="checkbox"
                    checked={values[f.name] === true}
                    onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.checked }))}
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-white/70 text-xs font-mono">{f.help || ""}</span>
                </div>
              ) : (
                <input
                  value={values[f.name] || ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white transition-colors">
            Cancel
          </button>
          <button
            onClick={() => onSave(values)}
            disabled={saving}
            className="px-4 py-2 text-xs font-mono rounded bg-sky-600/90 text-white disabled:opacity-40 hover:bg-sky-500 transition-colors"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ErrorBanner({ message, onClose }) {
  if (!message) return null;
  return (
    <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-red-400 text-xs font-mono mb-4 flex items-start justify-between gap-3">
      <span>{message}</span>
      <button onClick={onClose} className="text-red-500 hover:text-red-300 flex-shrink-0">✕</button>
    </div>
  );
}

// ============================================================
// TAB 1, SECTION A — VPS INFRASTRUKTUR (dipindah verbatim dari AdminClient.jsx)
// ============================================================
function VpsSection({ vpsList, brokers, onChanged, setError }) {
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/admin/vps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add VPS");
      setNewName("");
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSave(values) {
    setSavingEdit(true);
    setError("");
    try {
      const res = await fetch("/api/admin/vps", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editTarget.id, name: values.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to edit VPS");
      setEditTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    try {
      const res = await fetch("/api/admin/vps", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id, confirmName: deleteTarget.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete VPS");
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  const usageCount = (vpsId) => brokers.filter((b) => b.vpsId === vpsId).length;

  return (
    <div className="mb-10">
      <h2 className="text-white text-sm uppercase tracking-widest font-mono mb-3 flex items-center gap-2">
        <span className="w-1 h-4 bg-sky-600/80 rounded-full"></span>
        VPS Infrastructure (Ours)
      </h2>
      <p className="text-white/50 text-[11px] font-mono mb-4">
        VPS running MT5 terminals — distinct from "Server Location" (that belongs to the broker). Used for maintenance tracking.
      </p>

      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg overflow-hidden mb-4">
        <table className="w-full text-sm font-mono">
          <thead>
            <tr className="text-white/60 text-[11px] uppercase border-b border-[#1a2332]">
              <th className="text-left px-4 py-2 font-medium">VPS Name</th>
              <th className="text-right px-4 py-2 font-medium">Used By Brokers</th>
              <th className="text-right px-4 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {vpsList.length === 0 && (
              <tr><td colSpan={3} className="text-center text-white/50 py-4">No VPS registered yet.</td></tr>
            )}
            {vpsList.map((v) => (
              <tr key={v.id} className="border-b border-[#0d1420] last:border-0">
                <td className="px-4 py-2.5 text-white">{v.name}</td>
                <td className="px-4 py-2.5 text-right text-white/60">{usageCount(v.id)} akun</td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => setEditTarget(v)} className="text-[11px] text-sky-400/90 hover:text-sky-300 transition-colors mr-3">
                    Edit
                  </button>
                  <button onClick={() => setDeleteTarget(v)} className="text-[11px] text-red-500/80 hover:text-red-400 transition-colors">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New VPS name (e.g. VPS-London-4)"
          className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
        />
        <button
          type="submit"
          disabled={submitting || !newName.trim()}
          className="px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-black font-semibold disabled:opacity-40 hover:bg-amber-500 transition-colors"
        >
          + Add VPS
        </button>
      </form>

      {editTarget && (
        <EditModal
          title={`Edit VPS: ${editTarget.name}`}
          fields={[{ name: "name", label: "VPS Name" }]}
          initialValues={{ name: editTarget.name }}
          onSave={handleEditSave}
          onCancel={() => setEditTarget(null)}
          saving={savingEdit}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title="Delete VPS?"
          description={`VPS "${deleteTarget.name}" will be deleted permanently. Brokers still using this VPS will REJECT deletion — detach the assignment first.`}
          expectedText={deleteTarget.name}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// TAB 1, SECTION B — ZONA (dipindah verbatim dari AdminClient.jsx)
// ============================================================
function ZoneSection({ zones, regions, onChanged, setError }) {
  const [newLabel, setNewLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newLabel.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add zone");
      setNewLabel("");
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSave(values) {
    setSavingEdit(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/zones/${editTarget.value}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: values.label }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to edit zone");
      setEditTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    try {
      const res = await fetch(`/api/admin/zones/${deleteTarget.value}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete zone");
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  const regionCount = (value) => regions.filter((r) => r.zoneValue === value).length;

  return (
    <div className="mb-10">
      <h2 className="text-white text-sm uppercase tracking-widest font-mono mb-3 flex items-center gap-2">
        <span className="w-1 h-4 bg-emerald-600/80 rounded-full"></span>
        Zone (1 Zone = 1 Page/Screen Monitor)
      </h2>
      <p className="text-white/50 text-[11px] font-mono mb-4">
        Zones group several Regions into 1 Performance page.
      </p>

      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg overflow-x-auto mb-4">
        <table className="w-full text-sm font-mono">
          <thead>
            <tr className="text-white/60 text-[11px] uppercase border-b border-[#1a2332]">
              <th className="text-left px-4 py-2 font-medium">Zone Name</th>
              <th className="text-left px-4 py-2 font-medium">Page URL</th>
              <th className="text-right px-4 py-2 font-medium">Region Count</th>
              <th className="text-right px-4 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {zones.length === 0 && (
              <tr><td colSpan={4} className="text-center text-white/50 py-4">No zones registered yet.</td></tr>
            )}
            {zones.map((z) => (
              <tr key={z.value} className="border-b border-[#0d1420] last:border-0">
                <td className="px-4 py-2.5 text-white">{z.label}</td>
                <td className="px-4 py-2.5 text-white/50">/performance/{z.value}</td>
                <td className="px-4 py-2.5 text-right text-white/60">{regionCount(z.value)} region</td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => setEditTarget(z)} className="text-[11px] text-sky-400/90 hover:text-sky-300 transition-colors mr-3">Edit</button>
                  <button onClick={() => setDeleteTarget(z)} className="text-[11px] text-red-500/80 hover:text-red-400 transition-colors">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="New zone name (e.g. Middle East)"
          className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
        />
        <button
          type="submit"
          disabled={submitting || !newLabel.trim()}
          className="px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-black font-semibold disabled:opacity-40 hover:bg-amber-500 transition-colors"
        >
          + Add Zone
        </button>
      </form>

      {editTarget && (
        <EditModal
          title={`Edit Zona: ${editTarget.label}`}
          fields={[{ name: "label", label: "Zone Name" }]}
          initialValues={{ label: editTarget.label }}
          onSave={handleEditSave}
          onCancel={() => setEditTarget(null)}
          saving={savingEdit}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title="Delete Zona?"
          description={`Zone "${deleteTarget.label}" will be deleted permanently. Regions still using this zone will REJECT deletion — move those regions first.`}
          expectedText={deleteTarget.label}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// TAB 1, SECTION C — REGION (dipindah verbatim dari AdminClient.jsx)
// ============================================================
function RegionSection({ regions, zones, brokers, onChanged, setError }) {
  const [newLabel, setNewLabel] = useState("");
  const [newZoneValue, setNewZoneValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!newZoneValue && zones.length > 0) setNewZoneValue(zones[0].value);
  }, [zones]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newLabel.trim() || !newZoneValue) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/regions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newLabel.trim(), zoneValue: newZoneValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add region");
      setNewLabel("");
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSave(values) {
    setSavingEdit(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/regions/${editTarget.value}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: values.label, zoneValue: values.zoneValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to edit region");
      setEditTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    try {
      const res = await fetch(`/api/admin/regions/${deleteTarget.value}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete region");
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  const usageCount = (value) => brokers.filter((b) => b.region === value).length;
  const zoneLabel = (value) => zones.find((z) => z.value === value)?.label || value || "-";
  const zoneOptions = zones.map((z) => ({ value: z.value, label: z.label }));

  return (
    <div className="mb-10">
      <h2 className="text-white text-sm uppercase tracking-widest font-mono mb-3 flex items-center gap-2">
        <span className="w-1 h-4 bg-purple-600/80 rounded-full"></span>
        Region (Detailed — Grouped into Zones)
      </h2>
      <p className="text-white/50 text-[11px] font-mono mb-4">
        Region is the detail (per city/data center). Every region MUST belong to 1 Zone.
      </p>

      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg overflow-x-auto mb-4">
        <table className="w-full text-sm font-mono">
          <thead>
            <tr className="text-white/60 text-[11px] uppercase border-b border-[#1a2332]">
              <th className="text-left px-4 py-2 font-medium">Region Name</th>
              <th className="text-left px-4 py-2 font-medium">Zone</th>
              <th className="text-right px-4 py-2 font-medium">Used By Brokers</th>
              <th className="text-right px-4 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {regions.length === 0 && (
              <tr><td colSpan={4} className="text-center text-white/50 py-4">No regions registered yet.</td></tr>
            )}
            {regions.map((r) => (
              <tr key={r.value} className="border-b border-[#0d1420] last:border-0">
                <td className="px-4 py-2.5 text-white">{r.label}</td>
                <td className="px-4 py-2.5 text-white/60">{zoneLabel(r.zoneValue)}</td>
                <td className="px-4 py-2.5 text-right text-white/60">{usageCount(r.value)} akun</td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => setEditTarget(r)} className="text-[11px] text-sky-400/90 hover:text-sky-300 transition-colors mr-3">
                    Edit
                  </button>
                  <button onClick={() => setDeleteTarget(r)} className="text-[11px] text-red-500/80 hover:text-red-400 transition-colors">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="New region name (e.g. Jakarta)"
          className="flex-1 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
        />
        <select
          value={newZoneValue}
          onChange={(e) => setNewZoneValue(e.target.value)}
          className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
        >
          {zoneOptions.map((z) => (
            <option key={z.value} value={z.value}>{z.label}</option>
          ))}
        </select>
        <button
          type="submit"
          disabled={submitting || !newLabel.trim() || !newZoneValue}
          className="px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-black font-semibold disabled:opacity-40 hover:bg-amber-500 transition-colors"
        >
          + Add Region
        </button>
      </form>

      {editTarget && (
        <EditModal
          title={`Edit Region: ${editTarget.label}`}
          fields={[
            { name: "label", label: "Display Name" },
            { name: "zoneValue", label: "Zone", type: "select", options: zoneOptions },
          ]}
          initialValues={{ label: editTarget.label, zoneValue: editTarget.zoneValue }}
          onSave={handleEditSave}
          onCancel={() => setEditTarget(null)}
          saving={savingEdit}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title="Delete Region?"
          description={`Region "${deleteTarget.label}" will be deleted permanently. Brokers still using this region will REJECT deletion — move those brokers first.`}
          expectedText={deleteTarget.label}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// TAB 1, SECTION D — BROKERS (dipindah verbatim dari AdminClient.jsx)
// ============================================================
function BrokerSection({ brokers, vpsList, regions, onChanged, setError }) {
  const [form, setForm] = useState({ accountId: "", label: "", serverLocation: "", region: "", vpsId: "" });
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!form.region && regions.length > 0) {
      setForm((f) => ({ ...f, region: regions[0].value }));
    }
  }, [regions]);

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleAdd(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/admin/brokers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, vpsId: form.vpsId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add broker");
      setForm({ accountId: "", label: "", serverLocation: "", region: regions[0]?.value || "", vpsId: "" });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignVps(slot, vpsId) {
    setError("");
    try {
      const res = await fetch("/api/admin/brokers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot, vpsId: vpsId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign VPS");
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleEditSave(values) {
    setSavingEdit(true);
    setError("");
    try {
      const res = await fetch("/api/admin/brokers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot: editTarget.slot,
          label: values.label,
          serverLocation: values.serverLocation,
          region: values.region,
          // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
          // toggle Cent / PropFirm dari modal edit broker.
          isCent: values.isCent === true,
          isPropFirm: values.isPropFirm === true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to edit broker");
      setEditTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    try {
      const res = await fetch("/api/admin/brokers", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot: deleteTarget.slot, confirmLabel: deleteTarget.label }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete broker");
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  const regionOptions = regions.map((r) => ({ value: r.value, label: r.label }));
  const regionLabel = (v) => regions.find((r) => r.value === v)?.label || v;

  return (
    <div>
      <h2 className="text-white text-sm uppercase tracking-widest font-mono mb-3 flex items-center gap-2">
        <span className="w-1 h-4 bg-amber-600/80 rounded-full"></span>
        Broker ({brokers.length} registered accounts)
      </h2>
      <p className="text-white/50 text-[11px] font-mono mb-4">
        Actual MT5 account numbers are NOT displayed here (security policy).
      </p>

      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg overflow-x-auto mb-4">
        <table className="w-full text-sm font-mono">
          <thead>
            <tr className="text-white/60 text-[11px] uppercase border-b border-[#1a2332]">
              <th className="text-left px-3 py-2 font-medium">No.</th>
              <th className="text-left px-4 py-2 font-medium">Label</th>
              <th className="text-left px-2 py-2 font-medium">Group</th>
              <th className="text-left px-2 py-2 font-medium">Region</th>
              <th className="text-left px-2 py-2 font-medium">Server Location</th>
              <th className="text-left px-2 py-2 font-medium">VPS (assign)</th>
              <th className="text-right px-4 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {brokers.length === 0 && (
              <tr><td colSpan={7} className="text-center text-white/50 py-4">No brokers registered yet.</td></tr>
            )}
            {brokers.map((b, idx) => (
              <tr key={b.slot} className="border-b border-[#0d1420] last:border-0">
                <td className="px-3 py-2.5 text-white/50">{idx + 1}</td>
                <td className="px-4 py-2.5 text-white">{b.label}</td>
                <td className="px-2 py-2.5">
                  {b.isPropFirm === true ? (
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold border border-purple-500/30 bg-purple-500/10 text-purple-400">PROPFIRM</span>
                  ) : b.isCent === true ? (
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold border border-amber-500/30 bg-amber-500/10 text-amber-400">CENT</span>
                  ) : (
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">STANDARD</span>
                  )}
                </td>
                <td className="px-2 py-2.5 text-white/70">{regionLabel(b.region)}</td>
                <td className="px-2 py-2.5 text-white/70">{b.serverLocation}</td>
                <td className="px-2 py-2.5">
                  <select
                    value={b.vpsId || ""}
                    onChange={(e) => handleAssignVps(b.slot, e.target.value || null)}
                    className="bg-[#05080F] border border-[#1a2332] rounded px-2 py-1 text-white text-xs font-mono focus:outline-none focus:border-amber-600/50"
                  >
                    <option value="">— Not assigned —</option>
                    {vpsList.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => setEditTarget(b)} className="text-[11px] text-sky-400/90 hover:text-sky-300 transition-colors mr-3">
                    Edit
                  </button>
                  <button onClick={() => setDeleteTarget(b)} className="text-[11px] text-red-500/80 hover:text-red-400 transition-colors">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">MT5 Account Number (actual)</label>
          <input
            value={form.accountId}
            onChange={(e) => updateField("accountId", e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="12345678"
            required
            className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          />
        </div>
        <div>
          <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Broker Label</label>
          <input
            value={form.label}
            onChange={(e) => updateField("label", e.target.value)}
            placeholder="ICMARKETS"
            required
            className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          />
        </div>
        <div>
          <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Server Location</label>
          <input
            value={form.serverLocation}
            onChange={(e) => updateField("serverLocation", e.target.value)}
            placeholder="London LD6 25"
            className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          />
        </div>
        <div>
          <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Region</label>
          <select
            value={form.region}
            onChange={(e) => updateField("region", e.target.value)}
            className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          >
            {regionOptions.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">VPS (optional)</label>
          <select
            value={form.vpsId}
            onChange={(e) => updateField("vpsId", e.target.value)}
            className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          >
            <option value="">— Not assigned —</option>
            {vpsList.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={submitting || !form.accountId || !form.label}
            className="w-full px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-black font-semibold disabled:opacity-40 hover:bg-amber-500 transition-colors"
          >
            + Add Broker
          </button>
        </div>
      </form>

      {editTarget && (
        <EditModal
          title={`Edit Broker: ${editTarget.label}`}
          fields={[
            { name: "label", label: "Broker Label" },
            { name: "serverLocation", label: "Server Location" },
            { name: "region", label: "Region", type: "select", options: regionOptions },
            // FIX (3 Agu 2026, atas permintaan Boss — 3 kelompok akun):
            { name: "isCent", label: "Account Category", type: "checkbox", help: "🟡 Cent Account (strategy testing)" },
            { name: "isPropFirm", label: " ", type: "checkbox", help: "🟣 PropFirm Account (funded by third party)" },
          ]}
          initialValues={{
            label: editTarget.label,
            serverLocation: editTarget.serverLocation,
            region: editTarget.region,
            isCent: editTarget.isCent === true,
            isPropFirm: editTarget.isPropFirm === true,
          }}
          onSave={handleEditSave}
          onCancel={() => setEditTarget(null)}
          saving={savingEdit}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title="Delete Broker?"
          description={`Broker "${deleteTarget.label}" will be deleted PERMANENTLY and immediately disappear from Performance/Summary tables (real-time).`}
          expectedText={deleteTarget.label}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// TAB 1 (GABUNGAN) — INFRASTRUKTUR
// ============================================================
function InfrastrukturTab() {
  const [brokers, setBrokers] = useState([]);
  const [vpsList, setVpsList] = useState([]);
  const [regions, setRegions] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [brokersRes, vpsRes, regionsRes, zonesRes] = await Promise.all([
        fetch("/api/admin/brokers"),
        fetch("/api/admin/vps"),
        fetch("/api/regions"),
        fetch("/api/zones"),
      ]);
      const brokersData = await brokersRes.json();
      const vpsData = await vpsRes.json();
      const regionsData = await regionsRes.json();
      const zonesData = await zonesRes.json();
      if (!brokersRes.ok) throw new Error(brokersData.error || "Failed to load broker data");
      if (!vpsRes.ok) throw new Error(vpsData.error || "Failed to load VPS data");
      if (!regionsRes.ok) throw new Error(regionsData.error || "Failed to load region data");
      if (!zonesRes.ok) throw new Error(zonesData.error || "Failed to load zone data");
      setBrokers(brokersData.brokers || []);
      setVpsList(vpsData.vps || []);
      setRegions(regionsData.regions || []);
      setZones(zonesData.zones || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  return (
    <div>
      <ErrorBanner message={error} onClose={() => setError("")} />
      {loading ? (
        <p className="text-white/50 text-xs font-mono">Loading data...</p>
      ) : (
        <>
          <ZoneSection zones={zones} regions={regions} onChanged={loadAll} setError={setError} />
          <VpsSection vpsList={vpsList} brokers={brokers} onChanged={loadAll} setError={setError} />
          <RegionSection regions={regions} zones={zones} brokers={brokers} onChanged={loadAll} setError={setError} />
          <BrokerSection brokers={brokers} vpsList={vpsList} regions={regions} onChanged={loadAll} setError={setError} />
        </>
      )}
    </div>
  );
}

// ============================================================
// TAB 2 — USER (direstyle Tailwind, logic dari UsersClient.jsx dipertahankan)
// ============================================================
const ROLE_LABELS = { admin: "Super User", sekretaris: "Secretary", guest: "Guest" };
const ROLE_BADGE_CLASS = {
  admin: "bg-red-500/15 text-red-400",
  sekretaris: "bg-sky-500/15 text-sky-400",
  guest: "bg-white/10 text-white/60",
};

function UserTab() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ username: "", email: "", fullName: "", role: "sekretaris", password: "" });
  // FIX (5 Agu 2026, keputusan Boss — CRUD lengkap): edit user.
  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({ fullName: "", email: "", role: "sekretaris" });

  // FIX (25 Agu 2026, #9 2FA): status 2FA per user + modal setup.
  const [currentUsername, setCurrentUsername] = useState("");
  const [twoFaUser, setTwoFaUser] = useState(null); // username yang modal 2FA-nya terbuka
  const [twoFa, setTwoFa] = useState(null); // { enabled, secret, otpauthUrl }
  const [twoFaCode, setTwoFaCode] = useState("");
  const [twoFaMsg, setTwoFaMsg] = useState("");
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  async function loadMe() {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const d = await res.json();
        setCurrentUsername(d.username || "");
      }
    } catch {}
  }

  async function loadUsers() {
    setLoading(true);
    const res = await fetch("/api/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users);
    }
    setLoading(false);
  }

  useEffect(() => { loadUsers(); loadMe(); }, []);

  // ── FIX (25 Agu 2026, #9 2FA): modal setup / enable / disable ──
  async function openTwoFa(username) {
    setTwoFaUser(username);
    setTwoFaCode("");
    setTwoFaMsg("");
    setTwoFa(null);
    try {
      const res = await fetch("/api/auth/2fa");
      if (res.ok) {
        const d = await res.json();
        setTwoFa({ enabled: !!d.enabled });
      }
    } catch {}
  }
  async function doTwoFa(action) {
    setTwoFaBusy(true);
    setTwoFaMsg("");
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code: twoFaCode }),
      });
      const d = await res.json();
      if (!res.ok) {
        setTwoFaMsg(d.error || "Gagal");
      } else if (action === "setup") {
        setTwoFa({ enabled: false, secret: d.secret, otpauthUrl: d.otpauthUrl });
      } else {
        setTwoFaMsg(d.enabled ? "✅ 2FA aktif" : "✅ 2FA dinonaktifkan");
        setTwoFa((prev) => ({ ...prev, enabled: d.enabled }));
        setTwoFaCode("");
        loadUsers();
      }
    } catch {
      setTwoFaMsg("Network error");
    }
    setTwoFaBusy(false);
  }
  async function resetTwoFa(username) {
    if (!window.confirm(`Reset 2FA untuk "${username}"? User akan login tanpa kode 2FA sampai mengaktifkan ulang.`)) return;
    const res = await fetch("/api/auth/2fa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "admin-reset", username }),
    });
    const d = await res.json();
    if (d.ok) loadUsers();
    else alert(d.error || "Gagal reset 2FA");
  }

  async function handleAdd(e) {
    e.preventDefault();
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowForm(false);
      setForm({ username: "", email: "", fullName: "", role: "sekretaris", password: "" });
      loadUsers();
    } else {
      const err = await res.json();
      alert(`Failed to add user: ${err.error}`);
    }
  }

  async function handleChangeRole(username, newRole) {
    const res = await fetch(`/api/admin/users/${username}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) loadUsers();
    else {
      const err = await res.json();
      alert(`Failed to change role: ${err.error}`);
      loadUsers();
    }
  }

  async function handleResetPassword(username) {
    const newPassword = prompt(`New password for "${username}" (minimum 8 characters):`);
    if (!newPassword) return;
    if (newPassword.length < 8) {
      alert("Password must be at least 8 characters");
      return;
    }
    const res = await fetch(`/api/admin/users/${username}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword }),
    });
    if (res.ok) alert("Password changed successfully");
    else {
      const err = await res.json();
      alert(`Failed: ${err.error}`);
    }
  }

  async function handleEditSave(e) {
    e.preventDefault();
    const res = await fetch(`/api/admin/users/${editUser.username}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: editForm.fullName, email: editForm.email, role: editForm.role }),
    });
    if (res.ok) { setEditUser(null); loadUsers(); }
    else { const err = await res.json(); alert(`Failed to update: ${err.error}`); }
  }

  async function handleDelete(username, isProtected) {
    if (isProtected) {
      alert("This user is the primary Super User and cannot be deleted (anti-lockout protection).");
      return;
    }
    const typed = prompt(`Type the username "${username}" again to confirm deletion (this action is permanent):`);
    if (typed === null) return;
    if (typed !== username) {
      alert("Username does not match. Cancelled.");
      return;
    }
    const res = await fetch(`/api/admin/users/${username}`, { method: "DELETE" });
    if (res.ok) loadUsers();
    else {
      const err = await res.json();
      alert(`Failed to delete: ${err.error}`);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-white/50 text-xs font-mono">
          Add, change role/password, or remove employee access.
        </p>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 text-xs font-mono rounded bg-sky-600/90 text-white font-semibold hover:bg-sky-500 transition-colors"
        >
          + Add User
        </button>
      </div>

      {editUser && (
        <form onSubmit={handleEditSave} className="bg-[#0A0F1A] border border-amber-600/40 rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <input
            placeholder="Full Name" value={editForm.fullName}
            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          />
          <input
            placeholder="Email" type="email" value={editForm.email}
            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          />
          <select
            value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50"
          >
            <option value="sekretaris">Secretary</option>
            <option value="guest">Guest</option>
            <option value="admin">Super User</option>
          </select>
          <div className="flex items-center gap-3">
            <button type="submit" className="px-4 py-2 text-xs font-mono rounded bg-amber-600/90 text-white font-semibold hover:bg-amber-500 transition-colors">
              💾 Save Changes
            </button>
            <button type="button" onClick={() => setEditUser(null)} className="px-4 py-2 text-xs font-mono rounded bg-white/5 border border-white/20 text-white/60 hover:text-white transition-colors">
              Cancel
            </button>
            <span className="text-[11px] text-white/50 font-mono">Editing: {editUser.username}</span>
          </div>
        </form>
      )}

      {showForm && (
        <form onSubmit={handleAdd} className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <input
            placeholder="Username" value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })} required
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
          />
          <input
            placeholder="Email" type="email" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
          />
          <input
            placeholder="Full Name" value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
          />
          <select
            value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
          >
            <option value="sekretaris">Secretary</option>
            <option value="guest">Guest</option>
            <option value="admin">Super User</option>
          </select>
          <input
            placeholder="Password (min 8 characters)" type="password" value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} required
            className="md:col-span-2 bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-sky-600/50"
          />
          <button
            type="submit"
            className="md:col-span-2 px-4 py-2 text-xs font-mono rounded bg-emerald-600/90 text-white font-semibold hover:bg-emerald-500 transition-colors"
          >
            Save User
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-white/50 text-xs font-mono">Loading...</p>
      ) : (
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg overflow-x-auto">
          <table className="w-full text-sm font-mono min-w-[640px]">
            <thead>
              <tr className="text-white/60 text-[11px] uppercase border-b border-[#1a2332]">
                <th className="text-left px-4 py-2 font-medium">Username</th>
                <th className="text-left px-4 py-2 font-medium">Name</th>
                <th className="text-left px-4 py-2 font-medium">Email</th>
                <th className="text-left px-4 py-2 font-medium">Role</th>
                <th className="text-left px-4 py-2 font-medium">2FA</th>
                <th className="text-left px-4 py-2 font-medium">Created</th>
                <th className="text-right px-4 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.username} className="border-b border-[#0d1420] last:border-0">
                  <td className="px-4 py-2.5 text-white">
                    {u.username} {u.isProtected && <span className="text-amber-400 text-[10px]">🔒 utama</span>}
                  </td>
                  <td className="px-4 py-2.5 text-white/70">{u.fullName || "-"}</td>
                  <td className="px-4 py-2.5 text-white/70">{u.email || "-"}</td>
                  <td className="px-4 py-2.5">
                    {u.isProtected ? (
                      <span className={`px-2 py-0.5 rounded text-[11px] ${ROLE_BADGE_CLASS[u.role]}`}>{ROLE_LABELS[u.role]}</span>
                    ) : (
                      <select
                        value={u.role} onChange={(e) => handleChangeRole(u.username, e.target.value)}
                        className="bg-[#05080F] border border-[#1a2332] rounded px-2 py-1 text-white text-xs font-mono focus:outline-none focus:border-sky-600/50"
                      >
                        <option value="sekretaris">Secretary</option>
                        <option value="guest">Guest</option>
                        <option value="investor">Investor</option>
                        <option value="admin">Super User</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${u.twoFactorEnabled ? "bg-emerald-900/50 text-emerald-400" : "bg-white/5 text-white/50"}`}>
                      {u.twoFactorEnabled ? "🔐 ON" : "OFF"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-white/50">{new Date(u.createdAt).toLocaleDateString("id-ID")}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button onClick={() => openTwoFa(u.username)} className="text-[11px] text-emerald-400/90 hover:text-emerald-300 transition-colors mr-3" title="Kelola 2FA">
                      🔐 2FA
                    </button>
                    <button onClick={() => { setEditUser(u); setEditForm({ fullName: u.fullName || "", email: u.email || "", role: u.role }); }} className="text-[11px] text-amber-400/90 hover:text-amber-300 transition-colors mr-3">
                      Edit
                    </button>
                    <button onClick={() => handleResetPassword(u.username)} className="text-[11px] text-sky-400/90 hover:text-sky-300 transition-colors mr-3">
                      Reset Password
                    </button>
                    <button
                      onClick={() => handleDelete(u.username, u.isProtected)}
                      className={`text-[11px] transition-colors ${u.isProtected ? "text-white/50 cursor-not-allowed" : "text-red-500/80 hover:text-red-400"}`}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── FIX (25 Agu 2026, #9 2FA): modal setup 2FA ── */}
      {twoFaUser && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4" onClick={() => setTwoFaUser(null)}>
          <div className="bg-[#0A0F1A] border border-emerald-900/40 rounded-xl p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-emerald-400 font-bold font-mono text-sm">🔐 Two-Factor Authentication — {twoFaUser}</h3>
              <button onClick={() => setTwoFaUser(null)} className="text-white/50 hover:text-white">✕</button>
            </div>

            {twoFa && twoFa.enabled ? (
              <>
                <p className="text-white/60 text-[11px] font-mono mb-4">2FA sudah AKTIF untuk akun ini. Untuk menonaktifkan, masukkan kode dari autentikator Anda.</p>
                <input
                  type="text" inputMode="numeric" maxLength={6} value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6 digit kode" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm mb-3 focus:outline-none focus:border-emerald-600/50 tracking-[0.4em] text-center"
                />
                {twoFaMsg && <div className="text-[11px] font-mono text-white/70 mb-3">{twoFaMsg}</div>}
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setTwoFaUser(null)} className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white">Tutup</button>
                  <button onClick={() => doTwoFa("disable")} disabled={twoFaBusy} className="px-4 py-2 text-xs font-mono rounded bg-red-600/90 text-white disabled:opacity-40 hover:bg-red-500">
                    {twoFaBusy ? "..." : "Nonaktifkan 2FA"}
                  </button>
                </div>
              </>
            ) : twoFa && twoFa.secret ? (
              <>
                <p className="text-white/60 text-[11px] font-mono mb-3">
                  1️⃣ Scan QR ini dengan Google Authenticator / Authy (atau ketik kode rahasia manual) — lalu masukkan kode 6 digit untuk mengaktifkan.
                </p>
                <div className="flex items-center gap-3 mb-3">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(twoFa.otpauthUrl)}`}
                    alt="QR 2FA" className="w-[150px] h-[150px] bg-white rounded"
                  />
                  <div className="text-[10px] font-mono text-white/50">
                    <div className="mb-1">Kode rahasia:</div>
                    <div className="text-emerald-400 select-all bg-black/40 rounded px-2 py-1">{twoFa.secret}</div>
                  </div>
                </div>
                <input
                  type="text" inputMode="numeric" maxLength={6} value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6 digit kode" className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm mb-3 focus:outline-none focus:border-emerald-600/50 tracking-[0.4em] text-center"
                />
                {twoFaMsg && <div className="text-[11px] font-mono text-white/70 mb-3">{twoFaMsg}</div>}
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setTwoFaUser(null)} className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white">Batal</button>
                  <button onClick={() => doTwoFa("enable")} disabled={twoFaBusy} className="px-4 py-2 text-xs font-mono rounded bg-emerald-600/90 text-white disabled:opacity-40 hover:bg-emerald-500">
                    {twoFaBusy ? "..." : "Aktifkan 2FA"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-white/60 text-[11px] font-mono mb-4">
                  Aktifkan autentikasi dua langkah untuk akun ini. Setelah aktif, login butuh password + kode 6 digit dari aplikasi autentikator (Google Authenticator / Authy).
                </p>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setTwoFaUser(null)} className="px-4 py-2 text-xs font-mono text-white/70 hover:text-white">Tutup</button>
                  <button onClick={() => doTwoFa("setup")} disabled={twoFaBusy} className="px-4 py-2 text-xs font-mono rounded bg-emerald-600/90 text-white disabled:opacity-40 hover:bg-emerald-500">
                    {twoFaBusy ? "..." : "Mulai Setup 2FA"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// TAB 3 — BRANDING (direstyle Tailwind, logic dari SettingsClient.jsx dipertahankan)
// ============================================================
function BrandingTab() {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({
    headerTitle: "", companyName: "", directorName: "", tagline: "", address: "", website: "", email: "", phone: "",
    homebaseLabel: "", homebaseTz: "", affiliateLink: "",
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [message, setMessage] = useState("");

  async function loadSettings() {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setForm({
        headerTitle: data.settings.headerTitle || "",
        companyName: data.settings.companyName || "",
        directorName: data.settings.directorName || "",
        tagline: data.settings.tagline || "",
        address: data.settings.address || "",
        website: data.settings.website || "",
        email: data.settings.email || "",
        phone: data.settings.phone || "",
        homebaseLabel: data.settings.homebaseLabel || "",
        homebaseTz: data.settings.homebaseTz || "",
        affiliateLink: data.settings.affiliateLink || "",
      });
    }
  }

  useEffect(() => { loadSettings(); }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setMessage("✅ Settings saved successfully.");
        loadSettings();
      } else {
        const err = await res.json();
        setMessage(`❌ Failed: ${err.error}`);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleLogoSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function handleLogoUpload() {
    if (!logoFile) return;
    setUploadingLogo(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("logo", logoFile);
      const res = await fetch("/api/settings/logo", { method: "POST", body: formData });
      if (res.ok) {
        setMessage("✅ Logo uploaded successfully.");
        setLogoFile(null);
        setLogoPreview(null);
        loadSettings();
      } else {
        let errMsg = "Upload failed (server returned unexpected error)";
        try {
          const err = await res.json();
          errMsg = err.error || errMsg;
        } catch {
          errMsg = `Server balas status ${res.status}`;
        }
        setMessage(`❌ Logo upload failed: ${errMsg}`);
      }
    } catch (networkErr) {
      setMessage(`❌ Logo upload failed: request did not reach server (${networkErr.message})`);
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <div>
      {message && (
        <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg px-4 py-3 mb-4 text-sm text-white">{message}</div>
      )}

      {/* ── LOGO ── */}
      <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-5 mb-4">
        <h3 className="text-white text-xs uppercase tracking-widest font-mono mb-3">Company Logo</h3>
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 bg-white/5 rounded-lg flex items-center justify-center flex-shrink-0">
            {logoPreview ? (
              <img src={logoPreview} alt="Preview" className="max-w-full max-h-full object-contain" />
            ) : settings?.logoUrl ? (
              <img src={settings.logoUrl} alt="Logo saat ini" className="max-w-full max-h-full object-contain" />
            ) : (
              <span className="text-[10px] text-white/50 font-mono">No logo yet</span>
            )}
          </div>
          <div>
            <input
              type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoSelect}
              className="text-white text-xs font-mono mb-2 block"
            />
            <p className="text-[11px] text-white/50 font-mono mb-2">PNG/JPG/WEBP/SVG, max 2MB</p>
            <div className="bg-sky-500/10 border border-sky-500/30 rounded px-3 py-2 mb-2 text-[11px] text-white/70 font-mono leading-relaxed">
              <strong className="text-sky-400">📐 Size guide:</strong><br />
              Minimal 200×200px, ideal 400×400px (persegi) atau 500×160px (landscape). PNG transparan paling bagus.
            </div>
            {logoFile && (
              <button
                onClick={handleLogoUpload}
                disabled={uploadingLogo}
                className="px-4 py-2 text-xs font-mono rounded bg-emerald-600/90 text-white font-semibold disabled:opacity-40 hover:bg-emerald-500 transition-colors"
              >
                {uploadingLogo ? "Mengupload..." : "Upload Logo Ini"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── TEKS ── */}
      <form onSubmit={handleSave} className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-5">
        <h3 className="text-white text-xs uppercase tracking-widest font-mono mb-3">Institution Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Header Title</label>
            <input value={form.headerTitle} onChange={(e) => setForm({ ...form, headerTitle: e.target.value })} placeholder="SAM CAPITAL COMMAND CENTER"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Company Name</label>
            <input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="PT. SAM Capital Group"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Director Name (report footer)</label>
            <input value={form.directorName} onChange={(e) => setForm({ ...form, directorName: e.target.value })} placeholder="Dato' Dr. Haji Sami'an, M.B.A"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
            <p className="text-[10px] text-white/35 mt-1">Tampil di footer PDF: "Disusun oleh {form.directorName || '…'}" — white label: fill in the buyer's director name.</p>
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Home Base Label (World Clock)</label>
            <input value={form.homebaseLabel} onChange={(e) => setForm({ ...form, homebaseLabel: e.target.value })} placeholder="Jakarta"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
            <p className="text-[10px] text-white/35 mt-1">First city in the header clock — adjust to the user/buyer's location.</p>
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Home Base Timezone</label>
            <input value={form.homebaseTz} onChange={(e) => setForm({ ...form, homebaseTz: e.target.value })} placeholder="Asia/Jakarta"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
            <p className="text-[10px] text-white/35 mt-1">IANA timezone — contoh: Asia/Kolkata (India), Pacific/Fiji (Fiji), Africa/Johannesburg (Afrika Selatan).</p>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Tagline</label>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} placeholder="Harga Emas Beraksi, Saldo Makin Terisi"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Full Address</label>
            <textarea
              value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })}
              rows={3}
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm resize-y focus:outline-none focus:border-amber-600/50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Website</label>
            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://www.samcapitalgroup.com"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Email</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="contact@samcapitalgroup.com"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">Phone / Mobile</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="085843466477"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
          </div>
          {/* FIX (11 Agu 2026, permintaan Boss): Link Affiliate Landing Page —
              diisi di ADMIN AREA, muncul di tombol Order Now kanan atas + CTA
              Buy Now di landing page. Kosong = fallback thedonlabs.com/produk. */}
          <div className="md:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 font-mono uppercase">🔗 Link Affiliate (Landing Page)</label>
            <input value={form.affiliateLink} onChange={(e) => setForm({ ...form, affiliateLink: e.target.value })} placeholder="https://thedonlabs.com/go/kode-anda?next=/produk"
              className="w-full bg-[#05080F] border border-[#1a2332] rounded px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-amber-600/50" />
            <p className="text-[10px] text-white/35 mt-1">
              Link affiliate Anda dari thedonlabs.com — dipakai tombol "Order Now" kanan atas &amp; CTA "Buy Now" di landing page.
              Setiap pembeli yang masuk lewat link ini = komisi untuk Anda. Kosong = arah ke thedonlabs.com/produk.
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="mt-4 px-5 py-2.5 text-sm font-mono font-semibold rounded bg-sky-600/90 text-white disabled:opacity-40 hover:bg-sky-500 transition-colors"
        >
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>
    </div>
  );
}

// ============================================================
// MAIN — PENGATURAN (tab switcher)
// ============================================================
const TABS = [
  { key: "infrastruktur", label: "🖥 Broker & Infrastruktur" },
  // FIX (11 Agu 2026, permintaan Boss): halaman User & Super Admin
  // DIGABUNG jadi satu tab "Users & Roles" — tambah, ganti role,
  // reset password, suspend, hapus, semua satu tempat.
  { key: "users", label: "👥 Users & Roles" },
  { key: "branding", label: "🏢 Branding" },
  { key: "apikey", label: "🔑 API Key" },
  // FIX (11 Agu 2026, atas permintaan Boss): Contact Us dipindah dari menu
  // utama ke DALAM Settings (tab terakhir) — menu utama tidak penuh.
  { key: "contact", label: "📬 Contact Us" },
  // FIX (24 Agu 2026, permintaan Boss — setup pertama kali CC): konfigurasi
  // SMTP/email pengirim diatur dari sini, tanpa edit .env manual.
  { key: "smtp", label: "📧 Email / SMTP" },
  // FIX (24 Agu 2026, optimasi menu — permintaan Boss): Monitoring
  // dipindah ke Settings — menu utama tidak penuh & tidak ada fitur
  // yang hilang dari navigasi. (Connect TIDAK di sini — Boss koreksi:
  // Connect untuk awasi broker nakal/ping server, beda tujuan → tetap
  // menu utama di header.)
  { key: "monitoring", label: "🔔 Monitoring" },
  // FIX (24 Agu 2026, lisensi CC): tab Aktivasi Lisensi
  { key: "aktivasi", label: "🔐 Lisensi" },
  { key: "keamanan", label: "🛡 Keamanan" },
  { key: "sla", label: "📈 Uptime/SLA" },
];

export default function PengaturanClient() {
  const [activeTab, setActiveTab] = useState("infrastruktur");

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F] flex flex-col">
      <Sidebar role="admin" />
      <div className="p-4 md:p-6 max-w-7xl mx-auto w-full flex-1">
        <h1 className="text-white text-lg font-mono font-bold mb-1">Settings</h1>
        <p className="text-white/50 text-xs font-mono mb-6">
          Semua konfigurasi sistem — Broker/VPS/Zona, User, dan Branding — khusus Super User.
        </p>

        <div className="flex gap-2 mb-6 border-b border-[#1a2332] flex-wrap">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2.5 text-xs font-mono transition-colors border-b-2 -mb-px ${
                activeTab === t.key
                  ? "border-amber-500 text-amber-400 font-bold"
                  : "border-transparent text-white/60 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "infrastruktur" && <InfrastrukturTab />}
        {activeTab === "users" && <SuperAdminTab />}
        {activeTab === "branding" && <BrandingTab />}
        {activeTab === "apikey" && <ApiKeyTab onGoContact={() => setActiveTab("contact")} />}
        {activeTab === "contact" && <ContactTab />}
        {activeTab === "smtp" && <SmtpTab />}
        {activeTab === "monitoring" && <MonitoringClient role="admin" embedded />}
        {activeTab === "aktivasi" && <AktivasiClient />}
        {activeTab === "keamanan" && <SecurityTab />}
        {activeTab === "sla" && <SlaTab />}
      </div>
      <GlobalFooter />
    </div>
  );
}
