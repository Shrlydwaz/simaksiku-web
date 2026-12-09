import { CONFIG } from '../config';
import type {
  Announcement,
  AppNotification,
  AuditLog,
  BlacklistEntry,
  Booking,
  BookingGuide,
  BriefingRecord,
  Checkin,
  Climber,
  CreateBookingPayload,
  DailyQuotaInfo,
  ElevationDataset,
  Guide,
  HealthDeclaration,
  HealthDocument,
  HealthVerifyStatus,
  Incident,
  Mountain,
  PaymentTransaction,
  QuotaOverride,
  RefundRecord,
  ReportSummary,
  Review,
  SystemSettings,
  TariffCalculationResult,
  TariffComponent,
  TariffRule,
  Trail,
  TrailClosure,
  TrailConditionReport,
  TrailPoint,
  TrailSegment,
  TrashDeclaration,
  User,
  WasteChecklistItem,
} from '../types';
import { DEFAULT_WASTE_CATEGORIES, createInitialMockData } from './mockData';
import {
  addDaysISO,
  calculateTrailQuotaRange,
  isBookingExpired,
  toISODate,
} from './quota';
import {
  evaluateEcoTrackInspection,
  isBookingOverdue,
  validateBookingRequest,
  validateCheckInRequest,
  validateCheckOutRequest,
  validateRescheduleRequest,
} from './rules';
import { calculateDetailedTariff } from './tariff';
import { hasPermission, isManagerRole, type Permission } from './permissions';
import { buildElevationProfile, parseImportedGeoFile } from './geo';

let authToken: string | null = null;
let mockDb = createInitialMockData();
let currentMockUserId: number | null = null;
let unauthorizedHandler: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function clearAuthSession() {
  authToken = null;
  currentMockUserId = null;
}

function generateBookingCode(mountainId: number, idNum: number): string {
  const prefixes: Record<number, string> = {
    1: 'GD',
    2: 'MB',
    3: 'SM',
    4: 'RJ',
    5: 'PR',
    6: 'KR',
  };
  const code = prefixes[mountainId] ?? 'GN';
  return `SMK-${code}-${2600 + idNum}`;
}

function nextId<T extends { id: number }>(items: T[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

function sweepExpiredMockBookings() {
  const nowMs = Date.now();
  mockDb.bookings = mockDb.bookings.map((b) => {
    if (b.status === 'menunggu_bayar' && isBookingExpired(b, nowMs)) {
      const txIdx = mockDb.paymentTransactions.findIndex((t) => t.booking_id === b.id);
      if (txIdx >= 0) {
        mockDb.paymentTransactions[txIdx] = {
          ...mockDb.paymentTransactions[txIdx],
          status: 'kedaluwarsa',
        };
      }
      return { ...b, status: 'dibatalkan', payment_status: 'expired' };
    }
    return b;
  });
}

function sanitizeUser(u: User): User {
  const { password: _pw, ...rest } = u;
  return rest;
}

function requireMockUser(requirement?: 'manager' | 'admin' | Permission): User {
  if (!authToken || currentMockUserId === null) {
    if (unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(401, 'Sesi berakhir atau Anda belum masuk. Silakan login kembali.');
  }
  const user = mockDb.users.find((u) => u.id === currentMockUserId);
  if (!user) {
    if (unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(401, 'Akun tidak ditemukan.');
  }
  if (requirement === 'manager' || requirement === 'admin') {
    if (!isManagerRole(user.role)) {
      throw new ApiError(403, 'Akses ditolak. Halaman ini khusus Pengelola.');
    }
  } else if (requirement) {
    if (!hasPermission(user, requirement)) {
      throw new ApiError(403, 'Akses ditolak. Akun Anda tidak memiliki kewenangan internal untuk aksi ini.');
    }
  }
  return sanitizeUser(user);
}

function appendAuditLog(actor: User, action: string, targetType: string, targetId: string, detail: string) {
  mockDb.auditLogs.unshift({
    id: nextId(mockDb.auditLogs),
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    action,
    target_type: targetType,
    target_id: targetId,
    detail,
    created_at: new Date().toISOString(),
  });
}

function addNotification(
  userId: number | null,
  title: string,
  message: string,
  category: AppNotification['category']
) {
  mockDb.notifications.unshift({
    id: nextId(mockDb.notifications),
    user_id: userId,
    title,
    message,
    category,
    read: false,
    created_at: new Date().toISOString(),
  });
}

const EXTRA_MOUNTAINS = [
  {
    id: 3,
    name: 'Gunung Merbabu',
    location: 'Magelang & Boyolali, Jawa Tengah',
    province: 'Jawa Tengah',
    elevation_mdpl: 3145,
    height_mdpl: 3145,
    difficulty: 'sedang',
    beginner_friendly: false,
    ticket_price: 25000,
    description: 'Savana luas dan pemandangan deretan gunung Jawa Tengah seperti Merapi, Sumbing, dan Sindoro.',
    status: 'buka',
  },
  {
    id: 4,
    name: 'Gunung Semeru',
    location: 'Lumajang & Malang, Jawa Timur',
    province: 'Jawa Timur',
    elevation_mdpl: 3676,
    height_mdpl: 3676,
    difficulty: 'sulit',
    beginner_friendly: false,
    ticket_price: 30000,
    description: 'Puncak tertinggi di Pulau Jawa dengan Danau Ranu Kumbolo dan trek berpasir menuju Mahameru.',
    status: 'buka',
  },
  {
    id: 5,
    name: 'Gunung Rinjani',
    location: 'Lombok, Nusa Tenggara Barat',
    province: 'Nusa Tenggara Barat',
    elevation_mdpl: 3726,
    height_mdpl: 3726,
    difficulty: 'sulit',
    beginner_friendly: false,
    ticket_price: 50000,
    description: 'Gunung vulkanik ikonik dengan kaldera luas dan Danau Segara Anak.',
    status: 'buka',
  },
  {
    id: 6,
    name: 'Gunung Kerinci',
    location: 'Kerinci, Jambi & Sumatera Barat',
    province: 'Jambi',
    elevation_mdpl: 3805,
    height_mdpl: 3805,
    difficulty: 'sulit',
    beginner_friendly: false,
    ticket_price: 35000,
    description: 'Gunung api tertinggi di Indonesia di kawasan Taman Nasional Kerinci Seblat.',
    status: 'buka',
  },
] as unknown as Mountain[];

const EXTRA_TRAILS = [
  {
    id: 3,
    mountain_id: 3,
    name: 'Jalur Selo',
    difficulty: 'Sedang',
    daily_quota: 120,
    est_duration_hours: 8,
    distance_km: 9.5,
    has_water_source: true,
    status: 'buka',
    description: 'Jalur populer menuju puncak dan sabana Gunung Merbabu via Selo.',
  },
  {
    id: 4,
    mountain_id: 4,
    name: 'Jalur Ranu Pane',
    difficulty: 'Sulit',
    daily_quota: 100,
    est_duration_hours: 12,
    distance_km: 14.5,
    has_water_source: true,
    status: 'buka',
    description: 'Jalur klasik menuju Ranu Kumbolo, Kalimati, dan puncak Semeru.',
  },
  {
    id: 5,
    mountain_id: 5,
    name: 'Jalur Sembalun',
    difficulty: 'Sulit',
    daily_quota: 100,
    est_duration_hours: 10,
    distance_km: 12.0,
    has_water_source: true,
    status: 'buka',
    description: 'Jalur padang savana luas menuju Plawangan Sembalun dan puncak Rinjani.',
  },
  {
    id: 6,
    mountain_id: 6,
    name: 'Jalur Kersik Tuo',
    difficulty: 'Sulit',
    daily_quota: 80,
    est_duration_hours: 11,
    distance_km: 13.0,
    has_water_source: false,
    status: 'buka',
    description: 'Jalur utama pendakian Gunung Kerinci melewati hutan lumut dan shelter 1-3.',
  },
] as unknown as Trail[];

function mergeExtraMountains(list: Mountain[]): Mountain[] {
  const existingIds = new Set(list.map((m) => m.id));
  const existingNames = new Set(list.map((m) => m.name.trim().toLowerCase()));
  const extras = EXTRA_MOUNTAINS.filter(
    (m) => !existingIds.has(m.id) && !existingNames.has(m.name.trim().toLowerCase())
  );
  return [...list, ...extras];
}

function mergeExtraTrails(list: Trail[], mountainId?: number): Trail[] {
  const existingIds = new Set(list.map((t) => t.id));
  const extras = EXTRA_TRAILS.filter((t) => !existingIds.has(t.id));
  const merged = [...list, ...extras];
  return mountainId ? merged.filter((t) => t.mountain_id === mountainId) : merged;
}

function normalizeMountainFields<T>(item: T): T {
  if (!item || typeof item !== 'object') return item;
  if (Array.isArray(item)) {
    return item.map((el) => normalizeMountainFields(el)) as unknown as T;
  }
  const obj = item as Record<string, any>;
  if (obj.elevation_mdpl !== undefined && obj.height_mdpl === undefined) {
    obj.height_mdpl = Number(obj.elevation_mdpl) || 0;
  } else if (obj.height_mdpl !== undefined && obj.elevation_mdpl === undefined) {
    obj.elevation_mdpl = Number(obj.height_mdpl) || 0;
  } else if ('elevation_mdpl' in obj || 'height_mdpl' in obj) {
    const val = Number(obj.height_mdpl ?? obj.elevation_mdpl) || 0;
    obj.height_mdpl = val;
    obj.elevation_mdpl = val;
  }

  if ('name' in obj && ('elevation_mdpl' in obj || 'height_mdpl' in obj || 'status' in obj)) {
    if (!obj.province) {
      obj.province =
        typeof obj.location === 'string' && obj.location.includes(',')
          ? obj.location.split(',').pop()!.trim()
          : obj.location || 'Indonesia';
    }
    if (!obj.difficulty) {
      obj.difficulty = 'sedang';
    }
    if (obj.beginner_friendly === undefined) {
      obj.beginner_friendly = (Number(obj.height_mdpl) || 0) < 2800;
    }
    if (obj.ticket_price === undefined || Number.isNaN(Number(obj.ticket_price))) {
      obj.ticket_price = 25000;
    } else {
      obj.ticket_price = Number(obj.ticket_price) || 0;
    }
  }

  if ('mountain_id' in obj && 'daily_quota' in obj) {
    if (obj.est_duration_hours === undefined || Number.isNaN(Number(obj.est_duration_hours))) {
      obj.est_duration_hours = 6;
    }
    if (obj.distance_km === undefined || Number.isNaN(Number(obj.distance_km))) {
      obj.distance_km = 8;
    }
    if (obj.has_water_source === undefined) {
      obj.has_water_source = true;
    }
  }

  if ('trail_id' in obj && ('remaining_quota' in obj || 'remaining' in obj)) {
    const rem = Number(obj.remaining ?? obj.remaining_quota) || 0;
    obj.remaining = rem;
    obj.remaining_quota = rem;
  }

  return obj as T;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
      ...options,
      headers,
      mode: 'cors',
    });
  } catch {
    throw new ApiError(0, 'Gagal terhubung ke server API. Periksa koneksi internet Anda.');
  }

  let body: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    body = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const serverMsg =
      body && typeof body === 'object' && 'message' in body && typeof (body as { message: unknown }).message === 'string'
        ? (body as { message: string }).message
        : null;

    if (response.status === 401) {
      clearAuthSession();
      if (unauthorizedHandler) unauthorizedHandler();
      throw new ApiError(401, serverMsg || 'Sesi Anda telah berakhir. Silakan masuk kembali.');
    }
    if (response.status === 403) {
      throw new ApiError(403, serverMsg || 'Anda tidak memiliki izin untuk aksi ini.');
    }
    if (response.status === 409) {
      throw new ApiError(409, serverMsg || 'Terjadi konflik data atau kuota sudah habis.');
    }
    if (response.status >= 500) {
      throw new ApiError(response.status, serverMsg || 'Terjadi gangguan pada server. Coba beberapa saat lagi.');
    }
    throw new ApiError(response.status, serverMsg || `Permintaan gagal (kode ${response.status}).`);
  }

  return normalizeMountainFields(body) as T;
}

