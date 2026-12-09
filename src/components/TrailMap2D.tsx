import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, Crosshair, Layers, LocateFixed, Navigation } from 'lucide-react';
import type { Trail, TrailPoint, TrailSegment } from '../types';
import {
  buildDEMGrid,
  classifySlopeDifficulty,
  evaluateUserGpsPosition,
  haversineDistanceKm,
  sampleDEMAltitude,
} from '../services/geo';
import { MARKER_STYLES, SEGMENT_DIFFICULTY_COLORS } from '../3d/mapConfig';

export type MapLayerKey =
  | 'jalur'
  | 'pos'
  | 'sumber air'
  | 'area camp'
  | 'titik bahaya'
  | 'pos SAR'
  | 'titik sinyal'
  | 'jalur evakuasi';

type BasemapMode = 'topo_real' | 'osm';

const DEFAULT_LAYERS: Record<MapLayerKey, boolean> = {
  jalur: true,
  pos: true,
  'sumber air': true,
  'area camp': true,
  'titik bahaya': true,
  'pos SAR': true,
  'titik sinyal': true,
  'jalur evakuasi': true,
};

const LAYER_LABELS: Array<{ key: MapLayerKey; label: string; dotColor: string }> = [
  { key: 'jalur', label: 'Jalur & Kemiringan', dotColor: '#EA580C' },
  { key: 'pos', label: 'Pos & Gerbang', dotColor: '#0284C7' },
  { key: 'sumber air', label: 'Sumber Air', dotColor: '#06B6D4' },
  { key: 'area camp', label: 'Area Camp & Shelter', dotColor: '#D97706' },
  { key: 'titik bahaya', label: 'Titik Bahaya', dotColor: '#E11D48' },
  { key: 'pos SAR', label: 'Pos SAR', dotColor: '#B91C1C' },
  { key: 'titik sinyal', label: 'Titik Sinyal', dotColor: '#16A34A' },
  { key: 'jalur evakuasi', label: 'Jalur Evakuasi', dotColor: '#7C3AED' },
];

const MOUNTAIN_FALLBACK_COORDS: Record<number, { lat: number; lng: number; alt: number }> = {
  1: { lat: -6.7805, lng: 106.9802, alt: 2958 },
  2: { lat: -7.4542, lng: 110.4408, alt: 3145 },
  3: { lat: -7.1862, lng: 109.9218, alt: 2565 },
};

