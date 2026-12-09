import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDateQuota, calculateTrailQuotaRange, formatRupiah, formatTanggalID } from './quota';
import {
  calculateBookingPrice,
  isBookingOverdue,
  validateBookingRequest,
  validateCheckInRequest,
  validateCheckOutRequest,
} from './rules';
import type { Booking, Checkin, Mountain, QuotaOverride, Trail } from '../types';

const sampleMountain: Mountain = {
  id: 1,
  name: 'Gunung Gede Pangrango',
  province: 'Jawa Barat',
  height_mdpl: 2958,
  description: 'Gunung api di Jawa Barat',
  difficulty: 'sedang',
  status: 'buka',
  photo_url: '/img.jpg',
  ticket_price: 35000,
};

const sampleTrail: Trail = {
  id: 10,
  mountain_id: 1,
  name: 'Via Cibodas',
  distance_km: 10.5,
  est_duration_hours: 7,
  difficulty: 'sedang',
  status: 'buka',
  daily_quota: 50,
  notes: 'Jalur utama',
};

const sampleBooking: Booking = {
  id: 100,
  user_id: 2,
  trail_id: 10,
  start_date: '2026-12-10',
  end_date: '2026-12-11',
  group_size: 4,
  total_price: 280000,
  payment_status: 'lunas',
  booking_code: 'SMK-GD-100',
  status: 'lunas',
  created_at: '2026-12-08T10:00:00.000Z',
};

test('calculateDateQuota handles overrides, active bookings, and expired pending bookings', () => {
  const now = new Date('2026-12-08T12:00:00.000Z').getTime();
  const overrides: QuotaOverride[] = [
    { id: 1, trail_id: 10, date: '2026-12-10', quota: 20, reason: 'Cuaca berangin' },
  ];
  const bookings: Booking[] = [
    sampleBooking, // 4 climbers active
    {
      ...sampleBooking,
      id: 101,
      payment_status: 'pending',
      status: 'menunggu_bayar',
      group_size: 5,
      created_at: '2026-12-08T09:00:00.000Z', // 3 hours old -> expired!
    },
    {
      ...sampleBooking,
      id: 102,
      payment_status: 'pending',
      status: 'menunggu_bayar',
      group_size: 3,
      created_at: '2026-12-08T11:30:00.000Z', // 30 mins old -> holds quota!
    },
  ];

  const q10 = calculateDateQuota({
    trail: sampleTrail,
    date: '2026-12-10',
    overrides,
    bookings,
    nowMs: now,
  });

  assert.equal(q10.quota, 20);
  assert.equal(q10.used, 7); // 4 + 3 (5 expired)
  assert.equal(q10.remaining, 13);
  assert.equal(q10.status, 'tersedia');
});