// ==================== AUTH ====================

export async function login(email: string, password: string): Promise<{ token: string; user: User }> {
  if (!CONFIG.USE_MOCK) {
    const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    authToken = res.token;
    return res;
  }

  const normalized = email.trim().toLowerCase();
  const matchedUser =
    mockDb.users.find((u) => u.email.toLowerCase() === normalized) ||
    (normalized === 'admin@simaksiku.id' && password === 'admin123'
      ? mockDb.users.find((u) => u.id === 1)
      : undefined);
  if (
    !matchedUser ||
    (matchedUser.email.toLowerCase() === normalized && matchedUser.password !== password)
  ) {
    throw new ApiError(401, 'Email atau kata sandi salah.');
  }
  authToken = `mock-token-${matchedUser.id}-${Date.now()}`;
  currentMockUserId = matchedUser.id;
  return { token: authToken, user: sanitizeUser(matchedUser) };
}

export async function register(payload: {
  name: string;
  email: string;
  password: string;
  phone: string;
  emergency_contact: string;
  nationality?: 'WNI' | 'WNA';
  province?: string;
}): Promise<{ token: string; user: User }> {
  if (!CONFIG.USE_MOCK) {
    const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    authToken = res.token;
    return res;
  }

  if (!payload.name.trim() || !payload.email.trim() || !payload.password.trim()) {
    throw new ApiError(400, 'Nama, email, dan kata sandi wajib diisi.');
  }
  if (mockDb.users.some((u) => u.email.toLowerCase() === payload.email.trim().toLowerCase())) {
    throw new ApiError(409, 'Email sudah terdaftar. Gunakan email lain atau masuk.');
  }

  const created: User = {
    id: nextId(mockDb.users),
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    phone: payload.phone.trim(),
    emergency_contact: payload.emergency_contact.trim(),
    role: 'pendaki',
    nationality: payload.nationality ?? 'WNI',
    province: payload.province ?? 'DKI Jakarta',
  };
  mockDb.users.push(created);
  authToken = `mock-token-${created.id}-${Date.now()}`;
  currentMockUserId = created.id;
  return { token: authToken, user: sanitizeUser(created) };
}

export async function getMe(): Promise<User> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<User>('/auth/me');
  }
  return requireMockUser();
}

export async function logout(): Promise<void> {
  clearAuthSession();
}

export async function updateProfile(payload: {
  name: string;
  phone: string;
  emergency_contact: string;
  nationality?: 'WNI' | 'WNA';
  province?: string;
  saved_gear_checklist?: string[];
}): Promise<User> {
  if (!CONFIG.USE_MOCK) {
    const id = (await getMe()).id;
    return apiFetch<User>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  const me = requireMockUser();
  if (!payload.name.trim() || !payload.phone.trim() || !payload.emergency_contact.trim()) {
    throw new ApiError(400, 'Nama, nomor telepon, dan kontak darurat wajib diisi.');
  }
  const idx = mockDb.users.findIndex((u) => u.id === me.id);
  if (idx === -1) throw new ApiError(404, 'Pengguna tidak ditemukan.');
  mockDb.users[idx] = {
    ...mockDb.users[idx],
    name: payload.name.trim(),
    phone: payload.phone.trim(),
    emergency_contact: payload.emergency_contact.trim(),
    nationality: payload.nationality ?? mockDb.users[idx].nationality,
    province: payload.province ?? mockDb.users[idx].province,
    saved_gear_checklist: payload.saved_gear_checklist ?? mockDb.users[idx].saved_gear_checklist,
  };
  return sanitizeUser(mockDb.users[idx]);
}

// ==================== MOUNTAINS ====================

export async function getMountains(): Promise<Mountain[]> {
  if (!CONFIG.USE_MOCK) {
    const list = await apiFetch<Mountain[]>('/mountains');
    return mergeExtraMountains(list);
  }
  return [...mockDb.mountains];
}

export async function getMountainById(id: number): Promise<Mountain> {
  if (!CONFIG.USE_MOCK) {
    try {
      return await apiFetch<Mountain>(`/mountains/${id}`);
    } catch {
      const extra = EXTRA_MOUNTAINS.find((m) => m.id === id);
      if (extra) return { ...extra };
      throw new ApiError(404, 'Data gunung tidak ditemukan.');
    }
  }
  const found = mockDb.mountains.find((m) => m.id === id);
  if (!found) throw new ApiError(404, 'Data gunung tidak ditemukan.');
  return { ...found };
}

export async function createMountain(data: Omit<Mountain, 'id'>): Promise<Mountain> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Mountain>('/mountains', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const created: Mountain = { ...data, id: nextId(mockDb.mountains) };
  mockDb.mountains.push(created);
  appendAuditLog(actor, 'CREATE_MOUNTAIN', 'mountain', String(created.id), `Menambah ${created.name}`);
  return { ...created };
}

export async function updateMountain(id: number, data: Partial<Mountain>): Promise<Mountain> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Mountain>(`/mountains/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const idx = mockDb.mountains.findIndex((m) => m.id === id);
  if (idx === -1) throw new ApiError(404, 'Gunung tidak ditemukan.');
  mockDb.mountains[idx] = { ...mockDb.mountains[idx], ...data, id };
  appendAuditLog(actor, 'UPDATE_MOUNTAIN', 'mountain', String(id), `Memperbarui ${mockDb.mountains[idx].name}`);
  return { ...mockDb.mountains[idx] };
}

export async function deleteMountain(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/mountains/${id}`, { method: 'DELETE' });
    return;
  }
  const actor = requireMockUser('manage_master_geo');
  const target = mockDb.mountains.find((m) => m.id === id);
  mockDb.mountains = mockDb.mountains.filter((m) => m.id !== id);
  const removedTrailIds = mockDb.trails.filter((t) => t.mountain_id === id).map((t) => t.id);
  mockDb.trails = mockDb.trails.filter((t) => t.mountain_id !== id);
  mockDb.trailPoints = mockDb.trailPoints.filter((p) => !removedTrailIds.includes(p.trail_id));
  appendAuditLog(actor, 'DELETE_MOUNTAIN', 'mountain', String(id), `Menghapus ${target?.name ?? id}`);
}

// ==================== TRAILS & GEO ====================

export async function getTrails(mountainId?: number): Promise<Trail[]> {
  if (!CONFIG.USE_MOCK) {
    const list = await apiFetch<Trail[]>('/trails');
    return mergeExtraTrails(list, mountainId);
  }
  return mountainId
    ? mockDb.trails.filter((t) => t.mountain_id === mountainId)
    : [...mockDb.trails];
}

export async function getTrailById(id: number): Promise<Trail> {
  if (!CONFIG.USE_MOCK) return apiFetch<Trail>(`/trails/${id}`);
  const found = mockDb.trails.find((t) => t.id === id);
  if (!found) throw new ApiError(404, 'Jalur pendakian tidak ditemukan.');
  return { ...found };
}

export async function createTrail(data: Omit<Trail, 'id'>): Promise<Trail> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Trail>('/trails', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const created: Trail = { ...data, id: nextId(mockDb.trails) };
  mockDb.trails.push(created);
  appendAuditLog(actor, 'CREATE_TRAIL', 'trail', String(created.id), `Menambah jalur ${created.name}`);
  return { ...created };
}

export async function updateTrail(id: number, data: Partial<Trail>): Promise<Trail> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Trail>(`/trails/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const idx = mockDb.trails.findIndex((t) => t.id === id);
  if (idx === -1) throw new ApiError(404, 'Jalur tidak ditemukan.');
  mockDb.trails[idx] = { ...mockDb.trails[idx], ...data, id };
  appendAuditLog(actor, 'UPDATE_TRAIL', 'trail', String(id), `Memperbarui jalur ${mockDb.trails[idx].name}`);
  return { ...mockDb.trails[idx] };
}

export async function deleteTrail(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/trails/${id}`, { method: 'DELETE' });
    return;
  }
  const actor = requireMockUser('manage_master_geo');
  mockDb.trails = mockDb.trails.filter((t) => t.id !== id);
  mockDb.trailPoints = mockDb.trailPoints.filter((p) => p.trail_id !== id);
  mockDb.trailSegments = mockDb.trailSegments.filter((s) => s.trail_id !== id);
  appendAuditLog(actor, 'DELETE_TRAIL', 'trail', String(id), `Menghapus jalur #${id}`);
}

export async function getTrailPoints(trailId?: number): Promise<TrailPoint[]> {
  if (!CONFIG.USE_MOCK) {
    const query = trailId ? `?trail_id=${trailId}` : '';
    return apiFetch<TrailPoint[]>(`/trail-points${query}`);
  }
  const list = trailId
    ? mockDb.trailPoints.filter((p) => p.trail_id === trailId)
    : [...mockDb.trailPoints];
  return list.sort((a, b) => a.order_no - b.order_no);
}

export async function createTrailPoint(data: Omit<TrailPoint, 'id'>): Promise<TrailPoint> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TrailPoint>('/trail-points', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const created: TrailPoint = { ...data, id: nextId(mockDb.trailPoints) };
  mockDb.trailPoints.push(created);
  appendAuditLog(actor, 'CREATE_TRAIL_POINT', 'trail_point', String(created.id), `Menambah titik ${created.name}`);
  return { ...created };
}

