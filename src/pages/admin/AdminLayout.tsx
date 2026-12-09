import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart2,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  Construction,
  FileSpreadsheet,
  HeartPulse,
  History,
  MapPin,
  Megaphone,
  Mountain,
  Receipt,
  Route,
  Settings,
  ShieldAlert,
  Ticket,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  getAllowedAdminTabs,
  getRoleLabel,
  isManagerRole,
  type AdminTab,
} from '../../services/permissions';
import type { User } from '../../types';
import { AdminDashboard } from './AdminDashboard';
import { AdminMountains, AdminTrailPoints, AdminTrails } from './AdminMasterData';
import { AdminQuota } from './AdminQuota';
import { AdminBookings } from './AdminBookings';
import { AdminCheckins } from './AdminCheckins';
import { AdminAnnouncements, AdminIncidents, AdminReports, AdminUsers } from './AdminOperations';
import { AdminHealthVerify } from './AdminHealthVerify';
import { AdminBlacklist, AdminClosures, AdminGuides, AdminTariffs } from './AdminResources';
import { AdminAuditLogs, AdminSettings } from './AdminGovernance';

export type { AdminTab };

interface AdminLayoutProps {
  user: User | null;
  onGoBackHome: () => void;
  onSwitchToAdminDemo?: () => void;
}

type MenuGroup = 'utama' | 'kawasan' | 'tata_kelola';

const MENU_ITEMS: Array<{
  id: AdminTab;
  label: string;
  group: MenuGroup;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  // Grup 1: Operasional Inti (Paling Sering Dipakai)
  { id: 'dashboard', label: 'Ringkasan', group: 'utama', icon: BarChart2 },
  { id: 'bookings', label: 'Booking', group: 'utama', icon: Ticket },
  { id: 'checkins', label: 'Check-in Pos', group: 'utama', icon: ClipboardCheck },
  { id: 'health-verify', label: 'Cek Kesehatan', group: 'utama', icon: HeartPulse },
  { id: 'quota', label: 'Kuota Harian', group: 'utama', icon: CalendarClock },

  // Grup 2: Master Data Kawasan & Tarif
  { id: 'mountains', label: 'Data Gunung', group: 'kawasan', icon: Mountain },
  { id: 'trails', label: 'Data Jalur', group: 'kawasan', icon: Route },
  { id: 'points', label: 'Peta & Pos', group: 'kawasan', icon: MapPin },
  { id: 'tariffs', label: 'Tarif & Biaya', group: 'kawasan', icon: Receipt },
  { id: 'closures', label: 'Tutup Jalur', group: 'kawasan', icon: Construction },

  // Grup 3: Pengawasan, Laporan & Sistem
  { id: 'announcements', label: 'Pengumuman', group: 'tata_kelola', icon: Megaphone },
  { id: 'incidents', label: 'Insiden & SAR', group: 'tata_kelola', icon: AlertTriangle },
  { id: 'guides', label: 'Pemandu', group: 'tata_kelola', icon: UserCheck },
  { id: 'blacklist', label: 'Daftar Hitam', group: 'tata_kelola', icon: Ban },
  { id: 'users', label: 'Pengguna', group: 'tata_kelola', icon: Users },
  { id: 'reports', label: 'Laporan CSV', group: 'tata_kelola', icon: FileSpreadsheet },
  { id: 'audit', label: 'Log Audit', group: 'tata_kelola', icon: History },
  { id: 'settings', label: 'Pengaturan', group: 'tata_kelola', icon: Settings },
];

