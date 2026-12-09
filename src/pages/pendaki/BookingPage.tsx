import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  FileHeart,
  HeartPulse,
  Leaf,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import { CONFIG } from '../../config';
import { SimaksiQRModal } from '../../components/SimaksiQRModal';
import * as api from '../../services/api';
import { buildElevationProfile } from '../../services/geo';
import {
  HEALTH_DISCLAIMER,
  HEALTH_QUESTIONS,
  calculateReadinessStatus,
  createDefaultHealthAnswers,
  evaluateHealthLetterValidity,
  requiresGuardianStatementByAge,
} from '../../services/health';
import { DEFAULT_WASTE_CATEGORIES, MOUNTAIN_EXTRAS } from '../../services/mockData';
import {
  addDaysISO,
  diffDaysInclusive,
  formatRupiah,
  formatTanggalID,
  toISODate,
} from '../../services/quota';
import { validateBookingRequest } from '../../services/rules';
import type {
  BlacklistEntry,
  Booking,
  Climber,
  DailyQuotaInfo,
  HealthQuestionnaireAnswers,
  Mountain,
  PaymentTransaction,
  SystemSettings,
  TariffCalculationResult,
  Trail,
  TrailClosure,
  TrailPoint,
  User,
  WasteChecklistItem,
} from '../../types';

interface BookingPageProps {
  user: User | null;
  initialMountainId?: number;
  initialTrailId?: number;
  onRequireLogin: (reason: string) => void;
  onGoToMyBookings: () => void;
}

type EmptyClimber = Omit<Climber, 'id' | 'booking_id'>;

interface MemberHealthForm {
  heightCm: number;
  weightKg: number;
  bpSystolic: string;
  bpDiastolic: string;
  restingPulse: string;
  answers: HealthQuestionnaireAnswers;
  letterFileName: string;
  clinicName: string;
  issuedDate: string;
  guardianConfirmed: boolean;
  consentGiven: boolean;
  digitalSignature: string;
}

function makeEmptyClimber(): EmptyClimber {
  return {
    name: '',
    id_number: '',
    age: 22,
    gender: 'L',
    nationality: 'WNI',
    province: 'DKI Jakarta',
    phone: '',
    emergency_contact: '',
    health_note: 'Sehat',
    experience_level: 'menengah',
  };
}

function makeDefaultHealthForm(todayISO: string): MemberHealthForm {
  return {
    heightCm: 168,
    weightKg: 62,
    bpSystolic: '120',
    bpDiastolic: '80',
    restingPulse: '72',
    answers: createDefaultHealthAnswers(),
    letterFileName: 'surat-sehat-pendaki.pdf',
    clinicName: 'Puskesmas / Klinik Pratama',
    issuedDate: todayISO,
    guardianConfirmed: false,
    consentGiven: false,
    digitalSignature: '',
  };
}