export async function updateTrailPoint(id: number, data: Partial<TrailPoint>): Promise<TrailPoint> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TrailPoint>(`/trail-points/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_master_geo');
  const idx = mockDb.trailPoints.findIndex((p) => p.id === id);
  if (idx === -1) throw new ApiError(404, 'Pos jalur tidak ditemukan.');
  mockDb.trailPoints[idx] = { ...mockDb.trailPoints[idx], ...data, id };
  appendAuditLog(actor, 'UPDATE_TRAIL_POINT', 'trail_point', String(id), `Memperbarui titik ${mockDb.trailPoints[idx].name}`);
  return { ...mockDb.trailPoints[idx] };
}

export async function deleteTrailPoint(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/trail-points/${id}`, { method: 'DELETE' });
    return;
  }
  const actor = requireMockUser('manage_master_geo');
  mockDb.trailPoints = mockDb.trailPoints.filter((p) => p.id !== id);
  appendAuditLog(actor, 'DELETE_TRAIL_POINT', 'trail_point', String(id), `Menghapus titik #${id}`);
}

export async function getTrailSegments(trailId?: number): Promise<TrailSegment[]> {
  if (!CONFIG.USE_MOCK) {
    const query = trailId ? `?trail_id=${trailId}` : '';
    return apiFetch<TrailSegment[]>(`/trail-segments${query}`);
  }
  return trailId
    ? mockDb.trailSegments.filter((s) => s.trail_id === trailId)
    : [...mockDb.trailSegments];
}

export async function saveTrailSegment(data: Omit<TrailSegment, 'id'> & { id?: number }): Promise<TrailSegment> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TrailSegment>(data.id ? `/trail-segments/${data.id}` : '/trail-segments', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_master_geo');
  if (data.id) {
    const idx = mockDb.trailSegments.findIndex((s) => s.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Segmen jalur tidak ditemukan.');
    mockDb.trailSegments[idx] = { ...mockDb.trailSegments[idx], ...data, id: data.id };
    appendAuditLog(actor, 'UPDATE_TRAIL_SEGMENT', 'trail_segment', String(data.id), `Update segmen jalur #${data.trail_id}`);
    return { ...mockDb.trailSegments[idx] };
  }
  const created: TrailSegment = { ...data, id: nextId(mockDb.trailSegments) };
  mockDb.trailSegments.push(created);
  appendAuditLog(actor, 'CREATE_TRAIL_SEGMENT', 'trail_segment', String(created.id), `Tambah segmen jalur #${data.trail_id}`);
  return { ...created };
}

export async function deleteTrailSegment(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/trail-segments/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_master_geo');
  mockDb.trailSegments = mockDb.trailSegments.filter((s) => s.id !== id);
}

export async function getElevationDatasets(trailId?: number): Promise<ElevationDataset[]> {
  if (!CONFIG.USE_MOCK) {
    const query = trailId ? `?trail_id=${trailId}` : '';
    return apiFetch<ElevationDataset[]>(`/elevation-datasets${query}`);
  }
  return trailId
    ? mockDb.elevationDatasets.filter((d) => d.trail_id === trailId)
    : [...mockDb.elevationDatasets];
}

export async function saveElevationDataset(data: Omit<ElevationDataset, 'id'> & { id?: number }): Promise<ElevationDataset> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<ElevationDataset>(data.id ? `/elevation-datasets/${data.id}` : '/elevation-datasets', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_master_geo');
  if (data.id) {
    const idx = mockDb.elevationDatasets.findIndex((d) => d.id === data.id);
    if (idx >= 0) {
      mockDb.elevationDatasets[idx] = { ...mockDb.elevationDatasets[idx], ...data, id: data.id };
      appendAuditLog(actor, 'UPDATE_DEM', 'elevation_dataset', String(data.id), data.source_name);
      return { ...mockDb.elevationDatasets[idx] };
    }
  }
  const created: ElevationDataset = { ...data, id: nextId(mockDb.elevationDatasets) };
  mockDb.elevationDatasets.push(created);
  appendAuditLog(actor, 'CREATE_DEM', 'elevation_dataset', String(created.id), data.source_name);
  return { ...created };
}

export async function importTrailGeoFile(
  trailId: number,
  filename: string,
  content: string
): Promise<{ trail: Trail; importedPoints: number; importedPathVertices: number }> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch(`/trails/${trailId}/import-geo`, {
      method: 'POST',
      body: JSON.stringify({ filename, content }),
    });
  }
  const actor = requireMockUser('manage_master_geo');
  const idx = mockDb.trails.findIndex((t) => t.id === trailId);
  if (idx === -1) throw new ApiError(404, 'Jalur tidak ditemukan.');

  const parsed = parseImportedGeoFile(filename, content);
  if (parsed.path.length === 0 && parsed.points.length === 0) {
    throw new ApiError(400, 'File GPX/GeoJSON tidak berisi titik atau koordinat jalur yang valid.');
  }

  let addedPoints = 0;
  const existingMaxOrder = mockDb.trailPoints
    .filter((p) => p.trail_id === trailId)
    .reduce((m, p) => Math.max(m, p.order_no), 0);

  if (parsed.points.length > 0) {
    parsed.points.forEach((pt, i) => {
      const created: TrailPoint = {
        id: nextId(mockDb.trailPoints),
        trail_id: trailId,
        name: pt.name,
        type: i === 0 ? 'basecamp' : i === parsed.points.length - 1 ? 'puncak' : 'pos',
        altitude: pt.altitude,
        order_no: existingMaxOrder + i + 1,
        notes: pt.notes,
        lat: pt.lat,
        lng: pt.lng,
        water_availability: 'tidak',
        camp_capacity: 0,
        signal_status: 'lemah',
      };
      mockDb.trailPoints.push(created);
      addedPoints += 1;
    });
  }

  const ptsAfter = mockDb.trailPoints.filter((p) => p.trail_id === trailId);
  const elev = buildElevationProfile(ptsAfter, mockDb.trails[idx]);
  mockDb.trails[idx] = {
    ...mockDb.trails[idx],
    path_geojson: parsed.path.length >= 2 ? parsed.path : mockDb.trails[idx].path_geojson,
    total_ascent_m: elev.totalAscentM,
    total_descent_m: elev.totalDescentM,
  };

  appendAuditLog(
    actor,
    'IMPORT_GEO',
    'trail',
    String(trailId),
    `Impor ${filename}: ${addedPoints} titik, ${parsed.path.length} koordinat jalur`
  );
  return {
    trail: { ...mockDb.trails[idx] },
    importedPoints: addedPoints,
    importedPathVertices: parsed.path.length,
  };
}

// ==================== QUOTA & OVERRIDES ====================

