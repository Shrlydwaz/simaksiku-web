import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
import * as api from '../../services/api';
import { addDaysISO, formatTanggalID, toISODate } from '../../services/quota';
import type { DailyQuotaInfo, Mountain, QuotaOverride, Trail } from '../../types';

export const AdminQuota: React.FC = () => {
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [selectedTrailId, setSelectedTrailId] = useState<number>(1);
  const [quotas, setQuotas] = useState<DailyQuotaInfo[]>([]);
  const [overrides, setOverrides] = useState<QuotaOverride[]>([]);
  const [dateInput, setDateInput] = useState(toISODate(new Date()));
  const [quotaInput, setQuotaInput] = useState<number>(50);
  const [reasonInput, setReasonInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const today = toISODate(new Date());
  const endWindow = addDaysISO(today, 14);

  const loadData = async (trailId: number) => {
    const [mList, tList, ovList] = await Promise.all([
      api.getMountains(),
      api.getTrails(),
      api.getQuotaOverrides(trailId),
    ]);
    setMountains(mList);
    setTrails(tList);
    setOverrides(ovList);
    if (trailId) {
      setQuotas(await api.getQuota(trailId, today, endWindow));
    }
  };

  useEffect(() => {
    loadData(selectedTrailId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrailId]);

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.upsertQuotaOverride({
        trail_id: selectedTrailId,
        date: dateInput,
        quota: Math.max(0, quotaInput),
        reason: reasonInput.trim() || 'Penyesuaian kuota pengelola',
      });
      setReasonInput('');
      setMessage(`Kuota tanggal ${formatTanggalID(dateInput)} berhasil diperbarui.`);
      await loadData(selectedTrailId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900">Kelola Kuota Jalur</h1>
        <p className="text-sm text-slate-600">
          Atur penyesuaian kuota per jalur per tanggal (misal set 0 untuk menutup tanggal akibat cuaca buruk).
        </p>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSaveOverride} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
            Atur Kuota Tanggal Tertentu
          </h2>

          <div>
            <label htmlFor="quota-trail" className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih Jalur
            </label>
            <select
              id="quota-trail"
              value={selectedTrailId}
              onChange={(e) => setSelectedTrailId(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {trails.map((t) => {
                const m = mountains.find((mt) => mt.id === t.mountain_id);
                return (
                  <option key={t.id} value={t.id}>
                    {m?.name} — {t.name} (Default: {t.daily_quota})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="quota-date" className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal
            </label>
            <input
              id="quota-date"
              type="date"
              required
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="quota-value" className="block text-xs font-semibold text-slate-700 mb-1">
              Kuota Baru (0 = Tutup Tanggal Ini)
            </label>
            <input
              id="quota-value"
              type="number"
              min={0}
              required
              value={quotaInput}
              onChange={(e) => setQuotaInput(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono font-bold"
            />
          </div>

          <div>
            <label htmlFor="quota-reason" className="block text-xs font-semibold text-slate-700 mb-1">
              Alasan Penyesuaian
            </label>
            <input
              id="quota-reason"
              type="text"
              required
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder="Contoh: Badai angin kencang / pemeliharaan"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold"
          >
            {saving ? 'Menyimpan...' : 'Simpan Override Kuota'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
              Kuota Terpakai vs Total (15 Hari ke Depan)
            </div>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4 text-right">Terpakai</th>
                  <th className="py-2.5 px-4 text-right">Total Kuota</th>
                  <th className="py-2.5 px-4 text-right">Tersisa</th>
                  <th className="py-2.5 px-4">Status / Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotas.map((q) => (
                  <tr key={q.date} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium">{formatTanggalID(q.date)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.used}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.quota}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">{q.remaining}</td>
                    <td className="py-2.5 px-4 text-xs">
                      <span
                        className={`font-bold px-2 py-0.5 rounded ${
                          q.status === 'penuh'
                            ? 'bg-red-100 text-red-900'
                            : q.status === 'hampir_penuh'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {q.status === 'penuh' ? 'Penuh/Tutup' : q.status === 'hampir_penuh' ? 'Hampir Penuh' : 'Tersedia'}
                      </span>
                      {q.reason && <span className="ml-2 text-slate-500">{q.reason}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {overrides.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Override Aktif pada Jalur Ini</h3>
              {overrides.map((ov) => (
                <div key={ov.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-900">{formatTanggalID(ov.date)}</span> — Kuota:{' '}
                    <span className="font-mono font-bold">{ov.quota}</span> · {ov.reason}
                  </div>
                  <button
                    type="button"
                    aria-label={`Hapus override ${ov.date}`}
                    onClick={async () => {
                      await api.deleteQuotaOverride(ov.id);
                      await loadData(selectedTrailId);
                    }}
                    className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
