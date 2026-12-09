// Konfigurasi mode aplikasi SimaksiKu.
// Ubah USE_MOCK menjadi false untuk menghubungkan ke REST API backend MySQL Anda.
export const APP_CONFIG = {
  APP_NAME: 'SimaksiKu',
  USE_MOCK: false,
  API_BASE_URL: (import.meta as any).env?.VITE_API_BASE_URL || 'https://simaksiku-api-production.up.railway.app/api',
  INSURANCE_PRICE_PER_PERSON_DAY: 15000,
  BOOKING_EXPIRY_MINUTES: 60,
  HEALTH_DOC_VALIDITY_DAYS: 7,
  MAX_DURATION_DAYS: 14,
  MIN_GROUP_SIZE: 2,
  MAX_GROUP_SIZE: 10,
  DEFAULT_GUIDE_RATIO: 5,
  BOOKING_WINDOW_DAYS: 60,
};

export const CONFIG = APP_CONFIG;