export async function getQuota(trailId: number, start: string, end: string): Promise<DailyQuotaInfo[]> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<DailyQuotaInfo[]>(
      `/quota?trail_id=${trailId}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    );
  }
  sweepExpiredMockBookings();
  const trail = mockDb.trails.find((t) => t.id === trailId);
  if (!trail) throw new ApiError(404, 'Jalur tidak ditemukan.');
  const mountain = mockDb.mountains.find((m) => m.id === trail.mountain_id);
  return calculateTrailQuotaRange({
    trail,
    startDate: start,
    endDate: end,
    overrides: mockDb.quotaOverrides,
    bookings: mockDb.bookings,
    mountainStatus: mountain?.status ?? 'buka',
  });
}

export async function getQuotaOverrides(trailId?: number): Promise<QuotaOverride[]> {
  if (!CONFIG.USE_MOCK) {
    const query = trailId ? `?trail_id=${trailId}` : '';
    return apiFetch<QuotaOverride[]>(`/quota-overrides${query}`);
  }
  requireMockUser('manage_quota');
  return trailId
    ? mockDb.quotaOverrides.filter((o) => o.trail_id === trailId)
    : [...mockDb.quotaOverrides];
}

export async function upsertQuotaOverride(data: Omit<QuotaOverride, 'id'>): Promise<QuotaOverride> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<QuotaOverride>('/quota-overrides', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_quota');
  const idx = mockDb.quotaOverrides.findIndex(
    (o) => o.trail_id === data.trail_id && o.date === data.date
  );
  if (idx >= 0) {
    mockDb.quotaOverrides[idx] = { ...mockDb.quotaOverrides[idx], ...data };
    appendAuditLog(actor, 'UPDATE_QUOTA_OVERRIDE', 'quota', `${data.trail_id}:${data.date}`, `Set kuota ${data.quota}`);
    return { ...mockDb.quotaOverrides[idx] };
  }
  const created: QuotaOverride = { ...data, id: nextId(mockDb.quotaOverrides) };
  mockDb.quotaOverrides.push(created);
  appendAuditLog(actor, 'CREATE_QUOTA_OVERRIDE', 'quota', `${data.trail_id}:${data.date}`, `Set kuota ${data.quota}`);
  return { ...created };
}

export async function deleteQuotaOverride(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/quota-overrides/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_quota');
  mockDb.quotaOverrides = mockDb.quotaOverrides.filter((o) => o.id !== id);
}

// ==================== TARIFFS & PAYMENTS ====================

export async function getTariffRules(mountainId?: number): Promise<TariffRule[]> {
  if (!CONFIG.USE_MOCK) {
    const query = mountainId ? `?mountain_id=${mountainId}` : '';
    return apiFetch<TariffRule[]>(`/tariff-rules${query}`);
  }
  return mountainId
    ? mockDb.tariffRules.filter((r) => r.mountain_id === mountainId)
    : [...mockDb.tariffRules];
}

export async function getTariffComponents(ruleId?: number): Promise<TariffComponent[]> {
  if (!CONFIG.USE_MOCK) {
    const query = ruleId ? `?rule_id=${ruleId}` : '';
    return apiFetch<TariffComponent[]>(`/tariff-components${query}`);
  }
  return ruleId
    ? mockDb.tariffComponents.filter((c) => c.rule_id === ruleId)
    : [...mockDb.tariffComponents];
}

export async function saveTariffRule(data: Omit<TariffRule, 'id'> & { id?: number }): Promise<TariffRule> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TariffRule>(data.id ? `/tariff-rules/${data.id}` : '/tariff-rules', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_tariffs');
  if (data.id) {
    const idx = mockDb.tariffRules.findIndex((r) => r.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Aturan tarif tidak ditemukan.');
    mockDb.tariffRules[idx] = { ...mockDb.tariffRules[idx], ...data, id: data.id };
    appendAuditLog(actor, 'UPDATE_TARIFF_RULE', 'tariff_rule', String(data.id), data.name);
    return { ...mockDb.tariffRules[idx] };
  }
  const created: TariffRule = { ...data, id: nextId(mockDb.tariffRules) };
  mockDb.tariffRules.push(created);
  appendAuditLog(actor, 'CREATE_TARIFF_RULE', 'tariff_rule', String(created.id), data.name);
  return { ...created };
}

export async function saveTariffComponent(
  data: Omit<TariffComponent, 'id'> & { id?: number }
): Promise<TariffComponent> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TariffComponent>(data.id ? `/tariff-components/${data.id}` : '/tariff-components', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_tariffs');
  if (data.id) {
    const idx = mockDb.tariffComponents.findIndex((c) => c.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Komponen tarif tidak ditemukan.');
    mockDb.tariffComponents[idx] = { ...mockDb.tariffComponents[idx], ...data, id: data.id };
    appendAuditLog(actor, 'UPDATE_TARIFF_COMPONENT', 'tariff_component', String(data.id), `${data.name}: Rp${data.amount}`);
    return { ...mockDb.tariffComponents[idx] };
  }
  const created: TariffComponent = { ...data, id: nextId(mockDb.tariffComponents) };
  mockDb.tariffComponents.push(created);
  appendAuditLog(actor, 'CREATE_TARIFF_COMPONENT', 'tariff_component', String(created.id), `${data.name}: Rp${data.amount}`);
  return { ...created };
}

export async function deleteTariffComponent(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/tariff-components/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_tariffs');
  mockDb.tariffComponents = mockDb.tariffComponents.filter((c) => c.id !== id);
}

export async function previewTariff(params: {
  mountainId: number;
  trailId: number;
  startDate: string;
  endDate: string;
  groupSize: number;
  climbers?: Array<Pick<Climber, 'nationality'>>;
  includeInsurance?: boolean;
  needGuide?: boolean;
  needPorter?: boolean;
}): Promise<TariffCalculationResult> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TariffCalculationResult>('/tariffs/calculate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }
  const mountain = mockDb.mountains.find((m) => m.id === params.mountainId);
  const trail = mockDb.trails.find((t) => t.id === params.trailId);
  return calculateDetailedTariff({
    mountainId: params.mountainId,
    trailId: params.trailId,
    baseTicketPrice: mountain?.ticket_price ?? 35000,
    startDate: params.startDate,
    endDate: params.endDate,
    groupSize: params.groupSize,
    climbers: params.climbers,
    rules: mockDb.tariffRules,
    components: mockDb.tariffComponents,
    includeInsurance: params.includeInsurance,
    needGuide: params.needGuide,
    needPorter: params.needPorter,
    requiresGuide: trail?.requires_guide,
    guideRatio: trail?.guide_ratio ?? mockDb.settings.default_guide_ratio,
  });
}

export async function getPaymentTransactions(bookingId?: number): Promise<PaymentTransaction[]> {
  if (!CONFIG.USE_MOCK) {
    const query = bookingId ? `?booking_id=${bookingId}` : '';
    return apiFetch<PaymentTransaction[]>(`/payments${query}`);
  }
  const me = requireMockUser();
  const visibleBookingIds = isManagerRole(me.role)
    ? new Set(mockDb.bookings.map((b) => b.id))
    : new Set(mockDb.bookings.filter((b) => b.user_id === me.id).map((b) => b.id));
  return mockDb.paymentTransactions.filter(
    (p) => visibleBookingIds.has(p.booking_id) && (!bookingId || p.booking_id === bookingId)
  );
}

export async function getRefunds(): Promise<RefundRecord[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<RefundRecord[]>('/refunds');
  const me = requireMockUser();
  if (isManagerRole(me.role)) return [...mockDb.refunds];
  const ownIds = new Set(mockDb.bookings.filter((b) => b.user_id === me.id).map((b) => b.id));
  return mockDb.refunds.filter((r) => ownIds.has(r.booking_id));
}

// ==================== BOOKINGS ====================

function hydrateMockBooking(b: Booking, includeHealth = true): Booking {
  return {
    ...b,
    climbers: mockDb.climbers.filter((c) => c.booking_id === b.id),
    health_declarations: includeHealth
      ? mockDb.healthDeclarations.filter((h) => h.booking_id === b.id)
      : undefined,
    health_documents: includeHealth
      ? mockDb.healthDocuments.filter((d) => d.booking_id === b.id)
      : undefined,
    trash_declaration: mockDb.trashDeclarations.find((t) => t.booking_id === b.id),
    payment_transaction: mockDb.paymentTransactions.find((p) => p.booking_id === b.id),
    assigned_guides: mockDb.bookingGuides.filter((g) => g.booking_id === b.id),
  };
}

export async function getBookings(): Promise<Booking[]> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking[]>('/bookings');
  }
  sweepExpiredMockBookings();
  const me = requireMockUser();
  const isMgr = isManagerRole(me.role);
  const canSeeHealth =
    !isMgr ||
    hasPermission(me, 'verify_health') ||
    hasPermission(me, 'manage_incidents') ||
    hasPermission(me, 'manage_checkins');

  const filtered = isMgr
    ? mockDb.bookings
    : mockDb.bookings.filter((b) => b.user_id === me.id);

  return filtered
    .map((b) => hydrateMockBooking(b, canSeeHealth))
    .sort((a, b) => b.id - a.id);
}

export async function getBookingById(id: number): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>(`/bookings/${id}`);
  }
  sweepExpiredMockBookings();
  const me = requireMockUser();
  const found = mockDb.bookings.find((b) => b.id === id);
  if (!found) throw new ApiError(404, 'Booking tidak ditemukan.');
  if (!isManagerRole(me.role) && found.user_id !== me.id) {
    throw new ApiError(403, 'Anda tidak diizinkan melihat booking pendaki lain.');
  }
  return hydrateMockBooking(found, true);
}

export async function getSharedBookingByCode(codeOrToken: string): Promise<{
  booking_code: string;
  mountain_name: string;
  trail_name: string;
  start_date: string;
  end_date: string;
  agreed_descent_deadline?: string;
  group_size: number;
  leader_name: string;
  status: Booking['status'];
  emergency_basecamp_phone: string;
  emergency_sar_phone: string;
  current_est_pos?: string;
}> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch(`/bookings/share/${encodeURIComponent(codeOrToken)}`);
  }
  const clean = codeOrToken.trim().toUpperCase();
  const found = mockDb.bookings.find(
    (b) => b.booking_code.toUpperCase() === clean || b.share_token?.toUpperCase() === clean
  );
  if (!found) throw new ApiError(404, 'Kode bagikan rencana tidak ditemukan.');
  const trail = mockDb.trails.find((t) => t.id === found.trail_id);
  const mountain = trail ? mockDb.mountains.find((m) => m.id === trail.mountain_id) : undefined;
  const leader = mockDb.climbers.find((c) => c.booking_id === found.id);
  const checkin = mockDb.checkins.find((c) => c.booking_id === found.id && c.status === 'belum_turun');
  return {
    booking_code: found.booking_code,
    mountain_name: mountain?.name ?? 'Gunung',
    trail_name: trail?.name ?? 'Jalur',
    start_date: found.start_date,
    end_date: found.end_date,
    agreed_descent_deadline: found.agreed_descent_deadline,
    group_size: found.group_size,
    leader_name: leader?.name ?? 'Ketua Rombongan',
    status: found.status,
    emergency_basecamp_phone: '0811-8000-101',
    emergency_sar_phone: '0811-4000-404',
    current_est_pos: checkin?.current_est_pos,
  };
}

export async function createBooking(payload: CreateBookingPayload): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>('/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  sweepExpiredMockBookings();
  const me = requireMockUser();
  const trail = mockDb.trails.find((t) => t.id === payload.trail_id);
  if (!trail) throw new ApiError(404, 'Jalur pendakian tidak ditemukan.');
  const mountain = mockDb.mountains.find((m) => m.id === trail.mountain_id);
  if (!mountain) throw new ApiError(404, 'Gunung tidak ditemukan.');

  const check = validateBookingRequest({
    userId: me.id,
    payload,
    mountain,
    trail,
    overrides: mockDb.quotaOverrides,
    existingBookings: mockDb.bookings,
    blacklist: mockDb.blacklist,
    closures: mockDb.trailClosures,
    settings: mockDb.settings,
  });
  if (!check.valid) {
    throw new ApiError(409, check.error || 'Pendaftaran gagal divalidasi.');
  }

  const tariff = calculateDetailedTariff({
    mountainId: mountain.id,
    trailId: trail.id,
    baseTicketPrice: mountain.ticket_price,
    startDate: payload.start_date,
    endDate: payload.end_date,
    groupSize: payload.group_size,
    climbers: payload.climbers,
    rules: mockDb.tariffRules,
    components: mockDb.tariffComponents,
    includeInsurance: payload.include_insurance,
    needGuide: payload.need_guide,
    needPorter: payload.need_porter,
    requiresGuide: trail.requires_guide,
    guideRatio: trail.guide_ratio ?? mockDb.settings.default_guide_ratio,
  });

  const newId = nextId(mockDb.bookings);
  const code = generateBookingCode(mountain.id, newId);
  const nowStr = new Date().toISOString();

  const newBooking: Booking = {
    id: newId,
    user_id: me.id,
    trail_id: payload.trail_id,
    start_date: payload.start_date,
    end_date: payload.end_date,
    agreed_descent_deadline: payload.agreed_descent_deadline || `${payload.end_date} 17:00 WIB`,
    group_size: payload.group_size,
    total_price: tariff.totalPrice,
    payment_status: 'pending',
    booking_code: code,
    share_token: `SHARE-${code.replace('SMK-', '')}`,
    status: 'menunggu_bayar',
    created_at: nowStr,
    include_insurance: payload.include_insurance,
    need_guide: payload.need_guide || trail.requires_guide,
    need_porter: payload.need_porter,
    nationality_mix: { wni: tariff.wniCount, wna: tariff.wnaCount },
    tariff_breakdown: tariff.lineItems,
  };

  mockDb.bookings.push(newBooking);

  payload.climbers.forEach((c) => {
    const rec: Climber = { ...c, id: nextId(mockDb.climbers), booking_id: newId };
    mockDb.climbers.push(rec);
  });

  mockDb.paymentTransactions.push({
    id: nextId(mockDb.paymentTransactions),
    booking_id: newId,
    transaction_code: `TRX-${code}`,
    amount: tariff.totalPrice,
    method: 'QRIS',
    status: 'menunggu pembayaran',
    paid_at: null,
    created_at: nowStr,
    breakdown_summary: tariff.lineItems,
  });

  if (payload.health_declarations && payload.health_declarations.length > 0) {
    payload.health_declarations.forEach((hd) => {
      mockDb.healthDeclarations.push({
        ...hd,
        id: nextId(mockDb.healthDeclarations),
        booking_id: newId,
        verify_status: hd.readiness === 'HIJAU' ? 'menunggu' : 'menunggu',
      });
    });
  }
  if (payload.health_documents && payload.health_documents.length > 0) {
    payload.health_documents.forEach((doc) => {
      mockDb.healthDocuments.push({
        ...doc,
        id: nextId(mockDb.healthDocuments),
        booking_id: newId,
      });
    });
  }

  const wasteItems: WasteChecklistItem[] =
    payload.waste_items && payload.waste_items.length > 0
      ? payload.waste_items
      : DEFAULT_WASTE_CATEGORIES.map((c) => ({
          category: c.category,
          label: c.label,
          qty_up: 2,
          qty_down: 0,
        }));
  const totalUp = wasteItems.reduce((s, w) => s + Math.max(0, w.qty_up), 0);
  mockDb.trashDeclarations.push({
    id: nextId(mockDb.trashDeclarations),
    booking_id: newId,
    items: wasteItems,
    total_items_up: totalUp,
    total_items_down: 0,
    declared_willing: payload.waste_declared_willing ?? true,
    eco_status: payload.waste_items ? 'Checklist selesai' : 'Belum mengisi checklist',
    created_at: nowStr,
  });

  if (newBooking.need_guide) {
    const availGuide = mockDb.guides.find(
      (g) =>
        g.type === 'guide' &&
        g.status === 'aktif' &&
        (g.mountain_id === mountain.id || true) &&
        g.cert_expiry >= payload.start_date
    );
    if (availGuide) {
      mockDb.bookingGuides.push({
        id: nextId(mockDb.bookingGuides),
        booking_id: newId,
        guide_id: availGuide.id,
        role: 'guide',
        assigned_at: nowStr,
      });
    }
  }

  addNotification(
    me.id,
    `Booking ${code} Berhasil Dibuat`,
    `Segera selesaikan pembayaran sebesar Rp${tariff.totalPrice.toLocaleString('id-ID')} dalam 60 menit.`,
    'pembayaran'
  );

  return hydrateMockBooking(newBooking, true);
}

export async function payBooking(
  id: number,
  method: PaymentTransaction['method'] = 'QRIS'
): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>(`/bookings/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ method }),
    });
  }
  sweepExpiredMockBookings();
  const me = requireMockUser();
  const idx = mockDb.bookings.findIndex((b) => b.id === id);
  if (idx === -1) throw new ApiError(404, 'Booking tidak ditemukan.');
  const b = mockDb.bookings[idx];
  if (!isManagerRole(me.role) && b.user_id !== me.id) {
    throw new ApiError(403, 'Tidak diizinkan membayar booking milik pengguna lain.');
  }
  if (b.status === 'dibatalkan' || b.payment_status === 'expired') {
    throw new ApiError(409, 'Booking sudah dibatalkan atau kedaluwarsa (melebihi batas waktu 1 jam).');
  }

  const paidAt = new Date().toISOString();
  mockDb.bookings[idx] = { ...b, payment_status: 'lunas', status: 'lunas' };
  const txIdx = mockDb.paymentTransactions.findIndex((t) => t.booking_id === id);
  if (txIdx >= 0) {
    mockDb.paymentTransactions[txIdx] = {
      ...mockDb.paymentTransactions[txIdx],
      method,
      status: 'berhasil',
      paid_at: paidAt,
    };
  }
  addNotification(
    b.user_id,
    `Pembayaran Lunas (${b.booking_code})`,
    'Simaksi Digital Anda telah aktif. Unduh QR dan peta offline sebelum berangkat.',
    'pembayaran'
  );
  return hydrateMockBooking(mockDb.bookings[idx], true);
}

