import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessAdminTab, getAllowedAdminTabs, hasPermission, isManagerRole } from './permissions';
import {
  calculateReadinessStatus,
  createDefaultHealthAnswers,
  evaluateHealthLetterValidity,
} from './health';
import {
  buildDEMGrid,
  buildElevationProfile,
  estimateNaismithMinutes,
  evaluateUserGpsPosition,
  exportTrailToGPX,
  exportTrailToGeoJSON,
  haversineDistanceKm,
  parseImportedGeoFile,
} from './geo';
import { calculateDetailedTariff } from './tariff';
import {
  evaluateEcoTrackInspection,
  findActiveClosure,
  findBlacklistedClimbers,
  validateCheckInRequest,
} from './rules';
import type { Trail, TrailPoint } from '../types';

test('RBAC enforces two primary roles (pendaki & pengelola) with optional internal permission scoping', () => {
  assert.equal(isManagerRole('pendaki'), false);
  assert.equal(isManagerRole('pengelola'), true);
  assert.equal(isManagerRole('admin'), true);

  // Pendaki is blocked from all management tabs even if internal permissions array is injected
  assert.equal(canAccessAdminTab('pendaki', 'dashboard'), false);
  assert.equal(
    hasPermission({ role: 'pendaki', permissions: ['manage_settings', 'verify_health'] }, 'manage_settings'),
    false
  );

  // Pengelola has unified access to all 18 operational modules by default
  const allTabs = getAllowedAdminTabs('pengelola');
  assert.equal(allTabs.length, 18);
  assert.equal(canAccessAdminTab('pengelola', 'dashboard'), true);
  assert.equal(canAccessAdminTab('pengelola', 'incidents'), true);
  assert.equal(canAccessAdminTab('pengelola', 'health-verify'), true);
  assert.equal(canAccessAdminTab('pengelola', 'checkins'), true);
  assert.equal(canAccessAdminTab('pengelola', 'tariffs'), true);
  assert.equal(canAccessAdminTab('pengelola', 'settings'), true);
  assert.ok(allTabs.includes('audit'));

  // Optional internal permission scoping works within the single Pengelola role
  const scopedPengelola = {
    role: 'pengelola' as const,
    permissions: ['view_dashboard', 'verify_health', 'manage_bookings'],
  };
  assert.equal(canAccessAdminTab(scopedPengelola, 'health-verify'), true);
  assert.equal(canAccessAdminTab(scopedPengelola, 'settings'), false);
  assert.equal(hasPermission(scopedPengelola, 'manage_tariffs'), false);
});

test('Health screening engine computes HIJAU / KUNING / MERAH, letter expiry, and age <16/>60 rule', () => {
  const letterOk = evaluateHealthLetterValidity({
    issuedDate: '2026-12-06',
    climbStartDate: '2026-12-10',
    validityDays: 7,
  });
  assert.equal(letterOk.valid, true);

  const letterExpired = evaluateHealthLetterValidity({
    issuedDate: '2026-11-25',
    climbStartDate: '2026-12-10',
    validityDays: 7,
  });
  assert.equal(letterExpired.valid, false);

  const baseAnswers = createDefaultHealthAnswers();
  const hijau = calculateReadinessStatus({
    age: 25,
    heightCm: 170,
    weightKg: 65,
    bpSystolic: 118,
    bpDiastolic: 78,
    restingPulse: 70,
    answers: baseAnswers,
    healthLetterValid: true,
    guardianStatementConfirmed: false,
  });
  assert.equal(hijau.readiness, 'HIJAU');
  assert.equal(hijau.requiresGuardianStatement, false);

  const minorNeedsConsent = calculateReadinessStatus({
    age: 15,
    heightCm: 162,
    weightKg: 52,
    answers: baseAnswers,
    healthLetterValid: true,
    guardianStatementConfirmed: false,
  });
  assert.equal(minorNeedsConsent.requiresGuardianStatement, true);
  assert.equal(minorNeedsConsent.readiness, 'MERAH');

  const heartRisk = calculateReadinessStatus({
    age: 29,
    heightCm: 172,
    weightKg: 70,
    answers: { ...baseAnswers, q1_heart_disease: true },
    healthLetterValid: true,
    guardianStatementConfirmed: false,
  });
  assert.equal(heartRisk.readiness, 'MERAH');
});

