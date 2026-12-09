import { CONFIG } from '../config';
import type {
  BlacklistEntry,
  Booking,
  Checkin,
  CreateBookingPayload,
  EcoTrackStatus,
  HealthDeclaration,
  Mountain,
  QuotaOverride,
  SystemSettings,
  Trail,
  TrailClosure,
  WasteChecklistItem,
} from '../types';
import {
  calculateTrailQuotaRange,
  diffDaysInclusive,
  isBookingExpired,
  toISODate,
} from './quota';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function calculateBookingPrice(params: {
  ticketPrice: number;
  groupSize: number;
  startDate: string;
  endDate: string;
  includeInsurance: boolean;
}): { days: number; basePrice: number; insuranceFee: number; totalPrice: number } {
  const days = Math.max(1, diffDaysInclusive(params.startDate, params.endDate));
  const basePrice = params.ticketPrice * params.groupSize * days;
  const insuranceFee = params.includeInsurance
    ? CONFIG.INSURANCE_PRICE_PER_PERSON_DAY * params.groupSize * days
    : 0;
  return {
    days,
    basePrice,
    insuranceFee,
    totalPrice: basePrice + insuranceFee,
  };
}

export function hasOverlappingUserBooking(params: {
  userId: number;
  startDate: string;
  endDate: string;
  existingBookings: Booking[];
  ignoreBookingId?: number;
  nowMs?: number;
}): boolean {
  const { userId, startDate, endDate, existingBookings, ignoreBookingId, nowMs = Date.now() } = params;
  return existingBookings.some((b) => {
    if (ignoreBookingId && b.id === ignoreBookingId) return false;
    if (b.user_id !== userId) return false;
    if (b.status === 'dibatalkan') return false;
    if (isBookingExpired(b, nowMs)) return false;
    return b.start_date <= endDate && b.end_date >= startDate;
  });
}

export function findBlacklistedClimbers(
  climbers: Array<{ name: string; id_number: string }>,
  blacklist: BlacklistEntry[],
  todayISO: string = toISODate(new Date())
): BlacklistEntry | null {
  const normalizedMap = new Map<string, BlacklistEntry>();
  for (const entry of blacklist) {
    if (!entry.active) continue;
    if (entry.end_date && entry.end_date < todayISO) continue;
    normalizedMap.set(entry.id_number.trim().toUpperCase(), entry);
  }
  for (const c of climbers) {
    const match = normalizedMap.get(c.id_number.trim().toUpperCase());
    if (match) return match;
  }
  return null;
}

export function findActiveClosure(params: {
  mountainId: number;
  trailId: number;
  startDate: string;
  endDate: string;
  closures: TrailClosure[];
}): TrailClosure | null {
  const { mountainId, trailId, startDate, endDate, closures } = params;
  return (
    closures.find((c) => {
      if (!c.active) return false;
      if (c.mountain_id !== mountainId) return false;
      if (c.trail_id !== null && c.trail_id !== trailId) return false;
      return c.start_date <= endDate && c.end_date >= startDate;
    }) ?? null
  );
}