test('validateBookingRequest enforces min age, minor accompaniment, overlap, and quota', () => {
  const baseClimbers = [
    {
      name: 'Budi',
      id_number: '3201010101010001',
      age: 24,
      gender: 'L' as const,
      phone: '08123456789',
      emergency_contact: '08111111111',
      health_note: 'Sehat',
    },
    {
      name: 'Andi',
      id_number: '3201010101010002',
      age: 16,
      gender: 'L' as const,
      phone: '08123456780',
      emergency_contact: '08111111112',
      health_note: 'Sehat',
    },
  ];

  // Valid request with adult + minor
  const validRes = validateBookingRequest({
    userId: 5,
    payload: {
      trail_id: 10,
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      group_size: 2,
      include_insurance: true,
      climbers: baseClimbers,
    },
    mountain: sampleMountain,
    trail: sampleTrail,
    overrides: [],
    existingBookings: [sampleBooking],
    todayISO: '2026-12-08',
  });
  assert.equal(validRes.valid, true);

  // Two minors without adult -> rejected
  const minorsOnly = validateBookingRequest({
    userId: 5,
    payload: {
      trail_id: 10,
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      group_size: 2,
      include_insurance: false,
      climbers: [
        { ...baseClimbers[0], age: 15 },
        { ...baseClimbers[1], age: 16 },
      ],
    },
    mountain: sampleMountain,
    trail: sampleTrail,
    overrides: [],
    existingBookings: [],
    todayISO: '2026-12-08',
  });
  assert.equal(minorsOnly.valid, false);
  assert.match(minorsOnly.error ?? '', /pendaki dewasa/i);

  // Overlapping user booking -> rejected
  const overlapRes = validateBookingRequest({
    userId: 2,
    payload: {
      trail_id: 10,
      start_date: '2026-12-11',
      end_date: '2026-12-12',
      group_size: 2,
      include_insurance: false,
      climbers: baseClimbers,
    },
    mountain: sampleMountain,
    trail: sampleTrail,
    overrides: [],
    existingBookings: [sampleBooking],
    todayISO: '2026-12-08',
  });
  assert.equal(overlapRes.valid, false);
  assert.match(overlapRes.error ?? '', /rentang tanggal tersebut/i);

  // Quota exceeded -> rejected
  const quotaExceeded = validateBookingRequest({
    userId: 9,
    payload: {
      trail_id: 10,
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      group_size: 6,
      include_insurance: false,
      climbers: Array.from({ length: 6 }, (_, idx) => ({
        ...baseClimbers[0],
        name: `Pendaki ${idx + 1}`,
      })),
    },
    mountain: sampleMountain,
    trail: { ...sampleTrail, daily_quota: 8 },
    overrides: [],
    existingBookings: [sampleBooking], // 4 used, 4 left < 6 needed
    todayISO: '2026-12-08',
  });
  assert.equal(quotaExceeded.valid, false);
  assert.match(quotaExceeded.error ?? '', /Kuota pada tanggal/i);
});

test('validateCheckInRequest & validateCheckOutRequest enforce payment, date window, and chronology', () => {
  const unpaidCheckin = validateCheckInRequest({
    booking: { ...sampleBooking, payment_status: 'pending', status: 'menunggu_bayar' },
    actualCount: 4,
    todayISO: '2026-12-10',
  });
  assert.equal(unpaidCheckin.valid, false);

  const earlyCheckin = validateCheckInRequest({
    booking: sampleBooking,
    actualCount: 4,
    todayISO: '2026-12-09',
  });
  assert.equal(earlyCheckin.valid, false);

  const validCheckin = validateCheckInRequest({
    booking: sampleBooking,
    actualCount: 3,
    todayISO: '2026-12-10',
  });
  assert.equal(validCheckin.valid, true);

  const activeCheckin: Checkin = {
    id: 1,
    booking_id: 100,
    checkin_time: '2026-12-10T07:00:00.000Z',
    checkout_time: null,
    actual_count: 3,
    status: 'belum_turun',
  };

  const invalidCheckout = validateCheckOutRequest({
    booking: { ...sampleBooking, status: 'sedang_mendaki' },
    checkin: activeCheckin,
    checkoutTimeISO: '2026-12-10T06:00:00.000Z',
  });
  assert.equal(invalidCheckout.valid, false);

  const validCheckout = validateCheckOutRequest({
    booking: { ...sampleBooking, status: 'sedang_mendaki' },
    checkin: activeCheckin,
    checkoutTimeISO: '2026-12-11T15:00:00.000Z',
  });
  assert.equal(validCheckout.valid, true);

  assert.equal(
    isBookingOverdue({ ...sampleBooking, status: 'sedang_mendaki' }, '2026-12-12'),
    true
  );
  assert.equal(
    isBookingOverdue({ ...sampleBooking, status: 'sedang_mendaki' }, '2026-12-11'),
    false
  );
});

test('price calculation and Indonesian formatters', () => {
  const price = calculateBookingPrice({
    ticketPrice: 35000,
    groupSize: 3,
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    includeInsurance: true,
  });
  assert.equal(price.days, 2);
  assert.equal(price.basePrice, 210000);
  assert.equal(price.insuranceFee, 90000);
  assert.equal(price.totalPrice, 300000);

  assert.match(formatRupiah(300000), /300\.000/);
  assert.equal(formatTanggalID('2026-12-08'), '8 Des 2026');
  assert.equal(
    calculateTrailQuotaRange({
      trail: sampleTrail,
      startDate: '2026-12-10',
      endDate: '2026-12-12',
      overrides: [],
      bookings: [],
    }).length,
    3
  );
});
