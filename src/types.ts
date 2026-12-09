export type UserRole = 'pengelola' | 'pendaki';

export type DifficultyLevel = 'mudah' | 'sedang' | 'sulit' | 'ekstrem';
export type OpenStatus = 'buka' | 'tutup';

export type TrailPointType =
  | 'basecamp'
  | 'gerbang'
  | 'pos'
  | 'sumber air'
  | 'area camp'
  | 'shelter'
  | 'titik bahaya'
  | 'titik evakuasi'
  | 'pos SAR'
  | 'puncak'
  | 'persimpangan jalur';

export type WaterAvailability = 'ada' | 'tidak' | 'musiman';
export type SignalStatus = 'ada' | 'lemah' | 'tidak ada';

export type PaymentStatus = 'pending' | 'lunas' | 'expired' | 'dibatalkan' | 'refund';

export type BookingStatus =
  | 'menunggu_bayar'
  | 'lunas'
  | 'sedang_mendaki'
  | 'selesai'
  | 'dibatalkan';

export type CheckinStatus = 'belum_turun' | 'selesai';

export type AnnouncementType = 'info' | 'peringatan' | 'penutupan';

export type IncidentType = 'cedera' | 'tersesat' | 'cuaca' | 'kelelahan' | 'hipotermia' | 'lainnya';
export type IncidentStatus = 'dilaporkan' | 'ditangani' | 'evakuasi' | 'selesai';
export type IncidentSeverity = 'ringan' | 'sedang' | 'berat' | 'kritis';

export type ReadinessLevel = 'HIJAU' | 'KUNING' | 'MERAH';
export type HealthVerifyStatus = 'menunggu' | 'disetujui' | 'perlu_dokumen' | 'ditolak';

export type EcoTrackStatus =
  | 'Belum mengisi checklist'
  | 'Checklist selesai'
  | 'Menunggu pemeriksaan'
  | 'Terverifikasi'
  | 'Ada ketidaksesuaian';

export interface User {
  id: number;
  name: string;
  email: string;
  password?: string;
  phone: string;
  emergency_contact: string;
  role: UserRole;
  permissions?: string[]; // Opsional: pembatasan hak akses internal bagi akun pengelola
  nationality?: 'WNI' | 'WNA';
  province?: string;
  saved_gear_checklist?: string[];
}

export interface Mountain {
  id: number;
  name: string;
  province: string;
  height_mdpl: number;
  description: string;
  difficulty: DifficultyLevel;
  status: OpenStatus;
  photo_url: string;
  ticket_price: number;
  base_lat?: number;
  base_lng?: number;
  health_doc_required?: boolean;
  health_doc_validity_days?: number;
  beginner_friendly?: boolean;
}

export interface Trail {
  id: number;
  mountain_id: number;
  name: string;
  distance_km: number;
  est_duration_hours: number;
  difficulty: DifficultyLevel;
  status: OpenStatus;
  daily_quota: number;
  notes: string;
  path_geojson?: Array<[number, number]>; // [lat, lng] polyline coordinates
  total_ascent_m?: number;
  total_descent_m?: number;
  requires_guide?: boolean;
  guide_ratio?: number;
  has_water_source?: boolean;
}

export interface TrailPoint {
  id: number;
  trail_id: number;
  name: string;
  type: TrailPointType;
  altitude: number;
  order_no: number;
  notes: string;
  lat: number;
  lng: number;
  water_availability?: WaterAvailability;
  camp_capacity?: number; // kapasitas tenda
  signal_status?: SignalStatus;
  hazard_note?: string;
}

export interface TrailSegment {
  id: number;
  trail_id: number;
  from_point_id: number;
  to_point_id: number;
  distance_km: number;
  ascent_m: number;
  descent_m: number;
  est_minutes: number;
  slope_pct: number;
  difficulty: DifficultyLevel;
  notes: string;
}

