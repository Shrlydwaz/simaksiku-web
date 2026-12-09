import React, { useEffect, useState } from 'react';
import {
  Bell,
  Compass,
  Home,
  LogOut,
  Mountain,
  Share2,
  ShieldCheck,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import * as api from '../services/api';
import { isManagerRole } from '../services/permissions';
import { formatTanggalID } from '../services/quota';
import type { AppNotification, User } from '../types';

export type AppView =
  | 'beranda'
  | 'detail-gunung'
  | 'booking'
  | 'booking-saya'
  | 'profil'
  | 'admin'
  | 'family-share';

interface NavbarProps {
  currentView: AppView;
  user: User | null;
  onNavigate: (view: AppView) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  user,
  onNavigate,
  onOpenLogin,
  onLogout,
}) => {
  const isManager = isManagerRole(user?.role);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const loadNotifications = async () => {
    try {
      const list = await api.getNotifications();
      setNotifications(list);
    } catch {
      // Ignore silent header poll failure
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user?.id, currentView]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleToggleNotifs = () => {
    if (!showNotifs) {
      loadNotifications();
    }
    setShowNotifs((v) => !v);
  };

  const handleMarkRead = async (id: number) => {
    await api.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('beranda')}
            className="text-xl font-display font-extrabold tracking-tight text-emerald-950 whitespace-nowrap shrink-0 flex items-center gap-2 min-h-[44px]"
          >
            <Mountain className="w-6 h-6 text-emerald-800" />
            <span>SimaksiKu</span>
            {isManager && (
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                Mode Pengelola
              </span>
            )}
          </button>

          {/* Zone 2: Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-5 text-sm font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => onNavigate('beranda')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                currentView === 'beranda' || currentView === 'detail-gunung'
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              {isManager ? 'Beranda & Peta Gunung' : 'Beranda'}
            </button>

            {!isManager && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('booking')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    currentView === 'booking'
                      ? 'text-emerald-900 border-emerald-800'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  Daftar Simaksi
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('booking-saya')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    currentView === 'booking-saya'
                      ? 'text-emerald-900 border-emerald-800'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  Booking Saya
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('family-share')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors flex items-center gap-1 ${
                    currentView === 'family-share'
                      ? 'text-emerald-900 border-emerald-800'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Pantau Keluarga
                </button>
              </>
            )}

            {isManager && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors flex items-center gap-1.5 ${
                  currentView === 'admin'
                    ? 'text-orange-700 border-orange-600'
                    : 'text-orange-700 border-transparent hover:border-orange-400'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Panel Pengelola
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                currentView === 'profil'
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Profil
            </button>
          </nav>

          {/* Zone 3: Notification bell + Primary Auth Action */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={handleToggleNotifs}
              aria-label="Buka notifikasi"
              className="relative min-w-[42px] min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={onLogout}
                aria-label={`Keluar dari akun ${user.name}`}
                className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                <LogOut className="w-4 h-4 text-slate-600" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-900 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
              >
                Masuk / Daftar
              </button>
            )}

            {/* Notifications Dropdown Drawer */}
            {showNotifs && (
              <div
                role="dialog"
                aria-label="Daftar Notifikasi"
                className="absolute right-0 top-14 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden"
              >
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    Notifikasi ({unreadCount} baru)
                  </span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-semibold text-emerald-800 hover:underline"
                      >
                        Tandai Semua Dibaca
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowNotifs(false)}
                      aria-label="Tutup notifikasi"
                      className="p-1 rounded-lg hover:bg-slate-200 text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-5 text-xs text-slate-500 text-center">
                      Belum ada notifikasi saat ini.
                    </p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 text-xs space-y-1 ${n.read ? 'bg-white' : 'bg-amber-50/70'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900">{n.title}</span>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => handleMarkRead(n.id)}
                              className="text-[11px] font-semibold text-orange-700 hover:underline shrink-0"
                            >
                              Tandai baca
                            </button>
                          )}
                        </div>
                        <p className="text-slate-600 leading-relaxed">{n.message}</p>
                        <p className="text-[10px] text-slate-400">
                          {formatTanggalID(n.created_at)} · {n.category.toUpperCase()}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 no-print"
      >
        {!isManager ? (
          <div className="grid grid-cols-4 h-16 items-center">
            <button
              type="button"
              onClick={() => onNavigate('beranda')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'beranda' || currentView === 'detail-gunung'
                  ? 'text-emerald-900'
                  : 'text-slate-500'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>Beranda</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'booking' ? 'text-emerald-900' : 'text-slate-500'
              }`}
            >
              <Compass className="w-5 h-5" />
              <span>Daftar</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('booking-saya')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'booking-saya' ? 'text-emerald-900' : 'text-slate-500'
              }`}
            >
              <Ticket className="w-5 h-5" />
              <span>Simaksi</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'profil' ? 'text-emerald-900' : 'text-slate-500'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span>Profil</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 h-16 items-center">
            <button
              type="button"
              onClick={() => onNavigate('beranda')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'beranda' || currentView === 'detail-gunung'
                  ? 'text-emerald-900'
                  : 'text-slate-500'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>Beranda</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'admin' ? 'text-orange-700' : 'text-slate-500'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Pengelola</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                currentView === 'profil' ? 'text-emerald-900' : 'text-slate-500'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span>Profil</span>
            </button>
          </div>
        )}
      </nav>
    </>
  );
};