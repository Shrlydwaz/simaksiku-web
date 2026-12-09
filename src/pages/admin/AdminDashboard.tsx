import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Mountain as MountainIcon,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import * as api from '../../services/api';
import { addDaysISO, formatRupiah, formatTanggalID, toISODate } from '../../services/quota';
import { isBookingOverdue } from '../../services/rules';
import type {
  Booking,
  Checkin,
  DailyQuotaInfo,
  Guide,
  Mountain,
  Trail,
  TrailClosure,
} from '../../types';

export const AdminDashboard: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [closures, setClosures] = useState<TrailClosure[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [chartDays, setChartDays] = useState<7 | 30>(7);
  const [dailySeries, setDailySeries] = useState<Array<{ date: string; climbers: number }>>([]);
  const [todayRemainingQuota, setTodayRemainingQuota] = useState<number>(0);

  // 60-day quota heatmap state
  const [heatmapTrailId, setHeatmapTrailId] = useState<number>(1);
  const [heatmapQuotas, setHeatmapQuotas] = useState<DailyQuotaInfo[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = useMemo(() => toISODate(new Date()), []);
  const currentMonthPrefix = today.slice(0, 7);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [bList, chkList, mList, tList, series, clList, gList] = await Promise.all([
          api.getBookings(),
          api.getAllCheckins().catch(() => []),
          api.getMountains(),
          api.getTrails(),
          api.getDailyClimberSeries(chartDays),
          api.getTrailClosures().catch(() => []),
          api.getGuides().catch(() => []),
        ]);
        if (!active) return;
        setBookings(bList);
        setCheckins(chkList);
        setMountains(mList);
        setTrails(tList);
        setDailySeries(series);
        setClosures(clList);
        setGuides(gList);

        let remSum = 0;
        for (const t of tList.filter((tr) => tr.status === 'buka')) {
          const q = await api.getQuota(t.id, today, today).catch(() => []);
          if (q[0]) remSum += q[0].remaining;
        }
        if (active) setTodayRemainingQuota(remSum);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [chartDays, today]);

  useEffect(() => {
    let active = true;
    api
      .getQuota(heatmapTrailId, today, addDaysISO(today, 59))
      .then((res) => {
        if (active) setHeatmapQuotas(res);
      })
      .catch(() => {
        if (active) setHeatmapQuotas([]);
      });
    return () => {
      active = false;
    };
  }, [heatmapTrailId, today]);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status === 'sedang_mendaki'),
    [bookings]
  );

  const overdueBookings = useMemo(
    () => activeBookings.filter((b) => isBookingOverdue(b, today)),
    [activeBookings, today]
  );

  const onScheduleClimbing = useMemo(
    () => activeBookings.filter((b) => !isBookingOverdue(b, today)),
    [activeBookings, today]
  );

  const waitingCheckinToday = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === 'lunas' && b.start_date <= today && today <= b.end_date
      ),
    [bookings, today]
  );

  const checkedOutToday = useMemo(
    () =>
      bookings.filter((b) => {
        if (b.status !== 'selesai') return false;
        const ch = checkins.find((c) => c.booking_id === b.id);
        return ch?.checkout_time?.startsWith(today) || b.end_date === today;
      }),
    [bookings, checkins, today]
  );

  const climbersToday = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== 'dibatalkan' && b.start_date <= today && today <= b.end_date)
        .reduce((s, b) => s + b.group_size, 0),
    [bookings, today]
  );

  const monthlyRevenue = useMemo(
    () =>
      bookings
        .filter(
          (b) =>
            b.payment_status === 'lunas' &&
            b.status !== 'dibatalkan' &&
            (b.start_date.startsWith(currentMonthPrefix) || b.created_at.startsWith(currentMonthPrefix))
        )
        .reduce((s, b) => s + b.total_price, 0),
    [bookings, currentMonthPrefix]
  );

  const mountainChartData = useMemo(() => {
    return mountains.map((m) => {
      const mTrails = trails.filter((t) => t.mountain_id === m.id).map((t) => t.id);
      const count = bookings
        .filter((b) => b.status !== 'dibatalkan' && mTrails.includes(b.trail_id))
        .reduce((s, b) => s + b.group_size, 0);
      return { id: m.id, name: m.name.replace('Gunung ', ''), count };
    });
  }, [mountains, trails, bookings]);

  const activeClosures = closures.filter((c) => c.active && c.end_date >= today);
  const expiredGuidesCount = guides.filter((g) => g.cert_expiry < today).length;
  const pendingHealthCount = useMemo(() => {
    let count = 0;
    bookings.forEach((b) => {
      (b.health_declarations || []).forEach((h) => {
        if (h.verify_status === 'menunggu' || h.verify_status === 'perlu_dokumen') count += 1;
      });
    });
    return count;
  }, [bookings]);

  const maxDaily = Math.max(1, ...dailySeries.map((d) => d.climbers));
  const maxMtn = Math.max(1, ...mountainChartData.map((m) => m.count));

  if (loading) {
    return <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />;
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-sm font-semibold text-red-800">
        {error}
      </div>
    );
  }

  const renderOpsCard = (b: Booking, tone: string) => {
    const tr = trails.find((t) => t.id === b.trail_id);
    const mt = tr ? mountains.find((m) => m.id === tr.mountain_id) : undefined;
    const ch = checkins.find((c) => c.booking_id === b.id);
    return (
      <div key={b.id} className={`rounded-xl border p-3 text-xs space-y-1 ${tone}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono font-bold text-slate-900">{b.booking_code}</span>
          <span className="font-mono font-bold text-slate-700">{b.group_size} org</span>
        </div>
        <p className="font-semibold text-slate-800 truncate">
          {mt?.name} · {tr?.name}
        </p>
        <p className="text-[11px] text-slate-600">
          {ch?.current_est_pos ? `Posisi est.: ${ch.current_est_pos}` : `Jadwal: ${formatTanggalID(b.start_date)}`}
        </p>
        {b.agreed_descent_deadline && (
          <p className="text-[11px] font-mono text-slate-600">
            Batas turun: {b.agreed_descent_deadline}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900">
          Dashboard Operasional Basecamp
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Pemantauan pendaki real-time hari ini, peta panas kuota 60 hari, dan peringatan keselamatan jalur.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Pendaki Hari Ini</span>
            <Users className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-display font-extrabold text-slate-900 tabular-nums">
            {climbersToday}
          </p>
          <p className="text-xs text-slate-500">Terjadwal di jalur hari ini</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Booking</span>
            <Calendar className="w-4 h-4 text-sky-700" />
          </div>
          <p className="text-2xl font-display font-extrabold text-slate-900 tabular-nums">
            {bookings.length}
          </p>
          <p className="text-xs text-slate-500">Semua status pendaftaran</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Kuota Tersisa Hari Ini</span>
            <MountainIcon className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-display font-extrabold text-emerald-900 tabular-nums">
            {todayRemainingQuota}
          </p>
          <p className="text-xs text-slate-500">Total jalur buka</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Pendapatan Bulan Ini</span>
            <Wallet className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-xl font-mono font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(monthlyRevenue)}
          </p>
          <p className="text-xs text-slate-500">Status pembayaran lunas</p>
        </div>

        <div
          className={`rounded-2xl p-4 space-y-1 border ${
            overdueBookings.length > 0
              ? 'bg-red-50 border-red-300 text-red-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>Rombongan BELUM TURUN</span>
            <AlertTriangle className="w-4 h-4 text-red-700" />
          </div>
          <p className="text-2xl font-display font-extrabold tabular-nums">
            {activeBookings.length} Rombongan
          </p>
          <p className="text-xs font-semibold">
            {overdueBookings.length > 0
              ? `${overdueBookings.length} melewati jadwal turun (OVERDUE)!`
              : 'Semua dalam jadwal pendakian'}
          </p>
        </div>
      </div>

      {/* Active Alerts Bar */}
      {(overdueBookings.length > 0 ||
        activeClosures.length > 0 ||
        pendingHealthCount > 0 ||
        expiredGuidesCount > 0) && (
        <section className="bg-white border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-amber-950 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-700" />
            Peringatan Aktif:
          </span>
          {overdueBookings.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-red-100 text-red-900 font-bold">
              {overdueBookings.length} Rombongan Overdue Belum Turun
            </span>
          )}
          {pendingHealthCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-sky-100 text-sky-900 font-bold">
              {pendingHealthCount} Verifikasi Kesehatan Menunggu
            </span>
          )}
          {activeClosures.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-orange-900 font-bold">
              {activeClosures.length} Penutupan Jalur Aktif
            </span>
          )}
          {expiredGuidesCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold">
              {expiredGuidesCount} Sertifikat Pemandu Kedaluwarsa
            </span>
          )}
        </section>
      )}

      {/* 4-Column Today's Live Ops Board */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Compass className="w-4 h-4 text-emerald-800" />
          Papan Operasi Langsung Hari Ini ({formatTanggalID(today)})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" /> Menunggu Check-in
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono">
                {waitingCheckinToday.length}
              </span>
            </div>
            {waitingCheckinToday.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Tidak ada jadwal check-in tersisa.</p>
            ) : (
              waitingCheckinToday.map((b) => renderOpsCard(b, 'bg-amber-50/50 border-amber-200'))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <MountainIcon className="w-3.5 h-3.5 text-sky-700" /> Sedang Mendaki
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono">
                {onScheduleClimbing.length}
              </span>
            </div>
            {onScheduleClimbing.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Belum ada rombongan di jalur.</p>
            ) : (
              onScheduleClimbing.map((b) => renderOpsCard(b, 'bg-sky-50/50 border-sky-200'))
            )}
          </div>

          <div className="bg-white border border-red-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-red-900">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-700" /> Lewat Batas Turun (Overdue)
              </span>
              <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono">
                {overdueBookings.length}
              </span>
            </div>
            {overdueBookings.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Tidak ada keterlambatan turun.</p>
            ) : (
              overdueBookings.map((b) => renderOpsCard(b, 'bg-red-50 border-red-300'))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Sudah Turun Hari Ini
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono">
                {checkedOutToday.length}
              </span>
            </div>
            {checkedOutToday.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Belum ada check-out hari ini.</p>
            ) : (
              checkedOutToday.map((b) => renderOpsCard(b, 'bg-emerald-50/50 border-emerald-200'))
            )}
          </div>
        </div>
      </section>

      {/* 60-Day Quota Heatmap */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Peta Panas Kuota 60 Hari ke Depan</h2>
            <p className="text-xs text-slate-500">
              Hijau = tersedia luas · Kuning = hampir penuh (kurang dari atau sama dengan 20% sisa) · Merah = penuh/tutup
            </p>
          </div>
          <select
            aria-label="Pilih Jalur Peta Panas Kuota"
            value={heatmapTrailId}
            onChange={(e) => setHeatmapTrailId(Number(e.target.value))}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm bg-white"
          >
            {trails.map((t) => {
              const mt = mountains.find((m) => m.id === t.mountain_id);
              return (
                <option key={t.id} value={t.id}>
                  {mt?.name} — {t.name}
                </option>
              );
            })}
          </select>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-15 lg:grid-cols-20 gap-1.5">
          {heatmapQuotas.map((q) => {
            const cellStyle =
              q.status === 'penuh'
                ? 'bg-red-600 text-white border-red-700'
                : q.status === 'hampir_penuh'
                ? 'bg-amber-400 text-slate-950 border-amber-500'
                : 'bg-emerald-100 text-emerald-950 border-emerald-300';
            return (
              <div
                key={`${heatmapTrailId}-${q.date}`}
                title={`${formatTanggalID(q.date)}: Sisa ${q.remaining}/${q.quota} (${q.status})`}
                className={`rounded-lg border p-1.5 text-center leading-tight ${cellStyle}`}
              >
                <span className="block text-[9px] font-mono opacity-80">{q.date.slice(5)}</span>
                <span className="block text-[11px] font-mono font-bold tabular-nums">{q.remaining}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-800" />
              Pendaki per Hari
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setChartDays(7)}
                className={`px-2.5 py-1 rounded-md ${
                  chartDays === 7 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                7 Hari
              </button>
              <button
                type="button"
                onClick={() => setChartDays(30)}
                className={`px-2.5 py-1 rounded-md ${
                  chartDays === 30 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                30 Hari
              </button>
            </div>
          </div>

          <div className="flex items-end gap-1.5 h-44 pt-4 border-b border-slate-200 overflow-x-auto">
            {dailySeries.map((pt) => {
              const pct = Math.max(6, Math.round((pt.climbers / maxDaily) * 100));
              return (
                <div
                  key={pt.date}
                  className="flex-1 min-w-[16px] flex flex-col items-center justify-end h-full gap-1"
                  title={`${formatTanggalID(pt.date)}: ${pt.climbers} pendaki`}
                >
                  <span className="text-[10px] font-mono text-slate-600 tabular-nums">
                    {pt.climbers > 0 ? pt.climbers : ''}
                  </span>
                  <div
                    className="w-full max-w-[28px] bg-emerald-800 rounded-t-md transition-all"
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[11px] text-slate-500 font-mono">
            <span>{dailySeries[0] ? formatTanggalID(dailySeries[0].date) : ''}</span>
            <span>{dailySeries[dailySeries.length - 1] ? formatTanggalID(dailySeries[dailySeries.length - 1].date) : ''}</span>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Pendaki per Gunung</h2>
          <div className="space-y-3">
            {mountainChartData.map((m) => {
              const widthPct = Math.max(4, Math.round((m.count / maxMtn) * 100));
              return (
                <div key={m.id} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{m.name}</span>
                    <span className="font-mono tabular-nums">{m.count} pendaki</span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-orange-600 rounded-full"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};