export interface ElevationDataset {
  id: number;
  mountain_id: number;
  trail_id: number;
  source_name: string; // e.g., "Simulasi DEM Terinterpolasi (berbasis elevasi pos jalur)"
  resolution_m: number;
  min_alt: number;
  max_alt: number;
  grid_size: number;
  updated_at: string;
  is_simulated: boolean;
}

export interface QuotaOverride {
  id: number;
  trail_id: number;
  date: string; // YYYY-MM-DD
  quota: number;
  reason: string;
}

export interface Climber {
  id: number;
  booking_id: number;
  name: string;
  id_number: string;
  age: number;
  birth_date?: string;
  gender: 'L' | 'P';
  nationality?: 'WNI' | 'WNA';
  province?: string;
  phone: string;
  emergency_contact: string;
  health_note: string;
  experience_level?: 'pemula' | 'menengah' | 'berpengalaman';
  guardian_statement_signed?: boolean;
}

// ==================== TARIF & PEMBAYARAN ====================

export type TariffChargeUnit = 'per_person_activity' | 'per_person_day' | 'per_booking';
export type TariffDayScope = 'semua' | 'weekday' | 'weekend_libur';
export type TariffNationalityScope = 'semua' | 'WNI' | 'WNA';

export interface TariffComponent {
  id: number;
  rule_id: number;
  name: string; // e.g. Tiket Masuk Pendakian, Biaya Camping, Asuransi, Jasa Guide
  category: 'tiket' | 'camping' | 'asuransi' | 'tambahan' | 'guide' | 'porter';
  unit: TariffChargeUnit;
  amount: number;
  mandatory: boolean;
  day_scope: TariffDayScope;
  nationality_scope: TariffNationalityScope;
  notes?: string;
}

export interface TariffRule {
  id: number;
  mountain_id: number;
  trail_id: number | null; // null = berlaku seluruh jalur gunung
  name: string;
  active: boolean;
  valid_from?: string;
  valid_to?: string;
  allow_reschedule: boolean;
  reschedule_cutoff_days: number;
}

export interface TariffLineItem {
  name: string;
  category: string;
  formula: string;
  subtotal: number;
  mandatory: boolean;
}

export interface TariffCalculationResult {
  days: number;
  nights: number;
  weekendDays: number;
  weekdayDays: number;
  wniCount: number;
  wnaCount: number;
  guideCount: number;
  lineItems: TariffLineItem[];
  mandatoryTotal: number;
  optionalTotal: number;
  totalPrice: number;
}

export interface PaymentTransaction {
  id: number;
  booking_id: number;
  transaction_code: string;
  amount: number;
  method: 'QRIS' | 'Virtual Account' | 'Loket Basecamp';
  status: 'menunggu pembayaran' | 'berhasil' | 'kedaluwarsa' | 'dibatalkan' | 'refund';
  paid_at?: string | null;
  created_at: string;
  breakdown_summary: TariffLineItem[];
}

export interface RefundRecord {
  id: number;
  booking_id: number;
  transaction_id: number;
  amount: number;
  reason: string;
  status: 'diajukan' | 'diproses' | 'selesai';
  requested_at: string;
}

// ==================== KESEHATAN & KESELAMATAN ====================

export interface HealthQuestionnaireAnswers {
  q1_heart_disease: boolean;
  q2_hypertension: boolean;
  q3_asthma_respiratory: boolean;
  q4_diabetes_epilepsy: boolean;
  q5_chest_pain_dizzy_30d: boolean;
  q6_knee_ankle_back_injury: boolean;
  q7_altitude_sickness_history: boolean;
  q8_severe_allergy: boolean;
  q9_routine_medication: boolean;
  q10_pregnant_or_post_surgery: boolean;
  q11_exhausted_or_unfit_48h: boolean;
  q12_fever_flu_diarrhea: boolean;
  q13_understands_cold_hypothermia_risk: boolean;
  q14_able_walk_with_pack_hours: boolean;
}

export interface HealthDocument {
  id: number;
  booking_id: number;
  climber_index: number;
  climber_name: string;
  file_name: string;
  file_preview_note?: string;
  clinic_name: string;
  issued_date: string; // YYYY-MM-DD
  expiry_date: string; // YYYY-MM-DD
  is_valid_for_climb: boolean;
  uploaded_at: string;
}

