import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Route,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TrailMap2D } from '../../components/TrailMap2D';
import * as api from '../../services/api';
import {
  buildDEMGrid,
  exportTrailToGPX,
  exportTrailToGeoJSON,
  sampleDEMAltitude,
} from '../../services/geo';
import { formatRupiah } from '../../services/quota';
import type {
  DifficultyLevel,
  ElevationDataset,
  Mountain,
  OpenStatus,
  SignalStatus,
  Trail,
  TrailPoint,
  TrailPointType,
  TrailSegment,
  WaterAvailability,
} from '../../types';

// ==================== KELOLA GUNUNG ====================

export const AdminMountains: React.FC = () => {
  const [items, setItems] = useState<Mountain[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<Mountain> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Mountain | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await api.getMountains());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data gunung.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Omit<Mountain, 'id'> = {
        name: editing.name || '',
        province: editing.province || '',
        height_mdpl: Number(editing.height_mdpl) || 2000,
        description: editing.description || '',
        difficulty: (editing.difficulty as DifficultyLevel) || 'sedang',
        status: (editing.status as OpenStatus) || 'buka',
        photo_url:
          editing.photo_url || '/src/assets/images/gunung_gede_pangrango_1796795314443.jpg',
        ticket_price: Number(editing.ticket_price) || 30000,
        base_lat: editing.base_lat !== undefined ? Number(editing.base_lat) : -7.5,
        base_lng: editing.base_lng !== undefined ? Number(editing.base_lng) : 110.4,
        health_doc_required: editing.health_doc_required ?? false,
        health_doc_validity_days: Number(editing.health_doc_validity_days) || 7,
        beginner_friendly: editing.beginner_friendly ?? false,
      };
      if (editing.id) {
        await api.updateMountain(editing.id, payload);
      } else {
        await api.createMountain(payload);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data gunung.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteMountain(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus gunung.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Kelola Gunung</h1>
          <p className="text-sm text-slate-600">Tambah, ubah, buka/tutup status, koordinat dasar, atau syarat surat sehat.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              province: '',
              height_mdpl: 2800,
              description: '',
              difficulty: 'sedang',
              status: 'buka',
              photo_url: '/src/assets/images/gunung_prau_1796795314390.jpg',
              ticket_price: 35000,
              base_lat: -7.2,
              base_lng: 109.9,
              health_doc_required: true,
              health_doc_validity_days: 7,
              beginner_friendly: false,
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Gunung
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {editing.id ? `Edit ${editing.name}` : 'Tambah Gunung Baru'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Gunung *</label>
              <input type="text" required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Provinsi *</label>
              <input type="text" required value={editing.province || ''} onChange={(e) => setEditing({ ...editing, province: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ketinggian (mdpl) *</label>
              <input type="number" required value={editing.height_mdpl || 0} onChange={(e) => setEditing({ ...editing, height_mdpl: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kesulitan</label>
              <select value={editing.difficulty || 'sedang'} onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as DifficultyLevel })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="mudah">Mudah</option>
                <option value="sedang">Sedang</option>
                <option value="sulit">Sulit</option>
                <option value="ekstrem">Ekstrem</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select value={editing.status || 'buka'} onChange={(e) => setEditing({ ...editing, status: e.target.value as OpenStatus })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="buka">Buka</option>
                <option value="tutup">Tutup</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tarif Dasar (Rp) *</label>
              <input type="number" required value={editing.ticket_price || 0} onChange={(e) => setEditing({ ...editing, ticket_price: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Koordinat Lat Dasar</label>
              <input type="number" step="0.0001" value={editing.base_lat ?? -7.5} onChange={(e) => setEditing({ ...editing, base_lat: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Koordinat Lng Dasar</label>
              <input type="number" step="0.0001" value={editing.base_lng ?? 110.4} onChange={(e) => setEditing({ ...editing, base_lng: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Berlaku Surat Sehat (Hari)</label>
              <input type="number" min={1} max={30} value={editing.health_doc_validity_days ?? 7} onChange={(e) => setEditing({ ...editing, health_doc_validity_days: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input type="checkbox" checked={editing.health_doc_required ?? false} onChange={(e) => setEditing({ ...editing, health_doc_required: e.target.checked })} className="w-4 h-4 accent-emerald-800" />
              Wajib Surat Keterangan Sehat
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input type="checkbox" checked={editing.beginner_friendly ?? false} onChange={(e) => setEditing({ ...editing, beginner_friendly: e.target.checked })} className="w-4 h-4 accent-emerald-800" />
              Ramah Pendaki Pemula
            </label>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">URL Foto</label>
              <input type="text" value={editing.photo_url || ''} onChange={(e) => setEditing({ ...editing, photo_url: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi *</label>
              <textarea rows={2} required value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold">
              {saving ? 'Menyimpan...' : 'Simpan Gunung'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4">Gunung</th>
                <th className="py-3 px-4">Provinsi</th>
                <th className="py-3 px-4 text-right">Ketinggian</th>
                <th className="py-3 px-4">Kesulitan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Tarif Dasar</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {m.name}
                    {m.health_doc_required && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 font-bold">Wajib Surat Sehat</span>}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{m.province}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{m.height_mdpl} mdpl</td>
                  <td className="py-3 px-4 capitalize">{m.difficulty}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${m.status === 'buka' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'}`}>
                      {m.status === 'buka' ? 'Buka' : 'Tutup'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(m.ticket_price)}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)} className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center text-slate-700"><Pencil className="w-4 h-4" /></button>
                      <button type="button" aria-label={`Hapus ${m.name}`} onClick={() => setDeleteTarget(m)} className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-red-50 inline-flex items-center justify-center text-red-700"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Data Gunung?"
        message={`Menghapus ${deleteTarget?.name} juga akan menghapus jalur dan titik pos terkait.`}
        confirmLabel="Hapus"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== KELOLA JALUR ====================

export const AdminTrails: React.FC = () => {
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<Trail> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Trail | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [mList, tList] = await Promise.all([api.getMountains(), api.getTrails()]);
      setMountains(mList);
      setTrails(tList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data jalur.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Omit<Trail, 'id'> = {
        mountain_id: Number(editing.mountain_id) || mountains[0]?.id || 1,
        name: editing.name || '',
        distance_km: Number(editing.distance_km) || 5,
        est_duration_hours: Number(editing.est_duration_hours) || 5,
        difficulty: (editing.difficulty as DifficultyLevel) || 'sedang',
        status: (editing.status as OpenStatus) || 'buka',
        daily_quota: Number(editing.daily_quota) || 100,
        notes: editing.notes || '',
        requires_guide: editing.requires_guide ?? false,
        guide_ratio: Number(editing.guide_ratio) || 5,
        has_water_source: editing.has_water_source ?? true,
      };
      if (editing.id) {
        await api.updateTrail(editing.id, payload);
      } else {
        await api.createTrail(payload);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jalur.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Kelola Jalur Pendakian</h1>
          <p className="text-sm text-slate-600">Atur kuota harian dasar, status buka/tutup, kewajiban pemandu, dan estimasi durasi.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              mountain_id: mountains[0]?.id ?? 1,
              name: '',
              distance_km: 8,
              est_duration_hours: 6,
              difficulty: 'sedang',
              status: 'buka',
              daily_quota: 120,
              notes: '',
              requires_guide: false,
              guide_ratio: 5,
              has_water_source: true,
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Jalur
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {editing.id ? `Edit ${editing.name}` : 'Tambah Jalur Baru'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gunung *</label>
              <select value={editing.mountain_id || mountains[0]?.id || 1} onChange={(e) => setEditing({ ...editing, mountain_id: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                {mountains.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Jalur *</label>
              <input type="text" required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Contoh: Via Cibodas" className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jarak (km) *</label>
              <input type="number" step="0.1" required value={editing.distance_km || 0} onChange={(e) => setEditing({ ...editing, distance_km: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Estimasi (jam) *</label>
              <input type="number" step="0.5" required value={editing.est_duration_hours || 0} onChange={(e) => setEditing({ ...editing, est_duration_hours: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kesulitan</label>
              <select value={editing.difficulty || 'sedang'} onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as DifficultyLevel })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="mudah">Mudah</option>
                <option value="sedang">Sedang</option>
                <option value="sulit">Sulit</option>
                <option value="ekstrem">Ekstrem</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select value={editing.status || 'buka'} onChange={(e) => setEditing({ ...editing, status: e.target.value as OpenStatus })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="buka">Buka</option>
                <option value="tutup">Tutup</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kuota Harian *</label>
              <input type="number" required value={editing.daily_quota || 0} onChange={(e) => setEditing({ ...editing, daily_quota: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rasio Pemandu (1 : N)</label>
              <input type="number" min={1} max={10} value={editing.guide_ratio ?? 5} onChange={(e) => setEditing({ ...editing, guide_ratio: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input type="checkbox" checked={editing.requires_guide ?? false} onChange={(e) => setEditing({ ...editing, requires_guide: e.target.checked })} className="w-4 h-4 accent-emerald-800" />
              Wajib Pemandu Resmi
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input type="checkbox" checked={editing.has_water_source ?? true} onChange={(e) => setEditing({ ...editing, has_water_source: e.target.checked })} className="w-4 h-4 accent-emerald-800" />
              Tersedia Sumber Air
            </label>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
              <input type="text" value={editing.notes || ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan Jalur</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4">Jalur</th>
                <th className="py-3 px-4">Gunung</th>
                <th className="py-3 px-4 text-right">Jarak / Durasi</th>
                <th className="py-3 px-4 text-right">Kuota/Hari</th>
                <th className="py-3 px-4">Syarat</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trails.map((t) => {
                const m = mountains.find((mt) => mt.id === t.mountain_id);
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{t.name}</td>
                    <td className="py-3 px-4 text-slate-700">{m?.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{t.distance_km} km · {t.est_duration_hours} jam</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{t.daily_quota}</td>
                    <td className="py-3 px-4 text-xs">
                      {t.requires_guide ? <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">Wajib Guide</span> : <span className="text-slate-500">Mandiri</span>}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${t.status === 'buka' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'}`}>
                        {t.status === 'buka' ? 'Buka' : 'Tutup'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)} className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
                        <button type="button" aria-label={`Hapus ${t.name}`} onClick={() => setDeleteTarget(t)} className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-red-50 inline-flex items-center justify-center text-red-700"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Jalur?"
        message={`Jalur ${deleteTarget?.name} dan seluruh titik posnya akan dihapus.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          await api.deleteTrail(deleteTarget.id);
          setDeleteTarget(null);
          setSaving(false);
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== KELOLA MASTER GEOGRAFIS, PETA 2D/3D, SEGMEN & GPX ====================

const ALL_POINT_TYPES: TrailPointType[] = [
  'basecamp',
  'gerbang',
  'pos',
  'sumber air',
  'area camp',
  'shelter',
  'titik bahaya',
  'titik evakuasi',
  'pos SAR',
  'puncak',
  'persimpangan jalur',
];

export const AdminTrailPoints: React.FC = () => {
  const [trails, setTrails] = useState<Trail[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [points, setPoints] = useState<TrailPoint[]>([]);
  const [segments, setSegments] = useState<TrailSegment[]>([]);
  const [dems, setDems] = useState<ElevationDataset[]>([]);

  const [selectedTrailId, setSelectedTrailId] = useState<number>(1);
  const [subTab, setSubTab] = useState<'points' | 'segments' | 'polyline'>('points');
  const [editing, setEditing] = useState<Partial<TrailPoint> | null>(null);
  const [editingSeg, setEditingSeg] = useState<Partial<TrailSegment> | null>(null);
  const [editingDem, setEditingDem] = useState<Partial<ElevationDataset> | null>(null);
  const [polylineText, setPolylineText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TrailPoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [mList, tList, pList, sList, dList] = await Promise.all([
        api.getMountains(),
        api.getTrails(),
        api.getTrailPoints(),
        api.getTrailSegments(),
        api.getElevationDatasets(),
      ]);
      setMountains(mList);
      setTrails(tList);
      setPoints(pList);
      setSegments(sList);
      setDems(dList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const currentTrail = trails.find((t) => t.id === selectedTrailId) ?? trails[0];
  const currentMountain = mountains.find((m) => m.id === currentTrail?.mountain_id);
  const trailPoints = useMemo(
    () => points.filter((p) => p.trail_id === selectedTrailId).sort((a, b) => a.order_no - b.order_no),
    [points, selectedTrailId]
  );
  const trailSegments = useMemo(
    () => segments.filter((s) => s.trail_id === selectedTrailId),
    [segments, selectedTrailId]
  );
  const currentDem = dems.find((d) => d.trail_id === selectedTrailId);
  const demGrid = useMemo(
    () => buildDEMGrid(trailPoints, 28, currentMountain?.id),
    [trailPoints, currentMountain?.id]
  );

  useEffect(() => {
    if (currentTrail) {
      const coords =
        currentTrail.path_geojson && currentTrail.path_geojson.length > 0
          ? currentTrail.path_geojson
          : trailPoints.map((p) => [p.lat, p.lng] as [number, number]);
      setPolylineText(coords.map((c) => `${c[0].toFixed(5)}, ${c[1].toFixed(5)}`).join('\n'));
    }
  }, [currentTrail, trailPoints]);

  const handleMapClick = (lat: number, lng: number) => {
    const estAlt = sampleDEMAltitude(demGrid, lat, lng);
    if (subTab === 'polyline') {
      setPolylineText((prev) => (prev.trim() ? `${prev.trim()}\n${lat.toFixed(5)}, ${lng.toFixed(5)}` : `${lat.toFixed(5)}, ${lng.toFixed(5)}`));
      setFeedback({ ok: true, text: `Titik (${lat.toFixed(5)}, ${lng.toFixed(5)}) ditambahkan ke draft polyline.` });
      return;
    }

    if (editing) {
      setEditing((prev) => (prev ? { ...prev, lat, lng, altitude: prev.id ? prev.altitude : estAlt } : prev));
      setFeedback({ ok: true, text: `Koordinat form diisi: ${lat.toFixed(5)}, ${lng.toFixed(5)} (est. ${estAlt} mdpl).` });
    } else {
      const maxOrder = trailPoints.reduce((m, p) => Math.max(m, p.order_no), 0);
      setEditing({
        trail_id: selectedTrailId,
        name: `Titik Baru ${maxOrder + 1}`,
        type: 'pos',
        altitude: estAlt,
        order_no: maxOrder + 1,
        lat,
        lng,
        water_availability: 'tidak',
        camp_capacity: 0,
        signal_status: 'lemah',
        notes: 'Ditambahkan melalui klik peta 2D',
      });
      setSubTab('points');
    }
  };

  const handleSavePoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload: Omit<TrailPoint, 'id'> = {
        trail_id: Number(editing.trail_id) || selectedTrailId,
        name: editing.name || '',
        type: (editing.type as TrailPointType) || 'pos',
        altitude: Number(editing.altitude) || 1500,
        order_no: Number(editing.order_no) || 1,
        lat: Number(editing.lat) || currentMountain?.base_lat || -7.2,
        lng: Number(editing.lng) || currentMountain?.base_lng || 110.4,
        notes: editing.notes || '',
        water_availability: (editing.water_availability as WaterAvailability) || 'tidak',
        camp_capacity: Number(editing.camp_capacity) || 0,
        signal_status: (editing.signal_status as SignalStatus) || 'tidak ada',
        hazard_note: editing.hazard_note || undefined,
      };
      if (editing.id) {
        await api.updateTrailPoint(editing.id, payload);
      } else {
        await api.createTrailPoint(payload);
      }
      setEditing(null);
      setFeedback({ ok: true, text: 'Titik geografis pos berhasil disimpan.' });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleImportGeo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const res = await api.importTrailGeoFile(selectedTrailId, file.name, text);
      setFeedback({
        ok: true,
        text: `Berhasil mengimpor ${file.name}: ${res.importedPoints} titik pos & ${res.importedPathVertices} simpul jalur.`,
      });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal membaca file GPX/GeoJSON.' });
    } finally {
      e.target.value = '';
      setSaving(false);
    }
  };

  const handleDownloadGeo = (fmt: 'gpx' | 'geojson') => {
    if (!currentTrail || !currentMountain) return;
    const content =
      fmt === 'gpx'
        ? exportTrailToGPX(currentTrail, currentMountain.name, trailPoints)
        : exportTrailToGeoJSON(currentTrail, currentMountain.name, trailPoints);
    const blob = new Blob([content], {
      type: fmt === 'gpx' ? 'application/gpx+xml' : 'application/geo+json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simaksiku-${currentTrail.name.toLowerCase().replace(/\s+/g, '-')}.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePolyline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTrail) return;
    const parsed: Array<[number, number]> = polylineText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [latStr, lngStr] = line.split(',').map((s) => s.trim());
        return [Number(latStr), Number(lngStr)] as [number, number];
      })
      .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));

    if (parsed.length < 2) {
      setFeedback({ ok: false, text: 'Minimal masukkan 2 baris koordinat "lat, lng" yang valid.' });
      return;
    }
    setSaving(true);
    try {
      await api.updateTrail(currentTrail.id, { path_geojson: parsed });
      setFeedback({ ok: true, text: `Polyline jalur (${parsed.length} simpul) berhasil diperbarui.` });
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Master Data Geografis, Peta 2D/3D &amp; GPX
          </h1>
          <p className="text-sm text-slate-600">
            Klik langsung pada Peta 2D untuk menambah pos/koordinat, atur segmen kemiringan, atau impor/ekspor file GPX &amp; GeoJSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border border-slate-300">
            <Upload className="w-4 h-4" /> Impor GPX/GeoJSON
            <input type="file" accept=".gpx,.geojson,.json" onChange={handleImportGeo} className="sr-only" />
          </label>
          <button type="button" onClick={() => handleDownloadGeo('gpx')} className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Ekspor GPX
          </button>
          <button type="button" onClick={() => handleDownloadGeo('geojson')} className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Ekspor GeoJSON
          </button>
        </div>
      </div>

      {/* Trail Selector & Subtabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label htmlFor="geo-trail-select" className="text-sm font-semibold text-slate-700">Jalur Aktif:</label>
          <select
            id="geo-trail-select"
            value={selectedTrailId}
            onChange={(e) => {
              setSelectedTrailId(Number(e.target.value));
              setEditing(null);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
          >
            {trails.map((t) => {
              const m = mountains.find((mt) => mt.id === t.mountain_id);
              return <option key={t.id} value={t.id}>{m?.name} — {t.name}</option>;
            })}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button type="button" onClick={() => setSubTab('points')} className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${subTab === 'points' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>
            <MapPin className="w-3.5 h-3.5" /> Titik &amp; Pos ({trailPoints.length})
          </button>
          <button type="button" onClick={() => setSubTab('segments')} className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${subTab === 'segments' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>
            <Route className="w-3.5 h-3.5" /> Segmen Kemiringan ({trailSegments.length})
          </button>
          <button type="button" onClick={() => setSubTab('polyline')} className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${subTab === 'polyline' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>
            <Layers className="w-3.5 h-3.5" /> Polyline &amp; DEM
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className={`rounded-xl p-3 text-sm font-semibold border ${feedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-800'}`}>
          {feedback.text}
        </div>
      )}

      {/* Interactive 2D Map Picker */}
      {currentTrail && currentMountain && (
        <TrailMap2D
          mountainId={currentMountain.id}
          trails={[currentTrail]}
          trailPoints={trailPoints}
          trailSegments={trailSegments}
          selectedTrailId={currentTrail.id}
          selectedPointId={editing?.id ?? null}
          onSelectPoint={(pt) => {
            setEditing(pt);
            setSubTab('points');
          }}
          onMapClick={handleMapClick}
          pickModeLabel={
            subTab === 'polyline'
              ? 'Klik peta untuk menambahkan simpul koordinat baru ke daftar Polyline Jalur'
              : 'Klik di mana saja pada peta untuk mengisi Lat/Lng & estimasi elevasi DEM pada form titik pos'
          }
        />
      )}

      {/* SUBTAB 1: POINTS */}
      {subTab === 'points' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const maxOrder = trailPoints.reduce((m, p) => Math.max(m, p.order_no), 0);
                setEditing({
                  trail_id: selectedTrailId,
                  name: '',
                  type: 'pos',
                  altitude: 2000,
                  order_no: maxOrder + 1,
                  lat: currentMountain?.base_lat ?? -7.2,
                  lng: currentMountain?.base_lng ?? 110.4,
                  water_availability: 'tidak',
                  camp_capacity: 0,
                  signal_status: 'lemah',
                  notes: '',
                });
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Tambah Titik Manual
            </button>
          </div>

          {editing && (
            <form onSubmit={handleSavePoint} className="bg-white border border-emerald-300 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                {editing.id ? `Edit Titik: ${editing.name}` : 'Tambah Titik Pos Baru'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Titik *</label>
                  <input type="text" required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipe Geografis</label>
                  <select value={editing.type || 'pos'} onChange={(e) => setEditing({ ...editing, type: e.target.value as TrailPointType })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm bg-white capitalize">
                    {ALL_POINT_TYPES.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ketinggian (mdpl) *</label>
                  <input type="number" required value={editing.altitude || 0} onChange={(e) => setEditing({ ...editing, altitude: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Urutan *</label>
                  <input type="number" required value={editing.order_no || 1} onChange={(e) => setEditing({ ...editing, order_no: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Latitude *</label>
                  <input type="number" step="0.00001" required value={editing.lat ?? 0} onChange={(e) => setEditing({ ...editing, lat: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Longitude *</label>
                  <input type="number" step="0.00001" required value={editing.lng ?? 0} onChange={(e) => setEditing({ ...editing, lng: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ketersediaan Air</label>
                  <select value={editing.water_availability || 'tidak'} onChange={(e) => setEditing({ ...editing, water_availability: e.target.value as WaterAvailability })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                    <option value="ada">Ada Sepanjang Tahun</option>
                    <option value="musiman">Musiman</option>
                    <option value="tidak">Tidak Ada</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sinyal Seluler</label>
                  <select value={editing.signal_status || 'tidak ada'} onChange={(e) => setEditing({ ...editing, signal_status: e.target.value as SignalStatus })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                    <option value="ada">Ada Stabil</option>
                    <option value="lemah">Lemah / Titik Tertentu</option>
                    <option value="tidak ada">Tidak Ada</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kapasitas Tenda</label>
                  <input type="number" min={0} value={editing.camp_capacity ?? 0} onChange={(e) => setEditing({ ...editing, camp_capacity: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Peringatan Bahaya</label>
                  <input type="text" value={editing.hazard_note || ''} onChange={(e) => setEditing({ ...editing, hazard_note: e.target.value })} placeholder="Misal: Jurang curam sisi kanan" className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Catatan Pos</label>
                  <input type="text" value={editing.notes || ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
                <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan Titik</button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="h-48 rounded-2xl bg-slate-200 animate-pulse" />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Nama Titik</th>
                    <th className="py-3 px-4">Tipe &amp; Fasilitas</th>
                    <th className="py-3 px-4">Koordinat</th>
                    <th className="py-3 px-4 text-right">Elevasi</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trailPoints.map((pt) => (
                    <tr key={pt.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono">#{pt.order_no}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{pt.name}</td>
                      <td className="py-3 px-4 text-xs">
                        <span className="capitalize font-semibold">{pt.type}</span> · Air: {pt.water_availability ?? 'tidak'} · Sinyal: {pt.signal_status ?? '-'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">
                        {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{pt.altitude} mdpl</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => setEditing(pt)} className="p-2 rounded-lg hover:bg-slate-100"><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setDeleteTarget(pt)} className="p-2 rounded-lg hover:bg-red-50 text-red-700"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: SEGMENTS */}
      {subTab === 'segments' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingSeg({
                  trail_id: selectedTrailId,
                  from_point_id: trailPoints[0]?.id ?? 0,
                  to_point_id: trailPoints[1]?.id ?? trailPoints[0]?.id ?? 0,
                  distance_km: 1.5,
                  ascent_m: 320,
                  descent_m: 15,
                  est_minutes: 75,
                  slope_pct: 21,
                  difficulty: 'sedang',
                  notes: '',
                })
              }
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Tambah Segmen Kemiringan
            </button>
          </div>

          {editingSeg && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                await api.saveTrailSegment({
                  id: editingSeg.id,
                  trail_id: selectedTrailId,
                  from_point_id: Number(editingSeg.from_point_id),
                  to_point_id: Number(editingSeg.to_point_id),
                  distance_km: Number(editingSeg.distance_km) || 1,
                  ascent_m: Number(editingSeg.ascent_m) || 0,
                  descent_m: Number(editingSeg.descent_m) || 0,
                  est_minutes: Number(editingSeg.est_minutes) || 60,
                  slope_pct: Number(editingSeg.slope_pct) || 15,
                  difficulty: (editingSeg.difficulty as DifficultyLevel) || 'sedang',
                  notes: editingSeg.notes || '',
                });
                setEditingSeg(null);
                setSaving(false);
                await load();
              }}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dari Titik</label>
                  <select value={editingSeg.from_point_id} onChange={(e) => setEditingSeg({ ...editingSeg, from_point_id: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white">
                    {trailPoints.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ke Titik</label>
                  <select value={editingSeg.to_point_id} onChange={(e) => setEditingSeg({ ...editingSeg, to_point_id: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white">
                    {trailPoints.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tingkat Kesulitan Segmen</label>
                  <select value={editingSeg.difficulty || 'sedang'} onChange={(e) => setEditingSeg({ ...editingSeg, difficulty: e.target.value as DifficultyLevel })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white">
                    <option value="mudah">Mudah</option>
                    <option value="sedang">Sedang</option>
                    <option value="sulit">Sulit</option>
                    <option value="ekstrem">Ekstrem</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kemiringan (%)</label>
                  <input type="number" step="0.5" value={editingSeg.slope_pct ?? 15} onChange={(e) => setEditingSeg({ ...editingSeg, slope_pct: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jarak (km)</label>
                  <input type="number" step="0.1" value={editingSeg.distance_km ?? 1} onChange={(e) => setEditingSeg({ ...editingSeg, distance_km: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanjakan (m)</label>
                  <input type="number" value={editingSeg.ascent_m ?? 0} onChange={(e) => setEditingSeg({ ...editingSeg, ascent_m: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimasi (menit)</label>
                  <input type="number" value={editingSeg.est_minutes ?? 60} onChange={(e) => setEditingSeg({ ...editingSeg, est_minutes: Number(e.target.value) })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Catatan Medan</label>
                  <input type="text" value={editingSeg.notes || ''} onChange={(e) => setEditingSeg({ ...editingSeg, notes: e.target.value })} className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingSeg(null)} className="min-h-[38px] px-4 rounded-xl bg-slate-100 font-semibold">Batal</button>
                <button type="submit" disabled={saving} className="min-h-[38px] px-5 rounded-xl bg-emerald-900 text-white font-bold">Simpan Segmen</button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4">Segmen (Dari → Ke)</th>
                  <th className="py-3 px-4">Kesulitan</th>
                  <th className="py-3 px-4 text-right">Jarak / Slope</th>
                  <th className="py-3 px-4 text-right">Estimasi</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trailSegments.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-500 text-xs">Segmen dihitung otomatis dari koordinat titik pos atau tambahkan override manual di atas.</td></tr>
                ) : (
                  trailSegments.map((s) => {
                    const p1 = trailPoints.find((p) => p.id === s.from_point_id);
                    const p2 = trailPoints.find((p) => p.id === s.to_point_id);
                    return (
                      <tr key={s.id}>
                        <td className="py-3 px-4 font-bold text-slate-900">{p1?.name ?? s.from_point_id} → {p2?.name ?? s.to_point_id}</td>
                        <td className="py-3 px-4 capitalize font-semibold">{s.difficulty}</td>
                        <td className="py-3 px-4 text-right font-mono">{s.distance_km} km · {s.slope_pct}%</td>
                        <td className="py-3 px-4 text-right font-mono">{s.est_minutes} mnt</td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex gap-1">
                            <button type="button" onClick={() => setEditingSeg(s)} className="p-1.5 rounded-lg hover:bg-slate-100"><Pencil className="w-4 h-4" /></button>
                            <button type="button" onClick={async () => { await api.deleteTrailSegment(s.id); await load(); }} className="p-1.5 rounded-lg hover:bg-red-50 text-red-700"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: POLYLINE & DEM METADATA */}
      {subTab === 'polyline' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSavePolyline} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Editor Koordinat Polyline Jalur (Lat, Lng)</h2>
            <p className="text-xs text-slate-600">
              Setiap baris berisi pasangan <code className="font-mono">latitude, longitude</code>. Klik peta 2D di atas untuk menambah simpul di baris akhir.
            </p>
            <textarea
              rows={8}
              value={polylineText}
              onChange={(e) => setPolylineText(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-bold">
                Simpan Polyline Jalur
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Dataset Elevasi Medan (DEM)</h2>
              {currentDem && (
                <button
                  type="button"
                  onClick={() => setEditingDem(currentDem)}
                  className="min-h-[36px] px-3 rounded-lg bg-slate-100 text-xs font-semibold"
                >
                  Ubah Metadata DEM
                </button>
              )}
            </div>

            {currentDem ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <p><strong>Sumber Data:</strong> {currentDem.source_name}</p>
                <p className="font-mono"><strong>Resolusi Grid:</strong> {currentDem.resolution_m} m ({currentDem.grid_size}x{currentDem.grid_size} sel)</p>
                <p className="font-mono"><strong>Rentang Elevasi:</strong> {currentDem.min_alt} – {currentDem.max_alt} mdpl</p>
                <p><strong>Sifat:</strong> {currentDem.is_simulated ? 'Simulasi DEM Terinterpolasi (untuk keperluan akademik/perencanaan)' : 'Data Topografi Resmi'}</p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Menggunakan interpolasi grid DEM otomatis dari koordinat &amp; elevasi pos jalur.</p>
            )}

            {editingDem && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSaving(true);
                  await api.saveElevationDataset({
                    id: editingDem.id,
                    mountain_id: currentMountain?.id ?? 1,
                    trail_id: selectedTrailId,
                    source_name: editingDem.source_name || 'Simulasi DEM Terinterpolasi',
                    resolution_m: Number(editingDem.resolution_m) || 30,
                    min_alt: Number(editingDem.min_alt) || demGrid.minAlt,
                    max_alt: Number(editingDem.max_alt) || demGrid.maxAlt,
                    grid_size: Number(editingDem.grid_size) || 32,
                    updated_at: new Date().toISOString(),
                    is_simulated: editingDem.is_simulated ?? true,
                  });
                  setEditingDem(null);
                  setSaving(false);
                  await load();
                }}
                className="space-y-3 border-t border-slate-100 pt-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Sumber DEM</label>
                  <input type="text" required value={editingDem.source_name || ''} onChange={(e) => setEditingDem({ ...editingDem, source_name: e.target.value })} className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Resolusi (meter)</label>
                    <input type="number" value={editingDem.resolution_m ?? 30} onChange={(e) => setEditingDem({ ...editingDem, resolution_m: Number(e.target.value) })} className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Ukuran Grid</label>
                    <input type="number" value={editingDem.grid_size ?? 32} onChange={(e) => setEditingDem({ ...editingDem, grid_size: Number(e.target.value) })} className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 font-mono" />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingDem(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 font-semibold">Batal</button>
                  <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-emerald-900 text-white font-bold">Simpan Metadata DEM</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Titik Pos?"
        message={`Titik ${deleteTarget?.name} akan dihapus dari peta 2D & 3D jalur.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          await api.deleteTrailPoint(deleteTarget.id);
          setDeleteTarget(null);
          setSaving(false);
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