export async function rescheduleBooking(
  id: number,
  newStartDate: string,
  newEndDate: string
): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>(`/bookings/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ start_date: newStartDate, end_date: newEndDate }),
    });
  }
  const me = requireMockUser();
  const idx = mockDb.bookings.findIndex((b) => b.id === id);
  if (idx === -1) throw new ApiError(404, 'Booking tidak ditemukan.');
  const b = mockDb.bookings[idx];
  if (!isManagerRole(me.role) && b.user_id !== me.id) {
    throw new ApiError(403, 'Tidak diizinkan menjadwalkan ulang booking orang lain.');
  }
  if (!mockDb.settings.allow_user_reschedule && !isManagerRole(me.role)) {
    throw new ApiError(403, 'Pengelola menonaktifkan perubahan jadwal mandiri.');
  }
  const trail = mockDb.trails.find((t) => t.id === b.trail_id);
  const mountain = trail ? mockDb.mountains.find((m) => m.id === trail.mountain_id) : undefined;
  if (!trail || !mountain) throw new ApiError(404, 'Jalur/gunung tidak ditemukan.');

  const check = validateRescheduleRequest({
    booking: b,
    newStartDate,
    newEndDate,
    mountain,
    trail,
    overrides: mockDb.quotaOverrides,
    existingBookings: mockDb.bookings,
    closures: mockDb.trailClosures,
  });
  if (!check.valid) throw new ApiError(409, check.error || 'Gagal menjadwalkan ulang.');

  const oldWindow = `${b.start_date} s.d. ${b.end_date}`;
  mockDb.bookings[idx] = {
    ...b,
    start_date: newStartDate,
    end_date: newEndDate,
    agreed_descent_deadline: `${newEndDate} 17:00 WIB`,
    rescheduled_from: oldWindow,
  };
  addNotification(
    b.user_id,
    `Jadwal Diubah (${b.booking_code})`,
    `Jadwal pendakian berhasil diubah ke ${newStartDate} s.d. ${newEndDate}.`,
    'jadwal'
  );
  if (isManagerRole(me.role)) {
    appendAuditLog(me, 'RESCHEDULE_BOOKING', 'booking', b.booking_code, `${oldWindow} -> ${newStartDate}..${newEndDate}`);
  }
  return hydrateMockBooking(mockDb.bookings[idx], true);
}

export async function cancelBooking(id: number): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>(`/bookings/${id}/cancel`, { method: 'POST' });
  }
  const me = requireMockUser();
  const idx = mockDb.bookings.findIndex((b) => b.id === id);
  if (idx === -1) throw new ApiError(404, 'Booking tidak ditemukan.');
  const b = mockDb.bookings[idx];
  if (!isManagerRole(me.role) && b.user_id !== me.id) {
    throw new ApiError(403, 'Tidak diizinkan membatalkan booking pengguna lain.');
  }
  if (b.status === 'sedang_mendaki' || b.status === 'selesai') {
    throw new ApiError(409, 'Booking tidak dapat dibatalkan karena rombongan sudah check-in.');
  }
  if (b.status === 'dibatalkan') {
    throw new ApiError(409, 'Booking ini sudah berstatus dibatalkan.');
  }
  const wasPaid = b.payment_status === 'lunas';
  mockDb.bookings[idx] = {
    ...b,
    status: 'dibatalkan',
    payment_status: wasPaid ? 'refund' : b.payment_status,
  };
  const txIdx = mockDb.paymentTransactions.findIndex((t) => t.booking_id === id);
  if (txIdx >= 0) {
    mockDb.paymentTransactions[txIdx] = {
      ...mockDb.paymentTransactions[txIdx],
      status: wasPaid ? 'refund' : 'dibatalkan',
    };
    if (wasPaid) {
      mockDb.refunds.push({
        id: nextId(mockDb.refunds),
        booking_id: id,
        transaction_id: mockDb.paymentTransactions[txIdx].id,
        amount: Math.round(b.total_price * 0.8),
        reason: 'Pembatalan oleh pendaki (pengembalian dana simulasi 80%).',
        status: 'diproses',
        requested_at: new Date().toISOString(),
      });
    }
  }
  return hydrateMockBooking(mockDb.bookings[idx], true);
}

export async function updateBooking(id: number, data: Partial<Booking>): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Booking>(`/bookings/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_bookings');
  const idx = mockDb.bookings.findIndex((b) => b.id === id);
  if (idx === -1) throw new ApiError(404, 'Booking tidak ditemukan.');
  mockDb.bookings[idx] = { ...mockDb.bookings[idx], ...data, id };
  appendAuditLog(actor, 'UPDATE_BOOKING', 'booking', mockDb.bookings[idx].booking_code, `Status: ${mockDb.bookings[idx].status}`);
  return hydrateMockBooking(mockDb.bookings[idx], true);
}

export async function deleteBooking(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/bookings/${id}`, { method: 'DELETE' });
    return;
  }
  const actor = requireMockUser('manage_bookings');
  mockDb.bookings = mockDb.bookings.filter((b) => b.id !== id);
  mockDb.climbers = mockDb.climbers.filter((c) => c.booking_id !== id);
  mockDb.checkins = mockDb.checkins.filter((c) => c.booking_id !== id);
  appendAuditLog(actor, 'DELETE_BOOKING', 'booking', String(id), `Menghapus booking #${id}`);
}

export async function simulateBookingExpiry(id: number): Promise<Booking> {
  if (!CONFIG.USE_MOCK) {
    return getBookingById(id);
  }
  const idx = mockDb.bookings.findIndex((b) => b.id === id);
  if (idx === -1) throw new ApiError(404, 'Booking tidak ditemukan.');
  mockDb.bookings[idx] = {
    ...mockDb.bookings[idx],
    status: 'dibatalkan',
    payment_status: 'expired',
  };
  const txIdx = mockDb.paymentTransactions.findIndex((t) => t.booking_id === id);
  if (txIdx >= 0) mockDb.paymentTransactions[txIdx].status = 'kedaluwarsa';
  return hydrateMockBooking(mockDb.bookings[idx], true);
}

// ==================== HEALTH VERIFICATION & BRIEFING ====================

export async function getHealthQueue(): Promise<
  Array<{
    declaration: HealthDeclaration;
    document?: HealthDocument;
    booking?: Booking;
  }>
> {
  if (!CONFIG.USE_MOCK) return apiFetch('/health-declarations/queue');
  requireMockUser('verify_health');
  return mockDb.healthDeclarations
    .map((decl) => ({
      declaration: { ...decl },
      document: mockDb.healthDocuments.find(
        (d) => d.booking_id === decl.booking_id && d.climber_index === decl.climber_index
      ),
      booking: mockDb.bookings.find((b) => b.id === decl.booking_id),
    }))
    .sort((a, b) => {
      const order = { menunggu: 0, perlu_dokumen: 1, ditolak: 2, disetujui: 3 };
      return (order[a.declaration.verify_status] ?? 9) - (order[b.declaration.verify_status] ?? 9);
    });
}

