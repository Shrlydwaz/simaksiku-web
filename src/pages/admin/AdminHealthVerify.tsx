import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  HeartPulse,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import * as api from '../../services/api';
import { HEALTH_DISCLAIMER, HEALTH_QUESTIONS } from '../../services/health';
import { formatDateTimeID, formatTanggalID } from '../../services/quota';
import type {
  Booking,
  HealthDeclaration,
  HealthDocument,
  HealthVerifyStatus,
  ReadinessLevel,
} from '../../types';

interface QueueEntry {
  declaration: HealthDeclaration;
  document?: HealthDocument;
  booking?: Booking;
}

const READINESS_BADGE: Record<ReadinessLevel, string> = {
  HIJAU: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  KUNING: 'bg-amber-100 text-amber-900 border-amber-300',
  MERAH: 'bg-red-100 text-red-900 border-red-300',
};

const VERIFY_BADGE: Record<HealthVerifyStatus, string> = {
  menunggu: 'bg-amber-100 text-amber-900',
  disetujui: 'bg-emerald-100 text-emerald-900',
  perlu_dokumen: 'bg-sky-100 text-sky-900',
  ditolak: 'bg-red-100 text-red-900',
};

export const AdminHealthVerify: React.FC = () => {
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('semua');
  const [readinessFilter, setReadinessFilter] = useState<string>('semua');
  const [selected, setSelected] = useState<QueueEntry | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getHealthQueue();
      const safeList = Array.isArray(list) ? list : [];
      setQueue(safeList);
      if (selected) {
        const updated =
          safeList.find((e) => e.declaration.id === selected.declaration.id) ?? null;
        setSelected(updated);
      } else if (safeList.length > 0) {
        setSelected(safeList[0]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat antrean verifikasi kesehatan.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    return queue.filter((item) => {
      if (statusFilter !== 'semua' && item.declaration.verify_status !== statusFilter) {
        return false;
      }
      if (readinessFilter !== 'semua' && item.declaration.readiness !== readinessFilter) {
        return false;
      }
      return true;
    });
  }, [queue, statusFilter, readinessFilter]);

  const counts = useMemo(() => {
    return {
      menunggu: queue.filter((q) => q.declaration.verify_status === 'menunggu').length,
      perlu_dokumen: queue.filter((q) => q.declaration.verify_status === 'perlu_dokumen')
        .length,
      disetujui: queue.filter((q) => q.declaration.verify_status === 'disetujui').length,
      merah: queue.filter((q) => q.declaration.readiness === 'MERAH').length,
    };
  }, [queue]);

  const handleDecision = async (status: HealthVerifyStatus) => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const note =
        verifyNote.trim() ||
        (status === 'disetujui'
          ? 'Memenuhi syarat kesiapan fisik dan dokumen medis.'
          : status === 'perlu_dokumen'
          ? 'Mohon unggah ulang Surat Keterangan Sehat yang masih berlaku.'
          : 'Kondisi kesehatan belum memenuhi standar keselamatan pendakian.');
      await api.verifyHealthDeclaration(selected.declaration.id, status, note);
      setVerifyNote('');
      setFeedback(
        `Status verifikasi ${selected.declaration.climber_name} diperbarui menjadi "${status}".`
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses keputusan verifikasi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const readinessReasons = Array.isArray(selected?.declaration?.readiness_reasons)
    ? selected.declaration.readiness_reasons
    : [];
  const answersMap = (selected?.declaration?.answers ?? {}) as Record<
    string,
    boolean | undefined
  >;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900">
          Antrean Verifikasi Kesehatan Pendaki
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Pemeriksaan pernyataan kesiapan mandiri, BMI/tanda vital, surat sehat, dan izin wali pendaki berisiko.
        </p>
      </div>

      {/* Sensitive privacy notice */}
      <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex items-start gap-3 text-xs text-sky-950">
        <ShieldCheck className="w-5 h-5 text-sky-800 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Data Kesehatan Bersifat Sensitif &amp; Terbatas</p>
          <p className="mt-0.5 leading-relaxed">
            Hanya dapat diakses oleh Pengelola berwenang. {HEALTH_DISCLAIMER}
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500">Menunggu Verifikasi</span>
          <p className="text-2xl font-display font-extrabold text-amber-800 tabular-nums">
            {counts.menunggu}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500">Perlu Dokumen Tambahan</span>
          <p className="text-2xl font-display font-extrabold text-sky-800 tabular-nums">
            {counts.perlu_dokumen}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500">Sudah Disetujui</span>
          <p className="text-2xl font-display font-extrabold text-emerald-900 tabular-nums">
            {counts.disetujui}
          </p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <span className="text-xs font-semibold text-red-800">Indikator MERAH</span>
          <p className="text-2xl font-display font-extrabold text-red-900 tabular-nums">
            {counts.merah}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter Status Verifikasi"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="semua">Semua Status Verifikasi</option>
          <option value="menunggu">Menunggu</option>
          <option value="perlu_dokumen">Perlu Dokumen</option>
          <option value="disetujui">Disetujui</option>
          <option value="ditolak">Ditolak</option>
        </select>

        <select
          aria-label="Filter Tingkat Kesiapan"
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="semua">Semua Tingkat Kesiapan</option>
          <option value="HIJAU">HIJAU (Siap)</option>
          <option value="KUNING">KUNING (Perlu Perhatian)</option>
          <option value="MERAH">MERAH (Risiko Tinggi)</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800 font-semibold"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900 font-semibold"
        >
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Queue List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                Tidak ada antrean yang cocok dengan filter.
              </p>
            ) : (
              filtered.map((item) => {
                const active = selected?.declaration.id === item.declaration.id;
                return (
                  <button
                    key={item.declaration.id}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setVerifyNote(item.declaration.verify_note ?? '');
                      setFeedback(null);
                    }}
                    className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                      active
                        ? 'bg-emerald-50/80 border-l-4 border-emerald-900'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {item.declaration.climber_name} ({item.declaration.climber_age} th)
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                          READINESS_BADGE[item.declaration.readiness]
                        }`}
                      >
                        {item.declaration.readiness}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-mono font-semibold">
                        {item.booking?.booking_code ??
                          `Booking #${item.declaration.booking_id}`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          VERIFY_BADGE[item.declaration.verify_status]
                        }`}
                      >
                        {item.declaration.verify_status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail Inspector */}
          <div className="lg:col-span-7">
            {!selected ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                Pilih satu anggota pendaki di sebelah kiri untuk meninjau hasil pemeriksaan kesehatan.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-display font-bold text-slate-900">
                        {selected.declaration.climber_name}
                      </h2>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded border ${
                          READINESS_BADGE[selected.declaration.readiness]
                        }`}
                      >
                        Kesiapan: {selected.declaration.readiness}
                      </span>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded ${
                          VERIFY_BADGE[selected.declaration.verify_status]
                        }`}
                      >
                        {selected.declaration.verify_status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 font-mono">
                      Kode Booking: {selected.booking?.booking_code ?? '-'} · Jadwal Naik:{' '}
                      {selected.booking ? formatTanggalID(selected.booking.start_date) : '-'}
                    </p>
                  </div>
                </div>

                {/* Vitals */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Usia / Tinggi / Berat</span>
                    <span className="font-mono font-bold text-slate-900">
                      {selected.declaration.climber_age} th · {selected.declaration.height_cm} cm ·{' '}
                      {selected.declaration.weight_kg} kg
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">IMT (BMI)</span>
                    <span className="font-mono font-bold text-slate-900">
                      {selected.declaration.bmi}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Tekanan Darah</span>
                    <span className="font-mono font-bold text-slate-900">
                      {selected.declaration.bp_systolic && selected.declaration.bp_diastolic
                        ? `${selected.declaration.bp_systolic}/${selected.declaration.bp_diastolic} mmHg`
                        : 'Tidak diisi'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Nadi Istirahat</span>
                    <span className="font-mono font-bold text-slate-900">
                      {selected.declaration.resting_pulse
                        ? `${selected.declaration.resting_pulse} bpm`
                        : 'Tidak diisi'}
                    </span>
                  </div>
                </div>

                {/* Readiness Reasons */}
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-1">
                  <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4 text-amber-700" />
                    Ringkasan Indikator Kesiapan
                  </p>
                  {readinessReasons.length > 0 ? (
                    <ul className="list-disc pl-5 text-xs text-amber-950 space-y-0.5">
                      {readinessReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-amber-900/80">
                      Tidak ada catatan indikator tambahan pada deklarasi ini.
                    </p>
                  )}
                </div>

                {/* Health Letter */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-xs">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-800" />
                    Surat Keterangan Sehat
                  </p>
                  {selected.document ? (
                    <>
                      <p className="text-slate-700">
                        Berkas:{' '}
                        <strong className="font-mono">{selected.document.file_name}</strong> ·
                        Klinik: <strong>{selected.document.clinic_name}</strong>
                      </p>
                      <p className="text-slate-600 font-mono">
                        Terbit: {formatTanggalID(selected.document.issued_date)} · Berlaku s.d.{' '}
                        {formatTanggalID(selected.document.expiry_date)} (
                        {selected.document.is_valid_for_climb
                          ? 'SAH untuk jadwal naik'
                          : 'PERLU PERBARUI'}
                        )
                      </p>
                    </>
                  ) : (
                    <p className="text-amber-800 font-semibold">
                      Belum ada Surat Keterangan Sehat terlampir.
                    </p>
                  )}
                </div>

                {/* Guardian statement & Signature */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Persetujuan &amp; Tanda Tangan</span>
                    <span className="font-bold text-slate-900">
                      {selected.declaration.consent_given
                        ? 'Persetujuan eksplisit diberikan'
                        : 'Belum setuju'}{' '}
                      · {selected.declaration.digital_signature}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      {formatDateTimeID(selected.declaration.signed_at)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Pendampingan Usia kurang dari 16 / lebih dari 60 th</span>
                    <span className="font-bold text-slate-900">
                      {selected.declaration.requires_guardian_statement
                        ? selected.declaration.guardian_statement_confirmed
                          ? 'Wajib & Pernyataan Wali Sudah Dikonfirmasi'
                          : 'Wajib — Belum Dikonfirmasi'
                        : 'Tidak diwajibkan (usia 16–60 th)'}
                    </span>
                  </div>
                </div>

                {/* Detailed 14-item responses */}
                <details className="rounded-xl border border-slate-200 p-3 text-xs">
                  <summary className="font-bold text-slate-800 cursor-pointer">
                    Lihat Detail 14 Jawaban Skrining Kesehatan
                  </summary>
                  <div className="mt-3 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {HEALTH_QUESTIONS.map((q, idx) => {
                      const ans = Boolean(answersMap[String(q.key)]);
                      const risky = q.riskIfYes ? ans : !ans;
                      return (
                        <div
                          key={String(q.key)}
                          className={`flex items-start justify-between gap-2 p-2 rounded-lg ${
                            risky ? 'bg-amber-50 text-amber-950' : 'bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span>
                            {idx + 1}. {q.label}
                          </span>
                          <span className="font-mono font-bold shrink-0">
                            {ans ? 'YA' : 'TIDAK'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </details>

                {/* Decision Form */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="health-verify-note"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Catatan Verifikasi Petugas
                    </label>
                    <input
                      id="health-verify-note"
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Contoh: Tekanan darah tinggi, wajib konfirmasi dokter basecamp."
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('disetujui')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Setujui Kesiapan
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('perlu_dokumen')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-4 h-4" /> Minta Dokumen
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('ditolak')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-4 h-4" /> Tolak / Tunda
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};