export interface HealthDeclaration {
  id: number;
  booking_id: number;
  climber_index: number;
  climber_name: string;
  climber_age: number;
  height_cm: number;
  weight_kg: number;
  bmi: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  resting_pulse?: number;
  answers: HealthQuestionnaireAnswers;
  readiness: ReadinessLevel;
  readiness_reasons: string[];
  requires_guardian_statement: boolean;
  guardian_statement_confirmed: boolean;
  consent_given: boolean;
  digital_signature: string;
  signed_at: string;
  verify_status: HealthVerifyStatus;
  verify_note?: string;
  verified_by?: string;
  verified_at?: string;
}

export interface BriefingRecord {
  id: number;
  booking_id: number;
  officer_name: string;
  completed_at: string;
  pulse_avg?: number;
  onsite_condition: 'layak_naik' | 'observasi' | 'tunda';
  onsite_notes: string;
  override_health_reason?: string;
}

// ==================== ECOTRACK (PENGELOLAAN SAMPAH) ====================

export interface WasteChecklistItem {
  category:
    | 'bungkus_makanan'
    | 'kemasan_makanan_instan'
    | 'botol_minuman'
    | 'plastik_pembungkus'
    | 'tisu_perlengkapan_pribadi'
    | 'trash_bag'
    | 'kaleng_atau_baterai';
  label: string;
  qty_up: number;
  qty_down: number;
}

export interface TrashDeclaration {
  id: number;
  booking_id: number;
  items: WasteChecklistItem[];
  total_items_up: number;
  total_items_down: number;
  declared_willing: boolean;
  eco_status: EcoTrackStatus;
  weight_down_kg?: number;
  inspector_name?: string;
  inspected_at?: string;
  discrepancy_note?: string;
  violation_recorded?: boolean;
  created_at: string;
}

// ==================== OPERASIONAL, PEMANDU, BLACKLIST ====================

export interface Guide {
  id: number;
  name: string;
  type: 'guide' | 'porter';
  mountain_id: number;
  phone: string;
  license_number: string;
  cert_expiry: string; // YYYY-MM-DD
  daily_rate: number;
  status: 'aktif' | 'cuti' | 'nonaktif';
}

export interface BookingGuide {
  id: number;
  booking_id: number;
  guide_id: number;
  role: 'guide' | 'porter';
  assigned_at: string;
}

export interface BlacklistEntry {
  id: number;
  id_number: string; // NIK / Paspor
  name: string;
  reason: string;
  violation_type: 'sampah' | 'merusak_alam' | 'jalur_ilegal' | 'etiket' | 'lainnya';
  active: boolean;
  start_date: string;
  end_date?: string | null; // null = permanen
  created_by: string;
}

export interface TrailClosure {
  id: number;
  mountain_id: number;
  trail_id: number | null; // null = seluruh gunung
  reason: string;
  closure_type: 'penuh' | 'parsial';
  start_date: string;
  end_date: string;
  active: boolean;
  created_by: string;
}

export interface TrailConditionReport {
  id: number;
  mountain_id: number;
  trail_id: number;
  user_id: number;
  user_name: string;
  condition_summary: string;
  weather_status: 'cerah' | 'berkabut' | 'hujan' | 'angin_kencang';
  trail_surface: 'kering' | 'lembap' | 'licin_berlumpur' | 'berpasir_terjal';
  water_notes: string;
  reported_at: string;
}

export interface AppNotification {
  id: number;
  user_id: number | null; // null = broadcast untuk semua
  title: string;
  message: string;
  category: 'jadwal' | 'penutupan' | 'pembayaran' | 'kesehatan' | 'ecotrack' | 'sar';
  read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: number;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  target_type: string;
  target_id: string;
  detail: string;
  created_at: string;
}

