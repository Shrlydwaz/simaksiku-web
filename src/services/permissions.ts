import type { User, UserRole } from '../types';

export type AdminTab =
  | 'dashboard'
  | 'checkins'
  | 'health-verify'
  | 'bookings'
  | 'quota'
  | 'mountains'
  | 'trails'
  | 'points'
  | 'tariffs'
  | 'guides'
  | 'blacklist'
  | 'closures'
  | 'announcements'
  | 'incidents'
  | 'users'
  | 'reports'
  | 'audit'
  | 'settings';

export type Permission =
  | 'view_dashboard'
  | 'manage_checkins'
  | 'manage_ecotrack'
  | 'verify_health'
  | 'override_health_checkin'
  | 'manage_bookings'
  | 'manage_quota'
  | 'manage_master_geo'
  | 'manage_tariffs'
  | 'manage_guides'
  | 'manage_blacklist'
  | 'manage_closures'
  | 'manage_announcements'
  | 'manage_incidents'
  | 'manage_users'
  | 'view_reports'
  | 'view_audit'
  | 'manage_settings';

export const ALL_MANAGER_PERMISSIONS: Permission[] = [
  'view_dashboard',
  'manage_checkins',
  'manage_ecotrack',
  'verify_health',
  'override_health_checkin',
  'manage_bookings',
  'manage_quota',
  'manage_master_geo',
  'manage_tariffs',
  'manage_guides',
  'manage_blacklist',
  'manage_closures',
  'manage_announcements',
  'manage_incidents',
  'manage_users',
  'view_reports',
  'view_audit',
  'manage_settings',
];

const LEGACY_MANAGER_ROLES = new Set([
  'pengelola',
  'admin',
  'super_admin',
  'petugas_basecamp',
  'petugas_verifikasi',
  'petugas_sar',
]);

export function normalizeRole(role?: string | null): UserRole {
  if (!role) return 'pendaki';
  if (LEGACY_MANAGER_ROLES.has(role)) return 'pengelola';
  return 'pendaki';
}

export function isManagerRole(role?: string | null): boolean {
  return normalizeRole(role) === 'pengelola';
}

export function getRoleLabel(role?: string | null): string {
  return isManagerRole(role) ? 'Pengelola' : 'Pendaki';
}

type RoleOrUser = Pick<User, 'role' | 'permissions'> | string | undefined | null;

function extractRoleAndPermissions(target: RoleOrUser): {
  role: UserRole;
  internalPermissions?: string[];
} {
  if (!target) return { role: 'pendaki' };
  if (typeof target === 'string') {
    return { role: normalizeRole(target) };
  }
  return {
    role: normalizeRole(target.role),
    internalPermissions: Array.isArray(target.permissions) ? target.permissions : undefined,
  };
}

export function hasPermission(target: RoleOrUser, perm: Permission): boolean {
  const { role, internalPermissions } = extractRoleAndPermissions(target);
  // Pendaki never gains management permissions regardless of custom permission flags
  if (role !== 'pengelola') return false;
  if (internalPermissions) {
    return internalPermissions.includes(perm);
  }
  return ALL_MANAGER_PERMISSIONS.includes(perm);
}

const TAB_PERMISSION_MAP: Record<AdminTab, Permission> = {
  dashboard: 'view_dashboard',
  checkins: 'manage_checkins',
  'health-verify': 'verify_health',
  bookings: 'manage_bookings',
  quota: 'manage_quota',
  mountains: 'manage_master_geo',
  trails: 'manage_master_geo',
  points: 'manage_master_geo',
  tariffs: 'manage_tariffs',
  guides: 'manage_guides',
  blacklist: 'manage_blacklist',
  closures: 'manage_closures',
  announcements: 'manage_announcements',
  incidents: 'manage_incidents',
  users: 'manage_users',
  reports: 'view_reports',
  audit: 'view_audit',
  settings: 'manage_settings',
};

export function canAccessAdminTab(target: RoleOrUser, tab: AdminTab): boolean {
  const perm = TAB_PERMISSION_MAP[tab];
  return hasPermission(target, perm);
}

export function getAllowedAdminTabs(target: RoleOrUser): AdminTab[] {
  return (Object.keys(TAB_PERMISSION_MAP) as AdminTab[]).filter((t) => canAccessAdminTab(target, t));
}
