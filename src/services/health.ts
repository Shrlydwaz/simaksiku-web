import type { HealthQuestionnaireAnswers, ReadinessLevel } from '../types';
import { addDaysISO, toISODate } from './quota';

export const HEALTH_DISCLAIMER =
  'Indikator ini bukan diagnosis medis. Keputusan akhir ada pada petugas dan tenaga kesehatan.';

export const HEALTH_QUESTIONS: Array<{
  key: keyof HealthQuestionnaireAnswers;
  label: string;
  riskIfYes: boolean;
  severity: 'MERAH' | 'KUNING';
}> = [
  {
    key: 'q1_heart_disease',
    label: 'Apakah memiliki riwayat penyakit jantung atau gangguan irama jantung?',
    riskIfYes: true,
    severity: 'MERAH',
  },
  {
    key: 'q2_hypertension',
    label: 'Apakah memiliki tekanan darah tinggi (hipertensi) tidak terkontrol?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q3_asthma_respiratory',
    label: 'Apakah memiliki riwayat asma aktif atau gangguan pernapasan berat?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q4_diabetes_epilepsy',
    label: 'Apakah memiliki diabetes tidak stabil, epilepsi, atau riwayat kejang?',
    riskIfYes: true,
    severity: 'MERAH',
  },
  {
    key: 'q5_chest_pain_dizzy_30d',
    label: 'Apakah pernah mengalami nyeri dada, sesak, atau pingsan dalam 30 hari terakhir?',
    riskIfYes: true,
    severity: 'MERAH',
  },
  {
    key: 'q6_knee_ankle_back_injury',
    label: 'Apakah sedang mengalami cedera lutut, pergelangan kaki, atau tulang belakang?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q7_altitude_sickness_history',
    label: 'Apakah pernah mengalami gejala mabuk ketinggian (AMS/edema paru) berat?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q8_severe_allergy',
    label: 'Apakah memiliki alergi berat (suhu dingin ekstrem / makanan / obat darurat)?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q9_routine_medication',
    label: 'Apakah sedang mengonsumsi obat rutin yang memengaruhi kesadaran/tekanan darah?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q10_pregnant_or_post_surgery',
    label: 'Apakah sedang hamil atau baru menjalani operasi besar dalam 3 bulan terakhir?',
    riskIfYes: true,
    severity: 'MERAH',
  },
  {
    key: 'q11_exhausted_or_unfit_48h',
    label: 'Apakah mengalami kelelahan berat atau kurang tidur dalam 48 jam terakhir?',
    riskIfYes: true,
    severity: 'KUNING',
  },
  {
    key: 'q12_fever_flu_diarrhea',
    label: 'Apakah sedang mengalami demam, flu berat, atau diare saat ini?',
    riskIfYes: true,
    severity: 'MERAH',
  },
  {
    key: 'q13_understands_cold_hypothermia_risk',
    label: 'Apakah memahami risiko suhu dingin gunung serta gejala awal hipotermia?',
    riskIfYes: false,
    severity: 'KUNING',
  },
  {
    key: 'q14_able_walk_with_pack_hours',
    label: 'Apakah yakin mampu berjalan menanjak 4–8 jam sambil membawa beban ransel?',
    riskIfYes: false,
    severity: 'KUNING',
  },
];

export function createDefaultHealthAnswers(): HealthQuestionnaireAnswers {
  return {
    q1_heart_disease: false,
    q2_hypertension: false,
    q3_asthma_respiratory: false,
    q4_diabetes_epilepsy: false,
    q5_chest_pain_dizzy_30d: false,
    q6_knee_ankle_back_injury: false,
    q7_altitude_sickness_history: false,
    q8_severe_allergy: false,
    q9_routine_medication: false,
    q10_pregnant_or_post_surgery: false,
    q11_exhausted_or_unfit_48h: false,
    q12_fever_flu_diarrhea: false,
    q13_understands_cold_hypothermia_risk: true,
    q14_able_walk_with_pack_hours: true,
  };
}

export function evaluateHealthLetterValidity(params: {
  issuedDate: string;
  climbStartDate: string;
  validityDays?: number;
}): { valid: boolean; expiryDate: string; reason: string } {
  const validity = Math.max(1, params.validityDays ?? 7);
  if (!params.issuedDate) {
    return {
      valid: false,
      expiryDate: '',
      reason: 'Tanggal terbit Surat Keterangan Sehat belum diisi.',
    };
  }
  const expiryDate = addDaysISO(params.issuedDate, validity);
  if (params.issuedDate > params.climbStartDate) {
    return {
      valid: false,
      expiryDate,
      reason: 'Tanggal terbit surat tidak boleh setelah tanggal naik.',
    };
  }
  if (expiryDate < params.climbStartDate) {
    return {
      valid: false,
      expiryDate,
      reason: `Surat sehat kedaluwarsa pada ${expiryDate} (maksimal ${validity} hari sebelum tanggal naik).`,
    };
  }
  return {
    valid: true,
    expiryDate,
    reason: `Berlaku hingga ${expiryDate} (${validity} hari dari tanggal terbit).`,
  };
}

