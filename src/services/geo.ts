import type { DifficultyLevel, Trail, TrailPoint, TrailSegment } from '../types';

export interface ElevationProfilePoint {
  pointId?: number;
  name: string;
  type?: string;
  lat: number;
  lng: number;
  altitude: number;
  distanceKm: number; // cumulative
  slopePct: number;
  estMinutesFromPrev: number;
  difficulty: DifficultyLevel;
}

export interface ElevationSummary {
  profile: ElevationProfilePoint[];
  totalDistanceKm: number;
  totalAscentM: number;
  totalDescentM: number;
  maxSlopePct: number;
  estTotalMinutes: number;
  segments: Array<{
    fromName: string;
    toName: string;
    distanceKm: number;
    ascentM: number;
    descentM: number;
    slopePct: number;
    estMinutes: number;
    difficulty: DifficultyLevel;
  }>;
}

const EARTH_RADIUS_KM = 6371;

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) && !Number.isNaN(num) ? num : fallback;
}

function getSafePointAltitude(pt: TrailPoint, index = 0, total = 1): number {
  const raw = pt as TrailPoint & Record<string, unknown>;
  const candidates = [raw.altitude, raw.elevation, raw.mdpl, raw.height_mdpl, raw.alt];
  for (const val of candidates) {
    if (val !== null && val !== undefined && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num) && !Number.isNaN(num) && num > 0) {
        return Math.round(num);
      }
    }
  }
  const ratio = total > 1 ? index / (total - 1) : 0;
  return Math.round(1350 + ratio * 1200);
}

function getSafePointLat(pt: TrailPoint): number {
  const raw = pt as TrailPoint & Record<string, unknown>;
  return toFiniteNumber(raw.lat ?? raw.latitude, -7.2);
}

function getSafePointLng(pt: TrailPoint): number {
  const raw = pt as TrailPoint & Record<string, unknown>;
  return toFiniteNumber(raw.lng ?? raw.lon ?? raw.longitude, 109.9);
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const aLat = toFiniteNumber(lat1, 0);
  const aLng = toFiniteNumber(lng1, 0);
  const bLat = toFiniteNumber(lat2, 0);
  const bLng = toFiniteNumber(lng2, 0);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const dist = EARTH_RADIUS_KM * c;
  return Number.isFinite(dist) ? dist : 0;
}

/**
 * Naismith-style estimate adapted for tropical mountain trails:
 * 14 minutes per km horizontal + 11 minutes per 100m ascent + 3 minutes per 100m steep descent.
 */
export function estimateNaismithMinutes(
  distanceKm: number,
  ascentM: number,
  descentM = 0
): number {
  const safeDist = Math.max(0.05, toFiniteNumber(distanceKm, 0.5));
  const safeAsc = Math.max(0, toFiniteNumber(ascentM, 0));
  const safeDesc = Math.max(0, toFiniteNumber(descentM, 0));
  const horiz = safeDist * 14;
  const climb = (safeAsc / 100) * 11;
  const down = (safeDesc / 100) * 3;
  return Math.max(1, Math.round(horiz + climb + down));
}

export function classifySlopeDifficulty(slopePct: number): DifficultyLevel {
  const absSlope = Math.abs(toFiniteNumber(slopePct, 0));
  if (absSlope >= 28) return 'ekstrem';
  if (absSlope >= 18) return 'sulit';
  if (absSlope >= 9) return 'sedang';
  return 'mudah';
}

