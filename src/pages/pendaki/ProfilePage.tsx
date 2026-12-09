import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Backpack,
  CheckCircle2,
  Droplets,
  KeyRound,
  Leaf,
  Mountain as MountainIcon,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import * as api from '../../services/api';
import { getOfflineSimaksiList, removeOfflineSimaksi, type OfflineSimaksiPackage } from '../../services/offlineStore';
import { getRoleLabel, isManagerRole } from '../../services/permissions';
import { formatTanggalID } from '../../services/quota';
import type { Booking, User } from '../../types';

interface ProfilePageProps {
  user: User | null;
  onRequireLogin: (reason: string) => void;
  onUserUpdated: (user: User) => void;
}

const DEFAULT_SAVED_GEAR = [
  'Tenda waterproof & pasak lengkap',
  'Sleeping bag & matras insulasi',
  'Jaket windproof & jas hujan (ponco/setelan)',
  'Sepatu hiking sol Vibram / antislip',
  'Headlamp + baterai cadangan',
  'Kotak P3K & obat pribadi',
  'Trash bag (kantong sampah pribadi)',
  'Powerbank & kabel pengisi daya',
];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  onRequireLogin,
  onUserUpdated,
}) => {
  const isManager = isManagerRole(user?.role);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [emergencyContact, setEmergencyContact] = useState(user?.emergency_contact ?? '');
  const [nationality, setNationality] = useState<'WNI' | 'WNA'>(user?.nationality ?? 'WNI');
  const [province, setProvince] = useState(user?.province ?? 'DKI Jakarta');
  const [gearList, setGearList] = useState<string[]>(user?.saved_gear_checklist ?? DEFAULT_SAVED_GEAR);
  const [newGearItem, setNewGearItem] = useState('');

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [calcPeople, setCalcPeople] = useState(2);
  const [calcDays, setCalcDays] = useState(2);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineList, setOfflineList] = useState<OfflineSimaksiPackage[]>([]);

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
    setEmergencyContact(user?.emergency_contact ?? '');
    setNationality(user?.nationality ?? 'WNI');
    setProvince(user?.province ?? 'DKI Jakarta');
    setGearList(user?.saved_gear_checklist?.length ? user.saved_gear_checklist : DEFAULT_SAVED_GEAR);
    setOfflineList(getOfflineSimaksiList());
    if (user && !isManagerRole(user.role)) {
      api.getBookings().then(setBookings).catch(() => {});
    }
  }, [user]);

  const stats = useMemo(() => {
    const completed = bookings.filter((b) => b.status === 'selesai');
    const ecoVerified = bookings.filter((b) => b.trash_declaration?.eco_status === 'Terverifikasi');
    const badges: Array<{ title: string; desc: string; earned: boolean }> = [
      {
        title: 'Pendaki Terdaftar',
        desc: 'Memiliki minimal 1 booking Simaksi aktif atau selesai.',
        earned: bookings.length >= 1,
      },
      {
        title: 'EcoHiker Patuh',
        desc: 'Menyelesaikan verifikasi EcoTrack bawa turun sampah tanpa pelanggaran.',
        earned: ecoVerified.length >= 1,
      },
      {
        title: 'Penjelajah Nusantara',
        desc: 'Menyelesaikan minimal 1 pendakian resmi hingga check-out.',
        earned: completed.length >= 1,
      },
    ];
    return {
      totalTrips: bookings.length,
      completedTrips: completed.length,
      ecoVerifiedCount: ecoVerified.length,
      badges,
    };
  }, [bookings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await api.updateProfile({
        name,
        phone,
        emergency_contact: emergencyContact,
        nationality,
        province,
        ...(isManager ? {} : { saved_gear_checklist: gearList }),
      });
      onUserUpdated(updated);
      setSavedMsg(
        isManager
          ? 'Informasi akun dan kontak operasional pengelola berhasil diperbarui.'
          : 'Profil, kontak darurat, dan daftar perlengkapan tersimpan.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <UserIcon className="w-10 h-10 text-emerald-800 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Profil Akun</h2>
        <p className="text-sm text-slate-600">
          Masuk untuk mengelola informasi akun, hak akses operasional, atau persiapan pendakian pribadi Anda.
        </p>
        <button
          type="button"
          onClick={() => onRequireLogin('Silakan masuk untuk mengakses profil Anda.')}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-bold"
        >
          Masuk / Daftar
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900">
          {isManager
            ? 'Profil Pengelola & Otoritas Operasional'
            : 'Profil Pendaki & Persiapan Pribadi'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {isManager
            ? 'Kelola identitas petugas pengelola kawasan, kontak koordinasi pos, dan rincian hak akses konsol admin.'
            : 'Kelola identitas, riwayat pendakian, lencana EcoTrack, serta daftar perlengkapan & kalkulator logistik.'}
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5" />
          <span>{savedMsg}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Bagian Khusus Pengelola vs Bagian Khusus Pendaki */}
      {isManager ? (
        <section className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-orange-500/20 border border-orange-400/30 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-orange-400" />
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider text-orange-300 font-bold block">
                  Status Akun Resmi
                </span>
                <h2 className="text-base sm:text-lg font-bold">{getRoleLabel(user.role)}</h2>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
              ● Sesi Terverifikasi
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-orange-400" />
              Cakupan Wewenang Modul Pengelola:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                ✓ Manajemen Master Data Gunung, Jalur &amp; Pos Geografis
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                ✓ Pengaturan Kuota Harian, Tarif &amp; Penutupan Jalur
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                ✓ Verifikasi Kesiapan Kesehatan &amp; Validasi Booking
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                ✓ Pencatatan Check-in/Out Pos, EcoTrack &amp; Laporan SAR
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-600" />
              Riwayat &amp; Lencana Pendakian
            </h2>
            <div className="flex items-center gap-3 text-xs font-mono font-bold tabular-nums text-slate-700">
              <span>{stats.totalTrips} Booking</span>
              <span>·</span>
              <span className="text-emerald-800">{stats.completedTrips} Selesai</span>
              <span>·</span>
              <span className="text-emerald-800">{stats.ecoVerifiedCount} EcoTrack Lulus</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {stats.badges.map((b) => (
              <div
                key={b.title}
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  b.earned
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-500 opacity-75'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {b.title.includes('Eco') ? (
                    <Leaf className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <MountainIcon className="w-4 h-4 text-emerald-700" />
                  )}
                  <span>{b.title}</span>
                </div>
                <p>{b.desc}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Formulir Identitas Akun */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          {isManager ? 'Identitas Petugas & Kontak Pos' : 'Informasi Akun & Kontak Darurat'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Email Akun</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-600"
            />
          </div>

          <div>
            <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700 mb-1">
              {isManager ? 'Nama Lengkap Petugas' : 'Nama Lengkap'}
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800"
            />
          </div>

          <div>
            <label htmlFor="profile-phone" className="block text-xs font-semibold text-slate-700 mb-1">
              {isManager ? 'Nomor Telepon / Hotline Tugas' : 'Nomor Telepon / WhatsApp'}
            </label>
            <input
              id="profile-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-800"
            />
          </div>

          <div>
            <label htmlFor="profile-emergency" className="block text-xs font-semibold text-slate-700 mb-1">
              {isManager ? 'Kontak Radio / Pos Cadangan' : 'Kontak Darurat'}
            </label>
            <input
              id="profile-emergency"
              type="text"
              required
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kewarganegaraan</label>
            <select
              value={nationality}
              onChange={(e) => setNationality(e.target.value as 'WNI' | 'WNA')}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="WNI">WNI</option>
              <option value="WNA">WNA</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isManager ? 'Wilayah Tugas / Provinsi' : 'Provinsi'}
            </label>
            <input
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* Checklist Perlengkapan hanya untuk Pendaki */}
        {!isManager && (
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Backpack className="w-4 h-4 text-orange-600" />
              Daftar Perlengkapan Tersimpan ({gearList.length} item)
            </h3>
            <div className="flex flex-wrap gap-2">
              {gearList.map((g, i) => (
                <span
                  key={`${g}-${i}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-800"
                >
                  {g}
                  <button
                    type="button"
                    onClick={() => setGearList((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label={`Hapus ${g}`}
                    className="text-slate-400 hover:text-rose-600 font-bold"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newGearItem}
                onChange={(e) => setNewGearItem(e.target.value)}
                placeholder="Tambah perlengkapan pribadi (mis. Trekking pole)..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (newGearItem.trim()) {
                    setGearList((prev) => [...prev, newGearItem.trim()]);
                    setNewGearItem('');
                  }
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 text-white text-xs font-semibold"
              >
                + Tambah Item
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-bold transition-colors"
        >
          {saving
            ? 'Menyimpan...'
            : isManager
              ? 'Simpan Profil Pengelola'
              : 'Simpan Perubahan Profil & Perlengkapan'}
        </button>
      </form>

      {/* Kalkulator Logistik & Simaksi Offline hanya untuk Pendaki */}
      {!isManager && (
        <>
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Droplets className="w-5 h-5 text-sky-700" />
              Kalkulator Logistik Air &amp; Makanan Pendakian
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs items-end">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jumlah Pendaki</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={calcPeople}
                  onChange={(e) => setCalcPeople(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Durasi (Hari)</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={calcDays}
                  onChange={(e) => setCalcDays(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                <span className="text-sky-700 block">Air Minum &amp; Masak</span>
                <span className="font-mono font-bold text-sm text-sky-950">
                  {(calcPeople * calcDays * 3).toFixed(1)} Liter
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <span className="text-amber-700 block">Kebutuhan Energi</span>
                <span className="font-mono font-bold text-sm text-amber-950">
                  {(calcPeople * calcDays * 2800).toLocaleString('id-ID')} kkal
                </span>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Penyimpanan Simaksi Offline ({offlineList.length})
            </h2>
            {offlineList.length === 0 ? (
              <p className="text-sm text-slate-500">
                Belum ada Simaksi yang diunduh ke penyimpanan browser.
              </p>
            ) : (
              <div className="space-y-2">
                {offlineList.map((pkg) => (
                  <div
                    key={pkg.booking.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                  >
                    <div>
                      <p className="font-mono font-bold text-slate-900">{pkg.booking.booking_code}</p>
                      <p className="text-xs text-slate-600">
                        {pkg.mountain.name} · Disimpan {formatTanggalID(pkg.saved_at)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        removeOfflineSimaksi(pkg.booking.id);
                        setOfflineList(getOfflineSimaksiList());
                      }}
                      aria-label={`Hapus Simaksi offline ${pkg.booking.booking_code}`}
                      className="min-w-[40px] min-h-[40px] rounded-lg text-red-700 hover:bg-red-50 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};