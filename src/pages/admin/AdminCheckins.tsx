import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HeartPulse,
  Leaf,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import * as api from '../../services/api';
import { DEFAULT_WASTE_CATEGORIES } from '../../services/mockData';
import {
  enqueueOfflineCheckinAction,
  getOfflineCheckinQueue,
  saveOfflineCheckinQueue,
  useOnlineStatus,
  type QueuedCheckinAction,
} from '../../services/offlineStore';
import { hasPermission } from '../../services/permissions';
import { formatDateTimeID, formatTanggalID, toISODate } from '../../services/quota';
import { evaluateEcoTrackInspection, isBookingOverdue } from '../../services/rules';
import type {
  Booking,
  BriefingRecord,
  Checkin,
  Mountain,
  Trail,
  User,
  WasteChecklistItem,
} from '../../types';

interface AdminCheckinsProps {
  user?: User | null;
}

export const AdminCheckins: React.FC<AdminCheckinsProps> = ({ user }) => {
  const { isOnline, simulatedOffline, setSimulatedOffline } = useOnlineStatus();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeCheckins, setActiveCheckins] = useState<Checkin[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);

  const [bookingCode, setBookingCode] = useState('');
  const [actualCount, setActualCount] = useState<number>(2);

  // Officer Quick Check-in Health & Briefing Screening
  const [pulseAvg, setPulseAvg] = useState<string>('76');
  const [onsiteCondition, setOnsiteCondition] = useState<BriefingRecord['onsite_condition']>('layak_naik');
  const [onsiteNotes, setOnsiteNotes] = useState('');
  const [briefingDone, setBriefingDone] = useState(true);
  const [overrideHealthReason, setOverrideHealthReason] = useState('');

  // EcoTrack Check-out Inspection Modal State
  const [checkoutTarget, setCheckoutTarget] = useState<Booking | null>(null);
  const [ecoItems, setEcoItems] = useState<WasteChecklistItem[]>([]);
  const [weightDownKg, setWeightDownKg] = useState<number>(1.2);
  const [ecoNote, setEcoNote] = useState('');
  const [recordViolation, setRecordViolation] = useState(false);

  const [queue, setQueue] = useState<QueuedCheckinAction[]>(() => getOfflineCheckinQueue());
  const [syncResults, setSyncResults] = useState<Array<{ code: string; ok: boolean; msg: string }>>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [processing, setProcessing] = useState(false);

  const today = useMemo(() => toISODate(new Date()), []);
  const canOverrideHealth = hasPermission(user, 'override_health_checkin');

  const load = async () => {
    try {
      const [bList, cList, mList, tList] = await Promise.all([
        api.getBookings(),
        api.getActiveCheckins(),
        api.getMountains(),
        api.getTrails(),
      ]);
      setBookings(bList);
      setActiveCheckins(cList);
      setMountains(mList);
      setTrails(tList);
    } catch {
      // keep existing state when offline
    }
  };

  useEffect(() => {
    load();
  }, []);

  const matchedBooking = useMemo(() => {
    const clean = bookingCode.trim().toUpperCase();
    if (!clean) return undefined;
    return bookings.find((b) => b.booking_code.toUpperCase() === clean);
  }, [bookings, bookingCode]);

  const unapprovedHealthCount = useMemo(() => {
    if (!matchedBooking?.health_declarations?.length) return 0;
    return matchedBooking.health_declarations.filter((h) => h.verify_status !== 'disetujui').length;
  }, [matchedBooking]);

  const syncOfflineQueue = async () => {
    const current = getOfflineCheckinQueue();
    if (current.length === 0 || !isOnline) return;
    setProcessing(true);
    const results: Array<{ code: string; ok: boolean; msg: string }> = [];
    const failedQueue: QueuedCheckinAction[] = [];

    for (const item of current) {
      try {
        if (item.action === 'checkin') {
          await api.checkIn(item.booking_code, item.actual_count ?? 2);
          results.push({ code: item.booking_code, ok: true, msg: 'Check-in berhasil disinkronkan.' });
        } else {
          await api.checkOut(item.booking_code);
          results.push({ code: item.booking_code, ok: true, msg: 'Check-out berhasil disinkronkan.' });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Konflik sinkronisasi';
        results.push({ code: item.booking_code, ok: false, msg });
        failedQueue.push({ ...item, error: msg });
      }
    }

    saveOfflineCheckinQueue(failedQueue);
    setQueue(failedQueue);
    setSyncResults(results);
    await load();
    setProcessing(false);
  };

  useEffect(() => {
    if (isOnline && getOfflineCheckinQueue().length > 0) {
      syncOfflineQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const openCheckoutModal = (bk: Booking) => {
    const baseItems: WasteChecklistItem[] =
      bk.trash_declaration?.items && bk.trash_declaration.items.length > 0
        ? bk.trash_declaration.items.map((it) => ({
            ...it,
            qty_down: it.qty_down > 0 ? it.qty_down : it.qty_up,
          }))
        : DEFAULT_WASTE_CATEGORIES.map((c) => ({
            category: c.category,
            label: c.label,
            qty_up: 2,
            qty_down: 2,
          }));
    setEcoItems(baseItems);
    setWeightDownKg(1.0);
    setEcoNote('');
    setRecordViolation(false);
    setCheckoutTarget(bk);
  };

  const handleAction = async (action: 'checkin' | 'checkout', overrideCode?: string) => {
    const code = (overrideCode ?? bookingCode).trim().toUpperCase();
    if (!code) {
      setFeedback({ ok: false, text: 'Masukkan atau pindai kode booking terlebih dahulu.' });
      return;
    }
    setFeedback(null);

    if (action === 'checkout' && isOnline) {
      const targetBk = bookings.find((b) => b.booking_code.toUpperCase() === code);
      if (targetBk && targetBk.status === 'sedang_mendaki') {
        openCheckoutModal(targetBk);
        return;
      }
    }

    if (!isOnline) {
      const updated = enqueueOfflineCheckinAction({
        action,
        booking_code: code,
        actual_count: action === 'checkin' ? actualCount : undefined,
      });
      setQueue(updated);
      setBookingCode('');
      setFeedback({
        ok: true,
        text: `Sedang offline: aksi ${action === 'checkin' ? 'Check-in' : 'Check-out'} untuk ${code} dimasukkan ke antrean lokal.`,
      });
      return;
    }

    setProcessing(true);
    try {
      if (action === 'checkin') {
        if (unapprovedHealthCount > 0 && !canOverrideHealth && overrideHealthReason.trim()) {
          throw new ApiErrorGuardMsg(
            'Anda tidak memiliki kewenangan internal untuk melakukan override verifikasi kesehatan.'
          );
        }
        await api.checkIn(code, actualCount, {
          pulseAvg: pulseAvg ? Number(pulseAvg) : undefined,
          onsiteCondition,
          onsiteNotes: onsiteNotes.trim() || undefined,
          briefingDone,
          overrideHealthReason: canOverrideHealth ? overrideHealthReason.trim() || undefined : undefined,
        });
        setFeedback({
          ok: true,
          text: `Check-in & Briefing berhasil: rombongan ${code} tercatat naik (${actualCount} orang).`,
        });
        setOverrideHealthReason('');
        setOnsiteNotes('');
      } else {
        await api.checkOut(code);
        setFeedback({ ok: true, text: `Check-out berhasil: rombongan ${code} telah turun.` });
      }
      setBookingCode('');
      await load();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memproses check-in/check-out.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmEcoCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    setProcessing(true);
    setFeedback(null);
    try {
      await api.checkOut(checkoutTarget.booking_code, {
        items: ecoItems,
        weightDownKg,
        note: ecoNote.trim() || undefined,
        recordViolation,
      });
      const code = checkoutTarget.booking_code;
      setCheckoutTarget(null);
      setBookingCode('');
      setFeedback({
        ok: true,
        text: `Check-out & Audit EcoTrack selesai untuk ${code} (${weightDownKg} kg sampah terdata).`,
      });
      await load();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menyelesaikan check-out EcoTrack.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const readyToCheckin = bookings.filter(
    (b) => b.status === 'lunas' && b.start_date <= today && today <= b.end_date
  );
  const notReturnedBookings = bookings.filter((b) => b.status === 'sedang_mendaki');
  const ecoEvalPreview = useMemo(() => evaluateEcoTrackInspection(ecoItems), [ecoItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Check-in, Briefing &amp; Audit EcoTrack Basecamp
          </h1>
          <p className="text-sm text-slate-600">
            Verifikasi kode Simaksi, kesiapan kesehatan di pos, safety briefing, serta inspeksi sampah turun (EcoTrack).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
              isOnline
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-amber-100 text-amber-950 border-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span>{isOnline ? 'Status: Online' : 'Status: Offline'}</span>
          </div>

          <button
            type="button"
            onClick={() => setSimulatedOffline(!simulatedOffline)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-300"
          >
            {simulatedOffline ? 'Matikan Simulasi Offline' : 'Simulasi Mode Offline'}
          </button>

          {queue.length > 0 && (
            <span className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-2">
              Antrean sinkronisasi ({queue.length})
            </span>
          )}
        </div>
      </div>

      {/* Scan / Code Entry Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <label htmlFor="checkin-code" className="block text-xs font-semibold text-slate-700 mb-1">
              Kode Booking / Hasil Pindai QR Simaksi
            </label>
            <div className="relative">
              <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="checkin-code"
                type="text"
                value={bookingCode}
                onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
                placeholder="Contoh: SMK-RJ-2607"
                className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300 text-sm font-mono font-bold uppercase"
              />
            </div>
          </div>

          <div>
            <label htmlFor="actual-count" className="block text-xs font-semibold text-slate-700 mb-1">
              Jumlah Pendaki Hadir (Check-in)
            </label>
            <input
              id="actual-count"
              type="number"
              min={1}
              max={10}
              value={actualCount}
              onChange={(e) => setActualCount(Number(e.target.value) || 1)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold"
            />
          </div>
        </div>

        {/* Matched Booking Health & Officer Screening */}
        {matchedBooking && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-emerald-800" />
                Status Kesehatan &amp; EcoTrack Rombongan ({matchedBooking.booking_code})
              </span>
              <span className="font-mono text-slate-600">
                EcoTrack: <strong>{matchedBooking.trash_declaration?.eco_status ?? '-'}</strong>
              </span>
            </div>

            {matchedBooking.health_declarations && matchedBooking.health_declarations.length > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs">
                {matchedBooking.health_declarations.map((hd) => (
                  <span
                    key={hd.id}
                    className={`px-2.5 py-1 rounded-lg font-semibold border ${
                      hd.verify_status === 'disetujui'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                        : 'bg-amber-100 border-amber-300 text-amber-950'
                    }`}
                  >
                    {hd.climber_name}: {hd.readiness} ({hd.verify_status})
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Data pemeriksaan kesehatan belum terisi atau bukan rombongan wajib skrining.</p>
            )}

            {unapprovedHealthCount > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs space-y-2">
                <p className="font-bold text-amber-950">
                  Peringatan: {unapprovedHealthCount} anggota belum berstatus &quot;disetujui&quot;.
                </p>
                {canOverrideHealth ? (
                  <div>
                    <label className="block font-semibold text-amber-950 mb-1">
                      Alasan Override Kesehatan (Kewenangan Pengelola)
                    </label>
                    <input
                      type="text"
                      value={overrideHealthReason}
                      onChange={(e) => setOverrideHealthReason(e.target.value)}
                      placeholder="Contoh: Telah menunjukkan surat sehat fisik asli di loket basecamp."
                      className="w-full min-h-[38px] px-3 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                  </div>
                ) : (
                  <p className="text-amber-900">
                    Selesaikan di menu Verifikasi Kesehatan sebelum check-in, atau hubungi Pengelola berwenang untuk override.
                  </p>
                )}
              </div>
            )}

            {/* Quick Officer Check & Briefing */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rata-rata Nadi (bpm)</label>
                <input
                  type="number"
                  value={pulseAvg}
                  onChange={(e) => setPulseAvg(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kondisi Pos Basecamp</label>
                <select
                  value={onsiteCondition}
                  onChange={(e) => setOnsiteCondition(e.target.value as BriefingRecord['onsite_condition'])}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="layak_naik">Layak Naik</option>
                  <option value="observasi">Observasi</option>
                  <option value="tunda">Tunda Keberangkatan</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Catatan Briefing &amp; Pemeriksaan</label>
                <input
                  type="text"
                  value={onsiteNotes}
                  onChange={(e) => setOnsiteNotes(e.target.value)}
                  placeholder="Contoh: Perlengkapan hujan & trash bag lengkap."
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <label className="sm:col-span-4 flex items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={briefingDone}
                  onChange={(e) => setBriefingDone(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800"
                />
                Safety briefing &amp; pengecekan EcoTrack selesai (dicatat timestamp resmi)
              </label>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing}
            onClick={() => handleAction('checkin')}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            Tandai Naik (Check-in)
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => handleAction('checkout')}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Check-out &amp; Audit EcoTrack
          </button>
        </div>

        {readyToCheckin.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-semibold">Simulasi Scan QR Siap Naik Hari Ini:</span>
            {readyToCheckin.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setBookingCode(b.booking_code);
                  setActualCount(b.group_size);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-800 font-mono font-semibold"
              >
                {b.booking_code} ({b.group_size} org)
              </button>
            ))}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-xl p-3.5 text-sm font-semibold border ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Offline Queue & Sync Results */}
      {(queue.length > 0 || syncResults.length > 0) && (
        <section className="bg-white border border-amber-300 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Antrean Sinkronisasi Offline ({queue.length})
            </h2>
            <div className="flex items-center gap-2">
              {queue.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || processing}
                  onClick={syncOfflineQueue}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-emerald-900 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sinkronkan Sekarang
                </button>
              )}
              {queue.some((q) => q.error) && (
                <button
                  type="button"
                  onClick={() => {
                    const clean = queue.filter((q) => !q.error);
                    saveOfflineCheckinQueue(clean);
                    setQueue(clean);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Bersihkan Konflik
                </button>
              )}
            </div>
          </div>

          {queue.map((q) => (
            <div key={q.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span className="font-mono">{q.booking_code} — {q.action.toUpperCase()}</span>
                <span className="text-slate-500">{formatDateTimeID(q.queued_at)}</span>
              </div>
              {q.error && (
                <p className="text-red-700 font-bold">Konflik saat sinkronisasi: {q.error}</p>
              )}
            </div>
          ))}

          {syncResults.map((r, i) => (
            <div
              key={i}
              className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                r.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'
              }`}
            >
              {r.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              <span className="font-mono">{r.code}:</span>
              <span>{r.msg}</span>
            </div>
          ))}
        </section>
      )}

      {/* List "Belum Turun" */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Rombongan Belum Turun ({notReturnedBookings.length})
          </h2>
        </div>

        {notReturnedBookings.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Semua rombongan telah melakukan check-out.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Gunung / Jalur</th>
                  <th className="py-3 px-4">Waktu Naik &amp; EcoTrack</th>
                  <th className="py-3 px-4">Batas Turun</th>
                  <th className="py-3 px-4 text-right">Hadir</th>
                  <th className="py-3 px-4 text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {notReturnedBookings.map((b) => {
                  const chk = activeCheckins.find((c) => c.booking_id === b.id);
                  const tr = trails.find((t) => t.id === b.trail_id);
                  const mt = tr ? mountains.find((m) => m.id === tr.mountain_id) : undefined;
                  const overdue = isBookingOverdue(b, today);

                  return (
                    <tr key={b.id} className={overdue ? 'bg-red-50/75' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {b.booking_code}
                        {overdue && (
                          <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded bg-red-700 text-white">
                            OVERDUE
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{mt?.name}</span>
                        <span className="text-xs text-slate-500">{tr?.name}</span>
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums">
                        <span className="block">{chk ? formatDateTimeID(chk.checkin_time) : '-'}</span>
                        <span className="text-emerald-800 font-semibold">
                          EcoTrack: {b.trash_declaration?.total_items_up ?? 0} item naik
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums font-semibold">
                        {formatTanggalID(b.end_date)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {chk?.actual_count ?? b.group_size} org
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openCheckoutModal(b)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Leaf className="w-3.5 h-3.5" />
                          Turun &amp; Audit EcoTrack
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* EcoTrack Check-out Inspection Modal */}
      {checkoutTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleConfirmEcoCheckout} className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
                  <Leaf className="w-5 h-5 text-emerald-800" />
                  Audit EcoTrack Check-out ({checkoutTarget.booking_code})
                </h3>
                <p className="text-xs text-slate-500">
                  Bandingkan jumlah kemasan berpotensi sampah yang dibawa naik vs dibawa turun.
                </p>
              </div>
              <button type="button" onClick={() => setCheckoutTarget(null)} className="p-2 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-12 text-xs font-bold text-slate-600 px-2">
                <span className="col-span-6">Kategori Item</span>
                <span className="col-span-3 text-center">Bawa Naik</span>
                <span className="col-span-3 text-center">Bawa Turun</span>
              </div>
              {ecoItems.map((it, idx) => (
                <div key={it.category} className="grid grid-cols-12 items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="col-span-6 font-semibold text-slate-900">{it.label}</span>
                  <span className="col-span-3 text-center font-mono font-bold text-slate-700">{it.qty_up}</span>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min={0}
                      value={it.qty_down}
                      onChange={(e) => {
                        const next = [...ecoItems];
                        next[idx] = { ...it, qty_down: Math.max(0, Number(e.target.value)) };
                        setEcoItems(next);
                      }}
                      className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 text-center font-mono font-bold bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className={`rounded-xl p-3 text-xs font-semibold border ${ecoEvalPreview.hasDiscrepancy ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
              {ecoEvalPreview.summaryNote}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Berat Total Sampah Turun (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={weightDownKg}
                  onChange={(e) => setWeightDownKg(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Petugas Basecamp</label>
                <input
                  type="text"
                  value={ecoNote}
                  onChange={(e) => setEcoNote(e.target.value)}
                  placeholder="Opsional..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-red-800">
              <input
                type="checkbox"
                checked={recordViolation}
                onChange={(e) => setRecordViolation(e.target.checked)}
                className="w-4 h-4 accent-red-700"
              />
              Catat pelanggaran EcoTrack (sampah tertinggal / tidak sesuai deklarasi)
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setCheckoutTarget(null)} className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-sm font-semibold">
                Batal
              </button>
              <button type="submit" disabled={processing} className="min-h-[42px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-bold">
                {processing ? 'Memproses...' : 'Selesaikan Check-out'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

class ApiErrorGuardMsg extends Error {}