interface TrailMap2DProps {
  mountainId: number;
  trails: Trail[];
  trailPoints: TrailPoint[];
  trailSegments?: TrailSegment[];
  selectedTrailId: number | 'all';
  selectedPointId?: number | null;
  syncedCursor?: { lat: number; lng: number; altitude: number; name: string } | null;
  onSelectPoint?: (point: TrailPoint, trailName: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
  pickModeLabel?: string;
}

function createNumberedDivIcon(
  orderNo: number,
  color: string,
  shortCode: string,
  selected: boolean
): L.DivIcon {
  const size = selected ? 34 : 28;
  const ring = selected
    ? 'border: 3px solid #0F172A; box-shadow: 0 0 0 3px rgba(234,88,12,0.4);'
    : 'border: 2px solid #FFFFFF; box-shadow: 0 2px 5px rgba(15,23,42,0.35);';
  return L.divIcon({
    className: 'simaksiku-marker-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};${ring}display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:JetBrains Mono,monospace;font-size:${selected ? 11 : 10}px;font-weight:700;cursor:pointer;" title="${shortCode}">${orderNo}</div>`,
  });
}

export const TrailMap2D: React.FC<TrailMap2DProps> = ({
  mountainId,
  trails,
  trailPoints,
  trailSegments,
  selectedTrailId,
  selectedPointId,
  syncedCursor,
  onSelectPoint,
  onMapClick,
  pickModeLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const topoRealLayerRef = useRef<L.TileLayer | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const featureGroupRef = useRef<L.LayerGroup | null>(null);
  const cursorLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapMode>('topo_real');
  const [layers, setLayers] = useState<Record<MapLayerKey, boolean>>(DEFAULT_LAYERS);
  const [hoverCoords, setHoverCoords] = useState<{ lat: number; lng: number; alt: number } | null>(null);
  const [gpsState, setGpsState] = useState<{
    loading: boolean;
    error: string | null;
    coords: { lat: number; lng: number } | null;
    evalResult: ReturnType<typeof evaluateUserGpsPosition> | null;
  }>({ loading: false, error: null, coords: null, evalResult: null });

  const fallbackCenter = useMemo(
    () => MOUNTAIN_FALLBACK_COORDS[mountainId] ?? { lat: -7.4542, lng: 110.4408, alt: 2800 },
    [mountainId]
  );

  const activeTrails = useMemo(
    () => (selectedTrailId === 'all' ? trails : trails.filter((t) => t.id === selectedTrailId)),
    [trails, selectedTrailId]
  );

  const validPoints = useMemo(() => {
    const ids = new Set(trails.map((t) => t.id));
    const filtered = trailPoints.filter(
      (p) =>
        (ids.size === 0 || ids.has(p.trail_id)) &&
        Number.isFinite(Number(p.lat)) &&
        Number.isFinite(Number(p.lng)) &&
        Number(p.lat) !== 0 &&
        Number(p.lng) !== 0
    );
    if (filtered.length > 0) return filtered;
    const baseTrailId = activeTrails[0]?.id ?? trails[0]?.id ?? 1;
    return [
      {
        id: -1,
        trail_id: baseTrailId,
        name: 'Titik Acuan Gunung',
        type: 'puncak' as const,
        altitude: fallbackCenter.alt,
        order_no: 1,
        notes: 'Koordinat acuan gunung',
        lat: fallbackCenter.lat,
        lng: fallbackCenter.lng,
        water_availability: 'tidak' as const,
        camp_capacity: 0,
        signal_status: 'ada' as const,
      },
    ];
  }, [trailPoints, trails, activeTrails, fallbackCenter]);

  const activePoints = useMemo(() => {
    const ids = new Set(activeTrails.map((t) => t.id));
    const matched = validPoints
      .filter((p) => ids.has(p.trail_id))
      .sort((a, b) => a.order_no - b.order_no);
    return matched.length > 0 ? matched : validPoints;
  }, [validPoints, activeTrails]);

  const demGrid = useMemo(() => buildDEMGrid(validPoints, 24, mountainId), [validPoints, mountainId]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [fallbackCenter.lat, fallbackCenter.lng],
      zoom: 14,
      minZoom: 10,
      maxZoom: 17,
      zoomControl: true,
    });

    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    topoRealLayerRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles &copy; Esri', maxZoom: 17 }
    );
    osmLayerRef.current = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    });

    featureGroupRef.current = L.layerGroup().addTo(map);
    cursorLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      topoRealLayerRef.current = null;
      osmLayerRef.current = null;
      featureGroupRef.current = null;
      cursorLayerRef.current = null;
      gpsLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMove = (e: L.LeafletMouseEvent) => {
      setHoverCoords({
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
        alt: sampleDEMAltitude(demGrid, e.latlng.lat, e.latlng.lng),
      });
    };
    const handleClick = (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(5));
      const lng = Number(e.latlng.lng.toFixed(5));
      setHoverCoords({ lat, lng, alt: sampleDEMAltitude(demGrid, lat, lng) });
      onMapClick?.(lat, lng);
    };

    map.on('mousemove', handleMove);
    map.on('click', handleClick);
    return () => {
      map.off('mousemove', handleMove);
      map.off('click', handleClick);
    };
  }, [demGrid, onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (topoRealLayerRef.current && map.hasLayer(topoRealLayerRef.current)) {
      map.removeLayer(topoRealLayerRef.current);
    }
    if (osmLayerRef.current && map.hasLayer(osmLayerRef.current)) {
      map.removeLayer(osmLayerRef.current);
    }

    if (basemap === 'topo_real') {
      topoRealLayerRef.current?.addTo(map).bringToBack();
    } else {
      osmLayerRef.current?.addTo(map).bringToBack();
    }
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    const fg = featureGroupRef.current;
    if (!map || !fg) return;

    fg.clearLayers();
    const boundsPts: L.LatLngExpression[] = [];

    for (const trail of activeTrails) {
      const pts = validPoints
        .filter((p) => p.trail_id === trail.id)
        .sort((a, b) => a.order_no - b.order_no);

      if (layers.jalur && pts.length >= 2) {
        for (let i = 0; i < pts.length - 1; i += 1) {
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const seg = trailSegments?.find(
            (s) => s.from_point_id === p1.id && s.to_point_id === p2.id
          );
          const distKm = Math.max(0.1, haversineDistanceKm(p1.lat, p1.lng, p2.lat, p2.lng));
          const slopePct = ((p2.altitude - p1.altitude) / (distKm * 1000)) * 100;
          const diff = seg?.difficulty ?? classifySlopeDifficulty(slopePct);
          const color = SEGMENT_DIFFICULTY_COLORS[diff] ?? '#EA580C';

          L.polyline(
            [
              [p1.lat, p1.lng],
              [p2.lat, p2.lng],
            ],
            {
              color,
              weight: selectedTrailId === trail.id || selectedTrailId === 'all' ? 5 : 3,
              opacity: 0.92,
            }
          )
            .bindTooltip(`${trail.name}: ${p1.name} → ${p2.name} (${diff.toUpperCase()})`, {
              sticky: true,
            })
            .addTo(fg);
        }
      }

      if (layers['jalur evakuasi']) {
        const sarOrEvac = pts.filter(
          (p) => p.type === 'titik evakuasi' || p.type === 'pos SAR' || p.type === 'basecamp'
        );
        const hazardOrCamp = pts.filter(
          (p) => p.type === 'titik bahaya' || p.type === 'area camp'
        );
        if (sarOrEvac.length > 0 && hazardOrCamp.length > 0) {
          const target = sarOrEvac[sarOrEvac.length - 1];
          hazardOrCamp.forEach((h) => {
            L.polyline(
              [
                [h.lat, h.lng],
                [target.lat, target.lng],
              ],
              { color: '#7C3AED', weight: 2.5, dashArray: '6 6', opacity: 0.78 }
            )
              .bindTooltip(`Jalur Evakuasi Darurat menuju ${target.name}`)
              .addTo(fg);
          });
        }
      }

      if (layers['titik sinyal']) {
        pts
          .filter((p) => p.signal_status === 'ada' || p.signal_status === 'lemah')
          .forEach((p) => {
            L.circle([p.lat, p.lng], {
              radius: p.signal_status === 'ada' ? 280 : 150,
              color: p.signal_status === 'ada' ? '#16A34A' : '#F59E0B',
              weight: 1.5,
              fillOpacity: 0.12,
              dashArray: '3 3',
            })
              .bindTooltip(`Sinyal Seluler (${p.signal_status}): ${p.name}`)
              .addTo(fg);
          });
      }

      pts.forEach((pt, idx) => {
        boundsPts.push([pt.lat, pt.lng]);

        const showThisPoint =
          (['basecamp', 'gerbang', 'pos', 'puncak', 'persimpangan jalur'].includes(pt.type) &&
            layers.pos) ||
          (pt.type === 'sumber air' && layers['sumber air']) ||
          (['area camp', 'shelter'].includes(pt.type) && layers['area camp']) ||
          (pt.type === 'titik bahaya' && layers['titik bahaya']) ||
          (pt.type === 'pos SAR' && layers['pos SAR']) ||
          (pt.type === 'titik evakuasi' && layers['jalur evakuasi']);

        if (!showThisPoint) return;

        const style = MARKER_STYLES[pt.type] ?? MARKER_STYLES.pos;
        const isSelected = selectedPointId === pt.id;
        const icon = createNumberedDivIcon(
          idx + 1,
          isSelected ? '#EA580C' : style.color,
          style.shortCode,
          isSelected
        );

        L.marker([pt.lat, pt.lng], { icon })
          .bindTooltip(`${idx + 1}. ${pt.name} (${pt.altitude} mdpl)`, {
            direction: 'top',
            offset: [0, -10],
          })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoint?.(pt, trail.name);
          })
          .addTo(fg);
      });
    }

    if (boundsPts.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPts).pad(0.15), { maxZoom: 15, animate: false });
    } else if (boundsPts.length === 1) {
      map.setView(boundsPts[0], 14, { animate: false });
    } else {
      map.setView([fallbackCenter.lat, fallbackCenter.lng], 14, { animate: false });
    }
  }, [
    activeTrails,
    validPoints,
    trailSegments,
    layers,
    selectedTrailId,
    selectedPointId,
    onSelectPoint,
    fallbackCenter,
  ]);

  useEffect(() => {
    const cg = cursorLayerRef.current;
    if (!cg) return;
    cg.clearLayers();
    if (!syncedCursor) return;

    L.circleMarker([syncedCursor.lat, syncedCursor.lng], {
      radius: 9,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#EA580C',
      fillOpacity: 1,
    })
      .bindTooltip(`${syncedCursor.name} (${syncedCursor.altitude} mdpl)`, {
        permanent: true,
        direction: 'right',
        offset: [10, 0],
      })
      .addTo(cg);
  }, [syncedCursor]);

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsState({
        loading: false,
        error: 'Peramban tidak mendukung layanan lokasi GPS.',
        coords: null,
        evalResult: null,
      });
      return;
    }

    setGpsState((prev) => ({ ...prev, loading: true, error: null }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const referenceTrail = activeTrails[0] ?? trails[0];
        const pts = validPoints.filter((p) => p.trail_id === referenceTrail?.id);
        const evalResult =
          referenceTrail && pts.length > 0
            ? evaluateUserGpsPosition({ lat, lng, trail: referenceTrail, points: pts })
            : null;

        setGpsState({ loading: false, error: null, coords: { lat, lng }, evalResult });

        if (gpsLayerRef.current) {
          gpsLayerRef.current.clearLayers();
          L.circleMarker([lat, lng], {
            radius: 8,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#2563EB',
            fillOpacity: 1,
          })
            .bindTooltip('Posisi GPS Anda')
            .addTo(gpsLayerRef.current);
        }
        mapRef.current?.panTo([lat, lng]);
      },
      () => {
        setGpsState({
          loading: false,
          error: 'Izin lokasi GPS ditolak atau sinyal GPS perangkat tidak tersedia.',
          coords: null,
          evalResult: null,
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const toggleLayer = (key: MapLayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
            <Layers className="w-4 h-4 text-emerald-800" /> Peta Dasar:
          </span>
          {(
            [
              ['topo_real', 'Topografi Asli'],
              ['osm', 'OpenStreetMap'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setBasemap(mode)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                basemap === mode
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          disabled={gpsState.loading}
          className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          {gpsState.loading ? 'Mencari GPS...' : 'Posisi Saya'}
        </button>
      </div>

      <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2">
        {LAYER_LABELS.map((item) => {
          const active = layers[item.key];
          return (
            <label
              key={item.key}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors select-none ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={() => toggleLayer(item.key)}
                className="sr-only"
              />
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.dotColor }}
              />
              {item.label}
            </label>
          );
        })}
      </div>

      {pickModeLabel && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-amber-700 shrink-0" />
          {pickModeLabel}
        </div>
      )}

      <div className="relative w-full h-[400px] sm:h-[460px] bg-slate-100" data-testid="trail-map-2d-canvas">
        <div ref={containerRef} className="w-full h-full z-0" />

        <div
          className="absolute top-3 right-3 z-[400] bg-white border border-slate-300 rounded-xl px-2.5 py-2 shadow-sm flex flex-col items-center pointer-events-none"
          aria-label="Arah Utara"
        >
          <span className="text-[10px] font-extrabold text-emerald-900 leading-none mb-0.5">U</span>
          <Navigation className="w-4 h-4 text-emerald-800 -rotate-45" />
        </div>

        <div className="absolute bottom-3 right-3 z-[400] bg-white/95 border border-slate-300 rounded-xl px-3 py-1.5 shadow-sm text-[11px] font-mono text-slate-800 tabular-nums pointer-events-none">
          {hoverCoords
            ? `${hoverCoords.lat.toFixed(5)}, ${hoverCoords.lng.toFixed(5)} · ~${hoverCoords.alt} mdpl`
            : `Sentuh/geser peta untuk koordinat (${activePoints.length} titik)`}
        </div>
      </div>

      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-800">Kemiringan Segmen:</span>
          {(['mudah', 'sedang', 'sulit', 'ekstrem'] as const).map((lvl) => (
            <span key={lvl} className="inline-flex items-center gap-1 capitalize">
              <span
                className="w-3.5 h-1.5 rounded-full"
                style={{ backgroundColor: SEGMENT_DIFFICULTY_COLORS[lvl] }}
              />
              {lvl}
            </span>
          ))}
        </div>
      </div>

      {(gpsState.error || gpsState.coords) && (
        <div className="px-4 py-3 border-t border-slate-200 bg-sky-50 text-xs space-y-1">
          {gpsState.error ? (
            <p className="text-rose-800 font-semibold">{gpsState.error}</p>
          ) : (
            gpsState.coords &&
            gpsState.evalResult && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 font-mono tabular-nums">
                    GPS Anda: {gpsState.coords.lat.toFixed(5)}, {gpsState.coords.lng.toFixed(5)}
                  </span>
                  {gpsState.evalResult.isOffTrail && (
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Di Luar Koridor Jalur ({gpsState.evalResult.minDistanceToTrailKm} km)
                    </span>
                  )}
                </div>
                <p className="text-slate-700">
                  Titik terdekat:{' '}
                  <strong>{gpsState.evalResult.nearestPoint?.name ?? '-'}</strong> (
                  {gpsState.evalResult.distanceToNearestPointKm} km) · Waypoint berikutnya:{' '}
                  <strong>{gpsState.evalResult.nextWaypoint?.name ?? '-'}</strong> (
                  {gpsState.evalResult.distanceToNextWaypointKm} km)
                </p>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
};