export function buildElevationProfile(
  points: TrailPoint[],
  trail?: Trail,
  customSegments?: TrailSegment[]
): ElevationSummary {
  const sorted = [...points].sort(
    (a, b) => toFiniteNumber(a.order_no, 0) - toFiniteNumber(b.order_no, 0)
  );
  if (sorted.length === 0) {
    return {
      profile: [],
      totalDistanceKm: 0,
      totalAscentM: 0,
      totalDescentM: 0,
      maxSlopePct: 0,
      estTotalMinutes: 0,
      segments: [],
    };
  }

  const normalized = sorted.map((pt, idx) => ({
    ...pt,
    lat: getSafePointLat(pt),
    lng: getSafePointLng(pt),
    altitude: getSafePointAltitude(pt, idx, sorted.length),
  }));

  const profile: ElevationProfilePoint[] = [];
  const segments: ElevationSummary['segments'] = [];
  let cumDist = 0;
  let totalAscent = 0;
  let totalDescent = 0;
  let maxSlope = 0;
  let totalMin = 0;

  let rawSum = 0;
  for (let i = 1; i < normalized.length; i += 1) {
    rawSum += haversineDistanceKm(
      normalized[i - 1].lat,
      normalized[i - 1].lng,
      normalized[i].lat,
      normalized[i].lng
    );
  }
  const trailDist = toFiniteNumber(trail?.distance_km, 0);
  const targetKm = trailDist > 0 ? trailDist : Math.max(1, rawSum);
  const scaleFactor = rawSum > 0.2 ? targetKm / rawSum : 1;

  for (let i = 0; i < normalized.length; i += 1) {
    const curr = normalized[i];
    if (i === 0) {
      profile.push({
        pointId: curr.id,
        name: curr.name,
        type: curr.type,
        lat: curr.lat,
        lng: curr.lng,
        altitude: curr.altitude,
        distanceKm: 0,
        slopePct: 0,
        estMinutesFromPrev: 0,
        difficulty: 'mudah',
      });
      continue;
    }

    const prev = normalized[i - 1];
    const customSeg = customSegments?.find(
      (s) =>
        Number(s.from_point_id) === Number(prev.id) &&
        Number(s.to_point_id) === Number(curr.id)
    );
    const rawSegDist = haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng);
    const defaultSegDist =
      rawSum > 0.2
        ? Number((rawSegDist * scaleFactor).toFixed(2))
        : Number((targetKm / Math.max(1, normalized.length - 1)).toFixed(2));

    const customDist = toFiniteNumber(customSeg?.distance_km, 0);
    const segDist = customDist > 0 ? customDist : Math.max(0.1, defaultSegDist);

    const dAlt = curr.altitude - prev.altitude;
    const ascent =
      customSeg && customSeg.ascent_m !== null && customSeg.ascent_m !== undefined
        ? Math.max(0, toFiniteNumber(customSeg.ascent_m, Math.max(0, dAlt)))
        : Math.max(0, dAlt);
    const descent =
      customSeg && customSeg.descent_m !== null && customSeg.descent_m !== undefined
        ? Math.max(0, toFiniteNumber(customSeg.descent_m, Math.max(0, -dAlt)))
        : Math.max(0, -dAlt);

    const computedSlope = Number(((dAlt / Math.max(100, segDist * 1000)) * 100).toFixed(1));
    const slopePct =
      customSeg && customSeg.slope_pct !== null && customSeg.slope_pct !== undefined
        ? toFiniteNumber(customSeg.slope_pct, computedSlope)
        : computedSlope;

    const difficulty = customSeg?.difficulty || classifySlopeDifficulty(slopePct);

    const computedMinutes = estimateNaismithMinutes(segDist, ascent, descent);
    const customMinutes = toFiniteNumber(customSeg?.est_minutes, 0);
    const estMinutes = customMinutes > 0 ? Math.round(customMinutes) : computedMinutes;

    cumDist = Number((cumDist + segDist).toFixed(2));
    totalAscent += ascent;
    totalDescent += descent;
    totalMin += estMinutes;
    if (Math.abs(slopePct) > Math.abs(maxSlope)) maxSlope = Math.abs(slopePct);

    profile.push({
      pointId: curr.id,
      name: curr.name,
      type: curr.type,
      lat: curr.lat,
      lng: curr.lng,
      altitude: curr.altitude,
      distanceKm: cumDist,
      slopePct,
      estMinutesFromPrev: estMinutes,
      difficulty,
    });

    segments.push({
      fromName: prev.name,
      toName: curr.name,
      distanceKm: segDist,
      ascentM: Math.round(ascent),
      descentM: Math.round(descent),
      slopePct,
      estMinutes,
      difficulty,
    });
  }

  return {
    profile,
    totalDistanceKm: cumDist,
    totalAscentM: Math.round(totalAscent),
    totalDescentM: Math.round(totalDescent),
    maxSlopePct: Number(maxSlope.toFixed(1)),
    estTotalMinutes: Math.round(totalMin),
    segments,
  };
}