export async function verifyHealthDeclaration(
  declarationId: number,
  status: HealthVerifyStatus,
  note: string
): Promise<HealthDeclaration> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<HealthDeclaration>(`/health-declarations/${declarationId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ status, note }),
    });
  }
  const actor = requireMockUser('verify_health');
  const idx = mockDb.healthDeclarations.findIndex((h) => h.id === declarationId);
  if (idx === -1) throw new ApiError(404, 'Data pemeriksaan kesehatan tidak ditemukan.');
  const nowStr = new Date().toISOString();
  mockDb.healthDeclarations[idx] = {
    ...mockDb.healthDeclarations[idx],
    verify_status: status,
    verify_note: note.trim(),
    verified_by: actor.name,
    verified_at: nowStr,
  };
  const bk = mockDb.bookings.find((b) => b.id === mockDb.healthDeclarations[idx].booking_id);
  if (bk) {
    addNotification(
      bk.user_id,
      `Verifikasi Kesehatan (${bk.booking_code})`,
      `Anggota ${mockDb.healthDeclarations[idx].climber_name}: ${status.toUpperCase()} — ${note || 'Selesai diperiksa.'}`,
      'kesehatan'
    );
  }
  appendAuditLog(
    actor,
    'VERIFY_HEALTH',
    'health_declaration',
    String(declarationId),
    `${mockDb.healthDeclarations[idx].climber_name} -> ${status}`
  );
  return { ...mockDb.healthDeclarations[idx] };
}

// ==================== CHECK-INS & ECOTRACK ====================

export async function getActiveCheckins(): Promise<Checkin[]> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Checkin[]>('/checkins?status=belum_turun');
  }
  requireMockUser('manager');
  return mockDb.checkins.filter((c) => c.status === 'belum_turun');
}

export async function getAllCheckins(): Promise<Checkin[]> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Checkin[]>('/checkins');
  }
  requireMockUser('manager');
  return [...mockDb.checkins];
}

export async function checkIn(
  bookingCode: string,
  actualCount: number,
  options?: {
    pulseAvg?: number;
    onsiteCondition?: BriefingRecord['onsite_condition'];
    onsiteNotes?: string;
    briefingDone?: boolean;
    overrideHealthReason?: string;
  }
): Promise<Checkin> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Checkin>('/checkins/checkin', {
      method: 'POST',
      body: JSON.stringify({ booking_code: bookingCode, actual_count: actualCount, ...options }),
    });
  }
  const actor = requireMockUser('manage_checkins');
  sweepExpiredMockBookings();
  const code = bookingCode.trim().toUpperCase();
  const idx = mockDb.bookings.findIndex((b) => b.booking_code.toUpperCase() === code);
  const booking = idx >= 0 ? hydrateMockBooking(mockDb.bookings[idx], true) : undefined;
  const healthDecls = booking ? mockDb.healthDeclarations.filter((h) => h.booking_id === booking.id) : [];

  const check = validateCheckInRequest({
    booking,
    actualCount,
    healthDeclarations: healthDecls,
    blacklist: mockDb.blacklist,
    overrideHealthReason: options?.overrideHealthReason,
  });
  if (!check.valid || !booking) {
    throw new ApiError(409, check.error || 'Check-in ditolak.');
  }

  const nowStr = new Date().toISOString();
  mockDb.bookings[idx] = { ...mockDb.bookings[idx], status: 'sedang_mendaki' };

  const record: Checkin = {
    id: nextId(mockDb.checkins),
    booking_id: booking.id,
    checkin_time: nowStr,
    checkout_time: null,
    actual_count: actualCount,
    status: 'belum_turun',
    current_est_pos: 'Gerbang / Pos 1',
    briefing_done: options?.briefingDone ?? true,
    briefing_time: nowStr,
    officer_pulse_avg: options?.pulseAvg,
    officer_health_override_reason: options?.overrideHealthReason,
  };
  mockDb.checkins.push(record);

  mockDb.briefings.push({
    id: nextId(mockDb.briefings),
    booking_id: booking.id,
    officer_name: actor.name,
    completed_at: nowStr,
    pulse_avg: options?.pulseAvg,
    onsite_condition: options?.onsiteCondition ?? 'layak_naik',
    onsite_notes: options?.onsiteNotes ?? 'Briefing keselamatan & EcoTrack selesai.',
    override_health_reason: options?.overrideHealthReason,
  });

  const trashIdx = mockDb.trashDeclarations.findIndex((t) => t.booking_id === booking.id);
  if (trashIdx >= 0) {
    mockDb.trashDeclarations[trashIdx] = {
      ...mockDb.trashDeclarations[trashIdx],
      eco_status: 'Menunggu pemeriksaan',
    };
  }

  appendAuditLog(
    actor,
    'CHECK_IN',
    'booking',
    booking.booking_code,
    `Naik ${actualCount} orang${options?.overrideHealthReason ? ` (Override kesehatan: ${options.overrideHealthReason})` : ''}`
  );
  return { ...record };
}

export async function checkOut(
  bookingCode: string,
  ecoInspection?: {
    items: WasteChecklistItem[];
    weightDownKg: number;
    note?: string;
    recordViolation?: boolean;
  }
): Promise<Checkin> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Checkin>('/checkins/checkout', {
      method: 'POST',
      body: JSON.stringify({ booking_code: bookingCode, eco_inspection: ecoInspection }),
    });
  }
  const actor = requireMockUser('manage_checkins');
  const code = bookingCode.trim().toUpperCase();
  const bIdx = mockDb.bookings.findIndex((b) => b.booking_code.toUpperCase() === code);
  const booking = bIdx >= 0 ? hydrateMockBooking(mockDb.bookings[bIdx], true) : undefined;
  const cIdx = booking
    ? mockDb.checkins.findIndex((c) => c.booking_id === booking.id && c.status === 'belum_turun')
    : -1;
  const checkin = cIdx >= 0 ? mockDb.checkins[cIdx] : undefined;
  const nowStr = new Date().toISOString();

  const check = validateCheckOutRequest({ booking, checkin, checkoutTimeISO: nowStr });
  if (!check.valid || !booking || !checkin) {
    throw new ApiError(409, check.error || 'Check-out ditolak.');
  }

  const overdue = isBookingOverdue(booking, toISODate(new Date()));

  mockDb.bookings[bIdx] = { ...booking, status: 'selesai' };
  mockDb.checkins[cIdx] = {
    ...checkin,
    checkout_time: nowStr,
    status: 'selesai',
    current_est_pos: 'Basecamp (Sudah Turun)',
    overdue_note: overdue ? 'Melewati batas tanggal turun; selesai turun.' : undefined,
  };

  if (ecoInspection) {
    const evalEco = evaluateEcoTrackInspection(ecoInspection.items);
    const tIdx = mockDb.trashDeclarations.findIndex((t) => t.booking_id === booking.id);
    if (tIdx >= 0) {
      mockDb.trashDeclarations[tIdx] = {
        ...mockDb.trashDeclarations[tIdx],
        items: ecoInspection.items,
        total_items_up: evalEco.totalUp,
        total_items_down: evalEco.totalDown,
        eco_status: ecoInspection.recordViolation ? 'Ada ketidaksesuaian' : evalEco.recommendedStatus,
        weight_down_kg: ecoInspection.weightDownKg,
        inspector_name: actor.name,
        inspected_at: nowStr,
        discrepancy_note: ecoInspection.note?.trim() || evalEco.summaryNote,
        violation_recorded: Boolean(ecoInspection.recordViolation || evalEco.hasDiscrepancy),
      };
    }
  } else {
    const tIdx = mockDb.trashDeclarations.findIndex((t) => t.booking_id === booking.id);
    if (tIdx >= 0 && mockDb.trashDeclarations[tIdx].eco_status === 'Menunggu pemeriksaan') {
      mockDb.trashDeclarations[tIdx] = {
        ...mockDb.trashDeclarations[tIdx],
        eco_status: 'Terverifikasi',
        inspector_name: actor.name,
        inspected_at: nowStr,
      };
    }
  }

  appendAuditLog(actor, 'CHECK_OUT', 'booking', booking.booking_code, 'Check-out & inspeksi EcoTrack selesai');
  return { ...mockDb.checkins[cIdx] };
}

export async function getTrashDeclarations(): Promise<TrashDeclaration[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<TrashDeclaration[]>('/ecotrack');
  requireMockUser('manage_ecotrack');
  return [...mockDb.trashDeclarations];
}

export async function updateTrashChecklist(
  bookingId: number,
  items: WasteChecklistItem[],
  declaredWilling: boolean
): Promise<TrashDeclaration> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TrashDeclaration>(`/ecotrack/${bookingId}`, {
      method: 'PUT',
      body: JSON.stringify({ items, declared_willing: declaredWilling }),
    });
  }
  const me = requireMockUser();
  const b = mockDb.bookings.find((bk) => bk.id === bookingId);
  if (!b) throw new ApiError(404, 'Booking tidak ditemukan.');
  if (!isManagerRole(me.role) && b.user_id !== me.id) {
    throw new ApiError(403, 'Akses ditolak.');
  }
  const totalUp = items.reduce((s, w) => s + Math.max(0, w.qty_up), 0);
  const idx = mockDb.trashDeclarations.findIndex((t) => t.booking_id === bookingId);
  if (idx >= 0) {
    mockDb.trashDeclarations[idx] = {
      ...mockDb.trashDeclarations[idx],
      items,
      total_items_up: totalUp,
      declared_willing: declaredWilling,
      eco_status: declaredWilling ? 'Checklist selesai' : 'Belum mengisi checklist',
    };
    return { ...mockDb.trashDeclarations[idx] };
  }
  const created: TrashDeclaration = {
    id: nextId(mockDb.trashDeclarations),
    booking_id: bookingId,
    items,
    total_items_up: totalUp,
    total_items_down: 0,
    declared_willing: declaredWilling,
    eco_status: 'Checklist selesai',
    created_at: new Date().toISOString(),
  };
  mockDb.trashDeclarations.push(created);
  return { ...created };
}

// ==================== GUIDES, BLACKLIST, CLOSURES, CONDITIONS ====================

export async function getGuides(mountainId?: number): Promise<Guide[]> {
  if (!CONFIG.USE_MOCK) {
    const query = mountainId ? `?mountain_id=${mountainId}` : '';
    return apiFetch<Guide[]>(`/guides${query}`);
  }
  return mountainId ? mockDb.guides.filter((g) => g.mountain_id === mountainId) : [...mockDb.guides];
}

export async function saveGuide(data: Omit<Guide, 'id'> & { id?: number }): Promise<Guide> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Guide>(data.id ? `/guides/${data.id}` : '/guides', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_guides');
  if (data.id) {
    const idx = mockDb.guides.findIndex((g) => g.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Pemandu/Porter tidak ditemukan.');
    mockDb.guides[idx] = { ...mockDb.guides[idx], ...data, id: data.id };
    appendAuditLog(actor, 'UPDATE_GUIDE', 'guide', String(data.id), data.name);
    return { ...mockDb.guides[idx] };
  }
  const created: Guide = { ...data, id: nextId(mockDb.guides) };
  mockDb.guides.push(created);
  appendAuditLog(actor, 'CREATE_GUIDE', 'guide', String(created.id), data.name);
  return { ...created };
}

export async function deleteGuide(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/guides/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_guides');
  mockDb.guides = mockDb.guides.filter((g) => g.id !== id);
}

export async function assignGuideToBooking(
  bookingId: number,
  guideId: number
): Promise<BookingGuide> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<BookingGuide>(`/bookings/${bookingId}/guides`, {
      method: 'POST',
      body: JSON.stringify({ guide_id: guideId }),
    });
  }
  const actor = requireMockUser('manage_guides');
  const g = mockDb.guides.find((gd) => gd.id === guideId);
  if (!g) throw new ApiError(404, 'Pemandu/porter tidak ditemukan.');
  if (g.cert_expiry < toISODate(new Date())) {
    throw new ApiError(409, `Sertifikasi ${g.name} sudah kedaluwarsa (${g.cert_expiry}). Perbarui lisensi terlebih dahulu.`);
  }
  const created: BookingGuide = {
    id: nextId(mockDb.bookingGuides),
    booking_id: bookingId,
    guide_id: guideId,
    role: g.type,
    assigned_at: new Date().toISOString(),
  };
  mockDb.bookingGuides.push(created);
  appendAuditLog(actor, 'ASSIGN_GUIDE', 'booking', String(bookingId), `Menugaskan ${g.name}`);
  return { ...created };
}

export async function getBlacklist(): Promise<BlacklistEntry[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<BlacklistEntry[]>('/blacklist');
  requireMockUser('manage_blacklist');
  return [...mockDb.blacklist];
}

export async function saveBlacklistEntry(
  data: Omit<BlacklistEntry, 'id' | 'created_by'> & { id?: number }
): Promise<BlacklistEntry> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<BlacklistEntry>(data.id ? `/blacklist/${data.id}` : '/blacklist', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_blacklist');
  if (data.id) {
    const idx = mockDb.blacklist.findIndex((b) => b.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Entri daftar hitam tidak ditemukan.');
    mockDb.blacklist[idx] = { ...mockDb.blacklist[idx], ...data, id: data.id };
    appendAuditLog(actor, 'UPDATE_BLACKLIST', 'blacklist', data.id_number, `${data.name} (aktif=${data.active})`);
    return { ...mockDb.blacklist[idx] };
  }
  const created: BlacklistEntry = {
    ...data,
    id: nextId(mockDb.blacklist),
    created_by: actor.name,
  };
  mockDb.blacklist.push(created);
  appendAuditLog(actor, 'CREATE_BLACKLIST', 'blacklist', created.id_number, `${created.name}: ${created.reason}`);
  return { ...created };
}

export async function deleteBlacklistEntry(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/blacklist/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_blacklist');
  mockDb.blacklist = mockDb.blacklist.filter((b) => b.id !== id);
}

export async function getTrailClosures(): Promise<TrailClosure[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<TrailClosure[]>('/trail-closures');
  return [...mockDb.trailClosures];
}

export async function saveTrailClosure(
  data: Omit<TrailClosure, 'id' | 'created_by'> & { id?: number }
): Promise<{ closure: TrailClosure; affectedBookingsCount: number }> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch(data.id ? `/trail-closures/${data.id}` : '/trail-closures', {
      method: data.id ? 'PUT' : 'POST',
      body: JSON.stringify(data),
    });
  }
  const actor = requireMockUser('manage_closures');
  let saved: TrailClosure;
  if (data.id) {
    const idx = mockDb.trailClosures.findIndex((c) => c.id === data.id);
    if (idx === -1) throw new ApiError(404, 'Penutupan jalur tidak ditemukan.');
    mockDb.trailClosures[idx] = { ...mockDb.trailClosures[idx], ...data, id: data.id };
    saved = { ...mockDb.trailClosures[idx] };
  } else {
    saved = {
      ...data,
      id: nextId(mockDb.trailClosures),
      created_by: actor.name,
    };
    mockDb.trailClosures.push(saved);
  }

  let affected = 0;
  if (saved.active) {
    const affectedTrailIds = saved.trail_id
      ? [saved.trail_id]
      : mockDb.trails.filter((t) => t.mountain_id === saved.mountain_id).map((t) => t.id);

    for (const bk of mockDb.bookings) {
      if (
        bk.status !== 'dibatalkan' &&
        bk.status !== 'selesai' &&
        affectedTrailIds.includes(bk.trail_id) &&
        bk.start_date <= saved.end_date &&
        bk.end_date >= saved.start_date
      ) {
        affected += 1;
        addNotification(
          bk.user_id,
          `Pemberitahuan Penutupan Jalur (${bk.booking_code})`,
          `Jadwal Anda terdampak penutupan jalur (${saved.start_date} s.d. ${saved.end_date}): ${saved.reason}. Silakan lakukan Reschedule di halaman Booking Saya.`,
          'penutupan'
        );
      }
    }
  }

  appendAuditLog(
    actor,
    'SAVE_TRAIL_CLOSURE',
    'trail_closure',
    String(saved.id),
    `${saved.reason} (${affected} booking terdampak)`
  );
  return { closure: saved, affectedBookingsCount: affected };
}

export async function deleteTrailClosure(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/trail-closures/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_closures');
  mockDb.trailClosures = mockDb.trailClosures.filter((c) => c.id !== id);
}

export async function getTrailConditions(mountainId?: number): Promise<TrailConditionReport[]> {
  if (!CONFIG.USE_MOCK) {
    const query = mountainId ? `?mountain_id=${mountainId}` : '';
    return apiFetch<TrailConditionReport[]>(`/trail-conditions${query}`);
  }
  const list = mountainId
    ? mockDb.trailConditions.filter((c) => c.mountain_id === mountainId)
    : [...mockDb.trailConditions];
  return list.sort((a, b) => b.id - a.id);
}

export async function createTrailConditionReport(data: {
  mountain_id: number;
  trail_id: number;
  condition_summary: string;
  weather_status: TrailConditionReport['weather_status'];
  trail_surface: TrailConditionReport['trail_surface'];
  water_notes: string;
}): Promise<TrailConditionReport> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<TrailConditionReport>('/trail-conditions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
  const me = requireMockUser();
  if (!data.condition_summary.trim()) {
    throw new ApiError(400, 'Ringkasan kondisi jalur wajib diisi.');
  }
  const created: TrailConditionReport = {
    ...data,
    id: nextId(mockDb.trailConditions),
    user_id: me.id,
    user_name: me.name,
    reported_at: new Date().toISOString(),
  };
  mockDb.trailConditions.unshift(created);
  return { ...created };
}

// ==================== ANNOUNCEMENTS ====================

export async function getAnnouncements(mountainId?: number): Promise<Announcement[]> {
  if (!CONFIG.USE_MOCK) {
    const query = mountainId ? `?mountain_id=${mountainId}` : '';
    return apiFetch<Announcement[]>(`/announcements${query}`);
  }
  return mountainId
    ? mockDb.announcements.filter((a) => a.mountain_id === mountainId)
    : [...mockDb.announcements];
}

export async function createAnnouncement(data: Omit<Announcement, 'id'>): Promise<Announcement> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Announcement>('/announcements', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_announcements');
  const created: Announcement = { ...data, id: nextId(mockDb.announcements) };
  mockDb.announcements.push(created);
  addNotification(null, created.title, created.content, created.type === 'penutupan' ? 'penutupan' : 'jadwal');
  appendAuditLog(actor, 'CREATE_ANNOUNCEMENT', 'announcement', String(created.id), created.title);
  return { ...created };
}

export async function updateAnnouncement(id: number, data: Partial<Announcement>): Promise<Announcement> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Announcement>(`/announcements/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  requireMockUser('manage_announcements');
  const idx = mockDb.announcements.findIndex((a) => a.id === id);
  if (idx === -1) throw new ApiError(404, 'Pengumuman tidak ditemukan.');
  mockDb.announcements[idx] = { ...mockDb.announcements[idx], ...data, id };
  return { ...mockDb.announcements[idx] };
}

