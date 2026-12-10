import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Droplets,
  Flame,
  GitCompare,
  Mountain as MountainIcon,
  Route,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Timer,
  User as UserIcon,
  X,
} from 'lucide-react';
import gedeImg from '../../assets/images/gunung_gede_pangrango_1796795314443.jpg';
import kerinciImg from '../../assets/images/gunung_kerinci_1796795315750.jpg';
import merbabuImg from '../../assets/images/gunung_merbabu_1796795315083.jpg';
import prauImg from '../../assets/images/gunung_prau_1796795314390.jpg';
import rinjaniImg from '../../assets/images/gunung_rinjani_1796795314551.jpg';
import semeruImg from '../../assets/images/gunung_semeru_1796795314169.jpg';
import { CONFIG } from '../../config';
import * as api from '../../services/api';
import { addDaysISO, formatRupiah, toISODate } from '../../services/quota';
import { isManagerRole } from '../../services/permissions';
import type { Mountain, Trail, User } from '../../types';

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

function getSafeDurationHours(trail: Trail): number {
  const raw = Number((trail as Trail & { est_duration_hours?: unknown }).est_duration_hours);
  return Number.isFinite(raw) && raw > 0 ? raw : 6;
}

function getSafeDistanceKm(trail: Trail): number {
  const raw = Number((trail as Trail & { distance_km?: unknown }).distance_km);
  return Number.isFinite(raw) && raw >= 0 ? raw : 8;
}

function getSafeRemainingQuota(entry: unknown): number {
  if (!entry || typeof entry !== 'object') return 0;
  const obj = entry as Record<string, unknown>;
  const raw = Number(obj.remaining ?? obj.remaining_quota ?? 0);
  return Number.isFinite(raw) ? Math.max(0, raw) : 0;
}

interface BerandaPageProps {
  user: User | null;
  onSelectMountain: (mountainId: number) => void;
  onStartBooking: (mountainId?: number) => void;
  onOpenAdmin?: () => void;
  onQuickSwitchRole: (role: 'pendaki' | 'pengelola') => void;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  sulit: 'Sulit',
  ekstrem: 'Ekstrem',
};

type PresetKey = 'all' | 'pemula' | 'air' | 'tektok' | 'tinggi';

