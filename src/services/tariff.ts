import { CONFIG } from '../config';
import type {
  Climber,
  TariffCalculationResult,
  TariffComponent,
  TariffLineItem,
  TariffRule,
} from '../types';
import { diffDaysInclusive, enumerateDates } from './quota';

export function isWeekendDate(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(y, m - 1, d).getDay(); // 0 = Sun, 6 = Sat
  return day === 0 || day === 6;
}

export function getDefaultComponentsForMountain(
  baseTicketPrice: number,
  trailId: number | null
): TariffComponent[] {
  return [
    {
      id: 9001,
      rule_id: 0,
      name: 'Tiket Masuk Pendakian (WNI)',
      category: 'tiket',
      unit: 'per_person_day',
      amount: baseTicketPrice,
      mandatory: true,
      day_scope: 'semua',
      nationality_scope: 'WNI',
      notes: 'Tarif dasar kawasan per orang per hari',
    },
    {
      id: 9002,
      rule_id: 0,
      name: 'Tiket Masuk Pendakian (WNA)',
      category: 'tiket',
      unit: 'per_person_day',
      amount: baseTicketPrice * 4,
      mandatory: true,
      day_scope: 'semua',
      nationality_scope: 'WNA',
      notes: 'Tarif khusus wisatawan mancanegara per orang per hari',
    },
    {
      id: 9003,
      rule_id: 0,
      name: 'Retribusi Camping Kawasan',
      category: 'camping',
      unit: 'per_person_day',
      amount: 5000,
      mandatory: true,
      day_scope: 'semua',
      nationality_scope: 'semua',
      notes: trailId ? 'Berlaku bila menginap (> 1 hari)' : 'Biaya area camp',
    },
    {
      id: 9004,
      rule_id: 0,
      name: 'Asuransi Keselamatan Pendakian',
      category: 'asuransi',
      unit: 'per_person_day',
      amount: CONFIG.INSURANCE_PRICE_PER_PERSON_DAY,
      mandatory: false,
      day_scope: 'semua',
      nationality_scope: 'semua',
    },
    {
      id: 9005,
      rule_id: 0,
      name: 'Jasa Pemandu Resmi (Guide)',
      category: 'guide',
      unit: 'per_booking',
      amount: 350000,
      mandatory: false,
      day_scope: 'semua',
      nationality_scope: 'semua',
    },
    {
      id: 9006,
      rule_id: 0,
      name: 'Jasa Porter Logistik',
      category: 'porter',
      unit: 'per_booking',
      amount: 275000,
      mandatory: false,
      day_scope: 'semua',
      nationality_scope: 'semua',
    },
  ];
}

export function calculateDetailedTariff(params: {
  mountainId: number;
  trailId: number;
  baseTicketPrice: number;
  startDate: string;
  endDate: string;
  groupSize: number;
  climbers?: Array<Pick<Climber, 'nationality'>>;
  rules?: TariffRule[];
  components?: TariffComponent[];
  includeInsurance?: boolean;
  needGuide?: boolean;
  needPorter?: boolean;
  requiresGuide?: boolean;
  guideRatio?: number;
}): TariffCalculationResult {
  const dates = enumerateDates(params.startDate, params.endDate);
  const days = Math.max(1, diffDaysInclusive(params.startDate, params.endDate));
  const nights = Math.max(0, days - 1);
  const weekendDays = dates.filter(isWeekendDate).length;
  const weekdayDays = Math.max(0, days - weekendDays);

  let wniCount = 0;
  let wnaCount = 0;
  if (params.climbers && params.climbers.length > 0) {
    for (const c of params.climbers) {
      if (c.nationality === 'WNA') wnaCount += 1;
      else wniCount += 1;
    }
  } else {
    wniCount = params.groupSize;
  }

  // Pick matching active rule (trail-specific overrides mountain-wide)
  const matchingRule =
    params.rules?.find((r) => r.active && r.mountain_id === params.mountainId && r.trail_id === params.trailId) ??
    params.rules?.find((r) => r.active && r.mountain_id === params.mountainId && r.trail_id === null);

  const activeComponents =
    matchingRule && params.components
      ? params.components.filter((c) => c.rule_id === matchingRule.id)
      : getDefaultComponentsForMountain(params.baseTicketPrice, params.trailId);

  const ratio = Math.max(1, params.guideRatio ?? CONFIG.DEFAULT_GUIDE_RATIO);
  const needGuideEffective = Boolean(params.needGuide || params.requiresGuide);
  const guideCount = needGuideEffective ? Math.max(1, Math.ceil(params.groupSize / ratio)) : 0;

  const lineItems: TariffLineItem[] = [];
  let mandatoryTotal = 0;
  let optionalTotal = 0;

  for (const comp of activeComponents) {
    if (comp.category === 'camping' && nights === 0 && days <= 1) {
      continue;
    }

    // Determine if optional item was selected
    if (!comp.mandatory) {
      if (comp.category === 'asuransi' && !params.includeInsurance) continue;
      if (comp.category === 'guide' && !needGuideEffective) continue;
      if (comp.category === 'porter' && !params.needPorter) continue;
      if (
        comp.category !== 'asuransi' &&
        comp.category !== 'guide' &&
        comp.category !== 'porter'
      ) {
        continue;
      }
    }

    // Applicable day count
    const scopedDays =
      comp.day_scope === 'weekday'
        ? weekdayDays
        : comp.day_scope === 'weekend_libur'
        ? weekendDays
        : days;
    if (comp.unit === 'per_person_day' && scopedDays === 0) continue;

    // Applicable person count
    const scopedPeople =
      comp.nationality_scope === 'WNI'
        ? wniCount
        : comp.nationality_scope === 'WNA'
        ? wnaCount
        : params.groupSize;
    if (comp.unit !== 'per_booking' && scopedPeople === 0) continue;

    let subtotal = 0;
    let formula = '';

    if (comp.unit === 'per_person_activity') {
      subtotal = comp.amount * scopedPeople;
      formula = `${scopedPeople} org × Rp${comp.amount.toLocaleString('id-ID')}/kegiatan`;
    } else if (comp.unit === 'per_person_day') {
      const effectiveDays = comp.category === 'camping' ? Math.max(1, nights) : scopedDays;
      subtotal = comp.amount * scopedPeople * effectiveDays;
      formula = `${scopedPeople} org × ${effectiveDays} hari × Rp${comp.amount.toLocaleString('id-ID')}`;
    } else {
      const mult = comp.category === 'guide' ? Math.max(1, guideCount) * days : days;
      subtotal = comp.amount * mult;
      formula =
        comp.category === 'guide'
          ? `${guideCount} pemandu × ${days} hari × Rp${comp.amount.toLocaleString('id-ID')}`
          : `${days} hari × Rp${comp.amount.toLocaleString('id-ID')}`;
    }

    const isMandatoryItem = comp.mandatory || (comp.category === 'guide' && Boolean(params.requiresGuide));
    lineItems.push({
      name: comp.name,
      category: comp.category,
      formula,
      subtotal,
      mandatory: isMandatoryItem,
    });
    if (isMandatoryItem) mandatoryTotal += subtotal;
    else optionalTotal += subtotal;
  }

  return {
    days,
    nights,
    weekendDays,
    weekdayDays,
    wniCount,
    wnaCount,
    guideCount,
    lineItems,
    mandatoryTotal,
    optionalTotal,
    totalPrice: mandatoryTotal + optionalTotal,
  };
}
