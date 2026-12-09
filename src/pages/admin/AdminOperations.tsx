import React, { useEffect, useState } from 'react';
import {
  Download,
  HeartPulse,
  Leaf,
  MapPin,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TrailMap2D } from '../../components/TrailMap2D';
import * as api from '../../services/api';
import { getRoleLabel } from '../../services/permissions';
import {
  addDaysISO,
  formatDateTimeID,
  formatRupiah,
  formatTanggalID,
  toISODate,
} from '../../services/quota';
import type {
  Announcement,
  AnnouncementType,
  Booking,
  Incident,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  Mountain,
  ReportSummary,
  Trail,
  TrailPoint,
  User,
  UserRole,
} from '../../types';

// ==================== PENGUMUMAN ====================

export const AdminAnnouncements: React.FC = () => {
  const [items, setItems] = useState<Announcement[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [editing, setEditing] = useState<Partial<Announcement> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [aList, mList] = await Promise.all([api.getAnnouncements(), api.getMountains()]);
      setItems(Array.isArray(aList) ? aList : []);
      setMountains(Array.isArray(mList) ? mList : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar pengumuman.');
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
    setFeedback(null);
    try {
      const payload: Omit<Announcement, 'id'> = {
        mountain_id: Number(editing.mountain_id) || mountains[0]?.id || 1,
        title: editing.title || '',
        content: editing.content || '',
        type: (editing.type as AnnouncementType) || 'info',
        start_date: editing.start_date || toISODate(new Date()),
        end_date: editing.end_date || addDaysISO(toISODate(new Date()), 7),
      };
      if (editing.id) {
        await api.updateAnnouncement(editing.id, payload);
        setFeedback('Pengumuman berhasil diperbarui.');
      } else {
        await api.createAnnouncement(payload);
        setFeedback('Pengumuman baru berhasil dipublikasikan.');
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Pengumuman Resmi</h1>
          <p className="text-sm text-slate-600">
            Ditampilkan di halaman detail gunung dan dikirim ke notifikasi pendaki.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setFeedback(null);
            setEditing({
              mountain_id: mountains[0]?.id ?? 1,
              title: '',
              content: '',
              type: 'info',
              start_date: toISODate(new Date()),
              end_date: addDaysISO(toISODate(new Date()), 7),
            });
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Buat Pengumuman
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gunung</label>
              <select
                value={editing.mountain_id || mountains[0]?.id || 1}
                onChange={(e) => setEditing({ ...editing, mountain_id: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {mountains.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tipe</label>
              <select
                value={editing.type || 'info'}
                onChange={(e) => setEditing({ ...editing, type: e.target.value as AnnouncementType })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="info">Info</option>
                <option value="peringatan">Peringatan</option>
                <option value="penutupan">Penutupan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mulai</label>
              <input
                type="date"
                required
                value={editing.start_date || ''}
                onChange={(e) => setEditing({ ...editing, start_date: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Selesai</label>
              <input
                type="date"
                required
                value={editing.end_date || ''}
                onChange={(e) => setEditing({ ...editing, end_date: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul *</label>
              <input
                type="text"
                required
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Pengumuman *</label>
              <textarea
                rows={3}
                required
                value={editing.content || ''}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">
              Batal
            </button>
            <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">
              Simpan
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-2xl bg-slate-200 animate-pulse" />
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Megaphone className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">Belum Ada Pengumuman Resmi</p>
          <p className="text-xs text-slate-500">
            Klik tombol <strong>Buat Pengumuman</strong> di atas untuk menyebarkan informasi ke pendaki.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((a) => {
            const mt = mountains.find((m) => m.id === a.mountain_id);
            return (
              <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase text-orange-700">
                    {a.type} · {mt?.name ?? 'Semua Gunung'} · {formatTanggalID(a.start_date)} – {formatTanggalID(a.end_date)}
                  </p>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{a.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{a.content}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Edit ${a.title}`}
                    onClick={() => setEditing(a)}
                    className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${a.title}`}
                    onClick={() => setDeleteTarget(a)}
                    className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-red-50 text-red-700 inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Pengumuman?"
        message={`Pengumuman "${deleteTarget?.title}" akan dihapus.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          try {
            await api.deleteAnnouncement(deleteTarget.id);
            setDeleteTarget(null);
            setFeedback('Pengumuman berhasil dihapus.');
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus pengumuman.');
            setDeleteTarget(null);
          } finally {
            setSaving(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== INSIDEN & OPERASI SAR ====================

export const AdminIncidents: React.FC = () => {
  const [items, setItems] = useState<Incident[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [points, setPoints] = useState<TrailPoint[]>([]);
  const [editing, setEditing] = useState<Partial<Incident> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Incident | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [iList, bList, tList, pList] = await Promise.all([
        api.getIncidents(),
        api.getBookings(),
        api.getTrails(),
        api.getTrailPoints(),
      ]);
      setItems(Array.isArray(iList) ? iList : []);
      setBookings(Array.isArray(bList) ? bList : []);
      setTrails(Array.isArray(tList) ? tList : []);
      setPoints(Array.isArray(pList) ? pList : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data insiden & SAR.');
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
    setFeedback(null);
    try {
      const bk = bookings.find((b) => b.id === Number(editing.booking_id));
      const tr = bk ? trails.find((t) => t.id === bk.trail_id) : trails[0];
      const payload: Omit<Incident, 'id'> = {
        booking_id: Number(editing.booking_id) || bookings[0]?.id || 1,
        mountain_id: editing.mountain_id ?? tr?.mountain_id ?? 1,
        trail_id: editing.trail_id ?? tr?.id ?? 1,
        type: (editing.type as IncidentType) || 'lainnya',
        severity: (editing.severity as IncidentSeverity) || 'sedang',
        lat: editing.lat !== undefined && !Number.isNaN(editing.lat) ? Number(editing.lat) : undefined,
        lng: editing.lng !== undefined && !Number.isNaN(editing.lng) ? Number(editing.lng) : undefined,
        location_label: editing.location_label || '',
        responders: editing.responders || '',
        description: editing.description || '',
        status: (editing.status as IncidentStatus) || 'dilaporkan',
        reported_at: editing.reported_at || new Date().toISOString(),
      };
      if (editing.id) {
        await api.updateIncident(editing.id, payload);
        setFeedback(`Laporan insiden #${editing.id} diperbarui.`);
      } else {
        await api.createIncident(payload);
        setFeedback('Laporan insiden SAR baru berhasil dicatat.');
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan laporan insiden.');
    } finally {
      setSaving(false);
    }
  };

  const activeClimbers = bookings.filter((b) => b.status === 'sedang_mendaki');
  const editingTrailId =
    editing?.trail_id ??
    bookings.find((b) => b.id === editing?.booking_id)?.trail_id ??
    trails[0]?.id ??
    1;
  const editingTrail = trails.find((t) => t.id === editingTrailId);
  const editingTrailPoints = points.filter((p) => p.trail_id === editingTrailId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Insiden &amp; Pusat Kendali SAR
          </h1>
          <p className="text-sm text-slate-600">
            Tandai koordinat lokasi insiden di peta, pantau kronologi status SAR, dan akses kontak darurat rombongan aktif.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setFeedback(null);
            const firstBk = activeClimbers[0] ?? bookings[0];
            const tr = firstBk ? trails.find((t) => t.id === firstBk.trail_id) : trails[0];
            setEditing({
              booking_id: firstBk?.id ?? 1,
              trail_id: tr?.id ?? 1,
              mountain_id: tr?.mountain_id ?? 1,
              type: 'cedera',
              severity: 'sedang',
              status: 'dilaporkan',
              location_label: 'Sekitar Pos 3',
              responders: 'Tim SAR Basecamp + Ranger',
              description: '',
              reported_at: new Date().toISOString(),
            });
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Catat Insiden SAR
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Active Climbers Emergency Contact Directory */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Phone className="w-3.5 h-3.5 text-red-700" />
          Direktori Kontak Darurat Rombongan Sedang Mendaki ({activeClimbers.length})
        </h2>
        {activeClimbers.length === 0 ? (
          <p className="text-xs text-slate-500">Tidak ada rombongan yang sedang mendaki saat ini.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {activeClimbers.map((b) => {
              const leader = b.climbers?.[0];
              const tr = trails.find((t) => t.id === b.trail_id);
              return (
                <div key={b.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span className="font-mono">{b.booking_code}</span>
                    <span>{tr?.name}</span>
                  </div>
                  <p className="text-slate-700">
                    Ketua: <strong>{leader?.name ?? '-'}</strong> ({leader?.phone ?? '-'})
                  </p>
                  <p className="font-mono text-red-800 font-semibold">
                    Darurat: {leader?.emergency_contact ?? '-'}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-red-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-700" />
            {editing.id ? `Perbarui Insiden #${editing.id}` : 'Laporan Insiden & Koordinat SAR'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kode Booking</label>
              <select
                value={editing.booking_id || bookings[0]?.id || 1}
                onChange={(e) => {
                  const bkId = Number(e.target.value);
                  const bk = bookings.find((b) => b.id === bkId);
                  const tr = bk ? trails.find((t) => t.id === bk.trail_id) : undefined;
                  setEditing({
                    ...editing,
                    booking_id: bkId,
                    trail_id: tr?.id ?? editing.trail_id,
                    mountain_id: tr?.mountain_id ?? editing.mountain_id,
                  });
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white font-mono"
              >
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Jenis Insiden</label>
              <select
                value={editing.type || 'cedera'}
                onChange={(e) => setEditing({ ...editing, type: e.target.value as IncidentType })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="cedera">Cedera</option>
                <option value="tersesat">Tersesat</option>
                <option value="cuaca">Cuaca Buruk</option>
                <option value="kelelahan">Kelelahan</option>
                <option value="hipotermia">Hipotermia</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tingkat Keparahan</label>
              <select
                value={editing.severity || 'sedang'}
                onChange={(e) => setEditing({ ...editing, severity: e.target.value as IncidentSeverity })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="ringan">Ringan</option>
                <option value="sedang">Sedang</option>
                <option value="berat">Berat</option>
                <option value="kritis">Kritis / Darurat</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status Penanganan</label>
              <select
                value={editing.status || 'dilaporkan'}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as IncidentStatus })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="dilaporkan">Dilaporkan</option>
                <option value="ditangani">Ditangani</option>
                <option value="evakuasi">Dalam Evakuasi</option>
                <option value="selesai">Selesai</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lokasi / Pos Terdekat</label>
              <input
                type="text"
                value={editing.location_label || ''}
                onChange={(e) => setEditing({ ...editing, location_label: e.target.value })}
                placeholder="Contoh: Pos 3 Tanjakan Cinta"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tim Responders</label>
              <input
                type="text"
                value={editing.responders || ''}
                onChange={(e) => setEditing({ ...editing, responders: e.target.value })}
                placeholder="Contoh: SAR Basecamp 4 org"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Latitude SAR</label>
              <input
                type="number"
                step="0.00001"
                value={editing.lat ?? ''}
                onChange={(e) => setEditing({ ...editing, lat: e.target.value ? Number(e.target.value) : undefined })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Longitude SAR</label>
              <input
                type="number"
                step="0.00001"
                value={editing.lng ?? ''}
                onChange={(e) => setEditing({ ...editing, lng: e.target.value ? Number(e.target.value) : undefined })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block font-semibold text-slate-700 mb-1">Kronologi / Catatan Tindakan *</label>
              <textarea
                rows={2}
                required
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {editingTrail && editingTrailPoints.length > 0 && (
            <TrailMap2D
              mountainId={editingTrail.mountain_id}
              trails={[editingTrail]}
              trailPoints={editingTrailPoints}
              selectedTrailId={editingTrail.id}
              onMapClick={(lat, lng) => setEditing({ ...editing, lat, lng })}
              pickModeLabel="Klik peta untuk memilih koordinat kejadian SAR"
            />
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">
              Batal
            </button>
            <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">
              Simpan Laporan SAR
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-44 rounded-2xl bg-slate-200 animate-pulse" />
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">Belum Ada Laporan Insiden SAR</p>
          <p className="text-xs text-slate-500">
            Seluruh jalur dalam kondisi aman. Klik <strong>Catat Insiden SAR</strong> jika terjadi keadaan darurat.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((inc) => {
            const bk = bookings.find((b) => b.id === inc.booking_id);
            const timelineList = Array.isArray(inc.timeline) ? inc.timeline : [];
            return (
              <div key={inc.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">{bk?.booking_code || `#${inc.booking_id}`}</span>
                      <span className="uppercase font-bold text-red-700">{inc.type}</span>
                      {inc.severity && (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-900 font-bold uppercase text-[10px]">
                          {inc.severity}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          inc.status === 'selesai' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {inc.status}
                      </span>
                      <span className="text-slate-500">{formatDateTimeID(inc.reported_at)}</span>
                    </div>
                    <p className="text-sm text-slate-800 font-medium">{inc.description}</p>
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                      {inc.location_label && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" /> {inc.location_label}
                        </span>
                      )}
                      {typeof inc.lat === 'number' && typeof inc.lng === 'number' && (
                        <span className="font-mono">
                          ({inc.lat.toFixed(4)}, {inc.lng.toFixed(4)})
                        </span>
                      )}
                      {inc.responders && (
                        <span>
                          Tim: <strong>{inc.responders}</strong>
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit insiden ${inc.id}`}
                      onClick={() => setEditing(inc)}
                      className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus insiden ${inc.id}`}
                      onClick={() => setDeleteTarget(inc)}
                      className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-red-50 text-red-700 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {timelineList.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                    {timelineList.map((step, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="font-mono text-slate-500">{formatDateTimeID(step.at)}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold uppercase text-slate-800">
                          {step.status}
                        </span>
                        <span>{step.note}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Laporan Insiden?"
        message="Catatan insiden ini akan dihapus permanen."
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          try {
            await api.deleteIncident(deleteTarget.id);
            setDeleteTarget(null);
            setFeedback('Laporan insiden berhasil dihapus.');
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus laporan insiden.');
            setDeleteTarget(null);
          } finally {
            setSaving(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== KELOLA PENGGUNA (RBAC) ====================

export const AdminUsers: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [editing, setEditing] = useState<Partial<User> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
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
    setFeedback(null);
    try {
      if (editing.id) {
        await api.updateUser(editing.id, editing);
        setFeedback(`Data pengguna ${editing.name} berhasil diperbarui.`);
      } else {
        await api.createUser({
          name: editing.name || '',
          email: editing.email || '',
          password: editing.password || 'pendaki123',
          phone: editing.phone || '',
          emergency_contact: editing.emergency_contact || '',
          role: (editing.role as UserRole) || 'pendaki',
          nationality: 'WNI',
          province: 'DKI Jakarta',
        });
        setFeedback(`Akun baru ${editing.name} berhasil dibuat.`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengguna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Kelola Pengguna &amp; Peran</h1>
          <p className="text-sm text-slate-600">Atur akun Pendaki dan Pengelola serta kewenangan akses konsol.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setFeedback(null);
            setEditing({ name: '', email: '', password: '', phone: '', emergency_contact: '', role: 'pendaki' });
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Pengguna
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama *</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={editing.email || ''}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Peran Utama</label>
              <select
                value={editing.role || 'pendaki'}
                onChange={(e) => setEditing({ ...editing, role: e.target.value as UserRole })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="pendaki">Pendaki</option>
                <option value="pengelola">Pengelola</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon</label>
              <input
                type="text"
                value={editing.phone || ''}
                onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kontak Darurat</label>
              <input
                type="text"
                value={editing.emergency_contact || ''}
                onChange={(e) => setEditing({ ...editing, emergency_contact: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            {!editing.id && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Awal</label>
                <input
                  type="password"
                  value={editing.password || ''}
                  onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                  placeholder="Default: pendaki123"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">
              Batal
            </button>
            <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">
              Simpan
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-48 rounded-2xl bg-slate-200 animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4">Kontak</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{u.name}</td>
                  <td className="py-3 px-4 font-mono text-xs">{u.email}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded ${
                        u.role === 'pendaki' ? 'bg-emerald-100 text-emerald-900' : 'bg-orange-100 text-orange-900'
                      }`}
                    >
                      {getRoleLabel(u.role)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {u.phone || '-'} · Darurat: {u.emergency_contact || '-'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${u.name}`}
                        onClick={() => setEditing(u)}
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${u.name}`}
                        onClick={() => setDeleteTarget(u)}
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-red-50 text-red-700 inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
        title="Hapus Pengguna?"
        message={`Akun ${deleteTarget?.name} akan dihapus dari sistem.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          try {
            await api.deleteUser(deleteTarget.id);
            setDeleteTarget(null);
            setFeedback('Akun pengguna berhasil dihapus.');
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
            setDeleteTarget(null);
          } finally {
            setSaving(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== LAPORAN KOMPREHENSIF, CSV & CETAK ====================

export const AdminReports: React.FC = () => {
  const today = toISODate(new Date());
  const [from, setFrom] = useState(addDaysISO(today, -14));
  const [to, setTo] = useState(addDaysISO(today, 14));
  const [mountainId, setMountainId] = useState<number | undefined>(undefined);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mList, sum] = await Promise.all([
        api.getMountains(),
        api.getReportSummary({ from, to, mountain_id: mountainId }),
      ]);
      setMountains(Array.isArray(mList) ? mList : []);
      setReport(sum);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan laporan.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, mountainId]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ['Gunung', 'Jumlah Booking', 'Jumlah Pendaki', 'Pendapatan (IDR)'],
      ...report.by_mountain.map((m) => [
        m.mountain_name,
        String(m.bookings_count),
        String(m.climbers_count),
        String(m.revenue),
      ]),
      [],
      ['Ringkasan Demografi & Kepatuhan', 'Nilai'],
      ['WNI', String(report.wni_count)],
      ['WNA', String(report.wna_count)],
      ['Kepatuhan EcoTrack (%)', String(report.ecotrack_compliance_pct)],
      ['Total Sampah Turun (kg)', String(report.ecotrack_total_waste_kg)],
      ['Kesiapan HIJAU (Anonim)', String(report.readiness_distribution.HIJAU)],
      ['Kesiapan KUNING (Anonim)', String(report.readiness_distribution.KUNING)],
      ['Kesiapan MERAH (Anonim)', String(report.readiness_distribution.MERAH)],
      ['Insiden SAR', String(report.incidents_count)],
    ];
    const csv = rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-simaksiku-${from}-sd-${to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Laporan Pendakian, EcoTrack &amp; Demografi
          </h1>
          <p className="text-sm text-slate-600">
            Rekap kunjungan, pendapatan, distribusi kesiapan kesehatan anonim, dan kepatuhan sampah EcoTrack.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            disabled={!report}
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-bold inline-flex items-center gap-2"
          >
            <Printer className="w-4 h-4" /> Cetak Ringkasan
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={handleExportCsv}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Gunung</label>
          <select
            value={mountainId ?? ''}
            onChange={(e) => setMountainId(e.target.value ? Number(e.target.value) : undefined)}
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">Semua Gunung</option>
            {mountains.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : !report ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          Data ringkasan laporan tidak tersedia.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Total Booking</span>
              <p className="text-2xl font-display font-bold tabular-nums">{report.total_bookings}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Total Pendaki (WNI/WNA)</span>
              <p className="text-2xl font-display font-bold tabular-nums">{report.total_climbers}</p>
              <span className="text-xs text-slate-500 font-mono">
                WNI {report.wni_count} · WNA {report.wna_count}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Pendapatan Lunas</span>
              <p className="text-xl font-mono font-bold text-emerald-900 tabular-nums">
                {formatRupiah(report.total_revenue)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <span className="text-xs text-slate-500">Rata-rata Durasi Turun</span>
              <p className="text-xl font-display font-bold tabular-nums">{report.avg_descent_hours} jam</p>
              <span className="text-xs text-slate-500">
                Overdue: {report.overdue_count} · Insiden: {report.incidents_count}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* EcoTrack Compliance */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Leaf className="w-4 h-4 text-emerald-800" /> Kepatuhan EcoTrack
              </h3>
              <p className="text-2xl font-display font-extrabold text-emerald-900 tabular-nums">
                {report.ecotrack_compliance_pct}%
              </p>
              <p className="text-xs text-slate-600">
                Total sampah terverifikasi turun:{' '}
                <strong className="font-mono">{report.ecotrack_total_waste_kg} kg</strong>
              </p>
            </div>

            {/* Anonymous Health Readiness Distribution */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-emerald-800" /> Distribusi Kesiapan (Anonim)
              </h3>
              <div className="flex flex-wrap gap-2 text-xs font-mono font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900">
                  HIJAU: {report.readiness_distribution.HIJAU}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900">
                  KUNING: {report.readiness_distribution.KUNING}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-red-100 text-red-900">
                  MERAH: {report.readiness_distribution.MERAH}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Statistik agregat tanpa nama pribadi.</p>
            </div>

            {/* Age & Province Breakdown */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
              <h3 className="text-sm font-bold text-slate-900">Kelompok Usia &amp; Asal Daerah</h3>
              <p className="font-mono text-slate-700">
                &lt;18 th: {report.age_groups.under_18} · 18–35 th: {report.age_groups.age_18_35} · 36–55 th:{' '}
                {report.age_groups.age_36_55} · &gt;55 th: {report.age_groups.over_55}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {report.by_province.slice(0, 4).map((p) => (
                  <span key={p.province} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {p.province}: <strong>{p.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4">Gunung</th>
                  <th className="py-3 px-4 text-right">Booking Aktif</th>
                  <th className="py-3 px-4 text-right">Total Pendaki</th>
                  <th className="py-3 px-4 text-right">Pendapatan Lunas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.by_mountain.map((row) => (
                  <tr key={row.mountain_id}>
                    <td className="py-3 px-4 font-bold text-slate-900">{row.mountain_name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.bookings_count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.climbers_count}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                      {formatRupiah(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};