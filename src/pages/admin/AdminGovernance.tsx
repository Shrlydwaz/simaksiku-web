import React, { useEffect, useMemo, useState } from 'react';
import { History, Save, Search, Settings } from 'lucide-react';
import * as api from '../../services/api';
import { getRoleLabel } from '../../services/permissions';
import { formatDateTimeID } from '../../services/quota';
import type { AuditLog, SystemSettings } from '../../types';

// ==================== LOG AUDIT SISTEM ====================

export const AdminAuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getAuditLogs()
      .then((res) => setLogs(Array.isArray(res) ? res : []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat log audit sistem.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.actor_name ?? '').toLowerCase().includes(q) ||
        (l.action ?? '').toLowerCase().includes(q) ||
        (l.detail ?? '').toLowerCase().includes(q) ||
        String(l.target_id ?? '').toLowerCase().includes(q)
    );
  }, [logs, query]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 flex items-center gap-2">
          <History className="w-6 h-6 text-emerald-800" />
          Log Audit Aktivitas Petugas
        </h1>
        <p className="text-sm text-slate-600">
          Catatan perubahan kuota, tarif, verifikasi kesehatan, check-in/out, dan penutupan jalur.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari petugas, aksi, atau kode target..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          Tidak ada catatan log audit yang sesuai.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Petugas &amp; Peran</th>
                <th className="py-3 px-4">Aksi</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTimeID(l.created_at)}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-bold text-slate-900 block">{l.actor_name}</span>
                    <span className="text-[11px] font-mono text-slate-500">{getRoleLabel(l.actor_role)}</span>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-emerald-900">{l.action}</td>
                  <td className="py-2.5 px-4 font-mono text-xs">
                    {l.target_type} #{l.target_id}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ==================== PENGATURAN OPERASIONAL SISTEM ====================

export const AdminSettings: React.FC = () => {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getSystemSettings()
      .then((res) => setSettings(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan sistem.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await api.updateSystemSettings(settings);
      setSettings(updated);
      setSavedMsg('Pengaturan operasional sistem berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan sistem.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />;

  if (!settings) {
    return (
      <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-800">
        {error || 'Data pengaturan operasional sistem tidak tersedia.'}
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-emerald-800" />
          Pengaturan Operasional SimaksiKu
        </h1>
        <p className="text-sm text-slate-600">
          Aturan batas rombongan, masa berlaku surat sehat, kewajiban EcoTrack, dan kebijakan reschedule.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {savedMsg && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jendela Booking (Hari ke Depan)</label>
            <input
              type="number"
              min={7}
              max={365}
              value={settings.booking_window_days}
              onChange={(e) => setSettings({ ...settings, booking_window_days: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Bayar (Menit)</label>
            <input
              type="number"
              min={15}
              max={1440}
              value={settings.payment_expiry_minutes}
              onChange={(e) => setSettings({ ...settings, payment_expiry_minutes: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ukuran Rombongan Min</label>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.min_group_size}
              onChange={(e) => setSettings({ ...settings, min_group_size: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ukuran Rombongan Maks</label>
            <input
              type="number"
              min={2}
              max={30}
              value={settings.max_group_size}
              onChange={(e) => setSettings({ ...settings, max_group_size: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Durasi Pendakian Maks (Hari)</label>
            <input
              type="number"
              min={1}
              max={14}
              value={settings.max_duration_days}
              onChange={(e) => setSettings({ ...settings, max_duration_days: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rasio Default Pemandu (1 : N)</label>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.default_guide_ratio}
              onChange={(e) => setSettings({ ...settings, default_guide_ratio: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Masa Berlaku Surat Sehat (Hari)</label>
            <input
              type="number"
              min={1}
              max={30}
              value={settings.health_doc_validity_days}
              onChange={(e) => setSettings({ ...settings, health_doc_validity_days: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Reschedule Mandiri (H-Hari)</label>
            <input
              type="number"
              min={0}
              max={14}
              value={settings.reschedule_cutoff_days}
              onChange={(e) => setSettings({ ...settings, reschedule_cutoff_days: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={settings.ecotrack_mandatory}
              onChange={(e) => setSettings({ ...settings, ecotrack_mandatory: e.target.checked })}
              className="w-4 h-4 accent-emerald-800"
            />
            Wajib Checklist EcoTrack (Sampah Bawa Naik/Turun)
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={settings.allow_user_reschedule}
              onChange={(e) => setSettings({ ...settings, allow_user_reschedule: e.target.checked })}
              className="w-4 h-4 accent-emerald-800"
            />
            Izinkan Pendaki Reschedule Mandiri
          </label>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <span className="text-xs text-slate-500">Terakhir diperbarui: {formatDateTimeID(settings.updated_at)}</span>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
};