export interface SystemSettings {
  booking_window_days: number;
  payment_expiry_minutes: number;
  min_group_size: number;
  max_group_size: number;
  max_duration_days: number;
  default_guide_ratio: number;
  health_doc_validity_days: number;
  ecotrack_mandatory: boolean;
  allow_user_reschedule: boolean;
  reschedule_cutoff_days: number;
  updated_at: string;
}

// ==================== BOOKING & CHECKIN ====================

export interface Booking {
  id: number;
  user_id: number;
  trail_id: number;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  agreed_descent_deadline?: string; // e.g. "2026-12-12 17:00 WIB"
  group_size: number;
  total_price: number;
  payment_status: PaymentStatus;
  booking_code: string;
  status: BookingStatus;
  created_at: string; // ISO string
  include_insurance?: boolean;
  need_guide?: boolean;
  need_porter?: boolean;
  nationality_mix?: { wni: number; wna: number };
  tariff_breakdown?: TariffLineItem[];
  share_token?: string;
  rescheduled_from?: string;
  climbers?: Climber[];
  health_declarations?: HealthDeclaration[];
  health_documents?: HealthDocument[];
  trash_declaration?: TrashDeclaration;
  payment_transaction?: PaymentTransaction;
  assigned_guides?: BookingGuide[];
}

export interface Checkin {
  id: number;
  booking_id: number;
  checkin_time: string;
  checkout_time: string | null;
  actual_count: number;
  status: CheckinStatus;
  current_est_pos?: string;
  briefing_done?: boolean;
  briefing_time?: string;
  officer_pulse_avg?: number;
  officer_health_override_reason?: string;
  overdue_note?: string;
}

export interface Announcement {
  id: number;
  mountain_id: number;
  title: string;
  content: string;
  type: AnnouncementType;
  start_date: string;
  end_date: string;
}

export interface Incident {
  id: number;
  booking_id: number;
  mountain_id?: number;
  trail_id?: number;
  type: IncidentType;
  severity?: IncidentSeverity;
  lat?: number;
  lng?: number;
  location_label?: string;
  responders?: string;
  description: string;
  status: IncidentStatus;
  timeline?: Array<{ at: string; status: IncidentStatus; note: string }>;
  reported_at: string;
}

export interface Review {
  id: number;
  user_id: number;
  mountain_id: number;
  rating: number;
  comment: string;
  photo_label?: string;
  created_at: string;
  user_name?: string;
}

export interface DailyQuotaInfo {
  date: string;
  quota: number;
  used: number;
  remaining: number;
  status: 'tersedia' | 'hampir_penuh' | 'penuh';
  reason?: string;
}

export interface CreateBookingPayload {
  trail_id: number;
  start_date: string;
  end_date: string;
  agreed_descent_deadline?: string;
  group_size: number;
  include_insurance: boolean;
  need_guide?: boolean;
  need_porter?: boolean;
  climbers: Omit<Climber, 'id' | 'booking_id'>[];
  health_declarations?: Array<
    Omit<HealthDeclaration, 'id' | 'booking_id' | 'verify_status' | 'verify_note' | 'verified_by' | 'verified_at'>
  >;
  health_documents?: Array<Omit<HealthDocument, 'id' | 'booking_id'>>;
  waste_items?: WasteChecklistItem[];
  waste_declared_willing?: boolean;
}

export interface ReportSummary {
  total_bookings: number;
  total_climbers: number;
  total_revenue: number;
  active_climbers: number;
  completed_bookings: number;
  cancelled_bookings: number;
  wni_count: number;
  wna_count: number;
  age_groups: { under_18: number; age_18_35: number; age_36_55: number; over_55: number };
  readiness_distribution: { HIJAU: number; KUNING: number; MERAH: number };
  ecotrack_compliance_pct: number;
  ecotrack_total_waste_kg: number;
  avg_descent_hours: number;
  overdue_count: number;
  incidents_count: number;
  by_province: Array<{ province: string; count: number }>;
  by_mountain: Array<{
    mountain_id: number;
    mountain_name: string;
    bookings_count: number;
    climbers_count: number;
    revenue: number;
  }>;
}
