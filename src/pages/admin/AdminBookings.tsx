import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import * as api from '../../services/api';
import { formatRupiah, formatTanggalID } from '../../services/quota';
import type { Booking, BookingStatus, Mountain, PaymentStatus, Trail } from '../../types';

export const AdminBookings: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterMountain, setFilterMountain] = useState<string>('semua');
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [filterDate, setFilterDate] = useState<string>('');

  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [bList, mList, tList] = await Promise.all([
        api.getBookings(),
        api.getMountains(),
        api.getTrails(),
      ]);
      setBookings(bList);
      setMountains(mList);
      setTrails(tList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar booking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      const tr = trails.find((t) => t.id === b.trail_id);
      if (filterMountain !== 'semua' && String(tr?.mountain_id) !== filterMountain) return false;
      if (filterStatus !== 'semua' && b.status !== filterStatus) return false;
      if (filterDate && !(b.start_date <= filterDate && filterDate <= b.end_date)) return false;
      return true;
    });
  }, [bookings, trails, filterMountain, filterStatus, filterDate]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBooking) return;
    setSaving(true);
    try {
      await api.updateBooking(editBooking.id, {
        payment_status: editBooking.payment_status,
        status: editBooking.status,
        end_date: editBooking.end_date,
        group_size: editBooking.group_size,
      });
      setEditBooking(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui booking.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900">Kelola Booking Pendaki</h1>
        <p className="text-sm text-slate-600">Filter, lihat detail anggota, ubah status pembayaran, atau batalkan booking.</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select
          aria-label="Filter Gunung"
          value={filterMountain}
          onChange={(e) => setFilterMountain(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="semua">Semua Gunung</option>
          {mountains.map((m) => (
            <option key={m.id} value={String(m.id)}>{m.name}</option>
          ))}
        </select>

        <select
          aria-label="Filter Status Booking"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="semua">Semua Status</option>
          <option value="menunggu_bayar">Menunggu Bayar</option>
          <option value="lunas">Lunas</option>
          <option value="sedang_mendaki">Sedang Mendaki</option>
          <option value="selesai">Selesai</option>
          <option value="dibatalkan">Dibatalkan</option>
        </select>

        <input
          aria-label="Filter Tanggal Pendakian"
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
        />

        <button
          type="button"
          onClick={() => {
            setFilterMountain('semua');
            setFilterStatus('semua');
            setFilterDate('');
          }}
          className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800"
        >
          Reset Filter
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Gunung / Jalur</th>
                <th className="py-3 px-4">Jadwal</th>
                <th className="py-3 px-4 text-right">Anggota</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4">Bayar / Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => {
                const tr = trails.find((t) => t.id === b.trail_id);
                const mt = tr ? mountains.find((m) => m.id === tr.mountain_id) : undefined;
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{b.booking_code}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 block">{mt?.name}</span>
                      <span className="text-xs text-slate-500">{tr?.name}</span>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {formatTanggalID(b.start_date)} – {formatTanggalID(b.end_date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{b.group_size} org</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(b.total_price)}</td>
                    <td className="py-3 px-4 text-xs space-x-1">
                      <span className={`px-2 py-0.5 rounded font-bold ${b.payment_status === 'lunas' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                        {b.payment_status}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" aria-label={`Detail ${b.booking_code}`} onClick={() => setDetailBooking(b)} className="min-w-[34px] min-h-[34px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button type="button" aria-label={`Edit ${b.booking_code}`} onClick={() => setEditBooking(b)} className="min-w-[34px] min-h-[34px] rounded-lg hover:bg-slate-100 inline-flex items-center justify-center">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" aria-label={`Hapus ${b.booking_code}`} onClick={() => setDeleteTarget(b)} className="min-w-[34px] min-h-[34px] rounded-lg hover:bg-red-50 text-red-700 inline-flex items-center justify-center">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail View Modal */}
      {detailBooking && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 font-mono">{detailBooking.booking_code}</h3>
              <button type="button" onClick={() => setDetailBooking(null)} className="p-2 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Jadwal: {formatTanggalID(detailBooking.start_date)} – {formatTanggalID(detailBooking.end_date)} · Total: {formatRupiah(detailBooking.total_price)}
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(detailBooking.climbers || []).map((c, idx) => (
                <div key={c.id ?? idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <p className="font-bold text-slate-900">{c.name} {idx === 0 ? '(Ketua)' : ''} · {c.age} th ({c.gender})</p>
                  <p className="text-slate-600 font-mono">ID: {c.id_number} · HP: {c.phone}</p>
                  <p className="text-slate-600">Darurat: {c.emergency_contact} · Catatan: {c.health_note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editBooking && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Edit Booking {editBooking.booking_code}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Pembayaran</label>
                <select
                  value={editBooking.payment_status}
                  onChange={(e) => setEditBooking({ ...editBooking, payment_status: e.target.value as PaymentStatus })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="pending">pending</option>
                  <option value="lunas">lunas</option>
                  <option value="expired">expired</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Booking</label>
                <select
                  value={editBooking.status}
                  onChange={(e) => setEditBooking({ ...editBooking, status: e.target.value as BookingStatus })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="menunggu_bayar">menunggu_bayar</option>
                  <option value="lunas">lunas</option>
                  <option value="sedang_mendaki">sedang_mendaki</option>
                  <option value="selesai">selesai</option>
                  <option value="dibatalkan">dibatalkan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Turun</label>
                <input
                  type="date"
                  value={editBooking.end_date}
                  onChange={(e) => setEditBooking({ ...editBooking, end_date: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditBooking(null)} className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
              <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Booking?"
        message={`Booking ${deleteTarget?.booking_code} akan dihapus permanen.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          setSaving(true);
          await api.deleteBooking(deleteTarget.id);
          setDeleteTarget(null);
          setSaving(false);
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
