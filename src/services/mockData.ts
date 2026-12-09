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
  ElevationDataset,
  Guide,
  HealthDeclaration,
  HealthDocument,
  Incident,
  Mountain,
  PaymentTransaction,
  QuotaOverride,
  RefundRecord,
  Review,
  SystemSettings,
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
import { addDaysISO, toISODate } from './quota';
import { calculateReadinessStatus, createDefaultHealthAnswers } from './health';
import { buildElevationProfile } from './geo';

const today = toISODate(new Date());
const yesterday = addDaysISO(today, -1);
const twoDaysAgo = addDaysISO(today, -2);
const threeDaysAgo = addDaysISO(today, -3);
const fiveDaysAgo = addDaysISO(today, -5);
const sevenDaysAgo = addDaysISO(today, -7);
const tomorrow = addDaysISO(today, 1);
const plus2 = addDaysISO(today, 2);
const plus3 = addDaysISO(today, 3);
const plus4 = addDaysISO(today, 4);
const plus6 = addDaysISO(today, 6);
const nowIso = new Date().toISOString();

export interface MountainExtraInfo {
  sop: string[];
  gearChecklist: string[];
  weather: {
    summary: string;
    tempMin: number;
    tempMax: number;
    windKmh: number;
    rainChance: number;
  };
  emergencyContacts: {
    basecampName: string;
    basecampPhone: string;
    sarName: string;
    sarPhone: string;
  };
}

export const DEFAULT_WASTE_CATEGORIES: Array<{
  category: WasteChecklistItem['category'];
  label: string;
}> = [
  { category: 'bungkus_makanan', label: 'Bungkus makanan ringan / camilan' },
  { category: 'kemasan_makanan_instan', label: 'Kemasan makanan instan & sachet minuman' },
  { category: 'botol_minuman', label: 'Botol minuman plastik / kaleng' },
  { category: 'plastik_pembungkus', label: 'Plastik pembungkus logistik / ziplock' },
  { category: 'tisu_perlengkapan_pribadi', label: 'Tisu basah / kemasan perlengkapan pribadi' },
  { category: 'trash_bag', label: 'Kantong sampah (trash bag) cadangan' },
  { category: 'kaleng_atau_baterai', label: 'Kaleng gas portabel / baterai bekas' },
];

export const MOUNTAIN_EXTRAS: Record<number, MountainExtraInfo> = {
  1: {
    sop: [
      'Wajib membawa turun seluruh sampah (pack-in pack-out) dan diperiksa di pos pemeriksaan.',
      'Dilarang keras membuat api unggun, merusak vegetasi, atau memetik Edelweiss.',
      'Wajib melakukan check-in dan check-out resmi di pos basecamp sesuai kode Simaksi.',
      'Gunakan jalur resmi; dilarang membuka jalur pintas atau masuk ke area kawah aktif.',
    ],
    gearChecklist: [
      'Tenda dome tahan angin & pasak cadangan',
      'Sleeping bag suhu 5°C & matras foil',
      'Jaket windproof / waterproof & jas hujan',
      'Sepatu gunung ber-grip baik & kaus kaki cadangan',
      'Headlamp + baterai cadangan',
      'Logistik makanan & air minum minimal 3 liter/orang',
      'Kotak P3K pribadi & selimut darurat (emergency blanket)',
      'Kantong sampah (trash bag) minimal 2 lembar',
    ],
    weather: {
      summary: 'Cerah berawan pagi hari, potensi kabut tebal sore',
      tempMin: 8,
      tempMax: 18,
      windKmh: 22,
      rainChance: 35,
    },
    emergencyContacts: {
      basecampName: 'Posko TNGGP Cibodas',
      basecampPhone: '0263-512776',
      sarName: 'SAR Gede Pangrango',
      sarPhone: '0811-2240-115',
    },
  },
  2: {
    sop: [
      'Pendaki wajib menggunakan sepatu trekking yang layak untuk medan sabana berbatu.',
      'Dilarang menyalakan kompor atau api terbuka di tengah padang sabana kering.',
      'Batas mendirikan tenda hanya di area camp resmi (Sabana 1, Sabana 2, atau Pos 3).',
      'Wajib lapor turun maksimal pukul 18.00 WIB pada tanggal selesai pendakian.',
    ],
    gearChecklist: [
      'Tenda double layer tahan terpaan angin sabana',
      'Sleeping bag & jaket insulated',
      'Trekking pole untuk turunan berbatu',
      'Tabir surya & topi rimba (jalur sabana terbuka)',
      'Headlamp & powerbank minimal 10.000 mAh',
      'Air minum 3–4 liter/orang (sumber air terbatas)',
      'Kantong sampah & P3K pribadi',
    ],
    weather: {
      summary: 'Cerah dingin di sabana, angin puncak cukup kencang',
      tempMin: 6,
      tempMax: 19,
      windKmh: 28,
      rainChance: 20,
    },
    emergencyContacts: {
      basecampName: 'Basecamp Merbabu Selo',
      basecampPhone: '0276-320411',
      sarName: 'SAR Merbabu Boyolali',
      sarPhone: '0812-2889-119',
    },
  },
  3: {
    sop: [
      'Wajib melampirkan surat keterangan sehat yang masih berlaku saat check-in di Ranu Pani.',
      'Batas pendakian mengikuti rekomendasi PVMBG (dilarang mendekati kawah Jonggring Saloko).',
      'Dilarang berenang atau mencuci alat makan langsung di Danau Ranu Kumbolo.',
      'Pendaki wajib didampingi minimal 1 orang berpengalaman pada ketinggian > 3.000 mdpl.',
    ],
    gearChecklist: [
      'Gaiter & masker buff untuk jalur pasir vulkanik',
      'Jaket bulu angsa / down jacket suhu < 5°C',
      'Tenda 4-season atau 3-season kokoh',
      'Sepatu gunung high-ankle',
      'Trekking pole sepasang & sarung tangan hangat',
      'Headlamp terang untuk summit attack dini hari',
      'Logistik berkalori tinggi & kotak P3K',
    ],
    weather: {
      summary: 'Dingin menusuk malam hari, cerah berawan pagi di Ranu Kumbolo',
      tempMin: 2,
      tempMax: 16,
      windKmh: 30,
      rainChance: 25,
    },
    emergencyContacts: {
      basecampName: 'Pos Ranu Pani TNBTS',
      basecampPhone: '0341-491828',
      sarName: 'SAR TNBTS Semeru',
      sarPhone: '0813-3344-7711',
    },
  },
  4: {
    sop: [
      'Durasi minimal pendakian ke puncak disarankan 3 hari 2 malam demi aklimatisasi.',
      'Wajib menyerahkan daftar barang bawaan penghasil sampah untuk verifikasi naik-turun.',
      'Dilarang membuang sampah atau sisa makanan di sekitar Danau Segara Anak.',
      'Wajib mematuhi arahan ranger saat melintasi jalur punggungan letter E menuju puncak.',
    ],
    gearChecklist: [
      'Sepatu trekking ber-sol Vibram / anti-selip pasir',
      'Gaiter, kacamata hitam UV, & masker debu',
      'Jaket windproof tebal & thermal base layer',
      'Tenda tahan angin kencang Pelawangan',
      'Sleeping bag suhu 0°C–5°C',
      'Headlamp + baterai cadangan',
      'P3K lengkap & perban elastis',
    ],
    weather: {
      summary: 'Cerah berangin di Pelawangan, suhu malam sangat dingin',
      tempMin: 4,
      tempMax: 21,
      windKmh: 32,
      rainChance: 15,
    },
    emergencyContacts: {
      basecampName: 'Pos TNGR Sembalun',
      basecampPhone: '0370-641155',
      sarName: 'SAR Rinjani Lombok',
      sarPhone: '0818-0520-911',
    },
  },
  5: {
    sop: [
      'Pendaki pemula wajib mengikuti briefing singkat keselamatan di loket basecamp.',
      'Dilarang mendirikan tenda di atas jalur setapak utama atau merusak tanaman lokal.',
      'Jaga ketenangan area camp puncak pada malam hari (jam tenang 22.00 WIB).',
      'Seluruh sampah plastik dan kaleng wajib ditunjukkan kembali saat check-out.',
    ],
    gearChecklist: [
      'Jaket hangat & kupluk (suhu subuh 5°C–9°C)',
      'Tenda dome & alas matras',
      'Sepatu atau sandal gunung anti-selip',
      'Jas hujan ponco/setelan',
      'Headlamp atau senter genggam',
      'Air minum 2 liter/orang & camilan hangat',
    ],
    weather: {
      summary: 'Berkabut ringan di sore hari, cerah keemasan saat matahari terbit',
      tempMin: 6,
      tempMax: 17,
      windKmh: 18,
      rainChance: 30,
    },
    emergencyContacts: {
      basecampName: 'Basecamp Prau Patak Banteng',
      basecampPhone: '0286-332018',
      sarName: 'SAR Dieng Wonosobo',
      sarPhone: '0812-1515-404',
    },
  },
  6: {
    sop: [
      'Wajib lapor ulang ke Pos R10 Kersik Tuo dengan pemeriksaan perlengkapan lengkap.',
      'Dilarang keras mengganggu satwa liar (harimau sumatera / beruang madu) di kawasan TNKS.',
      'Pendaki wajib tetap berkelompok dan tidak diperbolehkan mendaki solo.',
      'Waspadai gas belerang di sekitar bibir kawah puncak Indrapura.',
    ],
    gearChecklist: [
      'Jas hujan setelan tahan hujan tropis',
      'Gaiter untuk jalur hutan lumut & tanah liat',
      'Jaket windproof tebal & sarung tangan',
      'Tenda kokoh untuk Shelter 2 / Shelter 3',
      'Masker pelindung gas belerang',
      'Headlamp, kompas/peta offline, & P3K',
    ],
    weather: {
      summary: 'Lembap di hutan hujan bawah, angin kencang di atas batas vegetasi',
      tempMin: 5,
      tempMax: 18,
      windKmh: 26,
      rainChance: 45,
    },
    emergencyContacts: {
      basecampName: 'Pos R10 TNKS Kersik Tuo',
      basecampPhone: '0748-21904',
      sarName: 'SAR Kerinci Jambi',
      sarPhone: '0811-7402-112',
    },
  },
};