export function requiresGuardianStatementByAge(age: number): boolean {
  return age < 16 || age > 60;
}

export function calculateReadinessStatus(params: {
  age: number;
  heightCm: number;
  weightKg: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  restingPulse?: number;
  answers: HealthQuestionnaireAnswers;
  healthLetterValid: boolean;
  guardianStatementConfirmed: boolean;
}): {
  readiness: ReadinessLevel;
  reasons: string[];
  bmi: number;
  requiresGuardianStatement: boolean;
} {
  const reasons: string[] = [];
  let level: ReadinessLevel = 'HIJAU';

  const setLevel = (next: ReadinessLevel) => {
    if (next === 'MERAH') level = 'MERAH';
    else if (next === 'KUNING' && level === 'HIJAU') level = 'KUNING';
  };

  const hMeters = Math.max(1, params.heightCm) / 100;
  const bmi = Number((Math.max(20, params.weightKg) / (hMeters * hMeters)).toFixed(1));

  if (bmi < 17 || bmi > 34) {
    setLevel('KUNING');
    reasons.push(`Indeks Massa Tubuh (${bmi}) berada di luar rentang ideal pendakian (17–34).`);
  }

  if (params.bpSystolic !== undefined && params.bpDiastolic !== undefined) {
    if (params.bpSystolic >= 160 || params.bpDiastolic >= 100 || params.bpSystolic < 85) {
      setLevel('MERAH');
      reasons.push(
        `Tekanan darah (${params.bpSystolic}/${params.bpDiastolic} mmHg) berisiko tinggi untuk aktivitas ketinggian.`
      );
    } else if (params.bpSystolic >= 140 || params.bpDiastolic >= 90) {
      setLevel('KUNING');
      reasons.push(
        `Tekanan darah (${params.bpSystolic}/${params.bpDiastolic} mmHg) sedikit tinggi, perlu pemeriksaan petugas.`
      );
    }
  }

  if (params.restingPulse !== undefined) {
    if (params.restingPulse > 110 || params.restingPulse < 45) {
      setLevel('MERAH');
      reasons.push(`Denyut nadi istirahat (${params.restingPulse} bpm) di luar batas aman.`);
    } else if (params.restingPulse > 98) {
      setLevel('KUNING');
      reasons.push(`Denyut nadi istirahat (${params.restingPulse} bpm) agak tinggi.`);
    }
  }

  for (const q of HEALTH_QUESTIONS) {
    const val = params.answers[q.key];
    const triggered = q.riskIfYes ? val === true : val === false;
    if (triggered) {
      setLevel(q.severity);
      reasons.push(
        q.riskIfYes
          ? `Faktor risiko dilaporkan: ${q.label.replace(/^Apakah /, '')}`
          : `Kesiapan belum terpenuhi: ${q.label.replace(/^Apakah /, '')}`
      );
    }
  }

  const requiresGuardian = requiresGuardianStatementByAge(params.age);
  if (requiresGuardian) {
    setLevel('KUNING');
    reasons.push(
      params.age < 16
        ? `Usia ${params.age} tahun (< 16 th): wajib surat pernyataan izin orang tua/wali & pendamping dewasa.`
        : `Usia ${params.age} tahun (> 60 th): wajib surat pernyataan kesiapan fisik & pendamping/pemandu.`
    );
    if (!params.guardianStatementConfirmed) {
      setLevel('MERAH');
      reasons.push('Surat pernyataan pendampingan khusus usia < 16 atau > 60 tahun belum disetujui.');
    }
  }

  if (!params.healthLetterValid) {
    setLevel('KUNING');
    reasons.push('Surat keterangan sehat belum diunggah atau masa berlakunya habis.');
  }

  if (reasons.length === 0) {
    reasons.push('Seluruh indikator kesiapan mandiri memenuhi standar pendakian aman.');
  }

  return {
    readiness: level,
    reasons,
    bmi,
    requiresGuardianStatement: requiresGuardian,
  };
}

export function getTodayISO(): string {
  return toISODate(new Date());
}