test('Geo intelligence builds elevation profile, Naismith ETA, DEM grid, GPX round-trip, and off-trail detection', () => {
  const trail: Trail = {
    id: 1,
    mountain_id: 1,
    name: 'Via Cibodas',
    distance_km: 10.5,
    est_duration_hours: 7,
    difficulty: 'sedang',
    status: 'buka',
    daily_quota: 200,
    notes: 'Jalur utama',
  };

  const points: TrailPoint[] = [
    { id: 1, trail_id: 1, name: 'Basecamp', type: 'basecamp', altitude: 1350, order_no: 1, notes: '', lat: -6.7385, lng: 107.0052 },
    { id: 2, trail_id: 1, name: 'Pos 1', type: 'pos', altitude: 1800, order_no: 2, notes: '', lat: -6.7520, lng: 106.9940 },
    { id: 3, trail_id: 1, name: 'Puncak', type: 'puncak', altitude: 2958, order_no: 3, notes: '', lat: -6.7888, lng: 106.9825 },
  ];

  const dist = haversineDistanceKm(points[0].lat, points[0].lng, points[2].lat, points[2].lng);
  assert.ok(dist > 4 && dist < 8);
  assert.ok(estimateNaismithMinutes(5, 800, 0) > 100);

  const summary = buildElevationProfile(points, trail);
  assert.equal(summary.profile.length, 3);
  assert.equal(summary.totalAscentM, 1608);
  assert.ok(summary.maxSlopePct > 0);

  const dem = buildDEMGrid(points, 16, 1);
  assert.equal(dem.elevations.length, 16);
  assert.equal(dem.elevations[0].length, 16);

  const gpx = exportTrailToGPX(trail, 'Gunung Gede', points);
  assert.match(gpx, /<wpt /);
  const parsed = parseImportedGeoFile('gede.gpx', gpx);
  assert.equal(parsed.points.length, 3);
  assert.equal(parsed.path.length, 3);

  const geojsonStr = exportTrailToGeoJSON(trail, 'Gunung Gede', points);
  const parsedJson = parseImportedGeoFile('gede.geojson', geojsonStr);
  assert.equal(parsedJson.points.length, 3);

  const onTrail = evaluateUserGpsPosition({ lat: -6.7521, lng: 106.9941, trail, points });
  assert.equal(onTrail.isOffTrail, false);

  const offTrail = evaluateUserGpsPosition({ lat: -6.7100, lng: 106.9100, trail, points });
  assert.equal(offTrail.isOffTrail, true);
});

test('Multi-component tariff engine calculates WNI/WNA, camping, weekday/weekend, insurance, and guide', () => {
  const res = calculateDetailedTariff({
    mountainId: 1,
    trailId: 1,
    baseTicketPrice: 20000,
    startDate: '2026-12-10',
    endDate: '2026-12-11', // 2 days, 1 night
    groupSize: 2,
    climbers: [{ nationality: 'WNI' }, { nationality: 'WNI' }],
    includeInsurance: false,
    needGuide: false,
  });
  // Example simulation: Rp20k/org/hari * 2 * 2 + camping 5k * 2 * 1 night = 90k
  assert.equal(res.days, 2);
  assert.equal(res.nights, 1);
  assert.equal(res.totalPrice, 90000);

  const wnaRes = calculateDetailedTariff({
    mountainId: 4,
    trailId: 7,
    baseTicketPrice: 50000,
    startDate: '2026-12-12', // Saturday
    endDate: '2026-12-13', // Sunday
    groupSize: 2,
    climbers: [{ nationality: 'WNI' }, { nationality: 'WNA' }],
    includeInsurance: true,
    needGuide: true,
    guideRatio: 5,
  });
  assert.equal(wnaRes.wnaCount, 1);
  assert.equal(wnaRes.guideCount, 1);
  assert.ok(wnaRes.totalPrice > res.totalPrice);
});

test('Blacklist, trail closure, health gate on check-in, and EcoTrack inspection rules work correctly', () => {
  const match = findBlacklistedClimbers(
    [{ name: 'Pelanggar', id_number: '3201000000000999' }],
    [
      {
        id: 1,
        id_number: '3201000000000999',
        name: 'Pelanggar',
        reason: 'Buang sampah liar',
        violation_type: 'sampah',
        active: true,
        start_date: '2026-01-01',
        created_by: 'Admin',
      },
    ],
    '2026-12-08'
  );
  assert.ok(match);

  const closure = findActiveClosure({
    mountainId: 1,
    trailId: 2,
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    closures: [
      {
        id: 1,
        mountain_id: 1,
        trail_id: null,
        reason: 'Badai kawah',
        closure_type: 'penuh',
        start_date: '2026-12-09',
        end_date: '2026-12-15',
        active: true,
        created_by: 'SAR',
      },
    ],
  });
  assert.ok(closure);

  const blockedCheckin = validateCheckInRequest({
    booking: {
      id: 50,
      user_id: 2,
      trail_id: 1,
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      group_size: 2,
      total_price: 100000,
      payment_status: 'lunas',
      booking_code: 'SMK-GD-50',
      status: 'lunas',
      created_at: '2026-12-08T08:00:00Z',
    },
    actualCount: 2,
    todayISO: '2026-12-10',
    healthDeclarations: [
      {
        id: 1,
        booking_id: 50,
        climber_index: 0,
        climber_name: 'Nadia',
        climber_age: 24,
        height_cm: 165,
        weight_kg: 55,
        bmi: 20.2,
        answers: createDefaultHealthAnswers(),
        readiness: 'HIJAU',
        readiness_reasons: ['OK'],
        requires_guardian_statement: false,
        guardian_statement_confirmed: false,
        consent_given: true,
        digital_signature: 'Nadia',
        signed_at: '2026-12-08T08:00:00Z',
        verify_status: 'menunggu',
      },
    ],
  });
  assert.equal(blockedCheckin.valid, false);

  const eco = evaluateEcoTrackInspection([
    { category: 'botol_minuman', label: 'Botol Minum', qty_up: 4, qty_down: 3 },
    { category: 'trash_bag', label: 'Trash Bag', qty_up: 2, qty_down: 2 },
  ]);
  assert.equal(eco.hasDiscrepancy, true);
  assert.equal(eco.recommendedStatus, 'Ada ketidaksesuaian');
});