export const BookingPage: React.FC<BookingPageProps> = ({
  user,
  initialMountainId,
  initialTrailId,
  onRequireLogin,
  onGoToMyBookings,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [trailPoints, setTrailPoints] = useState<TrailPoint[]>([]);
  const [closures, setClosures] = useState<TrailClosure[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [calendarQuotas, setCalendarQuotas] = useState<DailyQuotaInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotaLoading, setQuotaLoading] = useState(false);

  const [selectedMountainId, setSelectedMountainId] = useState<number>(initialMountainId ?? 1);
  const [selectedTrailId, setSelectedTrailId] = useState<number>(initialTrailId ?? 1);

  const today = useMemo(() => toISODate(new Date()), []);
  const [startDate, setStartDate] = useState<string>(() => addDaysISO(toISODate(new Date()), 2));
  const [endDate, setEndDate] = useState<string>(() => addDaysISO(toISODate(new Date()), 3));
  const [descentTime, setDescentTime] = useState<string>('17:00 WIB');
  const [groupSize, setGroupSize] = useState<number>(2);
  const [climbers, setClimbers] = useState<EmptyClimber[]>([
    makeEmptyClimber(),
    makeEmptyClimber(),
  ]);
  const [healthForms, setHealthForms] = useState<MemberHealthForm[]>([
    makeDefaultHealthForm(today),
    makeDefaultHealthForm(today),
  ]);
  const [activeHealthMember, setActiveHealthMember] = useState(0);

  const [includeInsurance, setIncludeInsurance] = useState(true);
  const [needGuide, setNeedGuide] = useState(false);
  const [needPorter, setNeedPorter] = useState(false);

  const [checkedGear, setCheckedGear] = useState<Record<number, boolean>>({});
  const [wasteItems, setWasteItems] = useState<WasteChecklistItem[]>(() =>
    DEFAULT_WASTE_CATEGORIES.map((c) => ({
      category: c.category,
      label: c.label,
      qty_up: c.category === 'botol_minuman' ? 4 : 2,
      qty_down: 0,
    }))
  );
  const [wasteWilling, setWasteWilling] = useState(false);
  const [agreedSop, setAgreedSop] = useState(false);

  const [tariffPreview, setTariffPreview] = useState<TariffCalculationResult | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentTransaction['method']>('QRIS');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [showQRModal, setShowQRModal] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadBase() {
      setLoading(true);
      try {
        const [mList, tList, pList, cList, sys] = await Promise.all([
          api.getMountains(),
          api.getTrails(),
          api.getTrailPoints(),
          api.getTrailClosures(),
          api.getSystemSettings(),
        ]);
        if (!active) return;
        setMountains(mList);
        setTrails(tList);
        setTrailPoints(pList);
        setClosures(cList.filter((c) => c.active));
        setSettings(sys);

        const initM = initialMountainId ?? mList[0]?.id ?? 1;
        setSelectedMountainId(initM);
        const mTrails = tList.filter((t) => t.mountain_id === initM && t.status === 'buka');
        const chosenTrail = initialTrailId
          ? tList.find((t) => t.id === initialTrailId)
          : mTrails[0];
        if (chosenTrail) {
          setSelectedTrailId(chosenTrail.id);
          setNeedGuide(Boolean(chosenTrail.requires_guide));
        }

        // Load blacklist only if manager; ignore silently for climbers (enforced on createBooking too)
        api.getBlacklist().then((bl) => { if (active) setBlacklist(bl); }).catch(() => {});
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat data gunung.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadBase();
    return () => {
      active = false;
    };
  }, [initialMountainId, initialTrailId]);

  useEffect(() => {
    if (user) {
      setClimbers((prev) => {
        const next = [...prev];
        if (next[0] && !next[0].name) {
          next[0] = {
            ...next[0],
            name: user.name,
            phone: user.phone || '',
            emergency_contact: user.emergency_contact || '',
            nationality: user.nationality ?? 'WNI',
            province: user.province ?? 'DKI Jakarta',
          };
        }
        return next;
      });
    }
  }, [user]);

  useEffect(() => {
    setClimbers((prev) => {
      if (prev.length === groupSize) return prev;
      if (prev.length < groupSize) {
        return [
          ...prev,
          ...Array.from({ length: groupSize - prev.length }, () => makeEmptyClimber()),
        ];
      }
      return prev.slice(0, groupSize);
    });
    setHealthForms((prev) => {
      if (prev.length === groupSize) return prev;
      if (prev.length < groupSize) {
        return [
          ...prev,
          ...Array.from({ length: groupSize - prev.length }, () => makeDefaultHealthForm(today)),
        ];
      }
      return prev.slice(0, groupSize);
    });
    setActiveHealthMember((curr) => Math.min(curr, Math.max(0, groupSize - 1)));
  }, [groupSize, today]);

  const refreshCalendarQuota = async (trailId: number) => {
    if (!trailId) return;
    setQuotaLoading(true);
    try {
      const endWindow = addDaysISO(today, 20);
      const q = await api.getQuota(trailId, today, endWindow);
      setCalendarQuotas(q);
    } catch {
      setCalendarQuotas([]);
    } finally {
      setQuotaLoading(false);
    }
  };

  useEffect(() => {
    refreshCalendarQuota(selectedTrailId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrailId]);

  const selectedMountain = mountains.find((m) => m.id === selectedMountainId);
  const mountainTrails = trails.filter((t) => t.mountain_id === selectedMountainId);
  const selectedTrail = trails.find((t) => t.id === selectedTrailId);
  const extras = MOUNTAIN_EXTRAS[selectedMountainId] ?? MOUNTAIN_EXTRAS[1];

  useEffect(() => {
    if (selectedTrail?.requires_guide) {
      setNeedGuide(true);
    }
  }, [selectedTrail?.id, selectedTrail?.requires_guide]);

  // Live detailed tariff preview whenever inputs change
  useEffect(() => {
    if (!selectedMountain || !selectedTrail) return;
    let active = true;
    api
      .previewTariff({
        mountainId: selectedMountain.id,
        trailId: selectedTrail.id,
        startDate,
        endDate,
        groupSize,
        climbers,
        includeInsurance,
        needGuide,
        needPorter,
      })
      .then((res) => {
        if (active) setTariffPreview(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    selectedMountain,
    selectedTrail,
    startDate,
    endDate,
    groupSize,
    climbers,
    includeInsurance,
    needGuide,
    needPorter,
  ]);

  const activeTrailPoints = useMemo(
    () =>
      trailPoints
        .filter((p) => p.trail_id === selectedTrailId)
        .sort((a, b) => a.order_no - b.order_no),
    [trailPoints, selectedTrailId]
  );

  const elevationItinerary = useMemo(
    () => buildElevationProfile(activeTrailPoints, selectedTrail),
    [activeTrailPoints, selectedTrail]
  );

  const handleMountainChange = (mId: number) => {
    setSelectedMountainId(mId);
    const open = trails.filter((t) => t.mountain_id === mId && t.status === 'buka');
    const any = trails.filter((t) => t.mountain_id === mId);
    const chosen = open[0] ?? any[0];
    setSelectedTrailId(chosen?.id ?? 0);
    setNeedGuide(Boolean(chosen?.requires_guide));
    setCheckedGear({});
  };

  const handleCalendarDayClick = (isoDate: string) => {
    if (!startDate || (startDate && endDate && startDate !== endDate) || isoDate < startDate) {
      setStartDate(isoDate);
      setEndDate(isoDate);
    } else {
      setEndDate(isoDate);
    }
    setError(null);
  };

  const selectedRangeQuotas = useMemo(
    () => calendarQuotas.filter((q) => q.date >= startDate && q.date <= endDate),
    [calendarQuotas, startDate, endDate]
  );

  const minRemainingInRange = useMemo(() => {
    if (selectedRangeQuotas.length === 0) return selectedTrail?.daily_quota ?? 0;
    return Math.min(...selectedRangeQuotas.map((q) => q.remaining));
  }, [selectedRangeQuotas, selectedTrail]);

  const evaluatedHealthMembers = useMemo(() => {
    const validityDays =
      selectedMountain?.health_doc_validity_days ?? settings?.health_doc_validity_days ?? 7;

    return climbers.map((c, idx) => {
      const hf = healthForms[idx] ?? makeDefaultHealthForm(today);
      const letterCheck = evaluateHealthLetterValidity({
        issuedDate: hf.issuedDate,
        climbStartDate: startDate,
        validityDays,
      });
      const readiness = calculateReadinessStatus({
        age: c.age,
        heightCm: hf.heightCm,
        weightKg: hf.weightKg,
        bpSystolic: hf.bpSystolic ? Number(hf.bpSystolic) : undefined,
        bpDiastolic: hf.bpDiastolic ? Number(hf.bpDiastolic) : undefined,
        restingPulse: hf.restingPulse ? Number(hf.restingPulse) : undefined,
        answers: hf.answers,
        healthLetterValid: Boolean(hf.letterFileName.trim()) && letterCheck.valid,
        guardianStatementConfirmed: hf.guardianConfirmed,
      });
      return { hf, letterCheck, readiness };
    });
  }, [climbers, healthForms, selectedMountain, settings, startDate, today]);

  const durationDays = diffDaysInclusive(startDate, endDate);
  const waterNeedLiters = Number((groupSize * durationDays * 3.0).toFixed(1));
  const foodNeedKcal = groupSize * durationDays * 2800;

  const validateStepAndNext = async () => {
    setError(null);
    if (!user) {
      onRequireLogin('Silakan masuk atau daftar akun pendaki untuk melanjutkan pemesanan Simaksi.');
      return;
    }

    if (step === 1) {
      if (!selectedMountain || selectedMountain.status !== 'buka') {
        setError('Gunung yang dipilih sedang ditutup.');
        return;
      }
      if (!selectedTrail || selectedTrail.status !== 'buka') {
        setError('Pilih jalur yang berstatus Buka.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!startDate || !endDate || endDate < startDate) {
        setError('Pilih tanggal naik dan tanggal turun yang valid.');
        return;
      }
      if (startDate < today) {
        setError('Tanggal naik tidak boleh di masa lalu.');
        return;
      }
      const maxDays = settings?.max_duration_days ?? 14;
      if (diffDaysInclusive(startDate, endDate) > maxDays) {
        setError(`Durasi pendakian maksimal adalah ${maxDays} hari.`);
        return;
      }
      const activeClosure = closures.find(
        (cl) =>
          cl.active &&
          cl.mountain_id === selectedMountainId &&
          (cl.trail_id === null || cl.trail_id === selectedTrailId) &&
          startDate <= cl.end_date &&
          endDate >= cl.start_date
      );
      if (activeClosure) {
        setError(`Jalur ditutup pada rentang tanggal tersebut: ${activeClosure.reason}`);
        return;
      }
      if (minRemainingInRange < groupSize) {
        setError(
          `Kuota tidak mencukupi pada rentang tanggal tersebut (tersisa ${minRemainingInRange}, rombongan ${groupSize} orang).`
        );
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (selectedMountain && selectedTrail) {
        const res = validateBookingRequest({
          userId: user.id,
          payload: {
            trail_id: selectedTrail.id,
            start_date: startDate,
            end_date: endDate,
            group_size: groupSize,
            include_insurance: includeInsurance,
            climbers,
          },
          mountain: selectedMountain,
          trail: selectedTrail,
          overrides: [],
          existingBookings: [],
          blacklist,
          closures,
          settings: settings ?? undefined,
          todayISO: today,
        });
        if (!res.valid) {
          setError(res.error || 'Lengkapi data rombongan dengan benar.');
          return;
        }
      }
      setStep(4);
      return;
    }

    if (step === 4) {
      for (let i = 0; i < climbers.length; i += 1) {
        const c = climbers[i];
        const { hf, readiness } = evaluatedHealthMembers[i];
        if (!hf.consentGiven) {
          setError(`Anggota ${i + 1} (${c.name || 'Pendaki'}) wajib menyetujui persetujuan data kesehatan.`);
          setActiveHealthMember(i);
          return;
        }
        if (!hf.digitalSignature.trim()) {
          setError(`Anggota ${i + 1} (${c.name || 'Pendaki'}) wajib mengetik nama sebagai tanda tangan digital.`);
          setActiveHealthMember(i);
          return;
        }
        if (readiness.requiresGuardianStatement && !hf.guardianConfirmed) {
          setError(
            `Anggota ${i + 1} (${c.name}) berusia ${c.age} th: wajib mencentang pernyataan pendampingan wali/keluarga.`
          );
          setActiveHealthMember(i);
          return;
        }
      }
      setStep(5);
      return;
    }

    if (step === 5) {
      if (!wasteWilling) {
        setError('Anda wajib menyatakan kesanggupan membawa turun seluruh sampah (EcoTrack).');
        return;
      }
      if (!agreedSop) {
        setError('Anda wajib menyetujui aturan & SOP pendakian sebelum melanjutkan.');
        return;
      }
      setStep(6);
      return;
    }

    if (step === 6 && !createdBooking) {
      setSubmitting(true);
      try {
        const created = await api.createBooking({
          trail_id: selectedTrailId,
          start_date: startDate,
          end_date: endDate,
          agreed_descent_deadline: `${endDate} ${descentTime}`,
          group_size: groupSize,
          include_insurance: includeInsurance,
          need_guide: needGuide,
          need_porter: needPorter,
          climbers,
          waste_items: wasteItems,
          waste_declared_willing: wasteWilling,
          health_declarations: climbers.map((c, idx) => {
            const { hf, readiness } = evaluatedHealthMembers[idx];
            return {
              climber_index: idx,
              climber_name: c.name,
              climber_age: c.age,
              height_cm: hf.heightCm,
              weight_kg: hf.weightKg,
              bmi: readiness.bmi,
              bp_systolic: hf.bpSystolic ? Number(hf.bpSystolic) : undefined,
              bp_diastolic: hf.bpDiastolic ? Number(hf.bpDiastolic) : undefined,
              resting_pulse: hf.restingPulse ? Number(hf.restingPulse) : undefined,
              answers: hf.answers,
              readiness: readiness.readiness,
              readiness_reasons: readiness.reasons,
              requires_guardian_statement: readiness.requiresGuardianStatement,
              guardian_statement_confirmed: hf.guardianConfirmed,
              consent_given: hf.consentGiven,
              digital_signature: hf.digitalSignature,
              signed_at: new Date().toISOString(),
            };
          }),
          health_documents: climbers.map((c, idx) => {
            const { hf, letterCheck } = evaluatedHealthMembers[idx];
            return {
              climber_index: idx,
              climber_name: c.name,
              file_name: hf.letterFileName || 'surat-sehat.pdf',
              clinic_name: hf.clinicName || 'Klinik Pratama',
              issued_date: hf.issuedDate || today,
              expiry_date: letterCheck.expiryDate || addDaysISO(today, 7),
              is_valid_for_climb: letterCheck.valid,
              uploaded_at: new Date().toISOString(),
            };
          }),
        });
        setCreatedBooking(created);
        await refreshCalendarQuota(selectedTrailId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal membuat pendaftaran Simaksi.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleSimulatePay = async () => {
    if (!createdBooking) return;
    setSubmitting(true);
    setError(null);
    try {
      const paid = await api.payBooking(createdBooking.id, paymentMethod);
      setCreatedBooking(paid);
      await refreshCalendarQuota(selectedTrailId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-sm text-amber-950 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Persiapan Sinyal Jalur Pendakian</p>
          <p className="text-xs sm:text-sm mt-0.5">
            Unduh simaksi dan peta sebelum naik, sinyal di jalur bisa tidak tersedia.
          </p>
        </div>
      </div>

      {/* Stepper Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
          {[
            { num: 1, label: 'Jalur' },
            { num: 2, label: 'Tanggal & Layanan' },
            { num: 3, label: 'Data Anggota' },
            { num: 4, label: 'Kesehatan' },
            { num: 5, label: 'EcoTrack & SOP' },
            { num: 6, label: 'Bayar & QR' },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex items-center gap-2 shrink-0 text-xs font-semibold ${
                step === s.num
                  ? 'text-orange-700'
                  : step > s.num
                  ? 'text-emerald-800'
                  : 'text-slate-400'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                  step === s.num
                    ? 'bg-orange-600 text-white'
                    : step > s.num
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.num}
              </span>
              <span className="whitespace-nowrap">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-6">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-display font-bold text-slate-900">
                1. Pilih Gunung dan Jalur Pendakian
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Hanya jalur berstatus buka tanpa penutupan aktif yang dapat didaftarkan.
              </p>
            </div>

            <div>
              <label htmlFor="booking-gunung" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Gunung Tujuan
              </label>
              <select
                id="booking-gunung"
                value={selectedMountainId}
                onChange={(e) => handleMountainChange(Number(e.target.value))}
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
              >
                {mountains.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.province}) — Mulai {formatRupiah(m.ticket_price)}/org/hari [{m.status === 'buka' ? 'Buka' : 'Tutup'}]
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-slate-800">Pilih Jalur Resmi</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mountainTrails.map((t) => {
                  const isSelected = t.id === selectedTrailId;
                  const isClosed = t.status !== 'buka';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isClosed}
                      onClick={() => setSelectedTrailId(t.id)}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        isClosed
                          ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                          : isSelected
                          ? 'bg-emerald-50 border-emerald-800 ring-2 ring-emerald-800/20'
                          : 'bg-white border-slate-200 hover:border-emerald-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{t.name}</span>
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                            isClosed ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {isClosed ? 'Tutup' : `Kuota ${t.daily_quota}/hari`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 tabular-nums">
                        {t.distance_km} km · ±{t.est_duration_hours} jam · {t.difficulty}
                      </p>
                      {t.requires_guide && (
                        <p className="text-xs font-semibold text-amber-800 mt-1 flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          Wajib menggunakan pemandu resmi (rasio 1:{t.guide_ratio ?? 5})
                        </p>
                      )}
                      <p className="text-xs text-slate-500 mt-1.5">{t.notes}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-display font-bold text-slate-900">
                2. Tanggal Naik – Turun, Batas Turun &amp; Layanan
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Pilih tanggal pendakian pada kalender kuota, tentukan target jam turun, dan pilih layanan tambahan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="start-date-input" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Naik
                </label>
                <input
                  id="start-date-input"
                  type="date"
                  min={today}
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value > endDate) setEndDate(e.target.value);
                  }}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="end-date-input" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Turun
                </label>
                <input
                  id="end-date-input"
                  type="date"
                  min={startDate || today}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="descent-time-select" className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-orange-600" />
                  Batas Waktu Turun
                </label>
                <select
                  id="descent-time-select"
                  value={descentTime}
                  onChange={(e) => setDescentTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 text-sm bg-white font-mono font-semibold"
                >
                  <option value="15:00 WIB">15:00 WIB</option>
                  <option value="16:00 WIB">16:00 WIB</option>
                  <option value="17:00 WIB">17:00 WIB</option>
                  <option value="18:00 WIB">18:00 WIB</option>
                </select>
              </div>

              <div>
                <label htmlFor="group-size-input" className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Pendaki ({settings?.min_group_size ?? 2}–{settings?.max_group_size ?? 10})
                </label>
                <input
                  id="group-size-input"
                  type="number"
                  min={settings?.min_group_size ?? 2}
                  max={settings?.max_group_size ?? 10}
                  value={groupSize}
                  onChange={(e) => {
                    const v = Math.max(
                      settings?.min_group_size ?? 2,
                      Math.min(settings?.max_group_size ?? 10, Number(e.target.value) || 2)
                    );
                    setGroupSize(v);
                  }}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                />
              </div>
            </div>

            {/* Guide, Porter & Insurance Add-ons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInsurance}
                  onChange={(e) => setIncludeInsurance(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800 mt-0.5"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">Asuransi Pendakian</span>
                  <span className="text-slate-600">Perlindungan medis &amp; evakuasi jalur</span>
                </div>
              </label>

              <label
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  selectedTrail?.requires_guide
                    ? 'border-amber-300 bg-amber-50 cursor-not-allowed'
                    : 'border-slate-200 bg-slate-50 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={needGuide || Boolean(selectedTrail?.requires_guide)}
                  disabled={Boolean(selectedTrail?.requires_guide)}
                  onChange={(e) => setNeedGuide(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800 mt-0.5"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">
                    Jasa Pemandu (Guide) {selectedTrail?.requires_guide ? '· Wajib' : ''}
                  </span>
                  <span className="text-slate-600">
                    Rasio maks 1:{selectedTrail?.guide_ratio ?? 5} pendaki
                  </span>
                </div>
              </label>

              <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needPorter}
                  onChange={(e) => setNeedPorter(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800 mt-0.5"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">Jasa Porter Logistik</span>
                  <span className="text-slate-600">Bantuan angkut logistik &amp; tenda</span>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-600 inline-block" /> Hijau: Tersedia
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-amber-500 inline-block" /> Kuning: Hampir Penuh
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-red-600 inline-block" /> Merah: Penuh / Tutup
              </span>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-emerald-800" />
                Kalender Kuota Harian — {selectedTrail?.name}
              </p>
              {quotaLoading ? (
                <div className="h-40 rounded-xl bg-slate-100 animate-pulse" />
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                  {calendarQuotas.map((q) => {
                    const inSelected = q.date >= startDate && q.date <= endDate;
                    const insufficient = q.remaining < groupSize;
                    const tone =
                      q.status === 'penuh' || insufficient
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : q.status === 'hampir_penuh'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-950';

                    return (
                      <button
                        key={q.date}
                        type="button"
                        onClick={() => handleCalendarDayClick(q.date)}
                        className={`min-h-[64px] p-2 rounded-xl border text-left transition-all ${tone} ${
                          inSelected ? 'ring-2 ring-slate-900 shadow-sm' : ''
                        }`}
                      >
                        <span className="text-[11px] font-semibold block">
                          {formatTanggalID(q.date).replace(/\s\d{4}$/, '')}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums block mt-0.5">
                          Sisa {q.remaining}
                        </span>
                        <span className="text-[10px] opacity-80 block">
                          {q.status === 'penuh'
                            ? 'Penuh'
                            : q.status === 'hampir_penuh'
                            ? 'Terbatas'
                            : 'Tersedia'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-display font-bold text-slate-900">
                  3. Data Anggota Rombongan ({groupSize} Orang)
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Lengkapi identitas, kewarganegaraan (menentukan tarif WNI/WNA), dan pengalaman pendakian.
                </p>
              </div>
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <Users className="w-4 h-4" /> Total {climbers.length} Pendaki
              </span>
            </div>

            <div className="space-y-4">
              {climbers.map((c, idx) => (
                <div
                  key={idx}
                  className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {idx === 0 ? 'Anggota 1 (Ketua Rombongan)' : `Anggota ${idx + 1}`}
                    </h3>
                    {requiresGuardianStatementByAge(c.age) && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        Usia {c.age} th: Wajib pernyataan pendampingan di langkah Kesehatan
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="lg:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Lengkap *
                      </label>
                      <input
                        type="text"
                        required
                        value={c.name}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setClimbers(next);
                        }}
                        placeholder="Sesuai KTP/Kartu Pelajar/Paspor"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        No. Identitas (NIK/Paspor) *
                      </label>
                      <input
                        type="text"
                        required
                        value={c.id_number}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], id_number: e.target.value };
                          setClimbers(next);
                        }}
                        placeholder="3201xxxxxxxxxxxx"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Usia *
                        </label>
                        <input
                          type="number"
                          min={12}
                          max={80}
                          required
                          value={c.age}
                          onChange={(e) => {
                            const next = [...climbers];
                            next[idx] = { ...next[idx], age: Number(e.target.value) || 0 };
                            setClimbers(next);
                          }}
                          className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Gender
                        </label>
                        <select
                          value={c.gender}
                          onChange={(e) => {
                            const next = [...climbers];
                            next[idx] = { ...next[idx], gender: e.target.value as 'L' | 'P' };
                            setClimbers(next);
                          }}
                          className="w-full min-h-[42px] px-2 rounded-xl border border-slate-300 bg-white text-sm"
                        >
                          <option value="L">L</option>
                          <option value="P">P</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kewarganegaraan
                      </label>
                      <select
                        value={c.nationality ?? 'WNI'}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], nationality: e.target.value as 'WNI' | 'WNA' };
                          setClimbers(next);
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                      >
                        <option value="WNI">WNI</option>
                        <option value="WNA">WNA</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Provinsi / Asal
                      </label>
                      <input
                        type="text"
                        value={c.province ?? ''}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], province: e.target.value };
                          setClimbers(next);
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        No. Telepon Aktif *
                      </label>
                      <input
                        type="tel"
                        required
                        value={c.phone}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], phone: e.target.value };
                          setClimbers(next);
                        }}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kontak Darurat *
                      </label>
                      <input
                        type="text"
                        required
                        value={c.emergency_contact}
                        onChange={(e) => {
                          const next = [...climbers];
                          next[idx] = { ...next[idx], emergency_contact: e.target.value };
                          setClimbers(next);
                        }}
                        placeholder="0811-xxxx-xxxx (Keluarga)"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: Pemeriksaan Kesehatan dan Kesiapan */}
        {step === 4 && (() => {
          const idx = activeHealthMember;
          const climber = climbers[idx];
          const evalItem = evaluatedHealthMembers[idx];
          if (!climber || !evalItem) return null;
          const { hf, letterCheck, readiness } = evalItem;

          const updateHf = (patch: Partial<MemberHealthForm>) => {
            setHealthForms((prev) =>
              prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
            );
          };

          const badgeCls =
            readiness.readiness === 'HIJAU'
              ? 'bg-emerald-100 text-emerald-950 border-emerald-300'
              : readiness.readiness === 'KUNING'
              ? 'bg-amber-100 text-amber-950 border-amber-300'
              : 'bg-rose-100 text-rose-950 border-rose-300';

          return (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-display font-bold text-slate-900 flex items-center gap-2">
                  <HeartPulse className="w-5 h-5 text-rose-600" />
                  4. Pemeriksaan Kesehatan dan Kesiapan
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Data kesehatan bersifat sensitif dan rahasia: hanya ditampilkan kepada pendaki bersangkutan dan petugas berwenang, tidak pernah dipublikasikan.
                </p>
              </div>

              {/* Member Selector Tabs */}
              <div className="flex flex-wrap gap-2">
                {climbers.map((c, i) => {
                  const st = evaluatedHealthMembers[i]?.readiness.readiness ?? 'HIJAU';
                  const dot =
                    st === 'HIJAU' ? 'bg-emerald-600' : st === 'KUNING' ? 'bg-amber-500' : 'bg-rose-600';
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveHealthMember(i)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                        idx === i
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                      <span>
                        {i + 1}. {c.name || `Anggota ${i + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Readiness Result Banner */}
              <div className={`p-4 rounded-xl border ${badgeCls} space-y-1.5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold">
                    Indikator Kesiapan: {readiness.readiness} · IMT {readiness.bmi}
                  </span>
                  <span className="text-xs font-semibold">
                    {climber.name || `Anggota ${idx + 1}`} ({climber.age} th)
                  </span>
                </div>
                <ul className="text-xs list-disc pl-5 space-y-0.5">
                  {readiness.reasons.map((r, rIdx) => (
                    <li key={rIdx}>{r}</li>
                  ))}
                </ul>
                <p className="text-[11px] font-semibold pt-1 opacity-90">{HEALTH_DISCLAIMER}</p>
              </div>

              {/* Dummy Health Document Upload */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FileHeart className="w-4 h-4 text-emerald-800" />
                  Unggah Surat Keterangan Sehat (Simulasi)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pilih Berkas Surat Sehat
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) updateHf({ letterFileName: file.name });
                      }}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
                    />
                    <span className="text-[11px] text-slate-500 mt-1 block">
                      Terlampir: <strong>{hf.letterFileName}</strong>
                    </span>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Klinik / Puskesmas
                    </label>
                    <input
                      type="text"
                      value={hf.clinicName}
                      onChange={(e) => updateHf({ clinicName: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tanggal Terbit Surat
                    </label>
                    <input
                      type="date"
                      value={hf.issuedDate}
                      onChange={(e) => updateHf({ issuedDate: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                  </div>
                </div>
                <p
                  className={`text-xs font-semibold ${
                    letterCheck.valid ? 'text-emerald-800' : 'text-rose-700'
                  }`}
                >
                  Status Surat: {letterCheck.reason}
                </p>
              </div>

              {/* Vitals */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tinggi (cm)</label>
                  <input
                    type="number"
                    min={120}
                    max={220}
                    value={hf.heightCm}
                    onChange={(e) => updateHf({ heightCm: Number(e.target.value) || 165 })}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Berat (kg)</label>
                  <input
                    type="number"
                    min={30}
                    max={150}
                    value={hf.weightKg}
                    onChange={(e) => updateHf({ weightKg: Number(e.target.value) || 60 })}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tensi Sistolik (opt)</label>
                  <input
                    type="number"
                    value={hf.bpSystolic}
                    onChange={(e) => updateHf({ bpSystolic: e.target.value })}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tensi Diastolik (opt)</label>
                  <input
                    type="number"
                    value={hf.bpDiastolic}
                    onChange={(e) => updateHf({ bpDiastolic: e.target.value })}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nadi Istirahat (bpm)</label>
                  <input
                    type="number"
                    value={hf.restingPulse}
                    onChange={(e) => updateHf({ restingPulse: e.target.value })}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              {/* 14-item Health Questionnaire */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Kuesioner Kesiapan Medis &amp; Fisik (14 Butir)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {HEALTH_QUESTIONS.map((q, qIdx) => {
                    const checked = hf.answers[q.key];
                    return (
                      <label
                        key={q.key}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between gap-2 text-xs cursor-pointer hover:bg-emerald-50/40"
                      >
                        <span className="text-slate-800 leading-snug">
                          {qIdx + 1}. {q.label}
                        </span>
                        <select
                          value={checked ? 'ya' : 'tidak'}
                          onChange={(e) =>
                            updateHf({
                              answers: { ...hf.answers, [q.key]: e.target.value === 'ya' },
                            })
                          }
                          className="min-h-[32px] px-2 rounded-md border border-slate-300 bg-white font-bold text-xs shrink-0"
                        >
                          <option value="tidak">Tidak</option>
                          <option value="ya">Ya</option>
                        </select>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Age < 16 or > 60 Guardian Statement */}
              {readiness.requiresGuardianStatement && (
                <label className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 cursor-pointer text-xs text-amber-950">
                  <input
                    type="checkbox"
                    checked={hf.guardianConfirmed}
                    onChange={(e) => updateHf({ guardianConfirmed: e.target.checked })}
                    className="w-4 h-4 accent-orange-600 mt-0.5"
                  />
                  <span>
                    <strong>Pernyataan Wajib Pendampingan Usia ({climber.age} th):</strong> Saya menyatakan telah memperoleh persetujuan tertulis orang tua/wali dan didampingi pendaki dewasa atau pemandu bersertifikat selama pendakian.
                  </span>
                </label>
              )}

              {/* Explicit Informed Consent & Typed Digital Signature */}
              <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-3 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hf.consentGiven}
                    onChange={(e) => updateHf({ consentGiven: e.target.checked })}
                    className="w-4 h-4 accent-emerald-800 mt-0.5"
                  />
                  <span className="text-slate-800 font-medium leading-relaxed">
                    Saya menyetujui pengolahan data kesehatan sensitif ini secara rahasia oleh pengelola gunung untuk keperluan keselamatan dan verifikasi Simaksi, serta menyatakan seluruh jawaban diisi dengan jujur.
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Tanda Tangan Digital (Ketik Nama Lengkap) *
                    </label>
                    <input
                      type="text"
                      value={hf.digitalSignature}
                      onChange={(e) => updateHf({ digitalSignature: e.target.value })}
                      placeholder={climber.name || 'Nama lengkap anggota'}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-semibold"
                    />
                  </div>
                  <div className="flex items-end h-full">
                    <button
                      type="button"
                      onClick={() => {
                        setHealthForms((prev) =>
                          prev.map((item, i) => ({
                            ...item,
                            consentGiven: true,
                            digitalSignature: item.digitalSignature || climbers[i]?.name || `Anggota ${i + 1}`,
                          }))
                        );
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold"
                    >
                      Terapkan Tanda Tangan &amp; Persetujuan ke Semua Anggota
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* STEP 5: Persiapan, Logistik, Itinerary & EcoTrack */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-display font-bold text-slate-900">
                5. Persiapan Logistik, Rencana Perjalanan &amp; EcoTrack Sampah
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Cek perkiraan kebutuhan air/kalori, estimasi waktu antar pos, dan deklarasikan item penghasil sampah untuk EcoTrack.
              </p>
            </div>

            {/* Logistics Estimator + Naismith Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
                <span className="text-sky-800 font-semibold flex items-center gap-1">
                  <Droplets className="w-4 h-4" /> Kebutuhan Air Rombongan
                </span>
                <span className="text-lg font-mono font-bold text-sky-950 block mt-1 tabular-nums">
                  ±{waterNeedLiters} Liter
                </span>
                <span className="text-sky-700">{groupSize} org × {durationDays} hari (3L/hr)</span>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                <span className="text-amber-800 font-semibold flex items-center gap-1">
                  <Backpack className="w-4 h-4" /> Estimasi Energi Makanan
                </span>
                <span className="text-lg font-mono font-bold text-amber-950 block mt-1 tabular-nums">
                  {foodNeedKcal.toLocaleString('id-ID')} kkal
                </span>
                <span className="text-amber-700">Siapkan makanan tinggi karbohidrat &amp; elektrolit</span>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-emerald-800 font-semibold flex items-center gap-1">
                  <Clock className="w-4 h-4" /> Estimasi Waktu Tempuh Naik
                </span>
                <span className="text-lg font-mono font-bold text-emerald-950 block mt-1 tabular-nums">
                  ±{Math.round(elevationItinerary.estTotalMinutes / 60)} jam ({elevationItinerary.totalDistanceKm} km)
                </span>
                <span className="text-emerald-700">Batas turun: {endDate} {descentTime}</span>
              </div>
            </div>

            {/* Gear Checklist */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-900">Checklist Perlengkapan Wajib</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {extras.gearChecklist.map((item, idx) => (
                  <label
                    key={idx}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-emerald-50 min-h-[42px]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedGear[idx])}
                      onChange={(e) =>
                        setCheckedGear((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-800 rounded"
                    />
                    <span className="text-xs sm:text-sm text-slate-800">{item}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* EcoTrack Waste Declaration */}
            <div className="border-2 border-emerald-200 rounded-2xl p-4 bg-emerald-50/50 space-y-3">
              <div className="flex items-start gap-2.5">
                <Leaf className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    EcoTrack — Deklarasi Logistik Penghasil Sampah (Pack-In Pack-Out)
                  </h3>
                  <p className="text-xs text-emerald-900 mt-0.5">
                    Catat perkiraan jumlah kemasan yang dibawa naik. Petugas basecamp akan memeriksa jumlah sampah yang dibawa turun saat check-out.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {wasteItems.map((w, wIdx) => (
                  <div
                    key={w.category}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-slate-200 text-xs"
                  >
                    <span className="font-medium text-slate-800">{w.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-slate-500">Bawa naik:</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={w.qty_up}
                        onChange={(e) => {
                          const qty = Math.max(0, Number(e.target.value) || 0);
                          setWasteItems((prev) =>
                            prev.map((it, i) => (i === wIdx ? { ...it, qty_up: qty } : it))
                          );
                        }}
                        className="w-14 min-h-[34px] px-2 rounded-lg border border-slate-300 font-mono font-bold text-center"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <label className="flex items-start gap-2.5 pt-2 cursor-pointer text-xs font-semibold text-emerald-950">
                <input
                  type="checkbox"
                  checked={wasteWilling}
                  onChange={(e) => setWasteWilling(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800 mt-0.5"
                />
                <span>
                  Kami berkomitmen membawa turun kembali seluruh kemasan/sampah logistik di atas dan bersedia diperiksa petugas EcoTrack saat check-out.
                </span>
              </label>
            </div>

            {/* SOP Agreement */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">SOP &amp; Aturan Kawasan</h3>
              <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                {extras.sop.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
              <label className="flex items-start gap-3 pt-3 border-t border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedSop}
                  onChange={(e) => setAgreedSop(e.target.checked)}
                  className="w-5 h-5 accent-orange-600 mt-0.5 rounded"
                />
                <span className="text-xs sm:text-sm font-semibold text-slate-900">
                  Saya mewakili seluruh rombongan menyetujui aturan kawasan, target batas waktu turun ({endDate} {descentTime}), dan siap menerima sanksi apabila melanggar SOP.
                </span>
              </label>
            </div>
          </div>
        )}

        {/* STEP 6: Dynamic Tariff Summary, Booking Creation & Single Payment Transaction */}
        {step === 6 && (
          <div className="space-y-6">
            {!createdBooking ? (
              <>
                <div>
                  <h2 className="text-xl font-display font-bold text-slate-900">
                    6. Ringkasan Tarif Dinamis &amp; Pembayaran Satu Transaksi
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Satu booking menghasilkan satu transaksi pembayaran yang mencakup seluruh komponen wajib dan layanan tambahan rombongan.
                  </p>
                </div>

                <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Gunung &amp; Jalur</span>
                    <span className="font-bold text-slate-900">
                      {selectedMountain?.name} — {selectedTrail?.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Jadwal &amp; Batas Turun</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatTanggalID(startDate)} – {formatTanggalID(endDate)} (Batas {descentTime})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Rombongan &amp; Kewarganegaraan</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {groupSize} Org ({tariffPreview?.wniCount ?? groupSize} WNI, {tariffPreview?.wnaCount ?? 0} WNA)
                    </span>
                  </div>

                  {tariffPreview && (
                    <div className="border-t border-slate-200 pt-3 space-y-2">
                      {tariffPreview.lineItems.map((li, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 text-xs sm:text-sm">
                          <div>
                            <span className="font-semibold text-slate-800">{li.name}</span>
                            <span className="text-slate-500 block text-xs">{li.formula}</span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                            {formatRupiah(li.subtotal)}
                          </span>
                        </div>
                      ))}

                      <div className="flex justify-between pt-3 border-t border-slate-300 text-base font-bold text-slate-900">
                        <span>Total 1 Transaksi Pembayaran</span>
                        <span className="font-mono text-emerald-900 tabular-nums">
                          {formatRupiah(tariffPreview.totalPrice)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Pilih Metode Pembayaran</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(['QRIS', 'Virtual Account', 'Loket Basecamp'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethod(m)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                          paymentMethod === m
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <span
                      className={`inline-block text-xs font-bold px-3 py-1 rounded-lg ${
                        createdBooking.payment_status === 'lunas'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {createdBooking.payment_status === 'lunas'
                        ? 'PEMBAYARAN LUNAS'
                        : 'MENUNGGU PEMBAYARAN (Batas 1 Jam)'}
                    </span>
                    <h2 className="text-2xl font-display font-bold text-slate-900 mt-2">
                      Kode Booking: <span className="font-mono">{createdBooking.booking_code}</span>
                    </h2>
                    <p className="text-xs text-slate-600">
                      Transaksi: <span className="font-mono">{createdBooking.payment_transaction?.transaction_code}</span> ({paymentMethod})
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-xs text-slate-500 block">Total Tagihan</span>
                    <span className="text-2xl font-mono font-bold text-emerald-900 tabular-nums">
                      {formatRupiah(createdBooking.total_price)}
                    </span>
                  </div>
                </div>

                {createdBooking.payment_status === 'pending' ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <CreditCard className="w-6 h-6 text-orange-600 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Simulasi Pembayaran ({paymentMethod})
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          Klik tombol di bawah untuk melunasi keseluruhan booking ini dalam satu transaksi dan mengaktifkan Simaksi Digital Anda.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSimulatePay}
                      className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm transition-colors"
                    >
                      {submitting ? 'Memverifikasi Pembayaran...' : `Bayar ${formatRupiah(createdBooking.total_price)} Sekarang`}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-800 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-bold text-emerald-950">
                          Simaksi Digital Aktif &amp; Pemeriksaan Kesehatan Diajukan
                        </h3>
                        <p className="text-sm text-emerald-900 mt-1">
                          Pantau status verifikasi kesehatan, cetak struk pembayaran, atau bagikan rencana pendakian ke keluarga melalui menu Booking Saya.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setShowQRModal(true)}
                        className="min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold transition-colors"
                      >
                        Buka QR Simaksi Digital &amp; Simpan Offline
                      </button>
                      <button
                        type="button"
                        onClick={onGoToMyBookings}
                        className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-950 text-sm font-bold hover:bg-emerald-100 transition-colors"
                      >
                        Lihat di Booking Saya
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Footer Navigation Buttons */}
        {!createdBooking && (
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              disabled={step === 1 || submitting}
              onClick={() => {
                setError(null);
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5 | 6) : s));
              }}
              className="min-h-[46px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-sm font-semibold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Sebelumnya
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={validateStepAndNext}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <span>
                {submitting
                  ? 'Memproses...'
                  : step === 6
                  ? 'Buat Booking & Lanjut Pembayaran'
                  : 'Lanjut'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {showQRModal && createdBooking && selectedMountain && selectedTrail && (
        <SimaksiQRModal
          booking={createdBooking}
          mountain={selectedMountain}
          trail={selectedTrail}
          trailPoints={trailPoints.filter((p) => p.trail_id === selectedTrail.id)}
          onClose={() => setShowQRModal(false)}
        />
      )}
    </div>
  );
};