export async function deleteAnnouncement(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/announcements/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_announcements');
  mockDb.announcements = mockDb.announcements.filter((a) => a.id !== id);
}

// ==================== INCIDENTS & SAR ====================

export async function getIncidents(): Promise<Incident[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<Incident[]>('/incidents');
  requireMockUser('manager');
  return [...mockDb.incidents].sort((a, b) => b.id - a.id);
}

export async function createIncident(data: Omit<Incident, 'id'>): Promise<Incident> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Incident>('/incidents', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_incidents');
  const nowStr = new Date().toISOString();
  const created: Incident = {
    ...data,
    id: nextId(mockDb.incidents),
    timeline: data.timeline ?? [{ at: nowStr, status: data.status, note: data.description }],
  };
  mockDb.incidents.push(created);
  appendAuditLog(actor, 'CREATE_INCIDENT', 'incident', String(created.id), `${created.type} (${created.severity || 'sedang'})`);
  return { ...created };
}

export async function updateIncident(id: number, data: Partial<Incident>): Promise<Incident> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Incident>(`/incidents/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_incidents');
  const idx = mockDb.incidents.findIndex((i) => i.id === id);
  if (idx === -1) throw new ApiError(404, 'Laporan insiden tidak ditemukan.');
  const prev = mockDb.incidents[idx];
  const timeline = [...(prev.timeline || [])];
  if (data.status && data.status !== prev.status) {
    timeline.push({
      at: new Date().toISOString(),
      status: data.status,
      note: data.description || `Status diperbarui menjadi ${data.status}`,
    });
  }
  mockDb.incidents[idx] = { ...prev, ...data, id, timeline };
  appendAuditLog(actor, 'UPDATE_INCIDENT', 'incident', String(id), `Status: ${mockDb.incidents[idx].status}`);
  return { ...mockDb.incidents[idx] };
}

export async function deleteIncident(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/incidents/${id}`, { method: 'DELETE' });
    return;
  }
  requireMockUser('manage_incidents');
  mockDb.incidents = mockDb.incidents.filter((i) => i.id !== id);
}

// ==================== REVIEWS ====================

