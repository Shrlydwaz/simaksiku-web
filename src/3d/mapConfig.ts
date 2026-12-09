import type { DifficultyLevel, TrailPoint, TrailPointType } from '../types';
import { buildDEMGrid, type DEMGrid } from '../services/geo';

export const MAP_CONFIG = {
  TERRAIN_SIZE: 46,
  DEM_HALF_SPAN: 14,
  SEGMENTS_NORMAL: 64,
  SEGMENTS_LITE: 32,
  MAX_HEIGHT: 7.2,
  CAMERA_DEFAULT_POS: [15, 13, 17] as [number, number, number],
  CAMERA_DEFAULT_TARGET: [0, 2.2, 0] as [number, number, number],
};

export const TRAIL_COLORS = [
  '#EA580C', // Warm orange
  '#0284C7', // Sky blue
  '#D97706', // Amber gold
  '#DB2777', // Berry rose
];

export const SEGMENT_DIFFICULTY_COLORS: Record<DifficultyLevel, string> = {
  mudah: '#16A34A',
  sedang: '#D97706',
  sulit: '#EA580C',
  ekstrem: '#DC2626',
};

export const MARKER_STYLES: Record<
  TrailPointType,
  { label: string; color: string; shortCode: string; scale: number }
> = {
  basecamp: { label: 'Basecamp', color: '#15803D', shortCode: 'BC', scale: 1.05 },
  gerbang: { label: 'Gerbang Pendakian', color: '#0F766E', shortCode: 'GB', scale: 0.9 },
  pos: { label: 'Pos Pendakian', color: '#0284C7', shortCode: 'P', scale: 0.88 },
  'sumber air': { label: 'Sumber Air', color: '#06B6D4', shortCode: 'AIR', scale: 0.9 },
  'area camp': { label: 'Area Camp', color: '#D97706', shortCode: 'CMP', scale: 0.95 },
  shelter: { label: 'Shelter', color: '#F59E0B', shortCode: 'SHL', scale: 0.92 },
  'titik bahaya': { label: 'Titik Bahaya', color: '#E11D48', shortCode: 'BHY', scale: 1.0 },
  'titik evakuasi': { label: 'Titik Evakuasi', color: '#7C3AED', shortCode: 'EVK', scale: 0.95 },
  'pos SAR': { label: 'Pos SAR', color: '#B91C1C', shortCode: 'SAR', scale: 1.02 },
  puncak: { label: 'Puncak', color: '#DC2626', shortCode: 'PK', scale: 1.25 },
  'persimpangan jalur': { label: 'Persimpangan Jalur', color: '#4F46E5', shortCode: 'SPG', scale: 0.92 },
};

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function createMountainDEM(points: TrailPoint[], mountainId: number, gridSize = 36): DEMGrid {
  return buildDEMGrid(points, gridSize, mountainId);
}

export function latLngToTerrainXZ(
  lat: number,
  lng: number,
  dem: DEMGrid
): { x: number; z: number } {
  const half = MAP_CONFIG.DEM_HALF_SPAN;
  const u = (lng - dem.minLng) / Math.max(1e-6, dem.maxLng - dem.minLng);
  const v = (lat - dem.minLat) / Math.max(1e-6, dem.maxLat - dem.minLat);
  const x = (u * 2 - 1) * half;
  const z = (1 - v * 2) * half; // North (+lat) -> -Z
  return { x, z };
}

function bilinearSampleDEM(dem: DEMGrid, x: number, z: number): number {
  const half = MAP_CONFIG.DEM_HALF_SPAN;
  const u = Math.min(1, Math.max(0, (x / half + 1) / 2));
  const v = Math.min(1, Math.max(0, (1 - z / half) / 2));

  const gx = u * (dem.gridSize - 1);
  const gz = v * (dem.gridSize - 1);
  const c0 = Math.floor(gx);
  const r0 = Math.floor(gz);
  const c1 = Math.min(dem.gridSize - 1, c0 + 1);
  const r1 = Math.min(dem.gridSize - 1, r0 + 1);
  const fx = gx - c0;
  const fz = gz - r0;

  const h00 = dem.elevations[r0]?.[c0] ?? dem.minAlt;
  const h10 = dem.elevations[r0]?.[c1] ?? dem.minAlt;
  const h01 = dem.elevations[r1]?.[c0] ?? dem.minAlt;
  const h11 = dem.elevations[r1]?.[c1] ?? dem.minAlt;

  const top = h00 * (1 - fx) + h10 * fx;
  const bot = h01 * (1 - fx) + h11 * fx;
  return top * (1 - fz) + bot * fz;
}

export function computeTerrainHeightFromDEM(
  x: number,
  z: number,
  dem: DEMGrid,
  verticalExaggeration = 1.0
): number {
  const half = MAP_CONFIG.DEM_HALF_SPAN;
  const rawAlt = bilinearSampleDEM(dem, x, z);
  const altFloor = Math.max(200, dem.minAlt - 220);
  const altSpan = Math.max(300, dem.maxAlt - altFloor);
  const baseNorm = Math.max(0, (rawAlt - altFloor) / altSpan);

  // Taper terrain gently outside the DEM box into valley plane
  const edgeDist = Math.max(Math.abs(x) - half, Math.abs(z) - half, 0);
  const taper = edgeDist > 0 ? Math.max(0, 1 - edgeDist / 8.5) : 1;

  return Math.max(0, baseNorm * MAP_CONFIG.MAX_HEIGHT * verticalExaggeration * taper);
}

export interface Point3D {
  point: TrailPoint;
  position: [number, number, number];
  distanceKm: number;
}

export function computeTrailPoints3D(
  points: TrailPoint[],
  dem: DEMGrid,
  trailDistanceKm: number,
  verticalExaggeration = 1.0
): Point3D[] {
  const sorted = [...points].sort((a, b) => a.order_no - b.order_no);
  if (sorted.length === 0) return [];

  return sorted.map((pt, idx) => {
    const progress = sorted.length === 1 ? 1 : idx / (sorted.length - 1);
    const { x, z } = latLngToTerrainXZ(pt.lat, pt.lng, dem);
    const y = computeTerrainHeightFromDEM(x, z, dem, verticalExaggeration);
    return {
      point: pt,
      position: [x, y, z],
      distanceKm: Number((trailDistanceKm * progress).toFixed(2)),
    };
  });
}