export const BerandaPage: React.FC<BerandaPageProps> = ({
  user,
  onSelectMountain,
  onStartBooking,
  onOpenAdmin,
  onQuickSwitchRole,
}) => {
  const isManager = isManagerRole(user?.role);

  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [quotaMap, setQuotaMap] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activePreset, setActivePreset] = useState<PresetKey>('all');
  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('semua');
  const [difficultyFilter, setDifficultyFilter] = useState('semua');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [heightFilter, setHeightFilter] = useState('semua');
  const [onlyBeginner, setOnlyBeginner] = useState(false);
  const [onlyWater, setOnlyWater] = useState(false);
  const [onlyOneDay, setOnlyOneDay] = useState(false);

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    provinceFilter !== 'semua' ||
    difficultyFilter !== 'semua' ||
    statusFilter !== 'semua' ||
    heightFilter !== 'semua' ||
    onlyBeginner ||
    onlyWater ||
    onlyOneDay;

  const resetAllFilters = () => {
    setActivePreset('all');
    setSearch('');
    setProvinceFilter('semua');
    setDifficultyFilter('semua');
    setStatusFilter('semua');
    setHeightFilter('semua');
    setOnlyBeginner(false);
    setOnlyWater(false);
    setOnlyOneDay(false);
  };

  const applyPreset = (preset: PresetKey) => {
    setActivePreset(preset);
    setDifficultyFilter('semua');
    setHeightFilter('semua');
    setOnlyBeginner(false);
    setOnlyWater(false);
    setOnlyOneDay(false);

    if (preset === 'pemula') {
      setOnlyBeginner(true);
      setHeightFilter('under3000');
    } else if (preset === 'air') {
      setOnlyWater(true);
    } else if (preset === 'tektok') {
      setOnlyOneDay(true);
    } else if (preset === 'tinggi') {
      setHeightFilter('3000plus');
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [mList, tList] = await Promise.all([api.getMountains(), api.getTrails()]);
        if (!active) return;
        setMountains(mList);
        setTrails(tList);

        const today = toISODate(new Date());
        const next3 = addDaysISO(today, 2);
        const quotaEntries: Record<number, number> = {};

        await Promise.all(
          mList.map(async (m) => {
            const openTrails = tList.filter((t) => t.mountain_id === m.id && t.status === 'buka');
            let sumRemaining = 0;
            for (const tr of openTrails) {
              const qList = await api.getQuota(tr.id, today, next3).catch(() => []);
              if (Array.isArray(qList) && qList.length > 0) {
                sumRemaining += getSafeRemainingQuota(qList[0]);
              }
            }
            quotaEntries[m.id] = sumRemaining;
          })
        );
        if (active) setQuotaMap(quotaEntries);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat daftar gunung.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const provinces = useMemo(
    () =>
      Array.from(
        new Set(
          mountains
            .map((m) => (m.province || '').trim())
            .filter((p): p is string => Boolean(p))
        )
      ),
    [mountains]
  );

  const statsSummary = useMemo(() => {
    const openMountains = mountains.filter((m) => m.status === 'buka').length;
    const openTrails = trails.filter((t) => t.status === 'buka').length;
    const totalQuotaToday = mountains
      .filter((m) => m.status === 'buka')
      .reduce((acc, m) => acc + (quotaMap[m.id] ?? 0), 0);
    return { openMountains, openTrails, totalQuotaToday };
  }, [mountains, trails, quotaMap]);

  const filteredMountains = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mountains.filter((m) => {
      const mTrails = trails.filter((t) => t.mountain_id === m.id);
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !(m.province || '').toLowerCase().includes(q) &&
        !mTrails.some((t) => t.name.toLowerCase().includes(q))
      ) {
        return false;
      }
      if (provinceFilter !== 'semua' && m.province !== provinceFilter) return false;
      if (difficultyFilter !== 'semua' && m.difficulty !== difficultyFilter) return false;
      if (statusFilter !== 'semua' && m.status !== statusFilter) return false;
      if (heightFilter === 'under3000' && (m.height_mdpl ?? 0) >= 3000) return false;
      if (heightFilter === '3000plus' && (m.height_mdpl ?? 0) < 3000) return false;
      if (onlyBeginner && !m.beginner_friendly && m.difficulty !== 'mudah') return false;
      if (onlyWater && !mTrails.some((t) => t.has_water_source)) return false;
      if (onlyOneDay && !mTrails.some((t) => getSafeDurationHours(t) <= 8)) return false;
      return true;
    });
  }, [
    mountains,
    trails,
    search,
    provinceFilter,
    difficultyFilter,
    statusFilter,
    heightFilter,
    onlyBeginner,
    onlyWater,
    onlyOneDay,
  ]);

  const matchingOpenTrailsCount = useMemo(() => {
    const allowedIds = new Set(filteredMountains.map((m) => m.id));
    return trails.filter((t) => allowedIds.has(t.mountain_id) && t.status === 'buka').length;
  }, [filteredMountains, trails]);

  const toggleCompare = (mId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(mId)) return prev.filter((id) => id !== mId);
      if (prev.length >= 3) return [...prev.slice(1), mId];
      return [...prev, mId];
    });
  };

  const comparedMountains = useMemo(
    () => mountains.filter((m) => compareIds.includes(m.id)),
    [mountains, compareIds]
  );

  return (
    <div className="space-y-8">
      {/* Hero Header + Strip Bawah */}
      <section
        className={`relative rounded-3xl overflow-hidden text-white border shadow-sm ${
          isManager ? 'bg-slate-900 border-orange-500/40' : 'bg-emerald-950 border-emerald-900'
        }`}
      >
        <img
          src={rinjaniImg}
          alt="Panorama kaldera dan danau vulkanik pegunungan Indonesia"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div
          className={`absolute inset-0 bg-gradient-to-r ${
            isManager
              ? 'from-slate-950/95 via-slate-900/85 to-orange-950/50'
              : 'from-emerald-950/95 via-emerald-950/80 to-emerald-950/40'
          }`}
        />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-4xl space-y-5">
          {isManager ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-200 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-orange-400" />
                <span>Mode Pengelola · Kontrol Kawasan &amp; Kuota</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-display font-extrabold leading-tight tracking-tight [text-wrap:balance]">
                Pantau Kuota, Cek Jalur &amp; Atur Kawasan Tanpa Ribet
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                Halo <strong>{user?.name}</strong>! Cek sisa kuota hari ini, pantau status jalur &amp; peta topografi 2D, lalu loncat ke Panel Pengelola buat verifikasi kesehatan, check-in/out, dan update data.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm sm:text-base transition-all duration-200 hover:-translate-y-0.5 inline-flex items-center gap-2 shadow-lg"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Masuk Panel Pengelola</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <a
                  href="#daftar-gunung"
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition-all duration-200 inline-flex items-center gap-2 border border-white/25"
                >
                  <Compass className="w-4 h-4" />
                  <span>Cek Daftar Gunung</span>
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs sm:text-sm font-semibold text-emerald-300">
                SIMAKSI Digital · Kuota Live · Peta Topografi · Cek Kesehatan · EcoTrack
              </p>
              <h1 className="text-3xl sm:text-5xl font-display font-extrabold leading-tight tracking-tight [text-wrap:balance]">
                Muncak Makin Terarah: Cek Kuota, Intip Jalur &amp; Gas Naik
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                Gak perlu tebak-tebakan lagi—pantau kuota harian, cek elevasi, titik air &amp; peta topografi 2D, isi skrining kesehatan, dan catat bawaan sampahmu lewat EcoTrack sebelum berangkat.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onStartBooking()}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm sm:text-base transition-all duration-200 hover:-translate-y-0.5 inline-flex items-center gap-2 shadow-lg"
                >
                  <span>Gas Daftar Simaksi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  href="#daftar-gunung"
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition-all duration-200 inline-flex items-center gap-2 border border-white/25"
                >
                  <Compass className="w-4 h-4" />
                  <span>Cari Gunung &amp; Jalur</span>
                </a>
              </div>
            </>
          )}

          {CONFIG.USE_MOCK && (
            <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-emerald-200 font-medium mr-1">Ganti Peran:</span>
              <button
                type="button"
                onClick={() => onQuickSwitchRole('pendaki')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  user?.role === 'pendaki'
                    ? 'bg-white text-emerald-950'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                Pendaki
              </button>
              <button
                type="button"
                onClick={() => onQuickSwitchRole('pengelola')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isManager
                    ? 'bg-orange-500 text-white'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Pengelola
              </button>
            </div>
          )}
        </div>

        {/* Strip Highlight di Bawah Header */}
        <div className="relative z-10 border-t border-white/15 bg-black/30 backdrop-blur-xs px-6 sm:px-10 lg:px-12 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span>
              <strong className="font-mono text-emerald-300 tabular-nums">
                {statsSummary.openMountains}
              </strong>{' '}
              Gunung &amp;{' '}
              <strong className="font-mono text-emerald-300 tabular-nums">
                {statsSummary.openTrails}
              </strong>{' '}
              Jalur Buka
            </span>
            <span aria-hidden="true" className="text-white/30">
              •
            </span>
            <span>
              Sisa Kuota Hari Ini:{' '}
              <strong className="font-mono text-amber-300 tabular-nums">
                {statsSummary.totalQuotaToday.toLocaleString('id-ID')} slot
              </strong>
            </span>
            <span aria-hidden="true" className="text-white/30">
              •
            </span>
            <span>Wajib cek fisik &amp; bawa turun sampah (EcoTrack)</span>
          </div>
          <span className="text-emerald-200/90 font-medium">
            Peta 2D Topografi &amp; Info Real-Time
          </span>
        </div>
      </section>

      {/* Eksplor Gunung & Jalur Aktif */}
      <section
        id="daftar-gunung"
        className="relative overflow-hidden bg-gradient-to-br from-emerald-50/80 via-white to-amber-50/70 border border-emerald-900/15 rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-900 text-white text-[11px] font-bold">
              <Route className="w-3.5 h-3.5 text-amber-300" />
              <span>Eksplor Gunung &amp; Jalur Aktif</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Gak perlu buka satu per satu—pilih mode pencarian cepat atau saring gunung &amp; jalurnya langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-950 text-xs font-mono font-bold tabular-nums shadow-2xs">
              {filteredMountains.length} gunung · {matchingOpenTrailsCount} jalur buka
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition-colors"
              >
                Reset Semua
              </button>
            )}
          </div>
        </div>

        {/* Preset Rekomendasi Berwarna */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => applyPreset('all')}
            className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
              activePreset === 'all' && !hasActiveFilter
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-white/90 hover:bg-white text-slate-800 border-slate-200'
            }`}
          >
            <span className="text-xs font-extrabold block">Semua Rute</span>
            <span
              className={`text-[11px] block mt-0.5 ${
                activePreset === 'all' && !hasActiveFilter ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Lihat semua gunung
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyPreset('pemula')}
            className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
              activePreset === 'pemula'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-950 border-emerald-200'
            }`}
          >
            <span className="text-xs font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Ramah Pemula
            </span>
            <span
              className={`text-[11px] block mt-0.5 ${
                activePreset === 'pemula' ? 'text-emerald-100' : 'text-emerald-800/80'
              }`}
            >
              Santai &amp; di bawah 3.000 mdpl
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyPreset('air')}
            className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
              activePreset === 'air'
                ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                : 'bg-sky-50/80 hover:bg-sky-100/80 text-sky-950 border-sky-200'
            }`}
          >
            <span className="text-xs font-extrabold flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5" />
              Ada Sumber Air
            </span>
            <span
              className={`text-[11px] block mt-0.5 ${
                activePreset === 'air' ? 'text-sky-100' : 'text-sky-800/80'
              }`}
            >
              Stok air aman di jalur
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyPreset('tektok')}
            className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
              activePreset === 'tektok'
                ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                : 'bg-orange-50/80 hover:bg-orange-100/80 text-orange-950 border-orange-200'
            }`}
          >
            <span className="text-xs font-extrabold flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              Tektok 1 Hari
            </span>
            <span
              className={`text-[11px] block mt-0.5 ${
                activePreset === 'tektok' ? 'text-orange-100' : 'text-orange-800/80'
              }`}
            >
              Durasi singkat maksimal 8 jam
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyPreset('tinggi')}
            className={`col-span-2 sm:col-span-1 px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
              activePreset === 'tinggi'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50/80 hover:bg-amber-100/80 text-amber-950 border-amber-200'
            }`}
          >
            <span className="text-xs font-extrabold flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              3.000+ Mdpl
            </span>
            <span
              className={`text-[11px] block mt-0.5 ${
                activePreset === 'tinggi' ? 'text-amber-100' : 'text-amber-800/80'
              }`}
            >
              Tantangan puncak tinggi
            </span>
          </button>
        </div>

        {/* Search + Dropdown Filter */}
        <div className="flex flex-col lg:flex-row gap-3 bg-white/85 border border-slate-200/80 rounded-2xl p-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-800 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="search-gunung" className="sr-only">
              Cari gunung, jalur, atau provinsi
            </label>
            <input
              id="search-gunung"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama gunung, jalur pendakian, atau provinsi..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-700 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              aria-label="Filter Provinsi"
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800"
            >
              <option value="semua">Semua Provinsi</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Tingkat Kesulitan"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800"
            >
              <option value="semua">Semua Kesulitan</option>
              <option value="mudah">Mudah</option>
              <option value="sedang">Sedang</option>
              <option value="sulit">Sulit</option>
              <option value="ekstrem">Ekstrem</option>
            </select>

            <select
              aria-label="Filter Status Buka/Tutup"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800"
            >
              <option value="semua">Semua Status</option>
              <option value="buka">Buka</option>
              <option value="tutup">Tutup</option>
            </select>

            <select
              aria-label="Filter Ketinggian"
              value={heightFilter}
              onChange={(e) => setHeightFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800"
            >
              <option value="semua">Semua Mdpl</option>
              <option value="under3000">Di bawah 3.000 mdpl</option>
              <option value="3000plus">3.000 mdpl ke atas</option>
            </select>
          </div>
        </div>

        {/* Shortcut Hasil Filter + Bandingkan */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500 mr-1">Loncat cepat:</span>
            {filteredMountains.slice(0, 4).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMountain(m.id)}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-900 hover:text-white text-slate-800 border border-slate-200 font-semibold transition-colors"
              >
                {m.name} · {(m.height_mdpl ?? 0).toLocaleString('id-ID')}m
              </button>
            ))}
          </div>

          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="min-h-[36px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs self-start sm:self-auto"
            >
              <GitCompare className="w-3.5 h-3.5 text-amber-300" />
              Bandingkan ({compareIds.length}/3)
            </button>
          )}
        </div>
      </section>

      {/* Mountain Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-96 rounded-2xl bg-slate-200 animate-pulse border border-slate-200"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center">
          <p className="text-sm font-semibold text-red-800">{error}</p>
        </div>
      ) : filteredMountains.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-3">
          <MountainIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">Gunung yang cocok belum ketemu</h3>
          <p className="text-sm text-slate-600">
            Coba ganti kata kunci atau reset filter biar pilihan gunungnya muncul lagi.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-semibold"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMountains.map((m) => {
            const mTrails = trails.filter((t) => t.mountain_id === m.id);
            const openTrails = mTrails.filter((t) => t.status === 'buka');
            const remainingQuota = quotaMap[m.id] ?? 0;
            const isCompared = compareIds.includes(m.id);
            const hasWater = mTrails.some((t) => t.has_water_source);
            const minDur = mTrails.length
              ? Math.min(...mTrails.map((t) => getSafeDurationHours(t)))
              : null;
            const ticketPrice = getSafeTicketPrice(m, mTrails);

            return (
              <article
                key={m.id}
                className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-emerald-700"
              >
                <div className="relative aspect-[16/10] bg-emerald-950 overflow-hidden">
                  <img
                    src={getSafeMountainImage(m)}
                    alt={m.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getMountainFallbackImage(m.name);
                      if (e.currentTarget.src !== fallback) {
                        e.currentTarget.src = fallback;
                      }
                    }}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {(m.height_mdpl ?? 0).toLocaleString('id-ID')} mdpl
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg shadow-xs ${
                        m.status === 'buka'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-red-700 text-white'
                      }`}
                    >
                      {m.status === 'buka' ? 'Buka' : 'Tutup'}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-xl font-display font-bold text-slate-900 leading-snug group-hover:text-emerald-900 transition-colors">
                        {m.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => toggleCompare(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors shrink-0 ${
                          isCompared
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {isCompared ? '✓ Dipilih' : '+ Bandingkan'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600">
                      <span>{m.province}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DIFFICULTY_LABELS[m.difficulty] || m.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {openTrails.length}/{mTrails.length} Jalur Buka
                      </span>
                      {minDur !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>±{minDur} jam</span>
                        </>
                      )}
                      {hasWater && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-sky-700 font-semibold">Ada Air</span>
                        </>
                      )}
                    </div>

                    {openTrails.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {openTrails.slice(0, 3).map((tr) => (
                          <span
                            key={tr.id}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200/70 text-[11px] font-medium"
                          >
                            {tr.name}
                          </span>
                        ))}
                        {openTrails.length > 3 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                            +{openTrails.length - 3} jalur
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {m.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="text-xs text-slate-500 block">Sisa Kuota Hari Ini</span>
                        <span className="font-mono font-bold text-emerald-900 tabular-nums">
                          {m.status === 'buka' ? `${remainingQuota} slot` : '0 (Tutup)'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-500 block">Mulai Dari</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatRupiah(ticketPrice)}
                          <span className="text-xs font-normal text-slate-500">/hari</span>
                        </span>
                      </div>
                    </div>

                    {isManager ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectMountain(m.id)}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Compass className="w-4 h-4" />
                          <span>Cek Peta 2D</span>
                        </button>
                        {onOpenAdmin && (
                          <button
                            type="button"
                            onClick={onOpenAdmin}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Settings2 className="w-4 h-4" />
                            <span>Kelola</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectMountain(m.id)}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2"
                      >
                        <span>Detail, Peta 2D &amp; Daftar</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Multi-Mountain Comparison Modal */}
      {showCompareModal && comparedMountains.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Perbandingan Gunung Pendakian"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
        >
          <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-emerald-950 text-white flex items-center justify-between">
              <h3 className="text-lg font-display font-bold flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-emerald-300" />
                Adu Info Gunung ({comparedMountains.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                aria-label="Tutup perbandingan"
                className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 px-3 text-slate-500 font-semibold">Kriteria</th>
                    {comparedMountains.map((m) => (
                      <th key={m.id} className="py-2.5 px-3 font-bold text-slate-900">
                        {m.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Provinsi</td>
                    {comparedMountains.map((m) => (
                      <td key={m.id} className="py-2.5 px-3">{m.province}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Ketinggian</td>
                    {comparedMountains.map((m) => (
                      <td key={m.id} className="py-2.5 px-3 font-mono font-bold tabular-nums">
                        {(m.height_mdpl ?? 0).toLocaleString('id-ID')} mdpl
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Tingkat Kesulitan</td>
                    {comparedMountains.map((m) => (
                      <td key={m.id} className="py-2.5 px-3 capitalize font-semibold">
                        {m.difficulty} {m.beginner_friendly ? '(Ramah Pemula)' : ''}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Estimasi Durasi &amp; Jarak</td>
                    {comparedMountains.map((m) => {
                      const mt = trails.filter((t) => t.mountain_id === m.id);
                      const minDur = mt.length ? Math.min(...mt.map((t) => getSafeDurationHours(t))) : 0;
                      const minDist = mt.length ? Math.min(...mt.map((t) => getSafeDistanceKm(t))) : 0;
                      return (
                        <td key={m.id} className="py-2.5 px-3 font-mono tabular-nums">
                          ±{minDur} jam · {minDist} km
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Sumber Air</td>
                    {comparedMountains.map((m) => {
                      const hasWater = trails.some((t) => t.mountain_id === m.id && t.has_water_source);
                      return (
                        <td key={m.id} className="py-2.5 px-3">
                          {hasWater ? 'Ada' : 'Terbatas / Gak ada'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Pemandu</td>
                    {comparedMountains.map((m) => {
                      const reqGuide = trails.some((t) => t.mountain_id === m.id && t.requires_guide);
                      return (
                        <td key={m.id} className="py-2.5 px-3">
                          {reqGuide ? 'Wajib' : 'Opsional'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Tarif Tiket</td>
                    {comparedMountains.map((m) => {
                      const mt = trails.filter((t) => t.mountain_id === m.id);
                      return (
                        <td key={m.id} className="py-2.5 px-3 font-mono font-bold text-emerald-900">
                          {formatRupiah(getSafeTicketPrice(m, mt))}/hari
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-600">Aksi</td>
                    {comparedMountains.map((m) => (
                      <td key={m.id} className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowCompareModal(false);
                            onSelectMountain(m.id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-bold"
                        >
                          {isManager ? 'Cek Detail' : 'Lihat Detail'}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};