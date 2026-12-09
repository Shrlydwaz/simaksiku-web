import { useEffect, useState } from 'react';
import type { Booking, Mountain, Trail, TrailPoint } from '../types';
import { MOUNTAIN_EXTRAS, type MountainExtraInfo } from './mockData';
import {
  buildDEMGrid,
  buildElevationProfile,
  exportTrailToGPX,
  exportTrailToGeoJSON,
  generateOfflineVectorSVG,
  type ElevationSummary,
} from './geo';

const OFFLINE_SIMAKSI_KEY = 'simaksiku_offline_packages_v1';
const OFFLINE_MAP_PACKS_KEY = 'simaksiku_offline_map_packs_v1';
const OFFLINE_QUEUE_KEY = 'simaksiku_admin_checkin_queue_v1';
const OFFLINE_SIMULATION_KEY = 'simaksiku_simulate_offline_v1';

export interface OfflineSimaksiPackage {
  booking: Booking;
  mountain: Mountain;
  trail: Trail;
  trail_points: TrailPoint[];
  extras: MountainExtraInfo;
  saved_at: string;
}

export interface OfflineMapPack {
  trail_id: number;
  mountain_id: number;
  mountain_name: string;
  trail: Trail;
  trail_points: TrailPoint[];
  elevation_summary: ElevationSummary;
  vector_svg: string;
  gpx_content: string;
  saved_at: string;
}

export interface QueuedCheckinAction {
  id: string;
  action: 'checkin' | 'checkout';
  booking_code: string;
  actual_count?: number;
  queued_at: string;
  error?: string;
}

export function getOfflineSimaksiList(): OfflineSimaksiPackage[] {
  try {
    const raw = localStorage.getItem(OFFLINE_SIMAKSI_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOfflineSimaksiByBookingId(bookingId: number): OfflineSimaksiPackage | null {
  return getOfflineSimaksiList().find((p) => p.booking.id === bookingId) ?? null;
}

export function saveSimaksiForOffline(pkg: {
  booking: Booking;
  mountain: Mountain;
  trail: Trail;
  trail_points: TrailPoint[];
}): OfflineSimaksiPackage {
  const existing = getOfflineSimaksiList().filter((p) => p.booking.id !== pkg.booking.id);
  const fullPkg: OfflineSimaksiPackage = {
    ...pkg,
    extras: MOUNTAIN_EXTRAS[pkg.mountain.id] ?? MOUNTAIN_EXTRAS[1],
    saved_at: new Date().toISOString(),
  };
  const updated = [fullPkg, ...existing];
  try {
    localStorage.setItem(OFFLINE_SIMAKSI_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return fullPkg;
}

export function removeOfflineSimaksi(bookingId: number): void {
  const remaining = getOfflineSimaksiList().filter((p) => p.booking.id !== bookingId);
  try {
    localStorage.setItem(OFFLINE_SIMAKSI_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
}

// ==================== OFFLINE MAP PACKS (2D VECTOR + ELEVATION + GPX) ====================

export function getOfflineMapPacks(): OfflineMapPack[] {
  try {
    const raw = localStorage.getItem(OFFLINE_MAP_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOfflineMapPackByTrailId(trailId: number): OfflineMapPack | null {
  return getOfflineMapPacks().find((p) => p.trail_id === trailId) ?? null;
}

export function saveOfflineMapPack(params: {
  mountainId: number;
  mountainName: string;
  trail: Trail;
  trailPoints: TrailPoint[];
}): OfflineMapPack {
  const sortedPts = [...params.trailPoints].sort((a, b) => a.order_no - b.order_no);
  const elev = buildElevationProfile(sortedPts, params.trail);
  const grid = buildDEMGrid(sortedPts, 28, params.mountainId);
  const vectorSvg = generateOfflineVectorSVG(params.trail, sortedPts, grid);
  const gpx = exportTrailToGPX(params.trail, params.mountainName, sortedPts);

  const pack: OfflineMapPack = {
    trail_id: params.trail.id,
    mountain_id: params.mountainId,
    mountain_name: params.mountainName,
    trail: params.trail,
    trail_points: sortedPts,
    elevation_summary: elev,
    vector_svg: vectorSvg,
    gpx_content: gpx,
    saved_at: new Date().toISOString(),
  };

  const existing = getOfflineMapPacks().filter((p) => p.trail_id !== params.trail.id);
  const updated = [pack, ...existing];
  try {
    localStorage.setItem(OFFLINE_MAP_PACKS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota error
  }
  return pack;
}

export function removeOfflineMapPack(trailId: number): void {
  const remaining = getOfflineMapPacks().filter((p) => p.trail_id !== trailId);
  try {
    localStorage.setItem(OFFLINE_MAP_PACKS_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTrailGPX(trail: Trail, mountainName: string, points: TrailPoint[]): void {
  const gpx = exportTrailToGPX(trail, mountainName, points);
  const safeName = `${mountainName}-${trail.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerTextDownload(`${safeName}.gpx`, gpx, 'application/gpx+xml;charset=utf-8');
}

export function downloadTrailGeoJSON(trail: Trail, mountainName: string, points: TrailPoint[]): void {
  const geo = exportTrailToGeoJSON(trail, mountainName, points);
  const safeName = `${mountainName}-${trail.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerTextDownload(`${safeName}.geojson`, geo, 'application/geo+json;charset=utf-8');
}

// ==================== ADMIN OFFLINE CHECKIN/CHECKOUT QUEUE ====================

export function getOfflineCheckinQueue(): QueuedCheckinAction[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineCheckinQueue(queue: QueuedCheckinAction[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

export function enqueueOfflineCheckinAction(
  item: Omit<QueuedCheckinAction, 'id' | 'queued_at'>
): QueuedCheckinAction[] {
  const queue = getOfflineCheckinQueue();
  const next: QueuedCheckinAction = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queued_at: new Date().toISOString(),
  };
  const updated = [...queue, next];
  saveOfflineCheckinQueue(updated);
  return updated;
}

export function getSimulatedOfflineSetting(): boolean {
  try {
    return localStorage.getItem(OFFLINE_SIMULATION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSimulatedOfflineSetting(value: boolean): void {
  try {
    localStorage.setItem(OFFLINE_SIMULATION_KEY, value ? '1' : '0');
    window.dispatchEvent(new CustomEvent('simaksiku-offline-toggle'));
  } catch {
    // ignore
  }
}

export function useOnlineStatus() {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(getSimulatedOfflineSetting);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    const onToggle = () => setSimulatedOffline(getSimulatedOfflineSetting());

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('simaksiku-offline-toggle', onToggle);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('simaksiku-offline-toggle', onToggle);
    };
  }, []);

  return {
    isOnline: browserOnline && !simulatedOffline,
    browserOnline,
    simulatedOffline,
    setSimulatedOffline: setSimulatedOfflineSetting,
  };
}
