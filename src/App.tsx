import React, { useEffect, useState } from 'react';
import { LoginModal } from './components/LoginModal';
import { Navbar, type AppView } from './components/Navbar';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { CONFIG } from './config';
import { AdminLayout } from './pages/admin/AdminLayout';
import { BerandaPage } from './pages/pendaki/BerandaPage';
import { BookingPage } from './pages/pendaki/BookingPage';
import { MountainDetailPage } from './pages/pendaki/MountainDetailPage';
import { MyBookingsPage } from './pages/pendaki/MyBookingsPage';
import { ProfilePage } from './pages/pendaki/ProfilePage';
import * as api from './services/api';
import { isManagerRole } from './services/permissions';
import { formatTanggalID } from './services/quota';
import type { User } from './types';
import { Compass, MapPin, PhoneCall, Search, ShieldCheck, Users } from 'lucide-react';

const FamilySharePage: React.FC<{ initialCode?: string }> = ({ initialCode }) => {
  const [code, setCode] = useState(initialCode || 'SMK-GD-2601');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getSharedBookingByCode>> | null>(null);

  const lookup = async (target: string) => {
    if (!target.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSharedBookingByCode(target);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Kode bagikan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    lookup(initialCode || 'SMK-GD-2601');
  }, [initialCode]);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900">
          Pantauan Rencana Pendakian (Keluarga)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tampilan baca-saja untuk keluarga/kerabat. Data medis sensitif tidak ditampilkan demi privasi.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(code);
        }}
        className="flex flex-col sm:flex-row gap-2.5 bg-white border border-slate-200 rounded-2xl p-4"
      >
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Masukkan Kode Booking atau Kode Share (mis. SMK-GD-2601)"
          className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono uppercase"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold flex items-center justify-center gap-2"
        >
          <Search className="w-4 h-4" />
          {loading ? 'Mencari...' : 'Lacak Rencana'}
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {data && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <span className="font-mono text-xs font-bold text-emerald-800">{data.booking_code}</span>
              <h2 className="text-xl font-display font-bold text-slate-900">
                {data.mountain_name} — {data.trail_name}
              </h2>
            </div>
            <span className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-950 text-xs font-bold uppercase">
              {data.status.replace('_', ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-xs text-slate-500 block">Ketua &amp; Jumlah Anggota</span>
              <span className="font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                <Users className="w-4 h-4 text-emerald-800" />
                {data.leader_name} ({data.group_size} orang)
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-xs text-slate-500 block">Jadwal Naik – Turun</span>
              <span className="font-bold text-slate-900 tabular-nums flex items-center gap-1.5 mt-0.5">
                <Compass className="w-4 h-4 text-emerald-800" />
                {formatTanggalID(data.start_date)} – {formatTanggalID(data.end_date)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-xs text-amber-800 block">Batas Waktu Turun Disepakati</span>
              <span className="font-mono font-bold text-amber-950 mt-0.5 block">
                {data.agreed_descent_deadline || `${data.end_date} 17:00 WIB`}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
              <span className="text-xs text-sky-800 block">Estimasi Posisi Terakhir</span>
              <span className="font-bold text-sky-950 flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-4 h-4 text-sky-700" />
                {data.current_est_pos || 'Belum check-in / di Basecamp'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm space-y-1">
            <p className="font-bold text-red-900 flex items-center gap-1.5">
              <PhoneCall className="w-4 h-4" /> Kontak Darurat Pengelola &amp; SAR
            </p>
            <p className="text-red-950">
              Basecamp Resmi: <strong className="font-mono">{data.emergency_basecamp_phone}</strong> · Tim SAR:{' '}
              <strong className="font-mono">{data.emergency_sar_phone}</strong>
            </p>
          </div>

                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          Riset jalur, pantau kuota, muncak makin terarah dan aman.
        </p>
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<AppView>('beranda');
  const [selectedMountainId, setSelectedMountainId] = useState<number>(1);
  const [bookingInitMountainId, setBookingInitMountainId] = useState<number | undefined>(undefined);
  const [bookingInitTrailId, setBookingInitTrailId] = useState<number | undefined>(undefined);
  const [shareInitCode, setShareInitCode] = useState<string | undefined>(undefined);

  const [showLogin, setShowLogin] = useState(false);
  const [loginReason, setLoginReason] = useState<string | null>(null);

  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      setUser(null);
      setLoginReason('Sesi Anda telah berakhir atau belum terautentikasi (401). Silakan masuk kembali.');
      setShowLogin(true);
    });
    return () => api.setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const share = params.get('share');
      if (share) {
        setShareInitCode(share);
        setView('family-share');
      } else if (CONFIG.USE_MOCK && params.get('autostart') === '1') {
        api.login('pendaki@simaksiku.id', 'pendaki123').then((res) => setUser(res.user)).catch(() => {});
      }
    }
  }, []);

  const handleNavigate = (nextView: AppView) => {
    if (nextView === 'admin' && !isManagerRole(user?.role)) {
      setLoginReason('Halaman Pengelola hanya untuk akun Admin/Petugas resmi.');
      setShowLogin(true);
      return;
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickSwitchRole = async (role: 'pendaki' | 'pengelola') => {
    const creds: Record<'pendaki' | 'pengelola', [string, string]> = {
      pendaki: ['pendaki@simaksiku.id', 'pendaki123'],
      pengelola: ['pengelola@simaksiku.id', 'pengelola123'],
    };
    const [email, pass] = creds[role];
    const res = await api.login(email, pass);
    setUser(res.user);
    if (isManagerRole(res.user.role)) {
      setView('admin');
    } else if (view === 'admin') {
      setView('beranda');
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    if (view === 'admin') {
      setView('beranda');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F5] text-slate-900 pb-20 md:pb-0">
      <OfflineIndicator />

      <Navbar
        currentView={view}
        user={user}
        onNavigate={handleNavigate}
        onOpenLogin={() => {
          setLoginReason(null);
          setShowLogin(true);
        }}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
       {view === 'beranda' && (
          <BerandaPage
            user={user}
            onSelectMountain={(mId) => {
              setSelectedMountainId(mId);
              setView('detail-gunung');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartBooking={(mId) => {
              setBookingInitMountainId(mId);
              setBookingInitTrailId(undefined);
              setView('booking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAdmin={() => handleNavigate('admin')}
            onQuickSwitchRole={handleQuickSwitchRole}
          />
        )}
        
        {view === 'detail-gunung' && (
          <MountainDetailPage
            mountainId={selectedMountainId}
            user={user}
            onBack={() => setView('beranda')}
            onRequireLogin={(reason) => {
              setLoginReason(reason);
              setShowLogin(true);
            }}
            onBookTrail={(mId, tId) => {
              setBookingInitMountainId(mId);
              setBookingInitTrailId(tId);
              setView('booking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {view === 'booking' && (
          <BookingPage
            user={user}
            initialMountainId={bookingInitMountainId}
            initialTrailId={bookingInitTrailId}
            onRequireLogin={(reason) => {
              setLoginReason(reason);
              setShowLogin(true);
            }}
            onGoToMyBookings={() => setView('booking-saya')}
          />
        )}

        {view === 'booking-saya' && (
          <MyBookingsPage
            user={user}
            onRequireLogin={(reason) => {
              setLoginReason(reason);
              setShowLogin(true);
            }}
            onStartBooking={() => {
              setBookingInitMountainId(undefined);
              setBookingInitTrailId(undefined);
              setView('booking');
            }}
          />
        )}

        {view === 'profil' && (
          <ProfilePage
            user={user}
            onRequireLogin={(reason) => {
              setLoginReason(reason);
              setShowLogin(true);
            }}
            onUserUpdated={(updated) => setUser(updated)}
          />
        )}

        {view === 'family-share' && <FamilySharePage initialCode={shareInitCode} />}

        {view === 'admin' && (
          <AdminLayout user={user} onGoBackHome={() => setView('beranda')} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-600">
          <div className="text-center sm:text-left space-y-0.5">
            <p className="font-bold text-slate-900">SimaksiKu — Sistem Manajemen &amp; Kecerdasan Geografis Pendakian</p>
            <p>Cek kuota, amankan izin, gas muncak tanpa drama.</p>
          </div>
          <div className="flex items-center gap-3">
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      <LoginModal
        open={showLogin}
        reason={loginReason}
        onClose={() => setShowLogin(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          if (isManagerRole(loggedInUser.role) && view !== 'admin') {
            setView('admin');
          } else if (!isManagerRole(loggedInUser.role) && view === 'admin') {
            setView('beranda');
          }
        }}
      />
    </div>
  );
}
