import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BadgeCheck,
  Construction,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import * as api from '../../services/api';
import { addDaysISO, formatRupiah, formatTanggalID, toISODate } from '../../services/quota';
import type {
  BlacklistEntry,
  Booking,
  Guide,
  Mountain,
  TariffChargeUnit,
  TariffComponent,
  TariffDayScope,
  TariffNationalityScope,
  TariffRule,
  Trail,
  TrailClosure,
} from '../../types';

// ==================== KELOLA TARIF & KOMPONEN BIAYA ====================

export const AdminTariffs: React.FC = () => {
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [rules, setRules] = useState<TariffRule[]>([]);
  const [components, setComponents] = useState<TariffComponent[]>([]);
  const [selectedMountainId, setSelectedMountainId] = useState<number>(1);
  const [editingRule, setEditingRule] = useState<Partial<TariffRule> | null>(null);
  const [editingComp, setEditingComp] = useState<Partial<TariffComponent> | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    const [mList, tList, rList, cList] = await Promise.all([
      api.getMountains(),
      api.getTrails(),
      api.getTariffRules(),
      api.getTariffComponents(),
    ]);
    setMountains(mList);
    setTrails(tList);
    setRules(rList);
    setComponents(cList);
  };

  useEffect(() => {
    load();
  }, []);

  const mountainRules = rules.filter((r) => r.mountain_id === selectedMountainId);
  const mountainTrails = trails.filter((t) => t.mountain_id === selectedMountainId);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    setSaving(true);
    try {
      await api.saveTariffRule({
        id: editingRule.id,
        mountain_id: Number(editingRule.mountain_id) || selectedMountainId,
        trail_id: editingRule.trail_id ?? null,
        name: editingRule.name || 'Aturan Tarif Baru',
        active: editingRule.active ?? true,
        valid_from: editingRule.valid_from || undefined,
        valid_to: editingRule.valid_to || undefined,
        allow_reschedule: editingRule.allow_reschedule ?? true,
        reschedule_cutoff_days: Number(editingRule.reschedule_cutoff_days ?? 2),
      });
      setEditingRule(null);
      setFeedback('Aturan tarif berhasil disimpan.');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveComp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingComp) return;
    setSaving(true);
    try {
      await api.saveTariffComponent({
        id: editingComp.id,
        rule_id: Number(editingComp.rule_id),
        name: editingComp.name || '',
        category: (editingComp.category as TariffComponent['category']) || 'tiket',
        unit: (editingComp.unit as TariffChargeUnit) || 'per_person_activity',
        amount: Number(editingComp.amount) || 0,
        mandatory: editingComp.mandatory ?? true,
        day_scope: (editingComp.day_scope as TariffDayScope) || 'semua',
        nationality_scope: (editingComp.nationality_scope as TariffNationalityScope) || 'semua',
        notes: editingComp.notes || '',
      });
      setEditingComp(null);
      setFeedback('Komponen biaya berhasil disimpan.');
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Kelola Tarif &amp; Komponen Pembayaran
          </h1>
          <p className="text-sm text-slate-600">
            Konfigurasikan tiket WNI/WNA, tarif hari kerja/libur, biaya camping, asuransi, dan jasa guide/porter per destinasi.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditingRule({
              mountain_id: selectedMountainId,
              trail_id: null,
              name: '',
              active: true,
              allow_reschedule: true,
              reschedule_cutoff_days: 2,
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Aturan Tarif
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <label htmlFor="tariff-mtn" className="text-sm font-semibold text-slate-700">
          Pilih Gunung:
        </label>
        <select
          id="tariff-mtn"
          value={selectedMountainId}
          onChange={(e) => setSelectedMountainId(Number(e.target.value))}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          {mountains.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {editingRule && (
        <form onSubmit={handleSaveRule} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {editingRule.id ? 'Edit Aturan Tarif' : 'Buat Aturan Tarif Baru'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Aturan *</label>
              <input
                type="text"
                required
                value={editingRule.name || ''}
                onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                placeholder="Contoh: Tarif Reguler Jalur Cibodas"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jalur Berlaku</label>
              <select
                value={editingRule.trail_id ?? ''}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, trail_id: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Semua Jalur Gunung Ini</option>
                {mountainTrails.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Reschedule (Hari)</label>
              <input
                type="number"
                min={0}
                value={editingRule.reschedule_cutoff_days ?? 2}
                onChange={(e) => setEditingRule({ ...editingRule, reschedule_cutoff_days: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input
                type="checkbox"
                checked={editingRule.active ?? true}
                onChange={(e) => setEditingRule({ ...editingRule, active: e.target.checked })}
                className="w-4 h-4 accent-emerald-800"
              />
              Aturan Aktif
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-2">
              <input
                type="checkbox"
                checked={editingRule.allow_reschedule ?? true}
                onChange={(e) => setEditingRule({ ...editingRule, allow_reschedule: e.target.checked })}
                className="w-4 h-4 accent-emerald-800"
              />
              Izinkan Reschedule
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingRule(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan Aturan</button>
          </div>
        </form>
      )}

      {editingComp && (
        <form onSubmit={handleSaveComp} className="bg-white border border-emerald-300 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {editingComp.id ? 'Edit Komponen Biaya' : 'Tambah Komponen Biaya'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Komponen *</label>
              <input
                type="text"
                required
                value={editingComp.name || ''}
                onChange={(e) => setEditingComp({ ...editingComp, name: e.target.value })}
                placeholder="Contoh: Tiket Pendakian WNA / Biaya Camping"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
              <select
                value={editingComp.category || 'tiket'}
                onChange={(e) => setEditingComp({ ...editingComp, category: e.target.value as TariffComponent['category'] })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="tiket">Tiket Pendakian</option>
                <option value="camping">Camping / Berkemah</option>
                <option value="asuransi">Asuransi</option>
                <option value="tambahan">Biaya Tambahan / Kebersihan</option>
                <option value="guide">Jasa Pemandu (Guide)</option>
                <option value="porter">Jasa Porter</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={0}
                value={editingComp.amount ?? 0}
                onChange={(e) => setEditingComp({ ...editingComp, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan Hitung</label>
              <select
                value={editingComp.unit || 'per_person_activity'}
                onChange={(e) => setEditingComp({ ...editingComp, unit: e.target.value as TariffChargeUnit })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="per_person_activity">Per Orang / Kegiatan</option>
                <option value="per_person_day">Per Orang / Hari</option>
                <option value="per_booking">Per Rombongan / Booking</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lingkup Hari</label>
              <select
                value={editingComp.day_scope || 'semua'}
                onChange={(e) => setEditingComp({ ...editingComp, day_scope: e.target.value as TariffDayScope })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="semua">Semua Hari</option>
                <option value="weekday">Hari Kerja (Sen–Jum)</option>
                <option value="weekend_libur">Akhir Pekan / Hari Libur</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kewarganegaraan</label>
              <select
                value={editingComp.nationality_scope || 'semua'}
                onChange={(e) => setEditingComp({ ...editingComp, nationality_scope: e.target.value as TariffNationalityScope })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="semua">Semua (WNI &amp; WNA)</option>
                <option value="WNI">Khusus WNI</option>
                <option value="WNA">Khusus WNA</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5">
              <input
                type="checkbox"
                checked={editingComp.mandatory ?? true}
                onChange={(e) => setEditingComp({ ...editingComp, mandatory: e.target.checked })}
                className="w-4 h-4 accent-emerald-800"
              />
              Komponen Wajib
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingComp(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan Komponen</button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {mountainRules.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-500">
            Belum ada aturan tarif khusus untuk gunung ini (menggunakan tarif dasar gunung).
          </div>
        ) : (
          mountainRules.map((rule) => {
            const ruleComps = components.filter((c) => c.rule_id === rule.id);
            const tr = rule.trail_id ? trails.find((t) => t.id === rule.trail_id) : null;
            return (
              <div key={rule.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-800" />
                      <h3 className="font-bold text-slate-900">{rule.name}</h3>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${rule.active ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>
                        {rule.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Cakupan: {tr ? `Jalur ${tr.name}` : 'Semua Jalur'} · Reschedule:{' '}
                      {rule.allow_reschedule ? `Diizinkan H-${rule.reschedule_cutoff_days}` : 'Tidak diizinkan'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingRule(rule)}
                      className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold"
                    >
                      Edit Aturan
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingComp({
                          rule_id: rule.id,
                          name: '',
                          category: 'tiket',
                          unit: 'per_person_activity',
                          amount: 20000,
                          mandatory: true,
                          day_scope: 'semua',
                          nationality_scope: 'semua',
                        })
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Komponen
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm text-left">
                    <thead className="bg-slate-50/60 border-b border-slate-100 text-xs text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4">Komponen</th>
                        <th className="py-2.5 px-4">Kategori / Sifat</th>
                        <th className="py-2.5 px-4">Satuan &amp; Lingkup</th>
                        <th className="py-2.5 px-4 text-right">Tarif</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ruleComps.map((c) => {
                        const unitLabel = String(c.unit ?? '').replaceAll('_', ' ') || '-';
                        const dayLabel = String(c.day_scope ?? 'semua');
                        const natLabel = String(c.nationality_scope ?? 'semua');
                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-semibold text-slate-900">{c.name}</td>
                            <td className="py-2.5 px-4">
                              <span className="capitalize">{c.category}</span> ·{' '}
                              <span className={c.mandatory ? 'text-emerald-800 font-semibold' : 'text-slate-500'}>
                                {c.mandatory ? 'Wajib' : 'Opsional'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-600">
                              {unitLabel} · {dayLabel} · {natLabel}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                              {formatRupiah(c.amount)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Edit ${c.name}`}
                                  onClick={() => setEditingComp(c)}
                                  className="p-1.5 rounded-lg hover:bg-slate-100"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${c.name}`}
                                  onClick={async () => {
                                    await api.deleteTariffComponent(c.id);
                                    await load();
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-red-50 text-red-700"
                                >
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
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ==================== KELOLA PEMANDU & PORTER ====================

export const AdminGuides: React.FC = () => {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [editing, setEditing] = useState<Partial<Guide> | null>(null);
  const [assignBookingId, setAssignBookingId] = useState<number>(0);
  const [assignGuideId, setAssignGuideId] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const today = toISODate(new Date());

  const load = async () => {
    const [gList, mList, bList] = await Promise.all([
      api.getGuides(),
      api.getMountains(),
      api.getBookings(),
    ]);
    setGuides(gList);
    setMountains(mList);
    const activeBks = bList.filter((b) => b.status === 'lunas' || b.status === 'sedang_mendaki');
    setBookings(activeBks);
    if (!assignBookingId && activeBks[0]) setAssignBookingId(activeBks[0].id);
    if (!assignGuideId && gList[0]) setAssignGuideId(gList[0].id);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      await api.saveGuide({
        id: editing.id,
        name: editing.name || '',
        type: (editing.type as Guide['type']) || 'guide',
        mountain_id: Number(editing.mountain_id) || mountains[0]?.id || 1,
        phone: editing.phone || '',
        license_number: editing.license_number || '',
        cert_expiry: editing.cert_expiry || addDaysISO(today, 365),
        daily_rate: Number(editing.daily_rate) || 350000,
        status: (editing.status as Guide['status']) || 'aktif',
      });
      setEditing(null);
      setFeedback({ ok: true, text: 'Data pemandu/porter berhasil disimpan.' });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal menyimpan pemandu.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignBookingId || !assignGuideId) return;
    setFeedback(null);
    try {
      await api.assignGuideToBooking(assignBookingId, assignGuideId);
      setFeedback({ ok: true, text: 'Pemandu/porter berhasil ditugaskan ke rombongan.' });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal menugaskan pemandu.' });
    }
  };

  const expiredGuides = guides.filter((g) => g.cert_expiry < today);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Kelola Pemandu &amp; Porter Resmi
          </h1>
          <p className="text-sm text-slate-600">
            Pantau masa berlaku sertifikasi APGI, tarif harian, dan penugasan ke rombongan pendaki.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              type: 'guide',
              mountain_id: mountains[0]?.id ?? 1,
              phone: '',
              license_number: '',
              cert_expiry: addDaysISO(today, 365),
              daily_rate: 450000,
              status: 'aktif',
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Pemandu / Porter
        </button>
      </div>

      {expiredGuides.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-center gap-3 text-xs sm:text-sm text-amber-950 font-semibold">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
          <span>
            {expiredGuides.length} pemandu/porter memiliki sertifikat kedaluwarsa ({expiredGuides.map((g) => g.name).join(', ')}) dan diblokir dari penugasan otomatis.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl p-3 text-sm font-semibold border ${
            feedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
              <input type="text" required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Peran</label>
              <select value={editing.type || 'guide'} onChange={(e) => setEditing({ ...editing, type: e.target.value as Guide['type'] })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="guide">Pemandu (Guide)</option>
                <option value="porter">Porter</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gunung Tugas</label>
              <select value={editing.mountain_id || mountains[0]?.id || 1} onChange={(e) => setEditing({ ...editing, mountain_id: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                {mountains.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon *</label>
              <input type="text" required value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">No. Lisensi / Sertifikat *</label>
              <input type="text" required value={editing.license_number || ''} onChange={(e) => setEditing({ ...editing, license_number: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Masa Berlaku Sertifikat</label>
              <input type="date" required value={editing.cert_expiry || ''} onChange={(e) => setEditing({ ...editing, cert_expiry: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tarif Harian (Rp)</label>
              <input type="number" required min={0} value={editing.daily_rate ?? 0} onChange={(e) => setEditing({ ...editing, daily_rate: Number(e.target.value) })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select value={editing.status || 'aktif'} onChange={(e) => setEditing({ ...editing, status: e.target.value as Guide['status'] })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="aktif">Aktif</option>
                <option value="cuti">Cuti</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">Simpan</button>
          </div>
        </form>
      )}

      {/* Assign to Booking */}
      <form onSubmit={handleAssign} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Booking Lunas / Aktif</label>
            <select value={assignBookingId} onChange={(e) => setAssignBookingId(Number(e.target.value))} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white font-mono">
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>{b.booking_code} ({b.group_size} org · {b.start_date})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tugaskan Pemandu / Porter</label>
            <select value={assignGuideId} onChange={(e) => setAssignGuideId(Number(e.target.value))} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              {guides.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.type.toUpperCase()} — exp {g.cert_expiry})
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5">
          <UserCheck className="w-4 h-4" /> Tugaskan ke Rombongan
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-3 px-4">Nama &amp; Lisensi</th>
              <th className="py-3 px-4">Peran / Gunung</th>
              <th className="py-3 px-4">Masa Berlaku Sertifikasi</th>
              <th className="py-3 px-4 text-right">Tarif/Hari</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {guides.map((g) => {
              const mt = mountains.find((m) => m.id === g.mountain_id);
              const expired = g.cert_expiry < today;
              return (
                <tr key={g.id} className={expired ? 'bg-red-50/50' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-900 block">{g.name}</span>
                    <span className="text-xs font-mono text-slate-500">{g.license_number} · {g.phone}</span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className="uppercase font-bold text-emerald-900">{g.type}</span>
                    <span className="block text-slate-600">{mt?.name}</span>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono">
                    <span className={expired ? 'text-red-700 font-bold' : 'text-slate-700'}>
                      {formatTanggalID(g.cert_expiry)}
                    </span>
                    {expired && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-700 text-white text-[10px]">EXPIRED</span>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(g.daily_rate)}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${g.status === 'aktif' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>
                      {g.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setEditing(g)} className="p-2 rounded-lg hover:bg-slate-100"><Pencil className="w-4 h-4" /></button>
                      <button type="button" onClick={async () => { await api.deleteGuide(g.id); await load(); }} className="p-2 rounded-lg hover:bg-red-50 text-red-700"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ==================== DAFTAR HITAM (BLACKLIST) ====================

export const AdminBlacklist: React.FC = () => {
  const [entries, setEntries] = useState<BlacklistEntry[]>([]);
  const [editing, setEditing] = useState<Partial<BlacklistEntry> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BlacklistEntry | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setEntries(await api.getBlacklist());
  };
  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await api.saveBlacklistEntry({
        id: editing.id,
        id_number: editing.id_number || '',
        name: editing.name || '',
        violation_type: (editing.violation_type as BlacklistEntry['violation_type']) || 'sampah',
        reason: editing.reason || '',
        active: editing.active ?? true,
        start_date: editing.start_date || toISODate(new Date()),
        end_date: editing.end_date || null,
      });
      setEditing(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Daftar Hitam Pendaki (Blacklist)</h1>
          <p className="text-sm text-slate-600">Nomor identitas pada daftar aktif otomatis diblokir saat pendaftaran maupun check-in basecamp.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id_number: '',
              name: '',
              violation_type: 'sampah',
              reason: '',
              active: true,
              start_date: toISODate(new Date()),
              end_date: null,
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Ban className="w-4 h-4" /> Tambah Blacklist
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIK / No. Identitas *</label>
              <input type="text" required value={editing.id_number || ''} onChange={(e) => setEditing({ ...editing, id_number: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama *</label>
              <input type="text" required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Pelanggaran</label>
              <select value={editing.violation_type || 'sampah'} onChange={(e) => setEditing({ ...editing, violation_type: e.target.value as BlacklistEntry['violation_type'] })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="sampah">Pelanggaran Sampah / EcoTrack</option>
                <option value="jalur_ilegal">Menerobos Jalur Ilegal</option>
                <option value="merusak_alam">Merusak Ekosistem</option>
                <option value="etiket">Pelanggaran Etiket / SOP</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Berlaku Mulai</label>
              <input type="date" required value={editing.start_date || ''} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Berakhir (Kosongkan = Permanen)</label>
              <input type="date" value={editing.end_date || ''} onChange={(e) => setEditing({ ...editing, end_date: e.target.value || null })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5">
              <input type="checkbox" checked={editing.active ?? true} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} className="w-4 h-4 accent-red-700" />
              Sanksi Aktif
            </label>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alasan / Kronologi Sanksi *</label>
              <input type="text" required value={editing.reason || ''} onChange={(e) => setEditing({ ...editing, reason: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-red-700 text-white text-sm font-bold">Simpan Blacklist</button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-3 px-4">NIK / Paspor</th>
              <th className="py-3 px-4">Nama &amp; Pelanggaran</th>
              <th className="py-3 px-4">Masa Sanksi</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-50">
                <td className="py-3 px-4 font-mono font-bold text-slate-900">{entry.id_number}</td>
                <td className="py-3 px-4">
                  <span className="font-bold text-slate-900 block">{entry.name}</span>
                  <span className="text-xs text-slate-600">[{entry.violation_type}] {entry.reason}</span>
                </td>
                <td className="py-3 px-4 text-xs font-mono">
                  {formatTanggalID(entry.start_date)} – {entry.end_date ? formatTanggalID(entry.end_date) : 'Permanen'}
                </td>
                <td className="py-3 px-4">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded ${entry.active ? 'bg-red-100 text-red-900' : 'bg-slate-200 text-slate-700'}`}>
                    {entry.active ? 'Aktif Diblokir' : 'Dicabut'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button type="button" onClick={() => setEditing(entry)} className="p-2 rounded-lg hover:bg-slate-100"><Pencil className="w-4 h-4" /></button>
                    <button type="button" onClick={() => setDeleteTarget(entry)} className="p-2 rounded-lg hover:bg-red-50 text-red-700"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Hapus Entri Blacklist?"
        message={`Identitas ${deleteTarget?.id_number} (${deleteTarget?.name}) akan dihapus dari daftar hitam.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api.deleteBlacklistEntry(deleteTarget.id);
          setDeleteTarget(null);
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ==================== PENUTUPAN JALUR TERJADWAL ====================

export const AdminClosures: React.FC = () => {
  const [closures, setClosures] = useState<TrailClosure[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [editing, setEditing] = useState<Partial<TrailClosure> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [cList, mList, tList] = await Promise.all([
      api.getTrailClosures(),
      api.getMountains(),
      api.getTrails(),
    ]);
    setClosures(cList);
    setMountains(mList);
    setTrails(tList);
  };
  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.saveTrailClosure({
        id: editing.id,
        mountain_id: Number(editing.mountain_id) || mountains[0]?.id || 1,
        trail_id: editing.trail_id ?? null,
        closure_type: (editing.closure_type as TrailClosure['closure_type']) || 'penuh',
        start_date: editing.start_date || toISODate(new Date()),
        end_date: editing.end_date || addDaysISO(toISODate(new Date()), 5),
        reason: editing.reason || '',
        active: editing.active ?? true,
      });
      setEditing(null);
      setFeedback(
        `Penutupan jalur disimpan. ${res.affectedBookingsCount} booking terdampak telah dikirimi notifikasi otomatis untuk Reschedule.`
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">Penutupan Jalur Terjadwal</h1>
          <p className="text-sm text-slate-600">
            Menutup jalur sementara (cuaca ekstrem/pemeliharaan) dan memberi notifikasi reschedule ke pendaki terdampak.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              mountain_id: mountains[0]?.id ?? 1,
              trail_id: null,
              closure_type: 'penuh',
              start_date: toISODate(new Date()),
              end_date: addDaysISO(toISODate(new Date()), 5),
              reason: '',
              active: true,
            })
          }
          className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-bold inline-flex items-center gap-2"
        >
          <Construction className="w-4 h-4" /> Jadwalkan Penutupan
        </button>
      </div>

      {feedback && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <BadgeCheck className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gunung</label>
              <select
                value={editing.mountain_id || mountains[0]?.id || 1}
                onChange={(e) => setEditing({ ...editing, mountain_id: Number(e.target.value), trail_id: null })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {mountains.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jalur</label>
              <select
                value={editing.trail_id ?? ''}
                onChange={(e) => setEditing({ ...editing, trail_id: e.target.value ? Number(e.target.value) : null })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Seluruh Jalur Gunung Ini</option>
                {trails.filter((t) => t.mountain_id === (editing.mountain_id || mountains[0]?.id)).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
              <input type="date" required value={editing.start_date || ''} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Selesai</label>
              <input type="date" required value={editing.end_date || ''} onChange={(e) => setEditing({ ...editing, end_date: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alasan Penutupan *</label>
              <input type="text" required value={editing.reason || ''} onChange={(e) => setEditing({ ...editing, reason: e.target.value })} placeholder="Contoh: Angin kencang di punggungan & pemulihan ekosistem" className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5">
              <input type="checkbox" checked={editing.active ?? true} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} className="w-4 h-4 accent-orange-600" />
              Penutupan Aktif
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="min-h-[40px] px-5 rounded-xl bg-orange-600 text-white text-sm font-bold">Simpan &amp; Notifikasi Pendaki</button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {closures.map((c) => {
          const mt = mountains.find((m) => m.id === c.mountain_id);
          const tr = c.trail_id ? trails.find((t) => t.id === c.trail_id) : null;
          return (
            <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{mt?.name} ({tr ? tr.name : 'Semua Jalur'})</span>
                  <span className={`px-2 py-0.5 rounded font-bold ${c.active ? 'bg-red-100 text-red-900' : 'bg-slate-100 text-slate-600'}`}>
                    {c.active ? `Tutup (${c.closure_type})` : 'Nonaktif'}
                  </span>
                  <span className="font-mono text-slate-500">{formatTanggalID(c.start_date)} – {formatTanggalID(c.end_date)}</span>
                </div>
                <p className="text-sm text-slate-700">{c.reason}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => setEditing(c)} className="p-2 rounded-lg hover:bg-slate-100"><Pencil className="w-4 h-4" /></button>
                <button type="button" onClick={async () => { await api.deleteTrailClosure(c.id); await load(); }} className="p-2 rounded-lg hover:bg-red-50 text-red-700"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};