export function validateBookingRequest(params: {
  userId: number;
  payload: CreateBookingPayload;
  mountain: Mountain;
  trail: Trail;
  overrides: QuotaOverride[];
  existingBookings: Booking[];
  blacklist?: BlacklistEntry[];
  closures?: TrailClosure[];
  settings?: Partial<SystemSettings>;
  todayISO?: string;
  nowMs?: number;
}): ValidationResult {
  const {
    userId,
    payload,
    mountain,
    trail,
    overrides,
    existingBookings,
    blacklist = [],
    closures = [],
    settings,
    todayISO = toISODate(new Date()),
    nowMs = Date.now(),
  } = params;

  const minGroup = settings?.min_group_size ?? CONFIG.MIN_GROUP_SIZE;
  const maxGroup = settings?.max_group_size ?? CONFIG.MAX_GROUP_SIZE;
  const maxDays = settings?.max_duration_days ?? CONFIG.MAX_DURATION_DAYS;

  if (mountain.status !== 'buka') {
    return { valid: false, error: `${mountain.name} sedang ditutup untuk pendakian.` };
  }
  if (trail.status !== 'buka') {
    return { valid: false, error: `Jalur ${trail.name} sedang ditutup sementara.` };
  }
  if (!payload.start_date || !payload.end_date) {
    return { valid: false, error: 'Tanggal naik dan tanggal turun wajib diisi.' };
  }
  if (payload.start_date < todayISO) {
    return { valid: false, error: 'Tanggal naik tidak boleh di masa lalu.' };
  }
  if (payload.end_date < payload.start_date) {
    return { valid: false, error: 'Tanggal turun harus sama dengan atau setelah tanggal naik.' };
  }
  const days = diffDaysInclusive(payload.start_date, payload.end_date);
  if (days > maxDays) {
    return { valid: false, error: `Durasi pendakian maksimal adalah ${maxDays} hari.` };
  }

  const closure = findActiveClosure({
    mountainId: mountain.id,
    trailId: trail.id,
    startDate: payload.start_date,
    endDate: payload.end_date,
    closures,
  });
  if (closure) {
    return {
      valid: false,
      error: `Jalur ditutup sementara (${closure.start_date} s.d. ${closure.end_date}): ${closure.reason}`,
    };
  }

  if (payload.group_size < minGroup || payload.group_size > maxGroup) {
    return {
      valid: false,
      error: `Jumlah anggota rombongan harus antara ${minGroup} hingga ${maxGroup} orang.`,
    };
  }
  if (payload.climbers.length !== payload.group_size) {
    return { valid: false, error: 'Jumlah data anggota harus sesuai dengan ukuran rombongan.' };
  }

  for (let i = 0; i < payload.climbers.length; i += 1) {
    const c = payload.climbers[i];
    const label = i === 0 ? 'Ketua rombongan' : `Anggota ${i + 1}`;
    if (!c.name.trim()) {
      return { valid: false, error: `${label}: nama lengkap wajib diisi.` };
    }
    if (!c.id_number.trim() || c.id_number.trim().length < 6) {
      return { valid: false, error: `${label}: nomor identitas (KTP/SIM/Paspor) minimal 6 karakter.` };
    }
    if (!Number.isFinite(c.age) || c.age < 12) {
      return { valid: false, error: `${label}: usia minimal pendaki adalah 12 tahun.` };
    }
    if (!c.phone.trim()) {
      return { valid: false, error: `${label}: nomor telepon aktif wajib diisi.` };
    }
    if (!c.emergency_contact.trim()) {
      return { valid: false, error: `${label}: kontak darurat wajib diisi.` };
    }
  }

  const blacklisted = findBlacklistedClimbers(payload.climbers, blacklist, todayISO);
  if (blacklisted) {
    return {
      valid: false,
      error: `Pendaftaran diblokir: identitas ${blacklisted.id_number} (${blacklisted.name}) masuk daftar hitam pengelola (${blacklisted.reason}).`,
    };
  }

  const hasAdult = payload.climbers.some((c) => c.age >= 18);
  const hasMinor = payload.climbers.some((c) => c.age < 18);
  if (hasMinor && !hasAdult) {
    return {
      valid: false,
      error: 'Pendaki di bawah 18 tahun wajib didampingi oleh minimal 1 pendaki dewasa (≥ 18 tahun).',
    };
  }

  if (
    hasOverlappingUserBooking({
      userId,
      startDate: payload.start_date,
      endDate: payload.end_date,
      existingBookings,
      nowMs,
    })
  ) {
    return {
      valid: false,
      error: 'Akun Anda sudah memiliki pendaftaran aktif pada rentang tanggal tersebut.',
    };
  }

  const dailyQuotas = calculateTrailQuotaRange({
    trail,
    startDate: payload.start_date,
    endDate: payload.end_date,
    overrides,
    bookings: existingBookings,
    mountainStatus: mountain.status,
    nowMs,
  });

  const insufficientDay = dailyQuotas.find((d) => d.remaining < payload.group_size);
  if (insufficientDay) {
    return {
      valid: false,
      error: `Kuota pada tanggal ${insufficientDay.date} tidak mencukupi (tersisa ${insufficientDay.remaining}, dibutuhkan ${payload.group_size}).`,
    };
  }

  return { valid: true };
}

export function validateCheckInRequest(params: {
  booking: Booking | undefined;
  actualCount: number;
  healthDeclarations?: HealthDeclaration[];
  blacklist?: BlacklistEntry[];
  overrideHealthReason?: string;
  todayISO?: string;
  nowMs?: number;
}): ValidationResult {
  const {
    booking,
    actualCount,
    healthDeclarations,
    blacklist = [],
    overrideHealthReason,
    todayISO = toISODate(new Date()),
    nowMs = Date.now(),
  } = params;

  if (!booking) {
    return { valid: false, error: 'Kode booking tidak ditemukan dalam sistem.' };
  }
  if (booking.status === 'dibatalkan' || isBookingExpired(booking, nowMs)) {
    return { valid: false, error: 'Booking ini telah dibatalkan atau kedaluwarsa.' };
  }
  if (booking.payment_status !== 'lunas') {
    return { valid: false, error: 'Pembayaran booking belum lunas. Lunasi sebelum check-in.' };
  }
  if (booking.status === 'sedang_mendaki') {
    return { valid: false, error: 'Rombongan dengan kode ini sudah melakukan check-in.' };
  }
  if (booking.status === 'selesai') {
    return { valid: false, error: 'Kode Simaksi ini sudah digunakan dan pendakian telah selesai.' };
  }
  if (booking.climbers && booking.climbers.length > 0) {
    const blacklisted = findBlacklistedClimbers(booking.climbers, blacklist, todayISO);
    if (blacklisted) {
      return {
        valid: false,
        error: `Check-in ditolak: ${blacklisted.name} (${blacklisted.id_number}) berstatus blacklist aktif.`,
      };
    }
  }
  if (todayISO < booking.start_date || todayISO > booking.end_date) {
    return {
      valid: false,
      error: `Check-in hanya diizinkan pada rentang tanggal pendakian (${booking.start_date} s.d. ${booking.end_date}).`,
    };
  }
  if (!Number.isFinite(actualCount) || actualCount < 1 || actualCount > booking.group_size) {
    return {
      valid: false,
      error: `Jumlah pendaki hadir harus antara 1 hingga ${booking.group_size} orang.`,
    };
  }

  if (healthDeclarations && healthDeclarations.length > 0) {
    const notApproved = healthDeclarations.filter((h) => h.verify_status !== 'disetujui');
    if (notApproved.length > 0 && !(overrideHealthReason && overrideHealthReason.trim().length >= 5)) {
      return {
        valid: false,
        error: `Check-in ditahan: ${notApproved.length} anggota belum berstatus verifikasi kesehatan "Disetujui". Selesaikan verifikasi atau isi alasan override petugas.`,
      };
    }
  }

  return { valid: true };
}