export async function getReviews(mountainId?: number): Promise<Review[]> {
  if (!CONFIG.USE_MOCK) {
    const query = mountainId ? `?mountain_id=${mountainId}` : '';
    return apiFetch<Review[]>(`/reviews${query}`);
  }
  const list = mountainId
    ? mockDb.reviews.filter((r) => r.mountain_id === mountainId)
    : [...mockDb.reviews];
  return list
    .map((r) => ({
      ...r,
      user_name: r.user_name || mockDb.users.find((u) => u.id === r.user_id)?.name || 'Pendaki',
    }))
    .sort((a, b) => b.id - a.id);
}

export async function createReview(data: {
  mountain_id: number;
  rating: number;
  comment: string;
  photo_label?: string;
}): Promise<Review> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<Review>('/reviews', { method: 'POST', body: JSON.stringify(data) });
  }
  const me = requireMockUser();
  if (data.rating < 1 || data.rating > 5) {
    throw new ApiError(400, 'Rating harus antara 1 hingga 5 bintang.');
  }
  if (!data.comment.trim()) {
    throw new ApiError(400, 'Ulasan tidak boleh kosong.');
  }
  const created: Review = {
    id: nextId(mockDb.reviews),
    user_id: me.id,
    mountain_id: data.mountain_id,
    rating: data.rating,
    comment: data.comment.trim(),
    photo_label: data.photo_label?.trim() || undefined,
    created_at: new Date().toISOString(),
    user_name: me.name,
  };
  mockDb.reviews.push(created);
  return { ...created };
}

// ==================== NOTIFICATIONS, AUDIT, SETTINGS, USERS ====================

export async function getNotifications(): Promise<AppNotification[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<AppNotification[]>('/notifications');
  if (!currentMockUserId) return mockDb.notifications.filter((n) => n.user_id === null);
  return mockDb.notifications.filter((n) => n.user_id === null || n.user_id === currentMockUserId);
}

export async function markNotificationRead(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/notifications/${id}/read`, { method: 'POST' });
    return;
  }
  const idx = mockDb.notifications.findIndex((n) => n.id === id);
  if (idx >= 0) mockDb.notifications[idx].read = true;
}

export async function markAllNotificationsRead(): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>('/notifications/read-all', { method: 'POST' });
    return;
  }
  mockDb.notifications = mockDb.notifications.map((n) =>
    n.user_id === null || n.user_id === currentMockUserId ? { ...n, read: true } : n
  );
}

export async function getAuditLogs(): Promise<AuditLog[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<AuditLog[]>('/audit-logs');
  requireMockUser('view_audit');
  return [...mockDb.auditLogs];
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (!CONFIG.USE_MOCK) return apiFetch<SystemSettings>('/settings');
  return { ...mockDb.settings };
}

export async function updateSystemSettings(patch: Partial<SystemSettings>): Promise<SystemSettings> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<SystemSettings>('/settings', { method: 'PUT', body: JSON.stringify(patch) });
  }
  const actor = requireMockUser('manage_settings');
  mockDb.settings = {
    ...mockDb.settings,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  appendAuditLog(actor, 'UPDATE_SETTINGS', 'settings', 'global', 'Memperbarui pengaturan operasional sistem');
  return { ...mockDb.settings };
}

export async function getUsers(): Promise<User[]> {
  if (!CONFIG.USE_MOCK) return apiFetch<User[]>('/users');
  requireMockUser('manage_users');
  return mockDb.users.map(sanitizeUser);
}

export async function createUser(data: Omit<User, 'id'>): Promise<User> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<User>('/users', { method: 'POST', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_users');
  if (mockDb.users.some((u) => u.email.toLowerCase() === data.email.trim().toLowerCase())) {
    throw new ApiError(409, 'Email pengguna sudah terdaftar.');
  }
  const created: User = {
    ...data,
    id: nextId(mockDb.users),
    email: data.email.trim().toLowerCase(),
    password: data.password || 'pendaki123',
  };
  mockDb.users.push(created);
  appendAuditLog(actor, 'CREATE_USER', 'user', String(created.id), `${created.email} (${created.role})`);
  return sanitizeUser(created);
}

export async function updateUser(id: number, data: Partial<User>): Promise<User> {
  if (!CONFIG.USE_MOCK) {
    return apiFetch<User>(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  const actor = requireMockUser('manage_users');
  const idx = mockDb.users.findIndex((u) => u.id === id);
  if (idx === -1) throw new ApiError(404, 'Pengguna tidak ditemukan.');
  mockDb.users[idx] = { ...mockDb.users[idx], ...data, id };
  appendAuditLog(actor, 'UPDATE_USER', 'user', String(id), `${mockDb.users[idx].email} (${mockDb.users[idx].role})`);
  return sanitizeUser(mockDb.users[idx]);
}

export async function deleteUser(id: number): Promise<void> {
  if (!CONFIG.USE_MOCK) {
    await apiFetch<void>(`/users/${id}`, { method: 'DELETE' });
    return;
  }
  const me = requireMockUser('manage_users');
  if (me.id === id) throw new ApiError(409, 'Tidak dapat menghapus akun yang sedang aktif.');
  mockDb.users = mockDb.users.filter((u) => u.id !== id);
}

// ==================== REPORTS ====================

export async function getReportSummary(params: {
  from: string;
  to: string;
  mountain_id?: number;
}): Promise<ReportSummary> {
  if (!CONFIG.USE_MOCK) {
    const q = new URLSearchParams({
      from: params.from,
      to: params.to,
      ...(params.mountain_id ? { mountain_id: String(params.mountain_id) } : {}),
    });
    return apiFetch<ReportSummary>(`/reports/summary?${q.toString()}`);
  }
  requireMockUser('view_reports');
  sweepExpiredMockBookings();

  const targetMountains = params.mountain_id
    ? mockDb.mountains.filter((m) => m.id === params.mountain_id)
    : mockDb.mountains;

  const filteredBookings = mockDb.bookings.filter((b) => {
    const trail = mockDb.trails.find((t) => t.id === b.trail_id);
    if (!trail) return false;
    if (params.mountain_id && trail.mountain_id !== params.mountain_id) return false;
    return b.start_date <= params.to && b.end_date >= params.from;
  });

  const nonCancelled = filteredBookings.filter((b) => b.status !== 'dibatalkan');
  const paid = nonCancelled.filter((b) => b.payment_status === 'lunas');
  const bookingIds = new Set(nonCancelled.map((b) => b.id));
  const filteredClimbers = mockDb.climbers.filter((c) => bookingIds.has(c.booking_id));

  let wni = 0;
  let wna = 0;
  const ageGroups = { under_18: 0, age_18_35: 0, age_36_55: 0, over_55: 0 };
  const provMap = new Map<string, number>();

  for (const c of filteredClimbers) {
    if (c.nationality === 'WNA') wna += 1;
    else wni += 1;
    if (c.age < 18) ageGroups.under_18 += 1;
    else if (c.age <= 35) ageGroups.age_18_35 += 1;
    else if (c.age <= 55) ageGroups.age_36_55 += 1;
    else ageGroups.over_55 += 1;
    const prov = c.province || 'Lainnya';
    provMap.set(prov, (provMap.get(prov) ?? 0) + 1);
  }

  const readinessDist = { HIJAU: 0, KUNING: 0, MERAH: 0 };
  for (const h of mockDb.healthDeclarations) {
    if (bookingIds.has(h.booking_id)) {
      readinessDist[h.readiness] += 1;
    }
  }

  const ecoRows = mockDb.trashDeclarations.filter((t) => bookingIds.has(t.booking_id));
  const ecoVerified = ecoRows.filter((t) => t.eco_status === 'Terverifikasi' || t.eco_status === 'Checklist selesai').length;
  const ecoPct = ecoRows.length > 0 ? Math.round((ecoVerified / ecoRows.length) * 100) : 100;
  const wasteKg = Number(ecoRows.reduce((s, t) => s + (t.weight_down_kg ?? 0), 0).toFixed(2));

  const finishedCheckins = mockDb.checkins.filter(
    (c) => bookingIds.has(c.booking_id) && c.status === 'selesai' && c.checkout_time
  );
  let totalDescentHrs = 0;
  for (const ch of finishedCheckins) {
    const ms = new Date(ch.checkout_time!).getTime() - new Date(ch.checkin_time).getTime();
    if (ms > 0) totalDescentHrs += ms / 3600000;
  }
  const avgDescentHours =
    finishedCheckins.length > 0 ? Number((totalDescentHrs / finishedCheckins.length).toFixed(1)) : 28.5;

  const todayISO = toISODate(new Date());
  const overdueCount = filteredBookings.filter((b) => isBookingOverdue(b, todayISO)).length;
  const incidentsCount = mockDb.incidents.filter((i) => bookingIds.has(i.booking_id)).length;

  const byMountain = targetMountains.map((m) => {
    const mTrails = mockDb.trails.filter((t) => t.mountain_id === m.id).map((t) => t.id);
    const mBookings = nonCancelled.filter((b) => mTrails.includes(b.trail_id));
    const mPaid = mBookings.filter((b) => b.payment_status === 'lunas');
    return {
      mountain_id: m.id,
      mountain_name: m.name,
      bookings_count: mBookings.length,
      climbers_count: mBookings.reduce((s, b) => s + b.group_size, 0),
      revenue: mPaid.reduce((s, b) => s + b.total_price, 0),
    };
  });

  return {
    total_bookings: filteredBookings.length,
    total_climbers: nonCancelled.reduce((s, b) => s + b.group_size, 0),
    total_revenue: paid.reduce((s, b) => s + b.total_price, 0),
    active_climbers: filteredBookings
      .filter((b) => b.status === 'sedang_mendaki')
      .reduce((s, b) => s + b.group_size, 0),
    completed_bookings: filteredBookings.filter((b) => b.status === 'selesai').length,
    cancelled_bookings: filteredBookings.filter((b) => b.status === 'dibatalkan').length,
    wni_count: wni,
    wna_count: wna,
    age_groups: ageGroups,
    readiness_distribution: readinessDist,
    ecotrack_compliance_pct: ecoPct,
    ecotrack_total_waste_kg: wasteKg,
    avg_descent_hours: avgDescentHours,
    overdue_count: overdueCount,
    incidents_count: incidentsCount,
    by_province: Array.from(provMap.entries())
      .map(([province, count]) => ({ province, count }))
      .sort((a, b) => b.count - a.count),
    by_mountain: byMountain,
  };
}

export async function getDailyClimberSeries(days = 7): Promise<Array<{ date: string; climbers: number }>> {
  const bookings = await getBookings();
  const dates: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    dates.push(addDaysISO(toISODate(new Date()), -i));
  }
  return dates.map((d) => {
    const climbers = bookings
      .filter((b) => b.status !== 'dibatalkan' && b.start_date <= d && d <= b.end_date)
      .reduce((sum, b) => sum + b.group_size, 0);
    return { date: d, climbers };
  });
}