export function createInitialMockData() {
  const users: User[] = [
    {
      id: 1,
      name: 'Raka Pratama (Pengelola)',
      email: 'pengelola@simaksiku.id',
      password: 'pengelola123',
      phone: '0811-8000-101',
      emergency_contact: '0811-8000-999',
      role: 'pengelola',
      nationality: 'WNI',
      province: 'Jawa Barat',
    },
    {
      id: 2,
      name: 'Nadia Kusuma',
      email: 'pendaki@simaksiku.id',
      password: 'pendaki123',
      phone: '0812-9100-2233',
      emergency_contact: '0812-9100-0001 (Ibu Ratna)',
      role: 'pendaki',
      nationality: 'WNI',
      province: 'DKI Jakarta',
      saved_gear_checklist: [
        'Tenda dome tahan angin & pasak cadangan',
        'Sleeping bag suhu 5°C & matras foil',
        'Headlamp + baterai cadangan',
        'Kantong sampah (trash bag) minimal 2 lembar',
      ],
    },
    {
      id: 3,
      name: 'Dimas Aryo Wibowo',
      email: 'dimas@pendaki.id',
      password: 'pendaki123',
      phone: '0813-4422-1188',
      emergency_contact: '0813-4422-0009 (Bapak Hendra)',
      role: 'pendaki',
      nationality: 'WNI',
      province: 'Jawa Tengah',
    },
    {
      id: 4,
      name: 'Siti Rahmawati',
      email: 'siti@pendaki.id',
      password: 'pendaki123',
      phone: '0856-7788-3344',
      emergency_contact: '0856-7788-0002 (Kakak Fajar)',
      role: 'pendaki',
      nationality: 'WNI',
      province: 'Jawa Timur',
    },
    {
      id: 5,
      name: 'Bagas Mahendra',
      email: 'bagas@pendaki.id',
      password: 'pendaki123',
      phone: '0819-3321-7766',
      emergency_contact: '0819-3321-0010 (Ayah Rudi)',
      role: 'pendaki',
      nationality: 'WNI',
      province: 'DI Yogyakarta',
    },
    {
      id: 6,
      name: 'Bima Santoso (Pengelola)',
      email: 'basecamp@simaksiku.id',
      password: 'pengelola123',
      phone: '0811-2000-202',
      emergency_contact: '0811-2000-999',
      role: 'pengelola',
      nationality: 'WNI',
      province: 'Jawa Tengah',
    },
    {
      id: 7,
      name: 'dr. Larasati Putri (Pengelola)',
      email: 'verifikasi@simaksiku.id',
      password: 'pengelola123',
      phone: '0811-3000-303',
      emergency_contact: '0811-3000-999',
      role: 'pengelola',
      nationality: 'WNI',
      province: 'Jawa Barat',
    },
    {
      id: 8,
      name: 'Komandan Teguh (Pengelola)',
      email: 'sar@simaksiku.id',
      password: 'pengelola123',
      phone: '0811-4000-404',
      emergency_contact: '0811-4000-999',
      role: 'pengelola',
      nationality: 'WNI',
      province: 'Jawa Tengah',
    },
  ];

  const mountains: Mountain[] = [
    {
      id: 1,
      name: 'Gunung Gede Pangrango',
      province: 'Jawa Barat',
      height_mdpl: 2958,
      description:
        'Taman Nasional Gunung Gede Pangrango menghadirkan hutan hujan pegunungan lebat, air terjun Cibeureum, sumber air panas alami, dan padang Edelweiss di Alun-alun Suryakencana.',
      difficulty: 'sedang',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_gede_pangrango_1796795314443.jpg',
      ticket_price: 35000,
      base_lat: -6.7385,
      base_lng: 107.0052,
      health_doc_required: true,
      health_doc_validity_days: 7,
      beginner_friendly: false,
    },
    {
      id: 2,
      name: 'Gunung Merbabu',
      province: 'Jawa Tengah',
      height_mdpl: 3145,
      description:
        'Terkenal dengan bentangan sabana luas dan panorama megah Gunung Merapi di sisi selatan. Jalur Selo dan Suwanting menawarkan punggungan hijau terbuka yang menawan.',
      difficulty: 'sedang',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_merbabu_1796795315083.jpg',
      ticket_price: 30000,
      base_lat: -7.4981,
      base_lng: 110.4498,
      health_doc_required: true,
      health_doc_validity_days: 7,
      beginner_friendly: false,
    },
    {
      id: 3,
      name: 'Gunung Semeru',
      province: 'Jawa Timur',
      height_mdpl: 3676,
      description:
        'Atap Pulau Jawa dengan danau vulkanik Ranu Kumbolo yang ikonik, padang rumput Oro-oro Ombo, dan lereng pasir menuju Puncak Mahameru.',
      difficulty: 'sulit',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_semeru_1796795314169.jpg',
      ticket_price: 50000,
      base_lat: -8.0155,
      base_lng: 112.9489,
      health_doc_required: true,
      health_doc_validity_days: 5,
      beginner_friendly: false,
    },
    {
      id: 4,
      name: 'Gunung Rinjani',
      province: 'Nusa Tenggara Barat',
      height_mdpl: 3726,
      description:
        'Gunung api tertinggi kedua di Indonesia dengan kaldera megah Danau Segara Anak berwarna biru toska dan kerucut Gunung Barujari di tengah kawah.',
      difficulty: 'ekstrem',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_rinjani_1796795314551.jpg',
      ticket_price: 75000,
      base_lat: -8.3612,
      base_lng: 116.5268,
      health_doc_required: true,
      health_doc_validity_days: 7,
      beginner_friendly: false,
    },
    {
      id: 5,
      name: 'Gunung Prau',
      province: 'Jawa Tengah (Dieng)',
      height_mdpl: 2590,
      description:
        'Destinasi ramah pendaki pemula di Dataran Tinggi Dieng dengan pemandangan Golden Sunrise berlatar deretan Gunung Sindoro, Sumbing, Merapi, dan Merbabu.',
      difficulty: 'mudah',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_prau_1796795314390.jpg',
      ticket_price: 25000,
      base_lat: -7.2078,
      base_lng: 109.9185,
      health_doc_required: false,
      health_doc_validity_days: 7,
      beginner_friendly: true,
    },
    {
      id: 6,
      name: 'Gunung Kerinci',
      province: 'Jambi',
      height_mdpl: 3805,
      description:
        'Gunung berapi tertinggi di Indonesia yang menjulang di jantung Taman Nasional Kerinci Seblat, dikelilingi hutan hujan tropis Sumatera yang masih asri.',
      difficulty: 'ekstrem',
      status: 'buka',
      photo_url: '/src/assets/images/gunung_kerinci_1796795315750.jpg',
      ticket_price: 45000,
      base_lat: -1.7375,
      base_lng: 101.2586,
      health_doc_required: true,
      health_doc_validity_days: 5,
      beginner_friendly: false,
    },
  ];

  const trailPoints: TrailPoint[] = [
    // Trail 1: Gede Via Cibodas (9 detailed points)
    { id: 1, trail_id: 1, name: 'Basecamp Cibodas', type: 'basecamp', altitude: 1350, order_no: 1, notes: 'Pemeriksaan Simaksi, kesehatan, & EcoTrack.', lat: -6.7385, lng: 107.0052, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 2, trail_id: 1, name: 'Gerbang Pendaftaran TNGGP', type: 'gerbang', altitude: 1410, order_no: 2, notes: 'Scan QR Simaksi dan verifikasi trash bag.', lat: -6.7425, lng: 107.0021, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 3, trail_id: 1, name: 'Pos Telaga Biru', type: 'pos', altitude: 1575, order_no: 3, notes: 'Danau kecil berair kebiruan di tengah hutan.', lat: -6.7492, lng: 106.9968, water_availability: 'ada', camp_capacity: 0, signal_status: 'lemah' },
    { id: 4, trail_id: 1, name: 'Persimpangan Curug Cibeureum', type: 'persimpangan jalur', altitude: 1710, order_no: 4, notes: 'Cabang kanan menuju puncak Gede, kiri ke air terjun.', lat: -6.7548, lng: 106.9922, water_availability: 'ada', camp_capacity: 0, signal_status: 'lemah' },
    { id: 5, trail_id: 1, name: 'Sumber Air Panas (Tanjakan Tebing)', type: 'titik bahaya', altitude: 2150, order_no: 5, notes: 'Tebing batu berair panas & licin; pegang tali pengaman.', lat: -6.7634, lng: 106.9879, water_availability: 'ada', camp_capacity: 0, signal_status: 'tidak ada', hazard_note: 'Uap panas belerang & bebatuan sangat licin' },
    { id: 6, trail_id: 1, name: 'Shelter & Camp Kandang Badak', type: 'area camp', altitude: 2395, order_no: 6, notes: 'Area camp utama dengan mata air bersih melimpah.', lat: -6.7712, lng: 106.9854, water_availability: 'ada', camp_capacity: 45, signal_status: 'lemah' },
    { id: 7, trail_id: 1, name: 'Pos SAR & Evakuasi Tanjakan Ratu', type: 'pos SAR', altitude: 2620, order_no: 7, notes: 'Titik siaga evakuasi jalur tanjakan batu.', lat: -6.7775, lng: 106.9838, water_availability: 'tidak', camp_capacity: 4, signal_status: 'lemah', hazard_note: 'Tanjakan curam kemiringan >35%' },
    { id: 8, trail_id: 1, name: 'Persimpangan Alun-alun Suryakencana', type: 'persimpangan jalur', altitude: 2820, order_no: 8, notes: 'Pertemuan jalur Cibodas, Gunung Putri, dan Puncak.', lat: -6.7834, lng: 106.9831, water_availability: 'musiman', camp_capacity: 15, signal_status: 'ada' },
    { id: 9, trail_id: 1, name: 'Puncak Gede', type: 'puncak', altitude: 2958, order_no: 9, notes: 'Bibir Kawah Ratu & pemandangan Alun-alun Suryakencana.', lat: -6.7888, lng: 106.9825, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada', hazard_note: 'Gas kawah & bibir jurang kawah' },

    // Trail 2: Gede Via Gunung Putri (6 points)
    { id: 10, trail_id: 2, name: 'Basecamp Gunung Putri', type: 'basecamp', altitude: 1450, order_no: 1, notes: 'Registrasi ulang & briefing petugas TNGGP.', lat: -6.7685, lng: 107.0398, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 11, trail_id: 2, name: 'Pos 1 Tanah Merah', type: 'pos', altitude: 1850, order_no: 2, notes: 'Jalur tanah menanjak konstan di bawah kanopi hutan.', lat: -6.7732, lng: 107.0245, water_availability: 'tidak', camp_capacity: 5, signal_status: 'lemah' },
    { id: 12, trail_id: 2, name: 'Pos 3 Simpang Maleber', type: 'pos', altitude: 2310, order_no: 3, notes: 'Titik istirahat sebelum memasuki lembah Suryakencana.', lat: -6.7788, lng: 107.0112, water_availability: 'tidak', camp_capacity: 10, signal_status: 'lemah', hazard_note: 'Akar pohon licin saat hujan' },
    { id: 13, trail_id: 2, name: 'Shelter Suryakencana Timur', type: 'area camp', altitude: 2750, order_no: 4, notes: 'Sumber air berada 100 m ke arah barat area camp.', lat: -6.7832, lng: 106.9965, water_availability: 'ada', camp_capacity: 80, signal_status: 'lemah' },
    { id: 14, trail_id: 2, name: 'Titik Evakuasi Lawang Seketeng', type: 'titik evakuasi', altitude: 2810, order_no: 5, notes: 'Titik kumpul darurat lembah Suryakencana.', lat: -6.7848, lng: 106.9895, water_availability: 'musiman', camp_capacity: 10, signal_status: 'ada' },
    { id: 15, trail_id: 2, name: 'Puncak Gede (Sisi Putri)', type: 'puncak', altitude: 2958, order_no: 6, notes: 'Tanjakan berbatu 45 menit dari Alun-alun Suryakencana.', lat: -6.7888, lng: 106.9825, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 3: Gede Via Salabintana (tutup)
    { id: 16, trail_id: 3, name: 'Basecamp Salabintana', type: 'basecamp', altitude: 1100, order_no: 1, notes: 'Gerbang selatan (penutupan sementara).', lat: -6.8342, lng: 106.9585, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 17, trail_id: 3, name: 'Pos Citinggar', type: 'pos', altitude: 1620, order_no: 2, notes: 'Hutan lebat dan lembap, rawan pacet.', lat: -6.8195, lng: 106.9665, water_availability: 'ada', camp_capacity: 6, signal_status: 'tidak ada' },
    { id: 18, trail_id: 3, name: 'Sumber Air Cigeber', type: 'sumber air', altitude: 2100, order_no: 3, notes: 'Aliran sungai jernih pegunungan.', lat: -6.8035, lng: 106.9735, water_availability: 'ada', camp_capacity: 8, signal_status: 'tidak ada' },
    { id: 19, trail_id: 3, name: 'Puncak Gede (Selatan)', type: 'puncak', altitude: 2958, order_no: 4, notes: 'Menghubung ke Suryakencana Barat.', lat: -6.7888, lng: 106.9825, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 4: Merbabu Via Selo (8 detailed points)
    { id: 20, trail_id: 4, name: 'Basecamp Selo', type: 'basecamp', altitude: 1820, order_no: 1, notes: 'Verifikasi Simaksi, kesehatan, & EcoTrack.', lat: -7.4981, lng: 110.4498, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 21, trail_id: 4, name: 'Gerbang Rimba Selo', type: 'gerbang', altitude: 1940, order_no: 2, notes: 'Pintu masuk kawasan TN Gunung Merbabu.', lat: -7.4918, lng: 110.4472, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },
    { id: 22, trail_id: 4, name: 'Pos 1 Dok Malang', type: 'pos', altitude: 2150, order_no: 3, notes: 'Jalur hutan pinus ringan dengan bangku istirahat.', lat: -7.4845, lng: 110.4446, water_availability: 'tidak', camp_capacity: 5, signal_status: 'lemah' },
    { id: 23, trail_id: 4, name: 'Pos 2 Pandean', type: 'pos', altitude: 2360, order_no: 4, notes: 'Pos bayangan sebelum tanjakan Batu Tulis.', lat: -7.4782, lng: 110.4425, water_availability: 'tidak', camp_capacity: 6, signal_status: 'lemah' },
    { id: 24, trail_id: 4, name: 'Pos 3 Batu Tulis (Pos SAR)', type: 'pos SAR', altitude: 2560, order_no: 5, notes: 'Batas vegetasi & pos siaga cuaca tim SAR.', lat: -7.4718, lng: 110.4412, water_availability: 'tidak', camp_capacity: 15, signal_status: 'ada', hazard_note: 'Angin sabana mulai kencang' },
    { id: 25, trail_id: 4, name: 'Area Camp Sabana 1', type: 'area camp', altitude: 2790, order_no: 6, notes: 'Area camp luas berumput; wajib bawa air sendiri.', lat: -7.4655, lng: 110.4401, water_availability: 'tidak', camp_capacity: 75, signal_status: 'ada' },
    { id: 26, trail_id: 4, name: 'Jembatan Setan (Titik Bahaya)', type: 'titik bahaya', altitude: 2980, order_no: 7, notes: 'Punggungan sempit dengan jurang di kedua sisi.', lat: -7.4598, lng: 110.4398, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada', hazard_note: 'Jurang curam & terpaan angin samping' },
    { id: 27, trail_id: 4, name: 'Puncak Kenteng Songo', type: 'puncak', altitude: 3145, order_no: 8, notes: 'Titik tertinggi Gunung Merbabu.', lat: -7.4548, lng: 110.4396, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 5: Merbabu Via Suwanting (6 points)
    { id: 28, trail_id: 5, name: 'Basecamp Suwanting', type: 'basecamp', altitude: 1480, order_no: 1, notes: 'Check-in & pemeriksaan logistik air.', lat: -7.4682, lng: 110.3915, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 29, trail_id: 5, name: 'Pos 1 Lembah Lempong', type: 'pos', altitude: 1950, order_no: 2, notes: 'Terdapat jalur pendek ke sumber air Lembah.', lat: -7.4648, lng: 110.4045, water_availability: 'musiman', camp_capacity: 8, signal_status: 'lemah' },
    { id: 30, trail_id: 5, name: 'Sumber Air Dampo Awang', type: 'sumber air', altitude: 2450, order_no: 3, notes: 'Titik pengisian air terakhir sebelum sabana.', lat: -7.4612, lng: 110.4182, water_availability: 'ada', camp_capacity: 5, signal_status: 'tidak ada' },
    { id: 31, trail_id: 5, name: 'Shelter Sabana Suwanting', type: 'area camp', altitude: 2840, order_no: 4, notes: 'Pemandangan langsung Merapi dan Sumbing.', lat: -7.4581, lng: 110.4295, water_availability: 'tidak', camp_capacity: 40, signal_status: 'ada' },
    { id: 32, trail_id: 5, name: 'Titik Evakuasi Punggungan Barat', type: 'titik evakuasi', altitude: 2985, order_no: 5, notes: 'Jalur turun darurat via Suwanting.', lat: -7.4562, lng: 110.4342, water_availability: 'tidak', camp_capacity: 4, signal_status: 'ada' },
    { id: 33, trail_id: 5, name: 'Puncak Triangulasi', type: 'puncak', altitude: 3142, order_no: 6, notes: 'Pilar triangulasi puncak Merbabu.', lat: -7.4546, lng: 110.4388, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 6: Semeru Via Ranu Pani (8 detailed points)
    { id: 34, trail_id: 6, name: 'Basecamp Ranu Pani', type: 'basecamp', altitude: 2100, order_no: 1, notes: 'Wajib tunjukkan surat sehat & Simaksi Digital.', lat: -8.0155, lng: 112.9489, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 35, trail_id: 6, name: 'Pos 1 Landengan Dowo', type: 'pos', altitude: 2190, order_no: 2, notes: 'Jalur datar awal menuju Watu Rejeng.', lat: -8.0298, lng: 112.9425, water_availability: 'tidak', camp_capacity: 0, signal_status: 'lemah' },
    { id: 36, trail_id: 6, name: 'Pos 2 Watu Rejeng', type: 'pos', altitude: 2280, order_no: 3, notes: 'Tebing batu berpanorama lembah pinus.', lat: -8.0422, lng: 112.9362, water_availability: 'tidak', camp_capacity: 6, signal_status: 'tidak ada' },
    { id: 37, trail_id: 6, name: 'Area Camp Ranu Kumbolo', type: 'area camp', altitude: 2400, order_no: 4, notes: 'Area camp tepi danau; sumber air bersih.', lat: -8.0548, lng: 112.9301, water_availability: 'ada', camp_capacity: 120, signal_status: 'tidak ada' },
    { id: 38, trail_id: 6, name: 'Sumber Air Sumbermani (Kalimati)', type: 'sumber air', altitude: 2720, order_no: 5, notes: 'Mata air 1 jam PP di barat camp Kalimati.', lat: -8.0745, lng: 112.9228, water_availability: 'ada', camp_capacity: 60, signal_status: 'tidak ada' },
    { id: 39, trail_id: 6, name: 'Pos SAR & Shelter Arcopodo', type: 'pos SAR', altitude: 2950, order_no: 6, notes: 'Batas vegetasi & titik koordinasi SAR Semeru.', lat: -8.0862, lng: 112.9212, water_availability: 'tidak', camp_capacity: 15, signal_status: 'lemah', hazard_note: 'Jalur pasir curam & rawan batu jatuh' },
    { id: 40, trail_id: 6, name: 'Batas Vegetasi Cemoro Tunggal', type: 'titik bahaya', altitude: 3240, order_no: 7, notes: 'Pendakian pasir vulkanik licin kemiringan 40°.', lat: -8.0975, lng: 112.9218, water_availability: 'tidak', camp_capacity: 0, signal_status: 'lemah', hazard_note: 'Pasir vulkanik gembur & suhu beku' },
    { id: 41, trail_id: 6, name: 'Puncak Mahameru', type: 'puncak', altitude: 3676, order_no: 8, notes: 'Puncak tertinggi Jawa; jauhi bibir kawah.', lat: -8.1077, lng: 112.9224, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada', hazard_note: 'Erupsi letupan gas belerang periodik' },

    // Trail 7: Rinjani Via Sembalun (8 detailed points)
    { id: 42, trail_id: 7, name: 'Basecamp Sembalun', type: 'basecamp', altitude: 1156, order_no: 1, notes: 'Registrasi e-Simaksi & verifikasi pemandu.', lat: -8.3612, lng: 116.5268, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 43, trail_id: 7, name: 'Pos 1 Pemantauan', type: 'pos', altitude: 1300, order_no: 2, notes: 'Sabana datar berumput luas.', lat: -8.3745, lng: 116.5122, water_availability: 'tidak', camp_capacity: 8, signal_status: 'ada' },
    { id: 44, trail_id: 7, name: 'Pos 2 Tengengean', type: 'sumber air', altitude: 1500, order_no: 3, notes: 'Aliran sungai jernih di sisi jembatan.', lat: -8.3842, lng: 116.4985, water_availability: 'ada', camp_capacity: 25, signal_status: 'lemah' },
    { id: 45, trail_id: 7, name: 'Pos 3 Pada Balong', type: 'pos', altitude: 1800, order_no: 4, notes: 'Persiapan menuju 7 bukit penyesalan.', lat: -8.3935, lng: 116.4848, water_availability: 'musiman', camp_capacity: 20, signal_status: 'lemah' },
    { id: 46, trail_id: 7, name: 'Pos Ekstra Cemara Siu', type: 'titik evakuasi', altitude: 2210, order_no: 5, notes: 'Titik istirahat dan evakuasi di tengah bukit curam.', lat: -8.4018, lng: 116.4735, water_availability: 'tidak', camp_capacity: 10, signal_status: 'lemah' },
    { id: 47, trail_id: 7, name: 'Area Camp Pelawangan Sembalun', type: 'area camp', altitude: 2639, order_no: 6, notes: 'Camp punggungan kaldera menghadap Segara Anak.', lat: -8.4078, lng: 116.4642, water_availability: 'musiman', camp_capacity: 90, signal_status: 'ada' },
    { id: 48, trail_id: 7, name: 'Letter E (Titik Bahaya Summit)', type: 'titik bahaya', altitude: 3210, order_no: 7, notes: 'Punggungan pasir sempit & angin kencang.', lat: -8.4102, lng: 116.4608, water_availability: 'tidak', camp_capacity: 0, signal_status: 'lemah', hazard_note: 'Jurang kiri kanan & pasir longsor' },
    { id: 49, trail_id: 7, name: 'Puncak Rinjani', type: 'puncak', altitude: 3726, order_no: 8, notes: 'Puncak tertinggi NTB; summit mulai 02.00 WITA.', lat: -8.4114, lng: 116.4573, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 8: Rinjani Via Senaru
    { id: 50, trail_id: 8, name: 'Basecamp Senaru', type: 'basecamp', altitude: 601, order_no: 1, notes: 'Gerbang hutan hujan tropis utara.', lat: -8.3085, lng: 116.4048, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 51, trail_id: 8, name: 'Pos 2 Montong Satas', type: 'pos', altitude: 1500, order_no: 2, notes: 'Shelter kayu di tengah hutan teduh.', lat: -8.3422, lng: 116.4165, water_availability: 'tidak', camp_capacity: 12, signal_status: 'tidak ada' },
    { id: 52, trail_id: 8, name: 'Pos 3 Mondokan Lolak', type: 'pos', altitude: 2000, order_no: 3, notes: 'Jalur mulai terbuka menuju punggungan.', lat: -8.3678, lng: 116.4242, water_availability: 'tidak', camp_capacity: 15, signal_status: 'lemah' },
    { id: 53, trail_id: 8, name: 'Shelter Pelawangan Senaru', type: 'area camp', altitude: 2641, order_no: 4, notes: 'Panorama matahari terbenam di atas kaldera.', lat: -8.3845, lng: 116.4295, water_availability: 'tidak', camp_capacity: 50, signal_status: 'ada' },
    { id: 54, trail_id: 8, name: 'Sumber Air Danau Segara Anak', type: 'sumber air', altitude: 2008, order_no: 5, notes: 'Area danau & pemandian air panas alami Aik Kalak.', lat: -8.3992, lng: 116.4398, water_availability: 'ada', camp_capacity: 70, signal_status: 'tidak ada' },

    // Trail 9: Prau Via Patak Banteng (6 points)
    { id: 55, trail_id: 9, name: 'Basecamp Patak Banteng', type: 'basecamp', altitude: 1950, order_no: 1, notes: 'Loket verifikasi kode Simaksi & briefing singkat.', lat: -7.2078, lng: 109.9185, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 56, trail_id: 9, name: 'Pos 1 Sikut Dewo', type: 'pos', altitude: 2150, order_no: 2, notes: 'Terdapat warung & area istirahat beratap.', lat: -7.2008, lng: 109.9198, water_availability: 'ada', camp_capacity: 5, signal_status: 'ada' },
    { id: 57, trail_id: 9, name: 'Pos 2 Canggal Walikat', type: 'pos', altitude: 2295, order_no: 3, notes: 'Tangga tanah tertata dan pegangan bambu.', lat: -7.1955, lng: 109.9209, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },
    { id: 58, trail_id: 9, name: 'Pos 3 Cacingan', type: 'pos', altitude: 2410, order_no: 4, notes: 'Tanjakan akar pohon sebelum puncak bukit.', lat: -7.1912, lng: 109.9218, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada', hazard_note: 'Akar licin saat gerimis' },
    { id: 59, trail_id: 9, name: 'Area Camp Sunrise Camp', type: 'area camp', altitude: 2540, order_no: 5, notes: 'Area perkemahan datar menghadap Sindoro-Sumbing.', lat: -7.1874, lng: 109.9225, water_availability: 'tidak', camp_capacity: 110, signal_status: 'ada' },
    { id: 60, trail_id: 9, name: 'Puncak Prau (2.590 mdpl)', type: 'puncak', altitude: 2590, order_no: 6, notes: 'Bukit Teletubbies & spot Golden Sunrise Dieng.', lat: -7.1852, lng: 109.9231, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 10: Prau Via Dieng Wetan
    { id: 61, trail_id: 10, name: 'Basecamp Dieng Wetan', type: 'basecamp', altitude: 2060, order_no: 1, notes: 'Loket masuk dari kawasan Candi Dieng.', lat: -7.2045, lng: 109.9045, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 62, trail_id: 10, name: 'Pos 1 Dwarawati', type: 'pos', altitude: 2210, order_no: 2, notes: 'Jalur landai di tepi perkebunan warga.', lat: -7.1978, lng: 109.9102, water_availability: 'tidak', camp_capacity: 4, signal_status: 'ada' },
    { id: 63, trail_id: 10, name: 'Pos 2 Tower', type: 'pos', altitude: 2390, order_no: 3, notes: 'Persimpangan menuju punggungan bukit.', lat: -7.1912, lng: 109.9165, water_availability: 'tidak', camp_capacity: 8, signal_status: 'ada' },
    { id: 64, trail_id: 10, name: 'Puncak Prau (Dieng)', type: 'puncak', altitude: 2590, order_no: 4, notes: 'Dataran puncak luas berumput.', lat: -7.1852, lng: 109.9231, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada' },

    // Trail 11: Kerinci Via Kersik Tuo
    { id: 65, trail_id: 11, name: 'Basecamp R10 Kersik Tuo', type: 'basecamp', altitude: 1620, order_no: 1, notes: 'Pos registrasi TNKS dan pemeriksaan logistik.', lat: -1.7375, lng: 101.2586, water_availability: 'ada', camp_capacity: 0, signal_status: 'ada' },
    { id: 66, trail_id: 11, name: 'Pos 2 Bangku Panjang', type: 'pos', altitude: 2020, order_no: 2, notes: 'Hutan hujan rapat; awas jalur akar licin.', lat: -1.7248, lng: 101.2612, water_availability: 'tidak', camp_capacity: 5, signal_status: 'tidak ada' },
    { id: 67, trail_id: 11, name: 'Sumber Air Shelter 1', type: 'sumber air', altitude: 2505, order_no: 3, notes: 'Sumber air terakhir sebelum terowongan akar.', lat: -1.7145, lng: 101.2629, water_availability: 'ada', camp_capacity: 10, signal_status: 'tidak ada' },
    { id: 68, trail_id: 11, name: 'Shelter 2', type: 'shelter', altitude: 3060, order_no: 4, notes: 'Area camp sempit di tengah hutan lumut.', lat: -1.7052, lng: 101.2638, water_availability: 'tidak', camp_capacity: 12, signal_status: 'lemah' },
    { id: 69, trail_id: 11, name: 'Shelter 3', type: 'area camp', altitude: 3320, order_no: 5, notes: 'Camp terbuka terakhir sebelum jalur batu puncak.', lat: -1.7005, lng: 101.2641, water_availability: 'tidak', camp_capacity: 22, signal_status: 'lemah', hazard_note: 'Terpapar angin kencang dan gas kawah' },
    { id: 70, trail_id: 11, name: 'Puncak Indrapura (Kerinci)', type: 'puncak', altitude: 3805, order_no: 6, notes: 'Puncak gunung api tertinggi di Indonesia.', lat: -1.6967, lng: 101.2644, water_availability: 'tidak', camp_capacity: 0, signal_status: 'ada', hazard_note: 'Gas belerang kawah aktif' },
  ];

  const trails: Trail[] = [
    {
      id: 1,
      mountain_id: 1,
      name: 'Via Cibodas',
      distance_km: 10.5,
      est_duration_hours: 7,
      difficulty: 'sedang',
      status: 'buka',
      daily_quota: 200,
      notes: 'Jalur populer melewati Telaga Biru, Rawa Gayonggong, dan Kandang Badak.',
      has_water_source: true,
      requires_guide: false,
      guide_ratio: 5,
    },
    {
      id: 2,
      mountain_id: 1,
      name: 'Via Gunung Putri',
      distance_km: 8.2,
      est_duration_hours: 6,
      difficulty: 'sulit',
      status: 'buka',
      daily_quota: 150,
      notes: 'Tanjakan curam langsung menuju Alun-alun Suryakencana.',
      has_water_source: true,
      requires_guide: false,
      guide_ratio: 5,
    },
    {
      id: 3,
      mountain_id: 1,
      name: 'Via Salabintana',
      distance_km: 13.8,
      est_duration_hours: 9,
      difficulty: 'sulit',
      status: 'tutup',
      daily_quota: 60,
      notes: 'Ditutup sementara untuk pemulihan ekosistem dan perbaikan jembatan kayu.',
      has_water_source: true,
      requires_guide: false,
      guide_ratio: 5,
    },
    {
      id: 4,
      mountain_id: 2,
      name: 'Via Selo',
      distance_km: 8.8,
      est_duration_hours: 6.5,
      difficulty: 'sedang',
      status: 'buka',
      daily_quota: 180,
      notes: 'Jalur sabana ikonik dengan pemandangan langsung ke arah Gunung Merapi.',
      has_water_source: false,
      requires_guide: false,
      guide_ratio: 6,
    },
    {
      id: 5,
      mountain_id: 2,
      name: 'Via Suwanting',
      distance_km: 9.4,
      est_duration_hours: 7.5,
      difficulty: 'sulit',
      status: 'buka',
      daily_quota: 100,
      notes: 'Jalur punggungan curam dari sisi barat dengan panorama lembah Magelang.',
      has_water_source: true,
      requires_guide: false,
      guide_ratio: 5,
    },
    {
      id: 6,
      mountain_id: 3,
      name: 'Via Ranu Pani',
      distance_km: 18.5,
      est_duration_hours: 14,
      difficulty: 'sulit',
      status: 'buka',
      daily_quota: 240,
      notes: 'Satu-satunya jalur resmi menuju Ranu Kumbolo, Kalimati, dan Puncak Mahameru.',
      has_water_source: true,
      requires_guide: true,
      guide_ratio: 5,
    },
    {
      id: 7,
      mountain_id: 4,
      name: 'Via Sembalun',
      distance_km: 17.0,
      est_duration_hours: 16,
      difficulty: 'ekstrem',
      status: 'buka',
      daily_quota: 160,
      notes: 'Melintasi savana luas menuju Pelawangan Sembalun dan Puncak Rinjani.',
      has_water_source: true,
      requires_guide: true,
      guide_ratio: 4,
    },
    {
      id: 8,
      mountain_id: 4,
      name: 'Via Senaru',
      distance_km: 14.5,
      est_duration_hours: 12,
      difficulty: 'sulit',
      status: 'buka',
      daily_quota: 120,
      notes: 'Jalur hutan teduh dari utara menuju Pelawangan Senaru dan Danau Segara Anak.',
      has_water_source: true,
      requires_guide: true,
      guide_ratio: 4,
    },
    {
      id: 9,
      mountain_id: 5,
      name: 'Via Patak Banteng',
      distance_km: 4.5,
      est_duration_hours: 3.5,
      difficulty: 'mudah',
      status: 'buka',
      daily_quota: 300,
      notes: 'Jalur tercepat dan ramah pemula dengan tangga tanah tertata.',
      has_water_source: true,
      requires_guide: false,
      guide_ratio: 8,
    },
    {
      id: 10,
      mountain_id: 5,
      name: 'Via Dieng Wetan',
      distance_km: 5.2,
      est_duration_hours: 4,
      difficulty: 'mudah',
      status: 'buka',
      daily_quota: 200,
      notes: 'Jalur landai melewati ladang kentang dan bukit sabana.',
      has_water_source: false,
      requires_guide: false,
      guide_ratio: 8,
    },
    {
      id: 11,
      mountain_id: 6,
      name: 'Via Kersik Tuo',
      distance_km: 12.2,
      est_duration_hours: 11,
      difficulty: 'ekstrem',
      status: 'buka',
      daily_quota: 80,
      notes: 'Jalur hutan hujan tropis TNKS menuju Shelter 3 dan Tugu Yudha.',
      has_water_source: true,
      requires_guide: true,
      guide_ratio: 4,
    },
  ];

  // Build path_geojson, total_ascent_m, total_descent_m, and TrailSegment entries automatically
  const trailSegments: TrailSegment[] = [];
  const elevationDatasets: ElevationDataset[] = [];
  let segId = 1;

  for (const trail of trails) {
    const pts = trailPoints
      .filter((p) => p.trail_id === trail.id)
      .sort((a, b) => a.order_no - b.order_no);

    trail.path_geojson = pts.map((p) => [p.lat, p.lng]);
    const elevSummary = buildElevationProfile(pts, trail);
    trail.total_ascent_m = elevSummary.totalAscentM;
    trail.total_descent_m = elevSummary.totalDescentM;

    for (let i = 0; i < pts.length - 1; i += 1) {
      const segInfo = elevSummary.segments[i];
      if (!segInfo) continue;
      trailSegments.push({
        id: segId++,
        trail_id: trail.id,
        from_point_id: pts[i].id,
        to_point_id: pts[i + 1].id,
        distance_km: segInfo.distanceKm,
        ascent_m: segInfo.ascentM,
        descent_m: segInfo.descentM,
        est_minutes: segInfo.estMinutes,
        slope_pct: segInfo.slopePct,
        difficulty: segInfo.difficulty,
        notes: `${pts[i].name} menuju ${pts[i + 1].name}`,
      });
    }

    const alts = pts.map((p) => p.altitude);
    elevationDatasets.push({
      id: trail.id,
      mountain_id: trail.mountain_id,
      trail_id: trail.id,
      source_name: 'Simulasi DEM Terinterpolasi (berbasis elevasi pos jalur)',
      resolution_m: 30,
      min_alt: alts.length ? Math.min(...alts) : 1000,
      max_alt: alts.length ? Math.max(...alts) : 3000,
      grid_size: 36,
      updated_at: nowIso,
      is_simulated: true,
    });
  }

  // Configurable Tariff Rules & Components per Mountain
  const tariffRules: TariffRule[] = [
    { id: 1, mountain_id: 1, trail_id: null, name: 'Tarif TNGGP Cibodas & Putri', active: true, allow_reschedule: true, reschedule_cutoff_days: 2 },
    { id: 2, mountain_id: 2, trail_id: null, name: 'Tarif TN Gunung Merbabu', active: true, allow_reschedule: true, reschedule_cutoff_days: 2 },
    { id: 3, mountain_id: 3, trail_id: null, name: 'Tarif TNBTS Semeru', active: true, allow_reschedule: true, reschedule_cutoff_days: 3 },
    { id: 4, mountain_id: 4, trail_id: null, name: 'Tarif TNGR Rinjani', active: true, allow_reschedule: true, reschedule_cutoff_days: 3 },
    { id: 5, mountain_id: 5, trail_id: null, name: 'Tarif Basecamp Dieng Prau', active: true, allow_reschedule: true, reschedule_cutoff_days: 1 },
    { id: 6, mountain_id: 6, trail_id: null, name: 'Tarif TNKS Kerinci', active: true, allow_reschedule: true, reschedule_cutoff_days: 3 },
  ];

  const tariffComponents: TariffComponent[] = [];
  let tcId = 1;
  for (const rule of tariffRules) {
    const m = mountains.find((mt) => mt.id === rule.mountain_id)!;
    tariffComponents.push(
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Tiket Masuk Kawasan (WNI)',
        category: 'tiket',
        unit: 'per_person_day',
        amount: m.ticket_price,
        mandatory: true,
        day_scope: 'semua',
        nationality_scope: 'WNI',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Tiket Masuk Kawasan (WNA)',
        category: 'tiket',
        unit: 'per_person_day',
        amount: m.ticket_price * 4,
        mandatory: true,
        day_scope: 'semua',
        nationality_scope: 'WNA',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Biaya Camping Kawasan',
        category: 'camping',
        unit: 'per_person_day',
        amount: m.id === 4 ? 15000 : 5000,
        mandatory: true,
        day_scope: 'semua',
        nationality_scope: 'semua',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Tambahan Hari Libur / Akhir Pekan',
        category: 'tambahan',
        unit: 'per_person_day',
        amount: 5000,
        mandatory: true,
        day_scope: 'weekend_libur',
        nationality_scope: 'semua',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Asuransi Keselamatan Pendaki',
        category: 'asuransi',
        unit: 'per_person_day',
        amount: 15000,
        mandatory: m.id === 3 || m.id === 4,
        day_scope: 'semua',
        nationality_scope: 'semua',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Jasa Pemandu Resmi (Guide)',
        category: 'guide',
        unit: 'per_booking',
        amount: m.id >= 3 && m.id !== 5 ? 450000 : 300000,
        mandatory: false,
        day_scope: 'semua',
        nationality_scope: 'semua',
      },
      {
        id: tcId++,
        rule_id: rule.id,
        name: 'Jasa Porter Logistik',
        category: 'porter',
        unit: 'per_booking',
        amount: 275000,
        mandatory: false,
        day_scope: 'semua',
        nationality_scope: 'semua',
      }
    );
  }

  const quotaOverrides: QuotaOverride[] = [
    {
      id: 1,
      trail_id: 4,
      date: tomorrow,
      quota: 90,
      reason: 'Prakiraan angin kencang di sabana, kuota disesuaikan untuk keamanan.',
    },
    {
      id: 2,
      trail_id: 9,
      date: plus3,
      quota: 300,
      reason: 'Kapasitas penuh normal akhir pekan.',
    },
    {
      id: 3,
      trail_id: 11,
      date: plus2,
      quota: 40,
      reason: 'Pemantauan aktivitas belerang kawah TNKS.',
    },
  ];

  // 15 Bookings (preserve IDs and codes)
  const bookings: Booking[] = [
    {
      id: 1,
      user_id: 2,
      trail_id: 1,
      start_date: today,
      end_date: tomorrow,
      agreed_descent_deadline: `${tomorrow} 17:00 WIB`,
      group_size: 4,
      total_price: 400000,
      payment_status: 'lunas',
      booking_code: 'SMK-GD-2601',
      share_token: 'SHARE-GD-2601',
      status: 'sedang_mendaki',
      created_at: twoDaysAgo + 'T08:15:00.000Z',
    },
    {
      id: 2,
      user_id: 3,
      trail_id: 4,
      start_date: threeDaysAgo,
      end_date: yesterday, // OVERDUE!
      agreed_descent_deadline: `${yesterday} 17:30 WIB`,
      group_size: 3,
      total_price: 270000,
      payment_status: 'lunas',
      booking_code: 'SMK-MB-2602',
      share_token: 'SHARE-MB-2602',
      status: 'sedang_mendaki',
      created_at: fiveDaysAgo + 'T10:00:00.000Z',
    },
    {
      id: 3,
      user_id: 4,
      trail_id: 9,
      start_date: today,
      end_date: tomorrow,
      agreed_descent_deadline: `${tomorrow} 13:00 WIB`,
      group_size: 5,
      total_price: 400000,
      payment_status: 'lunas',
      booking_code: 'SMK-PR-2603',
      share_token: 'SHARE-PR-2603',
      status: 'sedang_mendaki',
      created_at: yesterday + 'T14:20:00.000Z',
    },
    {
      id: 4,
      user_id: 2,
      trail_id: 4,
      start_date: tomorrow,
      end_date: plus2,
      agreed_descent_deadline: `${plus2} 17:00 WIB`,
      group_size: 3,
      total_price: 270000,
      payment_status: 'lunas',
      booking_code: 'SMK-MB-2604',
      share_token: 'SHARE-MB-2604',
      status: 'lunas',
      created_at: yesterday + 'T09:10:00.000Z',
    },
    {
      id: 5,
      user_id: 2,
      trail_id: 9,
      start_date: fiveDaysAgo,
      end_date: threeDaysAgo,
      agreed_descent_deadline: `${threeDaysAgo} 14:00 WIB`,
      group_size: 2,
      total_price: 210000,
      payment_status: 'lunas',
      booking_code: 'SMK-PR-2605',
      share_token: 'SHARE-PR-2605',
      status: 'selesai',
      created_at: sevenDaysAgo + 'T07:30:00.000Z',
    },
    {
      id: 6,
      user_id: 2,
      trail_id: 6,
      start_date: plus3,
      end_date: plus6,
      agreed_descent_deadline: `${plus6} 18:00 WIB`,
      group_size: 4,
      total_price: 1040000,
      payment_status: 'pending',
      booking_code: 'SMK-SM-2606',
      share_token: 'SHARE-SM-2606',
      status: 'menunggu_bayar',
      created_at: nowIso,
    },
    {
      id: 7,
      user_id: 3,
      trail_id: 7,
      start_date: today,
      end_date: plus3,
      agreed_descent_deadline: `${plus3} 18:00 WIB`,
      group_size: 6,
      total_price: 2160000,
      payment_status: 'lunas',
      booking_code: 'SMK-RJ-2607',
      share_token: 'SHARE-RJ-2607',
      status: 'lunas',
      created_at: twoDaysAgo + 'T11:45:00.000Z',
    },
    {
      id: 8,
      user_id: 4,
      trail_id: 2,
      start_date: today,
      end_date: tomorrow,
      agreed_descent_deadline: `${tomorrow} 16:00 WIB`,
      group_size: 2,
      total_price: 200000,
      payment_status: 'lunas',
      booking_code: 'SMK-GD-2608',
      share_token: 'SHARE-GD-2608',
      status: 'lunas',
      created_at: yesterday + 'T16:00:00.000Z',
    },
    {
      id: 9,
      user_id: 5,
      trail_id: 11,
      start_date: yesterday,
      end_date: tomorrow,
      agreed_descent_deadline: `${tomorrow} 17:00 WIB`,
      group_size: 4,
      total_price: 720000,
      payment_status: 'lunas',
      booking_code: 'SMK-KR-2609',
      share_token: 'SHARE-KR-2609',
      status: 'sedang_mendaki',
      created_at: threeDaysAgo + 'T12:10:00.000Z',
    },
    {
      id: 10,
      user_id: 5,
      trail_id: 1,
      start_date: sevenDaysAgo,
      end_date: fiveDaysAgo,
      agreed_descent_deadline: `${fiveDaysAgo} 16:30 WIB`,
      group_size: 3,
      total_price: 450000,
      payment_status: 'lunas',
      booking_code: 'SMK-GD-2610',
      share_token: 'SHARE-GD-2610',
      status: 'selesai',
      created_at: addDaysISO(sevenDaysAgo, -2) + 'T08:00:00.000Z',
    },
    {
      id: 11,
      user_id: 3,
      trail_id: 6,
      start_date: fiveDaysAgo,
      end_date: twoDaysAgo,
      agreed_descent_deadline: `${twoDaysAgo} 18:00 WIB`,
      group_size: 5,
      total_price: 1300000,
      payment_status: 'lunas',
      booking_code: 'SMK-SM-2611',
      share_token: 'SHARE-SM-2611',
      status: 'selesai',
      created_at: sevenDaysAgo + 'T09:20:00.000Z',
    },
    {
      id: 12,
      user_id: 4,
      trail_id: 5,
      start_date: tomorrow,
      end_date: plus3,
      agreed_descent_deadline: `${plus3} 17:00 WIB`,
      group_size: 2,
      total_price: 270000,
      payment_status: 'pending',
      booking_code: 'SMK-MB-2612',
      share_token: 'SHARE-MB-2612',
      status: 'menunggu_bayar',
      created_at: nowIso,
    },
    {
      id: 13,
      user_id: 2,
      trail_id: 10,
      start_date: plus4,
      end_date: plus6,
      agreed_descent_deadline: `${plus6} 14:00 WIB`,
      group_size: 3,
      total_price: 360000,
      payment_status: 'pending',
      booking_code: 'SMK-PR-2613',
      share_token: 'SHARE-PR-2613',
      status: 'dibatalkan',
      created_at: threeDaysAgo + 'T15:00:00.000Z',
    },
    {
      id: 14,
      user_id: 5,
      trail_id: 8,
      start_date: plus2,
      end_date: plus4,
      agreed_descent_deadline: `${plus4} 17:00 WIB`,
      group_size: 4,
      total_price: 1080000,
      payment_status: 'lunas',
      booking_code: 'SMK-RJ-2614',
      share_token: 'SHARE-RJ-2614',
      status: 'lunas',
      created_at: yesterday + 'T18:30:00.000Z',
    },
    {
      id: 15,
      user_id: 3,
      trail_id: 9,
      start_date: today,
      end_date: tomorrow,
      agreed_descent_deadline: `${tomorrow} 12:00 WIB`,
      group_size: 8,
      total_price: 640000,
      payment_status: 'lunas',
      booking_code: 'SMK-PR-2615',
      share_token: 'SHARE-PR-2615',
      status: 'sedang_mendaki',
      created_at: yesterday + 'T19:00:00.000Z',
    },
  ];

  const climbers: Climber[] = [];
  let climberId = 1;
  const sampleNames = [
    'Nadia Kusuma',
    'Rizky Ramadhan',
    'Aulia Putri',
    'Fajar Nugroho',
    'Dimas Aryo Wibowo',
    'Siti Rahmawati',
    'Bagas Mahendra',
    'Dewi Kartika',
    'Yoga Pratama',
    'Tari Wulandari',
  ];
  const sampleProvinces = ['DKI Jakarta', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur', 'DI Yogyakarta', 'Banten'];
  for (const b of bookings) {
    const owner = users.find((u) => u.id === b.user_id);
    for (let i = 0; i < b.group_size; i += 1) {
      const name = i === 0 && owner ? owner.name : sampleNames[(b.id + i) % sampleNames.length];
      climbers.push({
        id: climberId++,
        booking_id: b.id,
        name,
        id_number: `3201${String(b.id).padStart(2, '0')}199${(i % 9) + 1}000${i + 1}`,
        age: b.id === 7 && i === 1 ? 61 : b.id === 4 && i === 2 ? 15 : 20 + ((b.id + i) % 18),
        gender: i % 2 === 0 ? 'L' : 'P',
        nationality: b.id === 14 && i === 3 ? 'WNA' : 'WNI',
        province: sampleProvinces[(b.id + i) % sampleProvinces.length],
        phone: i === 0 && owner ? owner.phone : `0812-3400-${String(1000 + climberId)}`,
        emergency_contact:
          i === 0 && owner ? owner.emergency_contact : `0811-7700-${String(2000 + climberId)}`,
        health_note: i === 0 ? 'Sehat, membawa obat pribadi' : 'Kondisi fit',
        experience_level: i === 0 ? 'berpengalaman' : 'menengah',
      });
    }
  }

  // Health Declarations & Documents (including HIJAU, KUNING, MERAH examples + queue items)
  const healthDeclarations: HealthDeclaration[] = [];
  const healthDocuments: HealthDocument[] = [];
  let hdId = 1;
  let hdocId = 1;

  for (const b of bookings.filter((bk) => bk.status !== 'dibatalkan')) {
    const bClimbers = climbers.filter((c) => c.booking_id === b.id);
    bClimbers.forEach((c, idx) => {
      const answers = createDefaultHealthAnswers();
      let bpSys = 118;
      let bpDia = 76;
      let pulse = 72;
      let letterValid = true;
      let issued = addDaysISO(b.start_date, -2);

      // Seed representative KUNING and MERAH cases
      if (b.id === 4 && idx === 1) {
        answers.q3_asthma_respiratory = true;
        bpSys = 135;
      } else if (b.id === 8 && idx === 1) {
        answers.q5_chest_pain_dizzy_30d = true;
        bpSys = 152;
        bpDia = 95;
      } else if (b.id === 7 && idx === 2) {
        issued = addDaysISO(b.start_date, -12); // Expired letter!
        letterValid = false;
      }

      const evalClean = calculateReadinessStatus({
        age: c.age,
        heightCm: 168,
        weightKg: 63,
        bpSystolic: bpSys,
        bpDiastolic: bpDia,
        restingPulse: pulse,
        answers,
        healthLetterValid: letterValid,
        guardianStatementConfirmed: c.age < 16 || c.age > 60,
      });

      let verifyStatus: HealthDeclaration['verify_status'] = 'disetujui';
      if (b.id === 4 || b.id === 8 || b.id === 14) {
        verifyStatus = evalClean.readiness === 'MERAH' ? 'perlu_dokumen' : 'menunggu';
      } else if (b.id === 7 && !letterValid) {
        verifyStatus = 'perlu_dokumen';
      }

      healthDeclarations.push({
        id: hdId++,
        booking_id: b.id,
        climber_index: idx,
        climber_name: c.name,
        climber_age: c.age,
        height_cm: 168,
        weight_kg: 63,
        bmi: evalClean.bmi,
        bp_systolic: bpSys,
        bp_diastolic: bpDia,
        resting_pulse: pulse,
        answers,
        readiness: evalClean.readiness,
        readiness_reasons: evalClean.reasons,
        requires_guardian_statement: evalClean.requiresGuardianStatement,
        guardian_statement_confirmed: evalClean.requiresGuardianStatement,
        consent_given: true,
        digital_signature: c.name,
        signed_at: b.created_at,
        verify_status: verifyStatus,
        verify_note:
          verifyStatus === 'perlu_dokumen'
            ? 'Mohon lampirkan surat dokter spesialis / surat sehat terbaru.'
            : verifyStatus === 'disetujui'
            ? 'Memenuhi syarat kesehatan dasar.'
            : undefined,
        verified_by: verifyStatus === 'disetujui' ? 'dr. Larasati Putri' : undefined,
        verified_at: verifyStatus === 'disetujui' ? b.created_at : undefined,
      });

      healthDocuments.push({
        id: hdocId++,
        booking_id: b.id,
        climber_index: idx,
        climber_name: c.name,
        file_name: `surat-sehat-${c.name.toLowerCase().replace(/\s+/g, '-')}.pdf`,
        clinic_name: 'Puskesmas / Klinik Pratama Nusantara',
        issued_date: issued,
        expiry_date: addDaysISO(issued, 7),
        is_valid_for_climb: letterValid,
        uploaded_at: b.created_at,
      });
    });
  }

  const checkins: Checkin[] = [
    {
      id: 1,
      booking_id: 1,
      checkin_time: today + 'T06:30:00.000Z',
      checkout_time: null,
      actual_count: 4,
      status: 'belum_turun',
      current_est_pos: 'Shelter Kandang Badak',
      briefing_done: true,
      briefing_time: today + 'T06:20:00.000Z',
      officer_pulse_avg: 74,
    },
    {
      id: 2,
      booking_id: 2, // Overdue climber!
      checkin_time: threeDaysAgo + 'T07:15:00.000Z',
      checkout_time: null,
      actual_count: 3,
      status: 'belum_turun',
      current_est_pos: 'Pos 3 Batu Tulis (Tertahan Kabut)',
      briefing_done: true,
      briefing_time: threeDaysAgo + 'T07:05:00.000Z',
      officer_pulse_avg: 76,
    },
    {
      id: 3,
      booking_id: 3,
      checkin_time: today + 'T05:45:00.000Z',
      checkout_time: null,
      actual_count: 5,
      status: 'belum_turun',
      current_est_pos: 'Area Camp Sunrise Camp',
      briefing_done: true,
      briefing_time: today + 'T05:35:00.000Z',
      officer_pulse_avg: 70,
    },
    {
      id: 4,
      booking_id: 5,
      checkin_time: fiveDaysAgo + 'T06:00:00.000Z',
      checkout_time: threeDaysAgo + 'T14:20:00.000Z',
      actual_count: 2,
      status: 'selesai',
      current_est_pos: 'Basecamp (Sudah Turun)',
      briefing_done: true,
      briefing_time: fiveDaysAgo + 'T05:50:00.000Z',
    },
    {
      id: 5,
      booking_id: 9,
      checkin_time: yesterday + 'T07:40:00.000Z',
      checkout_time: null,
      actual_count: 4,
      status: 'belum_turun',
      current_est_pos: 'Shelter 2',
      briefing_done: true,
      briefing_time: yesterday + 'T07:30:00.000Z',
    },
    {
      id: 6,
      booking_id: 10,
      checkin_time: sevenDaysAgo + 'T06:15:00.000Z',
      checkout_time: fiveDaysAgo + 'T15:10:00.000Z',
      actual_count: 3,
      status: 'selesai',
      current_est_pos: 'Basecamp (Sudah Turun)',
      briefing_done: true,
    },
    {
      id: 7,
      booking_id: 11,
      checkin_time: fiveDaysAgo + 'T08:00:00.000Z',
      checkout_time: twoDaysAgo + 'T16:30:00.000Z',
      actual_count: 5,
      status: 'selesai',
      current_est_pos: 'Basecamp (Sudah Turun)',
      briefing_done: true,
    },
    {
      id: 8,
      booking_id: 15,
      checkin_time: today + 'T06:00:00.000Z',
      checkout_time: null,
      actual_count: 8,
      status: 'belum_turun',
      current_est_pos: 'Pos 2 Canggal Walikat',
      briefing_done: true,
    },
  ];

  // EcoTrack Waste Declarations
  const trashDeclarations: TrashDeclaration[] = bookings.map((b, idx) => {
    const isCompleted = b.status === 'selesai';
    const isClimbing = b.status === 'sedang_mendaki';
    const hasDiscrepancy = b.id === 11;
    const items: WasteChecklistItem[] = [
      { category: 'bungkus_makanan', label: 'Bungkus makanan ringan / camilan', qty_up: 6, qty_down: isCompleted ? (hasDiscrepancy ? 4 : 6) : 0 },
      { category: 'kemasan_makanan_instan', label: 'Kemasan makanan instan & sachet minuman', qty_up: 4, qty_down: isCompleted ? 4 : 0 },
      { category: 'botol_minuman', label: 'Botol minuman plastik / kaleng', qty_up: b.group_size * 2, qty_down: isCompleted ? b.group_size * 2 : 0 },
      { category: 'plastik_pembungkus', label: 'Plastik pembungkus logistik / ziplock', qty_up: 3, qty_down: isCompleted ? 3 : 0 },
      { category: 'tisu_perlengkapan_pribadi', label: 'Tisu basah / kemasan perlengkapan pribadi', qty_up: 2, qty_down: isCompleted ? 2 : 0 },
      { category: 'trash_bag', label: 'Kantong sampah (trash bag) cadangan', qty_up: 2, qty_down: isCompleted ? 2 : 0 },
    ];
    const totalUp = items.reduce((s, it) => s + it.qty_up, 0);
    const totalDown = items.reduce((s, it) => s + it.qty_down, 0);
    return {
      id: idx + 1,
      booking_id: b.id,
      items,
      total_items_up: totalUp,
      total_items_down: totalDown,
      declared_willing: true,
      eco_status: hasDiscrepancy
        ? 'Ada ketidaksesuaian'
        : isCompleted
        ? 'Terverifikasi'
        : isClimbing
        ? 'Menunggu pemeriksaan'
        : 'Checklist selesai',
      weight_down_kg: isCompleted ? Number((0.6 + b.group_size * 0.25).toFixed(2)) : undefined,
      inspector_name: isCompleted ? 'Bima Santoso (Petugas Basecamp)' : undefined,
      inspected_at: isCompleted ? b.end_date + 'T15:00:00.000Z' : undefined,
      discrepancy_note: hasDiscrepancy
        ? 'Kurang 2 bungkus camilan saat pengecekan turun; telah diberi pembinaan di pos.'
        : undefined,
      violation_recorded: hasDiscrepancy,
      created_at: b.created_at,
    };
  });

  // Payment Transactions & Refunds
  const paymentTransactions: PaymentTransaction[] = bookings.map((b, idx) => ({
    id: idx + 1,
    booking_id: b.id,
    transaction_code: `TRX-${b.booking_code}`,
    amount: b.total_price,
    method: b.id % 2 === 0 ? 'Virtual Account' : 'QRIS',
    status:
      b.payment_status === 'lunas'
        ? 'berhasil'
        : b.payment_status === 'expired'
        ? 'kedaluwarsa'
        : b.status === 'dibatalkan'
        ? 'dibatalkan'
        : 'menunggu pembayaran',
    paid_at: b.payment_status === 'lunas' ? b.created_at : null,
    created_at: b.created_at,
    breakdown_summary: [
      {
        name: 'Tiket Masuk & Retribusi Kawasan',
        category: 'tiket',
        formula: `${b.group_size} pendaki sesuai jadwal ${b.start_date} s.d. ${b.end_date}`,
        subtotal: b.total_price,
        mandatory: true,
      },
    ],
  }));

  const refunds: RefundRecord[] = [
    {
      id: 1,
      booking_id: 13,
      transaction_id: 13,
      amount: 0,
      reason: 'Pembatalan sebelum pembayaran diselesaikan (tidak ada dana masuk).',
      status: 'selesai',
      requested_at: twoDaysAgo + 'T09:00:00.000Z',
    },
  ];

  // Guides & Porters (6 entries, 1 expired certification!)
  const guides: Guide[] = [
    { id: 1, name: 'Hendra Wijaya', type: 'guide', mountain_id: 4, phone: '0818-7700-101', license_number: 'APGI-NTB-2026-01', cert_expiry: addDaysISO(today, 180), daily_rate: 450000, status: 'aktif' },
    { id: 2, name: 'Slamet Riyadi', type: 'guide', mountain_id: 3, phone: '0813-8800-202', license_number: 'APGI-JTM-2026-04', cert_expiry: addDaysISO(today, 90), daily_rate: 450000, status: 'aktif' },
    { id: 3, name: 'Budi Hartono', type: 'guide', mountain_id: 6, phone: '0812-7400-303', license_number: 'APGI-JMB-2025-11', cert_expiry: twoDaysAgo, daily_rate: 400000, status: 'nonaktif' }, // EXPIRED CERT!
    { id: 4, name: 'Agus Setiawan', type: 'porter', mountain_id: 4, phone: '0819-7700-404', license_number: 'PRT-NTB-2026-08', cert_expiry: addDaysISO(today, 220), daily_rate: 275000, status: 'aktif' },
    { id: 5, name: 'Yusuf Maulana', type: 'guide', mountain_id: 1, phone: '0856-5100-505', license_number: 'APGI-JBR-2026-09', cert_expiry: addDaysISO(today, 120), daily_rate: 300000, status: 'aktif' },
    { id: 6, name: 'Surya Adi', type: 'porter', mountain_id: 2, phone: '0815-3200-606', license_number: 'PRT-JTG-2026-14', cert_expiry: addDaysISO(today, 150), daily_rate: 250000, status: 'aktif' },
  ];

  const bookingGuides: BookingGuide[] = [
    { id: 1, booking_id: 7, guide_id: 1, role: 'guide', assigned_at: twoDaysAgo + 'T12:00:00.000Z' },
    { id: 2, booking_id: 9, guide_id: 2, role: 'guide', assigned_at: threeDaysAgo + 'T13:00:00.000Z' },
  ];

  // Blacklist (2 entries)
  const blacklist: BlacklistEntry[] = [
    {
      id: 1,
      id_number: '3201009988770001',
      name: 'Andika Pratama (Contoh)',
      reason: 'Membuang sampah kaleng & membakar plastik di Sabana 2.',
      violation_type: 'sampah',
      active: true,
      start_date: sevenDaysAgo,
      end_date: addDaysISO(today, 180),
      created_by: 'Raka Pratama (Super Admin)',
    },
    {
      id: 2,
      id_number: '3507001122330002',
      name: 'Roni Kurniawan (Contoh)',
      reason: 'Menerobos jalur ilegal saat penutupan sementara.',
      violation_type: 'jalur_ilegal',
      active: true,
      start_date: fiveDaysAgo,
      end_date: null, // permanen
      created_by: 'Komandan Teguh (Tim SAR)',
    },
  ];

  // Trail Closures
  const trailClosures: TrailClosure[] = [
    {
      id: 1,
      mountain_id: 1,
      trail_id: 3, // Salabintana
      reason: 'Pemulihan ekosistem hutan dan perbaikan jembatan penyeberangan sungai.',
      closure_type: 'penuh',
      start_date: sevenDaysAgo,
      end_date: addDaysISO(today, 20),
      active: true,
      created_by: 'Raka Pratama (Super Admin)',
    },
  ];

  // Trail Condition Reports
  const trailConditions: TrailConditionReport[] = [
    {
      id: 1,
      mountain_id: 1,
      trail_id: 1,
      user_id: 5,
      user_name: 'Bagas Mahendra',
      condition_summary: 'Jalur Cibodas menuju Kandang Badak terpantau basah setelah gerimis sore; sumber air melimpah.',
      weather_status: 'berkabut',
      trail_surface: 'lembap',
      water_notes: 'Sumber air Kandang Badak dan Sumber Air Panas mengalir deras.',
      reported_at: yesterday + 'T16:30:00.000Z',
    },
    {
      id: 2,
      mountain_id: 2,
      trail_id: 4,
      user_id: 4,
      user_name: 'Siti Rahmawati',
      condition_summary: 'Sabana 1 dan Batu Tulis kering berdebu, angin sore cukup kencang >28 km/jam.',
      weather_status: 'angin_kencang',
      trail_surface: 'berpasir_terjal',
      water_notes: 'Tidak ada sumber air alami di atas basecamp; bawa minimal 3L/orang.',
      reported_at: twoDaysAgo + 'T11:20:00.000Z',
    },
  ];

  const announcements: Announcement[] = [
    {
      id: 1,
      mountain_id: 1,
      title: 'Penutupan Sementara Jalur Salabintana',
      content:
        'Jalur Via Salabintana ditutup sementara untuk pemulihan ekosistem dan perbaikan jembatan kayu. Pendaki diarahkan melalui Via Cibodas atau Gunung Putri.',
      type: 'penutupan',
      start_date: sevenDaysAgo,
      end_date: addDaysISO(today, 20),
    },
    {
      id: 2,
      mountain_id: 2,
      title: 'Waspada Angin Kencang di Sabana 1 & 2',
      content:
        'Kecepatan angin sore hingga malam hari mencapai 30 km/jam. Gunakan pasak tenda lengkap dan hindari mendirikan tenda di punggungan terbuka.',
      type: 'peringatan',
      start_date: twoDaysAgo,
      end_date: plus6,
    },
    {
      id: 3,
      mountain_id: 3,
      title: 'Pemeriksaan Surat Sehat di Pos Ranu Pani',
      content:
        'Seluruh pendaki wajib membawa surat keterangan sehat asli maksimal H-2 sebelum pendakian dan mengunduh Simaksi Digital sebelum memasuki zona tanpa sinyal.',
      type: 'info',
      start_date: fiveDaysAgo,
      end_date: addDaysISO(today, 30),
    },
    {
      id: 4,
      mountain_id: 4,
      title: 'Batas Pendakian Aman di Kawah Barujari',
      content:
        'Pendaki dilarang turun mendekati kerucut anak Gunung Barujari dan wajib mematuhi arahan ranger di Pelawangan Sembalun.',
      type: 'peringatan',
      start_date: threeDaysAgo,
      end_date: addDaysISO(today, 14),
    },
  ];

  const incidents: Incident[] = [
    {
      id: 1,
      booking_id: 2,
      mountain_id: 2,
      trail_id: 4,
      type: 'cuaca',
      severity: 'sedang',
      lat: -7.4718,
      lng: 110.4412,
      location_label: 'Pos 3 Batu Tulis, Merbabu Selo',
      responders: 'Tim SAR Boyolali (Regu B) & Petugas Basecamp',
      description:
        'Rombongan SMK-MB-2602 tertahan kabut tebal di Pos 3 Batu Tulis dan melewati jadwal turun; tim basecamp telah menghubungi ketua rombongan via radio.',
      status: 'ditangani',
      timeline: [
        { at: today + 'T07:30:00.000Z', status: 'dilaporkan', note: 'Terdeteksi melewati batas waktu turun (OVERDUE).' },
        { at: today + 'T08:05:00.000Z', status: 'ditangani', note: 'Kontak HT tersambung; regu penyisir berangkat ke Pos 3.' },
      ],
      reported_at: today + 'T07:30:00.000Z',
    },
    {
      id: 2,
      booking_id: 11,
      mountain_id: 3,
      trail_id: 6,
      type: 'cedera',
      severity: 'ringan',
      lat: -8.0652,
      lng: 112.9265,
      location_label: 'Oro-oro Ombo menuju Ranu Kumbolo',
      responders: 'Ranger TNBTS Ranu Kumbolo',
      description:
        'Salah satu anggota mengalami keseleo ringan saat turun dari Kalimati menuju Ranu Kumbolo; telah dievakuasi ringan oleh ranger dan tiba selamat di Ranu Pani.',
      status: 'selesai',
      timeline: [
        { at: threeDaysAgo + 'T13:45:00.000Z', status: 'dilaporkan', note: 'Laporan keseleo ringan oleh ketua rombongan.' },
        { at: threeDaysAgo + 'T14:20:00.000Z', status: 'evakuasi', note: 'Pendampingan turun oleh ranger dari Ranu Kumbolo.' },
        { at: twoDaysAgo + 'T16:30:00.000Z', status: 'selesai', note: 'Seluruh anggota tiba di Basecamp Ranu Pani.' },
      ],
      reported_at: threeDaysAgo + 'T13:45:00.000Z',
    },
  ];

  const reviews: Review[] = [
    {
      id: 1,
      user_id: 2,
      mountain_id: 5,
      rating: 5,
      comment: 'Jalur Patak Banteng sangat tertata, Simaksi Digital cepat dipindai meski sinyal di basecamp lemah.',
      photo_label: 'Foto Golden Sunrise Bukit Teletubbies',
      created_at: twoDaysAgo + 'T10:00:00.000Z',
      user_name: 'Nadia Kusuma',
    },
    {
      id: 2,
      user_id: 5,
      mountain_id: 1,
      rating: 5,
      comment: 'Air melimpah di Kandang Badak, petugas ramah dan pemeriksaan sampah EcoTrack sangat disiplin.',
      photo_label: 'Foto Sumber Air Kandang Badak',
      created_at: addDaysISO(fiveDaysAgo, 1) + 'T16:20:00.000Z',
      user_name: 'Bagas Mahendra',
    },
    {
      id: 3,
      user_id: 3,
      mountain_id: 3,
      rating: 4,
      comment: 'Ranu Kumbolo luar biasa indah. Pastikan bawa jaket tebal dan masker pasir untuk tanjakan Mahameru.',
      photo_label: 'Foto Kabut Pagi Ranu Kumbolo',
      created_at: yesterday + 'T09:15:00.000Z',
      user_name: 'Dimas Aryo Wibowo',
    },
    {
      id: 4,
      user_id: 4,
      mountain_id: 2,
      rating: 5,
      comment: 'Sabana Merbabu memukau! Peta 2D & 3D membantu memperkirakan jarak dan kemiringan antar pos sebelum berangkat.',
      photo_label: 'Foto Sabana 1 Merbabu',
      created_at: threeDaysAgo + 'T11:30:00.000Z',
      user_name: 'Siti Rahmawati',
    },
  ];

  const briefings: BriefingRecord[] = [
    {
      id: 1,
      booking_id: 1,
      officer_name: 'Bima Santoso (Petugas Basecamp)',
      completed_at: today + 'T06:20:00.000Z',
      pulse_avg: 74,
      onsite_condition: 'layak_naik',
      onsite_notes: 'Briefing keselamatan, SOP EcoTrack, dan batas waktu turun selesai.',
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 1,
      user_id: 2,
      title: 'Pengingat EcoTrack: Bawa Turun Seluruh Sampah',
      message: 'Rombongan SMK-GD-2601 dijadwalkan turun besok. Pastikan 21 item kemasan logistik dikembalikan saat check-out.',
      category: 'ecotrack',
      read: false,
      created_at: nowIso,
    },
    {
      id: 2,
      user_id: 2,
      title: 'Verifikasi Kesehatan Booking SMK-MB-2604',
      message: 'Pemeriksaan kesehatan anggota masih menunggu verifikasi petugas sebelum jadwal keberangkatan besok.',
      category: 'kesehatan',
      read: false,
      created_at: yesterday + 'T11:00:00.000Z',
    },
    {
      id: 3,
      user_id: null,
      title: 'Penutupan Jalur Salabintana (Gede Pangrango)',
      message: 'Jalur Via Salabintana masih ditutup sementara hingga 20 hari ke depan untuk pemeliharaan jembatan.',
      category: 'penutupan',
      read: false,
      created_at: twoDaysAgo + 'T09:00:00.000Z',
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 1,
      actor_id: 1,
      actor_name: 'Raka Pratama (Pengelola)',
      actor_role: 'pengelola',
      action: 'CREATE_TRAIL_CLOSURE',
      target_type: 'trail',
      target_id: '3',
      detail: 'Menutup jalur Via Salabintana untuk pemulihan ekosistem.',
      created_at: sevenDaysAgo + 'T08:00:00.000Z',
    },
    {
      id: 2,
      actor_id: 6,
      actor_name: 'Bima Santoso (Pengelola)',
      actor_role: 'pengelola',
      action: 'VERIFY_ECOTRACK',
      target_type: 'booking',
      target_id: 'SMK-SM-2611',
      detail: 'Mencatat ketidaksesuaian 2 bungkus camilan saat check-out di Ranu Pani.',
      created_at: twoDaysAgo + 'T16:35:00.000Z',
    },
    {
      id: 3,
      actor_id: 8,
      actor_name: 'Komandan Teguh (Pengelola)',
      actor_role: 'pengelola',
      action: 'DISPATCH_SAR',
      target_type: 'incident',
      target_id: '1',
      detail: 'Mengaktifkan pemantauan rombongan overdue SMK-MB-2602 di Merbabu Selo.',
      created_at: today + 'T08:05:00.000Z',
    },
  ];

  const settings: SystemSettings = {
    booking_window_days: 60,
    payment_expiry_minutes: 60,
    min_group_size: 2,
    max_group_size: 10,
    max_duration_days: 14,
    default_guide_ratio: 5,
    health_doc_validity_days: 7,
    ecotrack_mandatory: true,
    allow_user_reschedule: true,
    reschedule_cutoff_days: 2,
    updated_at: nowIso,
  };

  return {
    users,
    mountains,
    trails,
    trailPoints,
    trailSegments,
    elevationDatasets,
    tariffRules,
    tariffComponents,
    paymentTransactions,
    refunds,
    quotaOverrides,
    bookings,
    climbers,
    healthDeclarations,
    healthDocuments,
    briefings,
    trashDeclarations,
    guides,
    bookingGuides,
    blacklist,
    trailClosures,
    trailConditions,
    checkins,
    announcements,
    incidents,
    reviews,
    notifications,
    auditLogs,
    settings,
  };
}
