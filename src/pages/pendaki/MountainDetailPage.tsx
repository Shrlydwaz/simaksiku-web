import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Backpack,
  CalendarPlus,
  CheckSquare,
  CloudSun,
  Compass,
  Droplets,
  Info,
  MapPin,
  Megaphone,
  PhoneCall,
  ReceiptText,
  ShieldAlert,
  Star,
  UserCheck,
  Wind,
  X,
} from 'lucide-react';
import gedeImg from '../../assets/images/gunung_gede_pangrango_1796795314443.jpg';
import kerinciImg from '../../assets/images/gunung_kerinci_1796795315750.jpg';
import merbabuImg from '../../assets/images/gunung_merbabu_1796795315083.jpg';
import prauImg from '../../assets/images/gunung_prau_1796795314390.jpg';
import rinjaniImg from '../../assets/images/gunung_rinjani_1796795314551.jpg';
import semeruImg from '../../assets/images/gunung_semeru_1796795314169.jpg';
import { TrailMapViewer } from '../../components/TrailMapViewer';
import * as api from '../../services/api';
import { MOUNTAIN_EXTRAS } from '../../services/mockData';
import { formatRupiah, formatTanggalID } from '../../services/quota';
import type {
  Announcement,
  Mountain,
  Review,
  TariffComponent,
  TariffRule,
  Trail,
  TrailClosure,
  TrailConditionReport,
  TrailPoint,
  TrailSegment,
  User,
} from '../../types';

function getMountainFallbackImage(name?: string): string {
  const lower = (name || '').toLowerCase();
  if (lower.includes('gede') || lower.includes('pangrango')) return gedeImg;
  if (lower.includes('kerinci')) return kerinciImg;
  if (lower.includes('merbabu')) return merbabuImg;
  if (lower.includes('prau')) return prauImg;
  if (lower.includes('rinjani')) return rinjaniImg;
  if (lower.includes('semeru')) return semeruImg;
  return rinjaniImg;
}

function getSafeMountainImage(mountain: Mountain): string {
  const raw = mountain as Mountain & Record<string, unknown>;
  const candidates = [raw.photo_url, raw.image_url, raw.image, raw.photo, raw.cover_image];
  for (const val of candidates) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('data:image/')
      ) {
        return trimmed;
      }
    }
  }
  return getMountainFallbackImage(mountain.name);
}

function getSafeTicketPrice(mountain: Mountain, mTrails: Trail[]): number {
  const rawM = mountain as Mountain & Record<string, unknown>;
  const mountainCandidates = [
    rawM.ticket_price,
    rawM.price,
    rawM.base_price,
    rawM.simaksi_price,
    rawM.entry_fee,
  ];
  for (const val of mountainCandidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }

  const trailPrices: number[] = [];
  for (const t of mTrails) {
    const rawT = t as Trail & Record<string, unknown>;
    const tCandidates = [rawT.ticket_price, rawT.price, rawT.base_price, rawT.fee, rawT.simaksi_fee];
    for (const val of tCandidates) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        trailPrices.push(num);
        break;
      }
    }
  }
  if (trailPrices.length > 0) {
    return Math.min(...trailPrices);
  }

  return 0;
}

interface MountainDetailPageProps {
  mountainId: number;
  user: User | null;
  onBack: () => void;
  onRequireLogin: (reason: string) => void;
  onBookTrail: (mountainId: number, trailId?: number) => void;
}

