import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  HeartPulse,
  Leaf,
  QrCode,
  ReceiptText,
  Share2,
  ShieldAlert,
  Star,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import { CONFIG } from '../../config';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SimaksiQRModal } from '../../components/SimaksiQRModal';
import { TrailMapViewer } from '../../components/TrailMapViewer';
import * as api from '../../services/api';
import {
  getOfflineMapPacks,
  getOfflineSimaksiList,
  saveSimaksiForOffline,
  useOnlineStatus,
  type OfflineMapPack,
  type OfflineSimaksiPackage,
} from '../../services/offlineStore';
import { addDaysISO, formatRupiah, formatTanggalID, toISODate } from '../../services/quota';
import type {
  Booking,
  BookingStatus,
  Mountain,
  RefundRecord,
  Trail,
  TrailPoint,
  User,
} from '../../types';

interface MyBookingsPageProps {
  user: User | null;
  onRequireLogin: (reason: string) => void;
  onStartBooking: () => void;
}

const STATUS_LABELS: Record<string, { label: string; badgeClass: string }> = {
  menunggu_bayar: { label: 'Menunggu Bayar', badgeClass: 'bg-amber-100 text-amber-950' },
  pending: { label: 'Menunggu Bayar', badgeClass: 'bg-amber-100 text-amber-950' },
  lunas: { label: 'Lunas', badgeClass: 'bg-emerald-100 text-emerald-900' },
  paid: { label: 'Lunas', badgeClass: 'bg-emerald-100 text-emerald-900' },
  sedang_mendaki: { label: 'Sedang Mendaki', badgeClass: 'bg-sky-100 text-sky-900' },
  selesai: { label: 'Selesai', badgeClass: 'bg-slate-200 text-slate-900' },
  completed: { label: 'Selesai', badgeClass: 'bg-slate-200 text-slate-900' },
  dibatalkan: { label: 'Dibatalkan', badgeClass: 'bg-red-100 text-red-900' },
  cancelled: { label: 'Dibatalkan', badgeClass: 'bg-red-100 text-red-900' },
};

const getStatusBadge = (status?: string | null) => {
  const normalized = typeof status === 'string' ? status.trim().toLowerCase() : '';
  if (normalized && STATUS_LABELS[normalized]) {
    return STATUS_LABELS[normalized];
  }
  return {
    label: status ? String(status).replace(/_/g, ' ') : 'Status Tidak Diketahui',
    badgeClass: 'bg-slate-100 text-slate-700',
  };
};