/**
 * Generates an interpolated DEM elevation grid (2D matrix) centered around trail points
 * so both Peta 3D and offline topographic contour lines reflect real coordinates & altitudes.
 */
export interface DEMGrid {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  minAlt: number;
  maxAlt: number;
  gridSize: number;
  elevations: number[][]; // [row (lat)][col (lng)] in mdpl
}

export function buildDEMGrid(
  points: TrailPoint[],
  gridSize = 36,
  mountainId = 1
): DEMGrid {
  const valid = points
    .map((p, idx) => ({
      ...p,
      lat: getSafePointLat(p),
      lng: getSafePointLng(p),
      altitude: getSafePointAltitude(p, idx, points.length),
    }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  if (valid.length === 0) {
    return {
      minLat: -6.82,
      maxLat: -6.76,
      minLng: 106.94,
      maxLng: 107.01,
      minAlt: 1200,
      maxAlt: 2958,
      gridSize,
      elevations: Array.from({ length: gridSize }, () => Array(gridSize).fill(1500)),
    };
  }

  const lats = valid.map((p) => p.lat);
  const lngs = valid.map((p) => p.lng);
  const alts = valid.map((p) => p.altitude);
  const minAlt = Math.min(...alts);
  const maxAlt = Math.max(...alts);

  const rawLatSpan = Math.max(0.018, Math.max(...lats) - Math.min(...lats));
  const rawLngSpan = Math.max(0.018, Math.max(...lngs) - Math.min(...lngs));
  const padLat = rawLatSpan * 0.45;
  const padLng = rawLngSpan * 0.45;

  const minLat = Math.min(...lats) - padLat;
  const maxLat = Math.max(...lats) + padLat;
  const minLng = Math.min(...lngs) - padLng;
  const maxLng = Math.max(...lngs) + padLng;

  const peakPoint = valid.reduce((best, cur) => (cur.altitude > best.altitude ? cur : best), valid[0]);
  const baseFloor = Math.max(400, minAlt - 180);

  const elevations: number[][] = [];
  const seed = (mountainId % 7) * 0.85;

  for (let r = 0; r < gridSize; r += 1) {
    const row: number[] = [];
    const fracLat = r / Math.max(1, gridSize - 1);
    const lat = minLat + fracLat * (maxLat - minLat);

    for (let c = 0; c < gridSize; c += 1) {
      const fracLng = c / Math.max(1, gridSize - 1);
      const lng = minLng + fracLng * (maxLng - minLng);

      let weightSum = 0;
      let altSum = 0;
      for (const pt of valid) {
        const dLat = lat - pt.lat;
        const dLng = lng - pt.lng;
        const distSq = dLat * dLat + dLng * dLng + 0.0000018;
        const w = 1 / Math.pow(distSq, 1.35);
        weightSum += w;
        altSum += w * pt.altitude;
      }
      const idwAlt = altSum / weightSum;

      const dPeak = Math.sqrt((lat - peakPoint.lat) ** 2 + (lng - peakPoint.lng) ** 2);
      const maxSpan = Math.max(maxLat - minLat, maxLng - minLng);
      const normPeakDist = Math.min(1.2, dPeak / Math.max(0.01, maxSpan * 0.65));
      const coneTarget =
        baseFloor + (maxAlt - baseFloor) * Math.pow(Math.max(0, 1 - normPeakDist * 0.82), 1.45);

      const ridgeNoise =
        Math.sin(fracLat * 9.5 + seed) * Math.cos(fracLng * 8.5 - seed) * 55 +
        Math.sin((fracLat + fracLng) * 16 + seed) * 25;

      const blended = Math.max(
        baseFloor,
        idwAlt * 0.62 + coneTarget * 0.38 + ridgeNoise * (0.4 + 0.6 * normPeakDist)
      );
      row.push(Math.round(blended));
    }
    elevations.push(row);
  }

  return {
    minLat,
    maxLat,
    minLng,
    maxLng,
    minAlt,
    maxAlt,
    gridSize,
    elevations,
  };
}

export function sampleDEMAltitude(grid: DEMGrid, lat: number, lng: number): number {
  const u = Math.min(1, Math.max(0, (lng - grid.minLng) / Math.max(1e-6, grid.maxLng - grid.minLng)));
  const v = Math.min(1, Math.max(0, (lat - grid.minLat) / Math.max(1e-6, grid.maxLat - grid.minLat)));
  const row = Math.min(grid.gridSize - 1, Math.max(0, Math.round(v * (grid.gridSize - 1))));
  const col = Math.min(grid.gridSize - 1, Math.max(0, Math.round(u * (grid.gridSize - 1))));
  return grid.elevations[row]?.[col] ?? grid.minAlt;
}

// ==================== GPX & GEOJSON PARSER / EXPORTER ====================

export function exportTrailToGPX(
  trail: Trail,
  mountainName: string,
  points: TrailPoint[]
): string {
  const sorted = [...points]
    .sort((a, b) => toFiniteNumber(a.order_no, 0) - toFiniteNumber(b.order_no, 0))
    .map((p, idx) => ({
      ...p,
      lat: getSafePointLat(p),
      lng: getSafePointLng(p),
      altitude: getSafePointAltitude(p, idx, points.length),
    }));

  const wpts = sorted
    .map(
      (p) =>
        `  <wpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">\n    <ele>${p.altitude}</ele>\n    <name>${escapeXml(p.name)}</name>\n    <type>${escapeXml(p.type)}</type>\n    <desc>${escapeXml(p.notes || '')}</desc>\n  </wpt>`
    )
    .join('\n');

  const trkCoords =
    trail.path_geojson && trail.path_geojson.length >= 2
      ? trail.path_geojson.map(([lat, lng], idx) => {
          const alt =
            sorted[
              Math.min(
                sorted.length - 1,
                Math.floor((idx / trail.path_geojson!.length) * sorted.length)
              )
            ]?.altitude ?? 1500;
          return `      <trkpt lat="${toFiniteNumber(lat).toFixed(6)}" lon="${toFiniteNumber(lng).toFixed(6)}"><ele>${alt}</ele></trkpt>`;
        })
      : sorted.map(
          (p) =>
            `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><ele>${p.altitude}</ele></trkpt>`
        );

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="SimaksiKu GIS" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(mountainName)} - ${escapeXml(trail.name)}</name>
    <desc>Data peta simulasi/pendekatan dari SimaksiKu</desc>
  </metadata>
${wpts}
  <trk>
    <name>${escapeXml(trail.name)}</name>
    <trkseg>
${trkCoords.join('\n')}
    </trkseg>
  </trk>
</gpx>`;
}

export function exportTrailToGeoJSON(
  trail: Trail,
  mountainName: string,
  points: TrailPoint[]
): string {
  const sorted = [...points]
    .sort((a, b) => toFiniteNumber(a.order_no, 0) - toFiniteNumber(b.order_no, 0))
    .map((p, idx) => ({
      ...p,
      lat: getSafePointLat(p),
      lng: getSafePointLng(p),
      altitude: getSafePointAltitude(p, idx, points.length),
    }));

  const lineCoords =
    trail.path_geojson && trail.path_geojson.length >= 2
      ? trail.path_geojson.map(([lat, lng]) => [toFiniteNumber(lng), toFiniteNumber(lat)])
      : sorted.map((p) => [p.lng, p.lat, p.altitude]);

  const fc = {
    type: 'FeatureCollection',
    properties: {
      mountain: mountainName,
      trail: trail.name,
      disclaimer: 'Data peta bersifat simulasi/pendekatan.',
    },
    features: [
      {
        type: 'Feature',
        properties: {
          featureType: 'trail_line',
          name: trail.name,
          difficulty: trail.difficulty,
          distance_km: trail.distance_km,
        },
        geometry: {
          type: 'LineString',
          coordinates: lineCoords,
        },
      },
      ...sorted.map((p) => ({
        type: 'Feature',
        properties: {
          featureType: 'waypoint',
          name: p.name,
          type: p.type,
          altitude: p.altitude,
          order_no: p.order_no,
          water_availability: p.water_availability ?? 'tidak',
          camp_capacity: p.camp_capacity ?? 0,
          signal_status: p.signal_status ?? 'tidak ada',
          notes: p.notes,
        },
        geometry: {
          type: 'Point',
          coordinates: [p.lng, p.lat, p.altitude],
        },
      })),
    ],
  };

  return JSON.stringify(fc, null, 2);
}

export function parseImportedGeoFile(
  filename: string,
  content: string
): {
  path: Array<[number, number]>;
  points: Array<{ name: string; lat: number; lng: number; altitude: number; notes: string }>;
} {
  const lower = filename.toLowerCase();
  const path: Array<[number, number]> = [];
  const points: Array<{ name: string; lat: number; lng: number; altitude: number; notes: string }> = [];

  if (lower.endsWith('.json') || lower.endsWith('.geojson') || content.trim().startsWith('{')) {
    const json = JSON.parse(content);
    const features = json.type === 'FeatureCollection' ? json.features : [json];
    for (const f of features || []) {
      const geom = f?.geometry;
      if (!geom) continue;
      if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
        for (const coord of geom.coordinates) {
          if (Array.isArray(coord) && coord.length >= 2) {
            path.push([Number(coord[1]), Number(coord[0])]);
          }
        }
      } else if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
        const props = f.properties || {};
        points.push({
          name: String(props.name || `Titik Impor ${points.length + 1}`),
          lat: Number(geom.coordinates[1]),
          lng: Number(geom.coordinates[0]),
          altitude: Number(geom.coordinates[2] ?? props.altitude ?? 1500),
          notes: String(props.notes || props.desc || 'Titik hasil impor GeoJSON'),
        });
      }
    }
    return { path, points };
  }

  const wptRegex = /<wpt\b[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/wpt>/gi;
  let m: RegExpExecArray | null;
  while ((m = wptRegex.exec(content)) !== null) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    const inner = m[3];
    const nameMatch = inner.match(/<name>([\s\S]*?)<\/name>/i);
    const eleMatch = inner.match(/<ele>([\s\S]*?)<\/ele>/i);
    const descMatch = inner.match(/<desc>([\s\S]*?)<\/desc>/i);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      points.push({
        name: nameMatch ? nameMatch[1].trim() : `Waypoint ${points.length + 1}`,
        lat,
        lng,
        altitude: eleMatch ? Math.round(Number(eleMatch[1])) : 1500,
        notes: descMatch ? descMatch[1].trim() : 'Titik impor GPX',
      });
    }
  }

  const trkRegex = /<trkpt\b[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>/gi;
  while ((m = trkRegex.exec(content)) !== null) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      path.push([lat, lng]);
    }
  }

  if (path.length === 0 && points.length >= 2) {
    for (const p of points) path.push([p.lat, p.lng]);
  }

  return { path, points };
}

/**
 * Computes minimum distance from current GPS coordinate to a trail polyline & nearest POI.
 */
export function evaluateUserGpsPosition(params: {
  lat: number;
  lng: number;
  trail: Trail;
  points: TrailPoint[];
}): {
  nearestPoint: TrailPoint | null;
  distanceToNearestPointKm: number;
  nextWaypoint: TrailPoint | null;
  distanceToNextWaypointKm: number;
  minDistanceToTrailKm: number;
  isOffTrail: boolean;
} {
  const sorted = [...params.points].sort(
    (a, b) => toFiniteNumber(a.order_no, 0) - toFiniteNumber(b.order_no, 0)
  );
  const path =
    params.trail.path_geojson && params.trail.path_geojson.length >= 2
      ? params.trail.path_geojson
      : sorted.map((p) => [getSafePointLat(p), getSafePointLng(p)] as [number, number]);

  let nearestPoint: TrailPoint | null = null;
  let minPtDist = Infinity;
  let nearestIdx = 0;

  sorted.forEach((pt, idx) => {
    const d = haversineDistanceKm(params.lat, params.lng, getSafePointLat(pt), getSafePointLng(pt));
    if (d < minPtDist) {
      minPtDist = d;
      nearestPoint = pt;
      nearestIdx = idx;
    }
  });

  const nextWaypoint =
    nearestIdx < sorted.length - 1 ? sorted[nearestIdx + 1] : nearestPoint;
  const distanceToNextWaypointKm = nextWaypoint
    ? haversineDistanceKm(
        params.lat,
        params.lng,
        getSafePointLat(nextWaypoint),
        getSafePointLng(nextWaypoint)
      )
    : 0;

  let minTrailDist = minPtDist;
  for (const [pLat, pLng] of path) {
    const d = haversineDistanceKm(params.lat, params.lng, pLat, pLng);
    if (d < minTrailDist) minTrailDist = d;
  }

  return {
    nearestPoint,
    distanceToNearestPointKm: Number((Number.isFinite(minPtDist) ? minPtDist : 0).toFixed(2)),
    nextWaypoint,
    distanceToNextWaypointKm: Number(distanceToNextWaypointKm.toFixed(2)),
    minDistanceToTrailKm: Number((Number.isFinite(minTrailDist) ? minTrailDist : 0).toFixed(2)),
    isOffTrail: Number.isFinite(minTrailDist) && minTrailDist > 0.35,
  };
}

/**
 * Generates an inline SVG string vector topographic basemap that works 100% offline.
 */
export function generateOfflineVectorSVG(
  trail: Trail,
  points: TrailPoint[],
  grid: DEMGrid
): string {
  const w = 640;
  const h = 420;
  const toXY = (lat: number, lng: number) => {
    const x = ((lng - grid.minLng) / Math.max(1e-6, grid.maxLng - grid.minLng)) * (w - 40) + 20;
    const y = h - (((lat - grid.minLat) / Math.max(1e-6, grid.maxLat - grid.minLat)) * (h - 40) + 20);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  };

  const sorted = [...points]
    .sort((a, b) => toFiniteNumber(a.order_no, 0) - toFiniteNumber(b.order_no, 0))
    .map((p, idx) => ({
      ...p,
      lat: getSafePointLat(p),
      lng: getSafePointLng(p),
      altitude: getSafePointAltitude(p, idx, points.length),
    }));

  const polyCoords = (trail.path_geojson && trail.path_geojson.length >= 2
    ? trail.path_geojson
    : sorted.map((p) => [p.lat, p.lng] as [number, number])
  )
    .map(([lat, lng]) => toXY(toFiniteNumber(lat), toFiniteNumber(lng)).join(','))
    .join(' ');

  const peak = sorted.reduce((b, c) => (c.altitude > b.altitude ? c : b), sorted[0]);
  const [px, py] = peak ? toXY(peak.lat, peak.lng) : [w / 2, h / 2];
  const rings = [240, 190, 145, 105, 70, 40]
    .map(
      (r, idx) =>
        `<ellipse cx="${px}" cy="${py}" rx="${r}" ry="${Math.round(r * 0.72)}" fill="none" stroke="#94a3b8" stroke-opacity="${0.22 + idx * 0.08}" stroke-dasharray="${idx % 2 === 0 ? 'none' : '4 3'}" stroke-width="1"/>`
    )
    .join('');

  const markers = sorted
    .map((p, idx) => {
      const [x, y] = toXY(p.lat, p.lng);
      const fill = p.type === 'puncak' ? '#dc2626' : p.type === 'basecamp' ? '#15803d' : '#0284c7';
      return `<circle cx="${x}" cy="${y}" r="5.5" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/>
      <text x="${x + 8}" y="${y + 3}" font-size="10" font-family="sans-serif" font-weight="600" fill="#0f172a">${idx + 1}. ${escapeXml(p.name)} (${p.altitude}m)</text>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#f1f5f9"/>
    ${rings}
    <polyline points="${polyCoords}" fill="none" stroke="#ea580c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${markers}
    <text x="14" y="${h - 12}" font-size="10" font-family="sans-serif" fill="#475569">Peta Vektor Offline SimaksiKu — ${escapeXml(trail.name)} (Simulasi)</text>
  </svg>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}