const GROUP_LABELS: Record<MenuGroup, string> = {
  utama: 'Operasional Utama',
  kawasan: 'Gunung, Jalur & Tarif',
  tata_kelola: 'Pengawasan & Laporan',
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  user,
  onGoBackHome,
}) => {
  const allowedTabs = useMemo(() => getAllowedAdminTabs(user), [user]);
  const [activeTab, setActiveTab] = useState<AdminTab>(allowedTabs[0] ?? 'dashboard');
  const [openGroups, setOpenGroups] = useState<Record<MenuGroup, boolean>>({
    utama: true,
    kawasan: true,
    tata_kelola: false,
  });

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  if (!user || !isManagerRole(user.role)) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4 my-8">
        <ShieldAlert className="w-12 h-12 text-red-700 mx-auto" />
        <h1 className="text-xl font-display font-bold text-slate-900">
          Akses Ditolak (Khusus Pengelola)
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Halaman konsol operasional hanya dapat diakses menggunakan akun dengan peran Pengelola resmi.
        </p>
        <button
          type="button"
          onClick={onGoBackHome}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-bold"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  const visibleMenuItems = MENU_ITEMS.filter((item) => allowedTabs.includes(item.id));
  const safeTab = allowedTabs.includes(activeTab) ? activeTab : allowedTabs[0];

  const toggleGroup = (g: MenuGroup) => {
    setOpenGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* Mobile Quick Selector (Dropdown ringkas agar tidak menumpuk di layar kecil) */}
      <div className="lg:hidden bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-emerald-900">{getRoleLabel(user.role)}</span>
          <span className="text-slate-500">{user.name}</span>
        </div>
        <select
          aria-label="Pilih Menu Pengelola"
          value={safeTab}
          onChange={(e) => setActiveTab(e.target.value as AdminTab)}
          className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900"
        >
          {(['utama', 'kawasan', 'tata_kelola'] as MenuGroup[]).map((group) => {
            const items = visibleMenuItems.filter((i) => i.group === group);
            if (items.length === 0) return null;
            return (
              <optgroup key={group} label={GROUP_LABELS[group]}>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>

      {/* Desktop Sidebar (Dikelompokkan jadi 3 kategori yang bisa buka-tutup) */}
      <aside className="hidden lg:block lg:w-64 shrink-0 space-y-3">
        <div className="bg-emerald-950 text-white rounded-2xl p-4 space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold block">
            Panel Pengelola
          </span>
          <p className="text-sm font-bold leading-snug">{getRoleLabel(user.role)}</p>
          <p className="text-xs text-emerald-200 truncate">{user.name}</p>
        </div>

        <nav
          aria-label="Menu Panel Pengelola"
          className="bg-white border border-slate-200 rounded-2xl p-3 space-y-3"
        >
          {(['utama', 'kawasan', 'tata_kelola'] as MenuGroup[]).map((group) => {
            const items = visibleMenuItems.filter((i) => i.group === group);
            if (items.length === 0) return null;
            const isOpen = openGroups[group] || items.some((i) => i.id === safeTab);

            return (
              <div key={group} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  className="w-full px-2 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900"
                >
                  <span>{GROUP_LABELS[group]}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = safeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                            active
                              ? 'bg-emerald-900 text-white shadow-sm'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Active Admin View */}
      <div className="flex-1 min-w-0">
        {safeTab === 'dashboard' && <AdminDashboard />}
        {safeTab === 'checkins' && <AdminCheckins user={user} />}
        {safeTab === 'health-verify' && <AdminHealthVerify />}
        {safeTab === 'bookings' && <AdminBookings />}
        {safeTab === 'quota' && <AdminQuota />}
        {safeTab === 'mountains' && <AdminMountains />}
        {safeTab === 'trails' && <AdminTrails />}
        {safeTab === 'points' && <AdminTrailPoints />}
        {safeTab === 'tariffs' && <AdminTariffs />}
        {safeTab === 'guides' && <AdminGuides />}
        {safeTab === 'blacklist' && <AdminBlacklist />}
        {safeTab === 'closures' && <AdminClosures />}
        {safeTab === 'announcements' && <AdminAnnouncements />}
        {safeTab === 'incidents' && <AdminIncidents />}
        {safeTab === 'users' && <AdminUsers />}
        {safeTab === 'reports' && <AdminReports />}
        {safeTab === 'audit' && <AdminAuditLogs />}
        {safeTab === 'settings' && <AdminSettings />}
      </div>
    </div>
  );
};