export function validateCheckOutRequest(params: {
  booking: Booking | undefined;
  checkin: Checkin | undefined;
  checkoutTimeISO?: string;
}): ValidationResult {
  const { booking, checkin, checkoutTimeISO = new Date().toISOString() } = params;
  if (!booking) {
    return { valid: false, error: 'Kode booking tidak ditemukan.' };
  }
  if (booking.status !== 'sedang_mendaki' || !checkin || checkin.status !== 'belum_turun') {
    return { valid: false, error: 'Rombongan belum tercatat sedang mendaki atau sudah check-out.' };
  }
  if (new Date(checkoutTimeISO).getTime() < new Date(checkin.checkin_time).getTime()) {
    return { valid: false, error: 'Waktu check-out tidak boleh lebih awal dari waktu check-in.' };
  }
  return { valid: true };
}

export function validateRescheduleRequest(params: {
  booking: Booking;
  newStartDate: string;
  newEndDate: string;
  mountain: Mountain;
  trail: Trail;
  overrides: QuotaOverride[];
  existingBookings: Booking[];
  closures?: TrailClosure[];
  todayISO?: string;
}): ValidationResult {
  const {
    booking,
    newStartDate,
    newEndDate,
    mountain,
    trail,
    overrides,
    existingBookings,
    closures = [],
    todayISO = toISODate(new Date()),
  } = params;

  if (booking.status === 'sedang_mendaki' || booking.status === 'selesai' || booking.status === 'dibatalkan') {
    return { valid: false, error: 'Hanya booking yang belum check-in yang dapat dijadwalkan ulang.' };
  }
  if (newStartDate < todayISO || newEndDate < newStartDate) {
    return { valid: false, error: 'Tanggal jadwal ulang tidak valid.' };
  }
  const closure = findActiveClosure({
    mountainId: mountain.id,
    trailId: trail.id,
    startDate: newStartDate,
    endDate: newEndDate,
    closures,
  });
  if (closure) {
    return { valid: false, error: `Tanggal baru bertepatan dengan penutupan jalur: ${closure.reason}` };
  }
  const quotas = calculateTrailQuotaRange({
    trail,
    startDate: newStartDate,
    endDate: newEndDate,
    overrides,
    bookings: existingBookings.filter((b) => b.id !== booking.id),
    mountainStatus: mountain.status,
  });
  const lack = quotas.find((q) => q.remaining < booking.group_size);
  if (lack) {
    return {
      valid: false,
      error: `Kuota pada tanggal ${lack.date} tidak mencukupi untuk reschedule (${lack.remaining} tersisa).`,
    };
  }
  return { valid: true };
}

export function evaluateEcoTrackInspection(
  items: WasteChecklistItem[]
): {
  totalUp: number;
  totalDown: number;
  hasDiscrepancy: boolean;
  recommendedStatus: EcoTrackStatus;
  summaryNote: string;
} {
  const totalUp = items.reduce((s, it) => s + Math.max(0, it.qty_up), 0);
  const totalDown = items.reduce((s, it) => s + Math.max(0, it.qty_down), 0);
  const missingItems = items.filter((it) => it.qty_down < it.qty_up);
  const hasDiscrepancy = missingItems.length > 0 || totalDown < totalUp;
  return {
    totalUp,
    totalDown,
    hasDiscrepancy,
    recommendedStatus: hasDiscrepancy ? 'Ada ketidaksesuaian' : 'Terverifikasi',
    summaryNote: hasDiscrepancy
      ? `Kekurangan pengembalian sampah pada: ${missingItems.map((m) => `${m.label} (${m.qty_down}/${m.qty_up})`).join(', ')}`
      : `Seluruh barang berpotensi sampah berhasil dibawa turun (${totalDown}/${totalUp} item).`,
  };
}

export function isBookingOverdue(booking: Booking, todayISO: string = toISODate(new Date())): boolean {
  return booking.status === 'sedang_mendaki' && todayISO > booking.end_date;
}