export const MyBookingsPage: React.FC<MyBookingsPageProps> = ({
  user,
  onRequireLogin,
  onStartBooking,
}) => {
  const { isOnline } = useOnlineStatus();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [trailPoints, setTrailPoints] = useState<TrailPoint[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [offlinePackages, setOfflinePackages] = useState<OfflineSimaksiPackage[]>([]);
  const [offlineMapPacks, setOfflineMapPacks] = useState<OfflineMapPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'semua'>('semua');

  const [qrBooking, setQrBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(null);
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [receiptTarget, setReceiptTarget] = useState<Booking | null>(null);
  const [shareTarget, setShareTarget] = useState<Booking | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<{ booking: Booking; mountain: Mountain } | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [photoLabel, setPhotoLabel] = useState('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);

  const [offlineMapPkg, setOfflineMapPkg] = useState<OfflineSimaksiPackage | null>(null);

  const loadData = async () => {
    setOfflinePackages(getOfflineSimaksiList());
    setOfflineMapPacks(getOfflineMapPacks());
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [bList, mList, tList, pList, rList] = await Promise.all([
        api.getBookings(),
        api.getMountains(),
        api.getTrails(),
        api.getTrailPoints(),
        api.getRefunds().catch(() => []),
      ]);
      setBookings(Array.isArray(bList) ? bList : []);
      setMountains(Array.isArray(mList) ? mList : []);
      setTrails(Array.isArray(tList) ? tList : []);
      setTrailPoints(Array.isArray(pList) ? pList : []);
      setRefunds(Array.isArray(rList) ? rList : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat booking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'semua') return bookings;
    return bookings.filter((b) => String(b.status || '').toLowerCase() === statusFilter);
  }, [bookings, statusFilter]);

  const handlePay = async (b: Booking) => {
    setActionLoading(true);
    setError(null);
    try {
      await api.payBooking(b.id, 'QRIS');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melunasi pembayaran.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSimulateExpiry = async (b: Booking) => {
    setActionLoading(true);
    try {
      await api.simulateBookingExpiry(b.id);
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setActionLoading(true);
    setError(null);
    try {
      await api.cancelBooking(cancelTarget.id);
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan booking.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setActionLoading(true);
    setError(null);
    try {
      await api.rescheduleBooking(rescheduleTarget.id, newStart, newEnd);
      setRescheduleTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjadwalkan ulang.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setActionLoading(true);
    setError(null);
    try {
      await api.createReview({
        mountain_id: reviewTarget.mountain.id,
        rating,
        comment,
        photo_label: photoLabel.trim() || undefined,
      });
      setReviewTarget(null);
      setComment('');
      setPhotoLabel('');
      setRating(5);
      setReviewMessage(`Terima kasih! Ulasan Anda untuk ${reviewTarget.mountain.name} telah diterbitkan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickSaveOffline = (b: Booking) => {
    const trail = trails.find((t) => t.id === b.trail_id);
    const mountain = trail ? mountains.find((m) => m.id === trail.mountain_id) : undefined;
    if (!trail || !mountain) return;
    saveSimaksiForOffline({
      booking: b,
      mountain,
      trail,
      trail_points: trailPoints.filter((p) => p.trail_id === trail.id),
    });
    setOfflinePackages(getOfflineSimaksiList());
  };

  const getHealthSummaryBadge = (b: Booking) => {
    const decls = b.health_declarations;
    if (!decls || decls.length === 0) return { label: 'Kesehatan: Menunggu Data', cls: 'bg-slate-100 text-slate-700' };
    if (decls.some((d) => d.verify_status === 'ditolak')) {
      return { label: 'Kesehatan: Ditolak', cls: 'bg-rose-100 text-rose-800' };
    }
    if (decls.some((d) => d.verify_status === 'perlu_dokumen')) {
      return { label: 'Kesehatan: Perlu Dokumen', cls: 'bg-amber-100 text-amber-900' };
    }
    if (decls.every((d) => d.verify_status === 'disetujui')) {
      return { label: 'Kesehatan: Disetujui', cls: 'bg-emerald-100 text-emerald-900' };
    }
    return { label: 'Kesehatan: Menunggu Verifikasi', cls: 'bg-sky-100 text-sky-900' };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900">
            Booking &amp; Simaksi Saya
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pantau verifikasi kesehatan, transaksi pembayaran, reschedule, EcoTrack, dan unduh akses offline.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartBooking}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold whitespace-nowrap shrink-0"
        >
          + Buat Pendaftaran Baru
        </button>
      </div>

      {reviewMessage && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm font-semibold text-emerald-900 flex items-center justify-between">
          <span>{reviewMessage}</span>
          <button type="button" onClick={() => setReviewMessage(null)} className="text-xs underline">
            Tutup
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Offline Vault */}
      {(offlinePackages.length > 0 || offlineMapPacks.length > 0) && (
        <section className="bg-emerald-950 text-white rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Download className="w-5 h-5 text-emerald-300" />
              <h2 className="text-base font-bold">
                Brankas Offline ({offlinePackages.length} Simaksi · {offlineMapPacks.length} Peta Jalur)
              </h2>
            </div>
            {!isOnline && (
              <span className="text-xs font-semibold text-amber-300">Mode Offline Aktif</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {offlinePackages.map((pkg) => (
              <div
                key={pkg.booking.id}
                className="bg-white/10 border border-white/15 rounded-xl p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="font-mono text-xs text-emerald-300">{pkg.booking.booking_code}</p>
                  <p className="font-bold text-sm">{pkg.mountain.name} — {pkg.trail.name}</p>
                  <p className="text-xs text-slate-200 tabular-nums">
                    {formatTanggalID(pkg.booking.start_date)} – {formatTanggalID(pkg.booking.end_date)} · {pkg.booking.group_size} pendaki
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setQrBooking(pkg.booking)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white text-emerald-950 text-xs font-bold hover:bg-emerald-50"
                  >
                    Buka QR &amp; SOP Offline
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfflineMapPkg(pkg)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    Peta 2D/3D Offline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {offlineMapPkg && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Peta Offline: {offlineMapPkg.mountain.name} ({offlineMapPkg.trail.name})
            </h3>
            <button
              type="button"
              onClick={() => setOfflineMapPkg(null)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              Tutup Peta Offline
            </button>
          </div>
          <TrailMapViewer
            mountainId={offlineMapPkg.mountain.id}
            mountainName={offlineMapPkg.mountain.name}
            trails={[offlineMapPkg.trail]}
            trailPoints={offlineMapPkg.trail_points}
            initialTrailId={offlineMapPkg.trail.id}
          />
        </div>
      )}

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <Ticket className="w-10 h-10 text-emerald-800 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Masuk untuk Melihat Daftar Booking</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Riwayat pendaftaran Simaksi, verifikasi kesehatan, struk pembayaran, dan fitur bagikan ke keluarga tersedia setelah Anda masuk.
          </p>
          <button
            type="button"
            onClick={() => onRequireLogin('Masuk untuk mengakses daftar Booking Saya.')}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-bold"
          >
            Masuk / Daftar Sekarang
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
            {(
              [
                ['semua', 'Semua'],
                ['menunggu_bayar', 'Menunggu Bayar'],
                ['lunas', 'Lunas'],
                ['sedang_mendaki', 'Sedang Mendaki'],
                ['selesai', 'Selesai'],
                ['dibatalkan', 'Dibatalkan'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-36 rounded-2xl bg-slate-200 animate-pulse" />
              ))}
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <Ticket className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Belum ada pendaftaran pada status ini.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((b) => {
                const trail = trails.find((t) => t.id === b.trail_id);
                const mountain = trail ? mountains.find((m) => m.id === trail.mountain_id) : undefined;
                const normalizedStatus = String(b.status || '').trim().toLowerCase();
                const st = getStatusBadge(b.status);
                const healthBadge = getHealthSummaryBadge(b);
                const refund = refunds.find((r) => r.booking_id === b.id);
                const isWaitingPayment = normalizedStatus === 'menunggu_bayar' || normalizedStatus === 'pending';
                const isPaid = normalizedStatus === 'lunas' || normalizedStatus === 'paid';
                const isCancelled = normalizedStatus === 'dibatalkan' || normalizedStatus === 'cancelled';
                const isFinished = normalizedStatus === 'selesai' || normalizedStatus === 'completed';
                const canCancelOrReschedule = isWaitingPayment || isPaid;
                const isSavedOffline = offlinePackages.some((p) => p.booking.id === b.id);

                return (
                  <article
                    key={b.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {b.booking_code}
                          </span>
                          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${st.badgeClass}`}>
                            {st.label}
                          </span>
                          {!isCancelled && (
                            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md flex items-center gap-1 ${healthBadge.cls}`}>
                              <HeartPulse className="w-3.5 h-3.5" />
                              {healthBadge.label}
                            </span>
                          )}
                          {b.trash_declaration && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 flex items-center gap-1">
                              <Leaf className="w-3.5 h-3.5" />
                              EcoTrack: {b.trash_declaration.eco_status}
                            </span>
                          )}
                          {isSavedOffline && (
                            <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Offline Ready
                            </span>
                          )}
                        </div>

                        <h3 className="text-lg font-display font-bold text-slate-900">
                          {mountain?.name ?? 'Gunung'} — {trail?.name ?? 'Jalur'}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600 tabular-nums">
                          <span>
                            Jadwal: {formatTanggalID(b.start_date)} – {formatTanggalID(b.end_date)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{b.group_size} Pendaki</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatRupiah(b.total_price)}
                          </span>
                          {b.rescheduled_from && (
                            <span className="text-xs text-amber-700 font-semibold">
                              (Reschedule dari {b.rescheduled_from})
                            </span>
                          )}
                        </div>

                        {refund && (
                          <p className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-lg inline-block">
                            Refund: {formatRupiah(refund.amount)} · Status: {refund.status.toUpperCase()}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isWaitingPayment && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handlePay(b)}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                            >
                              <CreditCard className="w-4 h-4" />
                              Bayar Sekarang
                            </button>
                            {CONFIG.USE_MOCK && (
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleSimulateExpiry(b)}
                                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                Simulasi Lewat 1 Jam
                              </button>
                            )}
                          </>
                        )}

                        {!isCancelled && (
                          <>
                            <button
                              type="button"
                              onClick={() => setQrBooking(b)}
                              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                            >
                              <QrCode className="w-4 h-4" />
                              QR Simaksi
                            </button>
                            <button
                              type="button"
                              onClick={() => setReceiptTarget(b)}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <ReceiptText className="w-4 h-4" />
                              Struk
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShareTarget(b);
                                setCopiedShare(false);
                              }}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Share2 className="w-4 h-4" />
                              Bagikan
                            </button>
                            {!isSavedOffline && (
                              <button
                                type="button"
                                onClick={() => handleQuickSaveOffline(b)}
                                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Download className="w-4 h-4" />
                                Offline
                              </button>
                            )}
                          </>
                        )}

                        {canCancelOrReschedule && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleTarget(b);
                                setNewStart(addDaysISO(toISODate(new Date()), 2));
                                setNewEnd(addDaysISO(toISODate(new Date()), 3));
                              }}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-sky-200 text-sky-800 hover:bg-sky-50 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <CalendarClock className="w-4 h-4" />
                              Reschedule
                            </button>
                            <button
                              type="button"
                              onClick={() => setCancelTarget(b)}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <XCircle className="w-4 h-4" />
                              Batalkan
                            </button>
                          </>
                        )}

                        {isFinished && mountain && (
                          <button
                            type="button"
                            onClick={() => setReviewTarget({ booking: b, mountain })}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                          >
                            <Star className="w-4 h-4" />
                            Beri Ulasan
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* QR Simaksi Modal */}
      {qrBooking && (() => {
        const offlinePkg = offlinePackages.find((p) => p.booking.id === qrBooking.id);
        const trail = offlinePkg?.trail || trails.find((t) => t.id === qrBooking.trail_id);
        const mountain =
          offlinePkg?.mountain ||
          (trail ? mountains.find((m) => m.id === trail.mountain_id) : undefined);
        if (!trail || !mountain) return null;
        return (
          <SimaksiQRModal
            booking={qrBooking}
            mountain={mountain}
            trail={trail}
            trailPoints={
              offlinePkg?.trail_points || trailPoints.filter((p) => p.trail_id === trail.id)
            }
            onClose={() => {
              setQrBooking(null);
              setOfflinePackages(getOfflineSimaksiList());
            }}
          />
        );
      })()}

      {/* Payment Transaction Receipt Modal */}
      {receiptTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bukti Transaksi Pembayaran"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-bold text-emerald-800">BUKTI TRANSAKSI SIMAKSIKU</p>
                <h3 className="text-lg font-mono font-bold text-slate-900">
                  {receiptTarget.payment_transaction?.transaction_code || `TRX-${receiptTarget.booking_code}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Booking</span>
                <span className="font-mono font-bold">{receiptTarget.booking_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Metode Bayar</span>
                <span className="font-semibold">{receiptTarget.payment_transaction?.method ?? 'QRIS'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status Transaksi</span>
                <span className="font-bold uppercase text-emerald-800">
                  {receiptTarget.payment_transaction?.status ?? receiptTarget.payment_status}
                </span>
              </div>
              {receiptTarget.payment_transaction?.breakdown_summary?.map((li, i) => (
                <div key={i} className="flex justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                  <span>{li.name}</span>
                  <span className="font-mono">{formatRupiah(li.subtotal)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-slate-300 text-base font-bold">
                <span>Total</span>
                <span className="font-mono text-emerald-900">{formatRupiah(receiptTarget.total_price)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-bold"
            >
              Cetak Bukti Transaksi
            </button>
          </div>
        </div>
      )}

      {/* Family Share Modal */}
      {shareTarget && (() => {
        const shareToken = shareTarget.share_token || shareTarget.booking_code;
        const shareUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(shareToken)}`
            : `?share=${shareToken}`;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bagikan Rencana ke Keluarga"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          >
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-emerald-800" />
                  Bagikan Rencana ke Keluarga
                </h3>
                <button
                  type="button"
                  onClick={() => setShareTarget(null)}
                  className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Tautan ini menampilkan jadwal pendakian, batas waktu turun ({shareTarget.agreed_descent_deadline || shareTarget.end_date}), dan kontak darurat SAR secara baca-saja tanpa menampilkan data medis sensitif.
              </p>
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 font-mono text-xs break-all text-slate-800">
                {shareUrl}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(shareUrl).catch(() => {});
                  setCopiedShare(true);
                }}
                className="w-full min-h-[44px] rounded-xl bg-emerald-900 text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" />
                {copiedShare ? 'Tautan Disalin!' : 'Salin Tautan Pantauan'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Jadwalkan Ulang Pendakian"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <form
            onSubmit={handleConfirmReschedule}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Jadwalkan Ulang ({rescheduleTarget.booking_code})
            </h3>
            <p className="text-xs text-slate-600">
              Kuota pada tanggal lama akan dilepaskan otomatis dan dipindahkan ke tanggal baru jika kuota tersedia.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Naik Baru</label>
                <input
                  type="date"
                  required
                  min={toISODate(new Date())}
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Turun Baru</label>
                <input
                  type="date"
                  required
                  min={newStart || toISODate(new Date())}
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold"
              >
                {actionLoading ? 'Menyimpan...' : 'Simpan Jadwal Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        danger
        loading={actionLoading}
        title="Batalkan Pendaftaran Simaksi?"
        message={`Anda akan membatalkan kode booking ${cancelTarget?.booking_code}. Kuota pendakian akan otomatis dikembalikan dan refund (simulasi 80% jika sudah lunas) akan diproses.`}
        confirmLabel="Ya, Batalkan Booking"
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Review Modal */}
      {reviewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Beri Ulasan ${reviewTarget.mountain.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-800">Pendakian Selesai</p>
                <h3 className="text-lg font-bold text-slate-900">
                  Ulasan untuk {reviewTarget.mountain.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Tutup form ulasan"
                className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 text-slate-600"
              >
                ✕
              </button>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Rating Pengalaman (1–5 Bintang)
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Beri ${star} bintang`}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 flex items-center justify-center hover:bg-amber-50"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-slate-700 mb-1">
                Komentar &amp; Kondisi Jalur
              </label>
              <textarea
                id="review-comment"
                rows={4}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ceritakan kondisi jalur, sumber air, atau pelayanan basecamp..."
                className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800"
              />
            </div>

            <div>
              <label htmlFor="review-photo-label" className="block text-xs font-semibold text-slate-700 mb-1">
                Label Foto Dokumentasi (Opsional)
              </label>
              <input
                id="review-photo-label"
                type="text"
                value={photoLabel}
                onChange={(e) => setPhotoLabel(e.target.value)}
                placeholder="Mis. Foto Sabana 1 & Sumber Air"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold"
              >
                {actionLoading ? 'Mengirim...' : 'Kirim Ulasan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {!isOnline && offlinePackages.length === 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Belum ada Simaksi yang disimpan offline di perangkat ini.</span>
        </div>
      )}
    </div>
  );
};