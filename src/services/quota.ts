import { CONFIG } from '../config';
import type { Booking, DailyQuotaInfo, QuotaOverride, Trail } from '../types';

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toISODate(dt);
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const result: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 90) {
    result.push(cursor);
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return result;
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  const dates = enumerateDates(startDate, endDate);
  return dates.length;
}

export function isBookingExpired(booking: Booking, nowMs: number = Date.now()): boolean {
  if (booking.payment_status === 'expired') return true;
  if (booking.payment_status !== 'pending' || booking.status !== 'menunggu_bayar') return false;
  const createdMs = new Date(booking.created_at).getTime();
  if (Number.isNaN(createdMs)) return false;
  return nowMs - createdMs > CONFIG.BOOKING_EXPIRY_MINUTES * 60 * 1000;
}

export function calculateDateQuota(params: {
  trail: Trail;
  date: string;
  overrides: QuotaOverride[];
  bookings: Booking[];
  mountainStatus?: 'buka' | 'tutup';
  nowMs?: number;
}): DailyQuotaInfo {
  const { trail, date, overrides, bookings, mountainStatus = 'buka', nowMs = Date.now() } = params;
  const override = overrides.find((o) => o.trail_id === trail.id && o.date === date);
  const isTrailClosed = trail.status !== 'buka' || mountainStatus !== 'buka';
  const effectiveQuota = isTrailClosed ? 0 : Math.max(0, override ? override.quota : trail.daily_quota);

  const used = bookings
    .filter((b) => {
      if (b.trail_id !== trail.id) return false;
      if (b.status === 'dibatalkan') return false;
      if (isBookingExpired(b, nowMs)) return false;
      return b.start_date <= date && date <= b.end_date;
    })
    .reduce((sum, b) => sum + b.group_size, 0);

  const remaining = Math.max(0, effectiveQuota - used);

  let status: DailyQuotaInfo['status'] = 'tersedia';
  if (effectiveQuota === 0 || remaining === 0) {
    status = 'penuh';
  } else if (remaining <= Math.max(5, Math.floor(effectiveQuota * 0.25))) {
    status = 'hampir_penuh';
  }

  return {
    date,
    quota: effectiveQuota,
    used,
    remaining,
    status,
    reason: isTrailClosed ? 'Jalur ditutup' : override?.reason,
  };
}

export function calculateTrailQuotaRange(params: {
  trail: Trail;
  startDate: string;
  endDate: string;
  overrides: QuotaOverride[];
  bookings: Booking[];
  mountainStatus?: 'buka' | 'tutup';
  nowMs?: number;
}): DailyQuotaInfo[] {
  const dates = enumerateDates(params.startDate, params.endDate);
  return dates.map((date) =>
    calculateDateQuota({
      trail: params.trail,
      date,
      overrides: params.overrides,
      bookings: params.bookings,
      mountainStatus: params.mountainStatus,
      nowMs: params.nowMs,
    })
  );
}

export function formatRupiah(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') {
    return 'Rp 0';
  }
  let num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    const cleaned = String(amount).replace(/[^0-9.-]/g, '');
    num = Number(cleaned);
  }
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    return 'Rp 0';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

const BULAN_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const BULAN_PENUH_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatTanggalID(isoDate: string, fullMonth = false): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  const monthNames = fullMonth ? BULAN_PENUH_ID : BULAN_ID;
  return `${d} ${monthNames[(m - 1 + 12) % 12]} ${y}`;
}

export function formatDateTimeID(isoStr: string): string {
  if (!isoStr) return '-';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  const dateStr = formatTanggalID(toISODate(dt));
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${dateStr}, ${hh}:${mm} WIB`;
}