export const MountainDetailPage: React.FC<MountainDetailPageProps> = ({
  mountainId,
  user,
  onBack,
  onRequireLogin,
  onBookTrail,
}) => {
  const [mountain, setMountain] = useState<Mountain | null>(null);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [trailPoints, setTrailPoints] = useState<TrailPoint[]>([]);
  const [trailSegments, setTrailSegments] = useState<TrailSegment[]>([]);
  const [closures, setClosures] = useState<TrailClosure[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [conditions, setConditions] = useState<TrailConditionReport[]>([]);
  const [tariffRule, setTariffRule] = useState<TariffRule | null>(null);
  const [tariffComponents, setTariffComponents] = useState<TariffComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);

  // Trail Condition submission state
  const [showCondForm, setShowCondForm] = useState(false);
  const [condTrailId, setCondTrailId] = useState<number>(0);
  const [condSummary, setCondSummary] = useState('');
  const [condWeather, setCondWeather] = useState<TrailConditionReport['weather_status']>('cerah');
  const [condSurface, setCondSurface] = useState<TrailConditionReport['trail_surface']>('kering');
  const [condWater, setCondWater] = useState('');
  const [condSubmitting, setCondSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const fetchMountainSafe = async (): Promise<Mountain | null> => {
          try {
            return await api.getMountainById(mountainId);
          } catch {
            const list = await api.getMountains().catch(() => []);
            return list.find((item) => Number(item.id) === Number(mountainId)) ?? null;
          }
        };

        const [m, tList, allPts, allSegs, allClosures, annList, revList, condList, rules] =
          await Promise.all([
            fetchMountainSafe(),
            api.getTrails(mountainId).catch(() => []),
            api.getTrailPoints().catch(() => []),
            api.getTrailSegments().catch(() => []),
            api.getTrailClosures().catch(() => []),
            api.getAnnouncements(mountainId).catch(() => []),
            api.getReviews(mountainId).catch(() => []),
            api.getTrailConditions(mountainId).catch(() => []),
            api.getTariffRules(mountainId).catch(() => []),
          ]);
        if (!active) return;
        setMountain(m);
        const filteredTrails = Array.isArray(tList)
          ? tList.filter((t) => Number(t.mountain_id) === Number(mountainId))
          : [];
        setTrails(filteredTrails);
        setCondTrailId(filteredTrails[0]?.id ?? 0);
        const trailIds = new Set(filteredTrails.map((t) => t.id));
        setTrailPoints(
          Array.isArray(allPts) ? allPts.filter((p) => trailIds.has(p.trail_id)) : []
        );
        setTrailSegments(
          Array.isArray(allSegs) ? allSegs.filter((s) => trailIds.has(s.trail_id)) : []
        );
        setClosures(
          Array.isArray(allClosures)
            ? allClosures.filter((c) => c.active && Number(c.mountain_id) === Number(mountainId))
            : []
        );
        setAnnouncements(Array.isArray(annList) ? annList : []);
        setReviews(Array.isArray(revList) ? revList : []);
        setConditions(Array.isArray(condList) ? condList : []);
        const rule = Array.isArray(rules) ? rules[0] ?? null : null;
        setTariffRule(rule);
        if (rule) {
          const comps = await api.getTariffComponents(rule.id).catch(() => []);
          if (active) setTariffComponents(Array.isArray(comps) ? comps : []);
        } else {
          setTariffComponents([]);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat detail gunung.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [mountainId]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const handleSubmitCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireLogin('Masuk untuk mengirimkan laporan kondisi jalur terbaru.');
      return;
    }
    setCondSubmitting(true);
    try {
      const created = await api.createTrailConditionReport({
        mountain_id: mountainId,
        trail_id: condTrailId || trails[0]?.id || 1,
        condition_summary: condSummary,
        weather_status: condWeather,
        trail_surface: condSurface,
        water_notes: condWater,
      });
      setConditions((prev) => [created, ...prev]);
      setCondSummary('');
      setCondWater('');
      setShowCondForm(false);
    } finally {
      setCondSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-64 rounded-3xl bg-slate-200 animate-pulse" />
        <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !mountain) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-red-700">{error || 'Gunung tidak ditemukan.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-semibold"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  const extras = MOUNTAIN_EXTRAS[mountain.id] ?? MOUNTAIN_EXTRAS[1];
  const ticketPrice = getSafeTicketPrice(mountain, trails);

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Daftar Gunung
        </button>
      </div>

      {/* Hero Mountain Header */}
      <section className="relative rounded-3xl overflow-hidden bg-emerald-950 text-white border border-emerald-900">
        <img
          src={getSafeMountainImage(mountain)}
          alt={mountain.name}
          referrerPolicy="no-referrer"
          onError={(e) => {
            const fallback = getMountainFallbackImage(mountain.name);
            if (e.currentTarget.src !== fallback) {
              e.currentTarget.src = fallback;
            }
          }}
          className="w-full h-72 sm:h-96 object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-300">
              <span>{mountain.province}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {(mountain.height_mdpl ?? 0).toLocaleString('id-ID')} mdpl
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">Kesulitan {mountain.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>Status: {mountain.status === 'buka' ? 'Buka' : 'Tutup'}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold">{mountain.name}</h1>
            <p className="text-sm text-slate-200 leading-relaxed">{mountain.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowEmergencyModal(true)}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-bold transition-colors inline-flex items-center gap-2"
            >
              <PhoneCall className="w-4 h-4" />
              Hubungi Darurat
            </button>

            <button
              type="button"
              disabled={mountain.status !== 'buka'}
              onClick={() => onBookTrail(mountain.id)}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-slate-600 text-white text-sm font-bold transition-colors inline-flex items-center gap-2"
            >
              <CalendarPlus className="w-4 h-4" />
              Daftar Simaksi ({formatRupiah(ticketPrice)}/hari)
            </button>
          </div>
        </div>
      </section>

      {/* Active Trail Closures Banner */}
      {closures.length > 0 && (
        <section className="space-y-2">
          {closures.map((c) => {
            const tr = trails.find((t) => t.id === c.trail_id);
            return (
              <div
                key={c.id}
                className="rounded-2xl bg-rose-50 border border-rose-300 p-4 text-rose-950 flex items-start gap-3"
              >
                <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm space-y-0.5">
                  <p className="font-bold">
                    Penutupan Jalur Aktif: {tr ? tr.name : 'Seluruh Jalur'} ({c.closure_type.toUpperCase()})
                  </p>
                  <p>
                    {c.reason} (Berlaku {formatTanggalID(c.start_date)} s.d. {formatTanggalID(c.end_date)})
                  </p>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Active Announcements */}
      {announcements.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-orange-600" />
            Pengumuman Resmi Pengelola
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {announcements.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl border p-4 space-y-1.5 ${
                  a.type === 'penutupan'
                    ? 'bg-red-50 border-red-200 text-red-950'
                    : a.type === 'peringatan'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                    {a.type === 'penutupan' ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : a.type === 'peringatan' ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Info className="w-4 h-4" />
                    )}
                    {a.type}
                  </span>
                  <span className="text-xs opacity-75 tabular-nums">
                    {formatTanggalID(a.start_date)} – {formatTanggalID(a.end_date)}
                  </span>
                </div>
                <h3 className="text-sm font-bold">{a.title}</h3>
                <p className="text-xs sm:text-sm leading-relaxed opacity-90">{a.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Weather, Tariff & Emergency Summary Row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <CloudSun className="w-5 h-5" />
            Prakiraan Cuaca Jalur (Simulasi)
          </div>
          <p className="text-sm font-semibold text-slate-900">{extras.weather.summary}</p>
          <div className="flex items-center gap-4 pt-1 text-xs text-slate-600 tabular-nums">
            <span>Suhu: {extras.weather.tempMin}°C – {extras.weather.tempMax}°C</span>
            <span className="flex items-center gap-1">
              <Wind className="w-3.5 h-3.5" /> {extras.weather.windKmh} km/jam
            </span>
            <span>Hujan: {extras.weather.rainChance}%</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
            <PhoneCall className="w-5 h-5" />
            Kontak Darurat &amp; SAR
          </div>
          <p className="text-xs text-slate-700">
            <strong>{extras.emergencyContacts.basecampName}:</strong>{' '}
            <span className="font-mono">{extras.emergencyContacts.basecampPhone}</span>
          </p>
          <p className="text-xs text-slate-700">
            <strong>{extras.emergencyContacts.sarName}:</strong>{' '}
            <span className="font-mono">{extras.emergencyContacts.sarPhone}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-amber-600 font-bold text-sm">
            <Star className="w-5 h-5 fill-amber-500" />
            Penilaian Pendaki
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-display font-extrabold text-slate-900 tabular-nums">
              {avgRating ?? '—'}
            </span>
            <span className="text-xs text-slate-500">/ 5.0 ({reviews.length} ulasan)</span>
          </div>
          <p className="text-xs text-slate-600">
            Surat Keterangan Sehat berlaku maks. {mountain.health_doc_validity_days ?? 7} hari.
          </p>
        </div>
      </section>

      {/* Integrated 2D Leaflet + 3D DEM + Elevation Profile + Offline Pack */}
      <section>
        <TrailMapViewer
          mountainId={mountain.id}
          mountainName={mountain.name}
          trails={trails}
          trailPoints={trailPoints}
          trailSegments={trailSegments}
        />
      </section>

      {/* Dynamic Tariff Structure Preview */}
      {tariffComponents.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
              <ReceiptText className="w-5 h-5 text-emerald-800" />
              Ketentuan Tarif &amp; Retribusi ({tariffRule?.name})
            </h2>
            <span className="text-xs text-slate-600">
              Reschedule diizinkan maks H-{tariffRule?.reschedule_cutoff_days ?? 2}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {tariffComponents.map((tc) => (
              <div
                key={tc.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold text-slate-900">{tc.name}</p>
                  <p className="text-slate-500">
                    {tc.mandatory ? 'Wajib' : 'Opsional'} ·{' '}
                    {tc.unit === 'per_person_day'
                      ? 'Per org / hari'
                      : tc.unit === 'per_person_activity'
                      ? 'Per org / kegiatan'
                      : 'Per booking / hari'}
                  </p>
                </div>
                <span className="font-mono font-bold text-emerald-900 tabular-nums shrink-0">
                  {formatRupiah(tc.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Trails & Posts List */}
      <section className="space-y-4">
        <h2 className="text-xl font-display font-bold text-slate-900">
          Daftar Jalur Pendakian &amp; Ketentuan Jalur
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {trails.map((trail) => {
            const pts = trailPoints
              .filter((p) => p.trail_id === trail.id)
              .sort((a, b) => a.order_no - b.order_no);

            return (
              <div
                key={trail.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{trail.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        Jarak {trail.distance_km} km · Est. {trail.est_duration_hours} jam · Kesulitan{' '}
                        <span className="capitalize">{trail.difficulty}</span> · Kuota {trail.daily_quota}/hari
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                        trail.status === 'buka'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-red-100 text-red-900'
                      }`}
                    >
                      {trail.status === 'buka' ? 'Jalur Buka' : 'Jalur Tutup'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    {trail.requires_guide && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-semibold flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" />
                        Wajib Pemandu (1:{trail.guide_ratio ?? 5})
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-900 font-semibold flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5" />
                      {trail.has_water_source ? 'Ada Sumber Air' : 'Bawa Air Cadangan'}
                    </span>
                    {trail.total_ascent_m && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono tabular-nums">
                        Tanjakan +{trail.total_ascent_m} m
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-700">{trail.notes}</p>

                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-500 mb-2">
                      Pos di Jalur Ini ({pts.length} titik):
                    </p>
                    <ol className="space-y-1.5 text-xs">
                      {pts.map((pt) => (
                        <li key={pt.id} className="flex items-center justify-between gap-2 text-slate-700">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <strong className="font-semibold text-slate-900">{pt.name}</strong>
                            <span className="text-slate-500">({pt.type})</span>
                          </span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {pt.altitude} mdpl
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={trail.status !== 'buka' || mountain.status !== 'buka'}
                  onClick={() => onBookTrail(mountain.id, trail.id)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold transition-colors"
                >
                  {trail.status === 'buka'
                    ? `Daftar Pendakian ${trail.name}`
                    : 'Jalur Ditutup Sementara'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trail Conditions Live Feed */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-800" />
              Laporan Kondisi Jalur Terbaru ({conditions.length})
            </h2>
            <p className="text-xs text-slate-600">
              Informasi terkini cuaca mikro, kondisi tanah, dan debit sumber air dari petugas &amp; pendaki.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!user) {
                onRequireLogin('Masuk untuk melaporkan kondisi jalur.');
                return;
              }
              setShowCondForm((v) => !v);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-900 text-white text-xs font-bold"
          >
            {showCondForm ? 'Batal' : '+ Laporkan Kondisi Jalur'}
          </button>
        </div>

        {showCondForm && (
          <form
            onSubmit={handleSubmitCondition}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={condTrailId}
                onChange={(e) => setCondTrailId(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                {trails.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={condWeather}
                onChange={(e) => setCondWeather(e.target.value as TrailConditionReport['weather_status'])}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="cerah">Cuaca: Cerah</option>
                <option value="berkabut">Cuaca: Berkabut</option>
                <option value="hujan">Cuaca: Hujan</option>
                <option value="angin_kencang">Cuaca: Angin Kencang</option>
              </select>
              <select
                value={condSurface}
                onChange={(e) => setCondSurface(e.target.value as TrailConditionReport['trail_surface'])}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="kering">Permukaan: Kering</option>
                <option value="lembap">Permukaan: Lembap</option>
                <option value="licin_berlumpur">Permukaan: Licin / Berlumpur</option>
                <option value="berpasir_terjal">Permukaan: Berpasir Terjal</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={condSummary}
              onChange={(e) => setCondSummary(e.target.value)}
              placeholder="Ringkasan kondisi jalur (mis. Pos 2 menuju Sabana berkabut & angin kencang)..."
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
            />
            <input
              type="text"
              value={condWater}
              onChange={(e) => setCondWater(e.target.value)}
              placeholder="Catatan ketersediaan sumber air di pos..."
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
            />
            <button
              type="submit"
              disabled={condSubmitting}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
            >
              {condSubmitting ? 'Mengirim...' : 'Terbitkan Laporan'}
            </button>
          </form>
        )}

        {conditions.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada laporan kondisi jalur terbaru.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {conditions.map((c) => {
              const tr = trails.find((t) => t.id === c.trail_id);
              return (
                <div key={c.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {tr?.name ?? 'Jalur'} · {c.user_name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold capitalize">
                      {c.weather_status.replace('_', ' ')} · {c.trail_surface.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{c.condition_summary}</p>
                  {c.water_notes && (
                    <p className="text-sky-800 font-medium">Air: {c.water_notes}</p>
                  )}
                  <p className="text-[11px] text-slate-400">{formatTanggalID(c.reported_at)}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SOP & Gear Checklist */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-emerald-800" />
            Aturan, SOP &amp; EcoTrack
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5 leading-relaxed">
            {extras.sop.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-display font-bold text-slate-900 flex items-center gap-2">
            <Backpack className="w-5 h-5 text-orange-600" />
            Checklist Perlengkapan Wajib
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-700">
            {extras.gearChecklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <span className="text-emerald-700 font-bold">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Reviews Section */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-display font-bold text-slate-900">
          Ulasan Pendaki ({reviews.length})
        </h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500">
            Belum ada ulasan untuk gunung ini. Selesaikan pendakian Anda untuk memberikan ulasan pertama.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{r.user_name || 'Pendaki'}</span>
                  <span className="text-xs font-bold text-amber-700 flex items-center gap-1 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {r.rating}/5
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{r.comment}</p>
                {r.photo_label && (
                  <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 inline-block px-2 py-0.5 rounded">
                    Lampiran: {r.photo_label}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">{formatTanggalID(r.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Emergency Contacts Modal */}
      {showEmergencyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kontak Darurat Pendakian"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-red-700 flex items-center gap-2">
                <PhoneCall className="w-5 h-5" />
                Hubungi Darurat ({mountain.name})
              </h3>
              <button
                type="button"
                onClick={() => setShowEmergencyModal(false)}
                aria-label="Tutup kontak darurat"
                className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600">
              Gunakan nomor di bawah ini hanya untuk kondisi darurat medis, tersesat, atau evakuasi di jalur pendakian.
            </p>
            <div className="space-y-3">
              <a
                href={`tel:${extras.emergencyContacts.basecampPhone}`}
                className="block p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 transition-colors"
              >
                <span className="text-xs font-semibold text-slate-500 block">Basecamp Resmi</span>
                <span className="text-base font-bold text-slate-900 block">
                  {extras.emergencyContacts.basecampName}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-800">
                  {extras.emergencyContacts.basecampPhone}
                </span>
              </a>
              <a
                href={`tel:${extras.emergencyContacts.sarPhone}`}
                className="block p-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 transition-colors"
              >
                <span className="text-xs font-semibold text-red-700 block">Tim SAR / Evakuasi</span>
                <span className="text-base font-bold text-red-950 block">
                  {extras.emergencyContacts.sarName}
                </span>
                <span className="font-mono text-sm font-bold text-red-800">
                  {extras.emergencyContacts.sarPhone}
                </span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => setShowEmergencyModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};