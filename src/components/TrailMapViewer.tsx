import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Download,
  Droplets,
  FileCode2,
  Layers,
  Map as MapIcon,
  MapPin,
  Radio,
  Tent,
  Wifi,
} from 'lucide-react';
import type { Trail, TrailPoint, TrailSegment } from '../types';
import { TrailMap2D } from './TrailMap2D';
import { TrailMap3D } from './TrailMap3D';
import { ElevationProfileChart } from './ElevationProfileChart';
import { MARKER_STYLES, TRAIL_COLORS } from '../3d/mapConfig';
import { buildElevationProfile } from '../services/geo';
import {
  downloadTrailGPX,
  downloadTrailGeoJSON,
  getOfflineMapPacks,
  saveOfflineMapPack,
} from '../services/offlineStore';

interface TrailMapViewerProps {
  mountainId: number;
  mountainName: string;
  trails: Trail[];
  trailPoints: TrailPoint[];
  trailSegments?: TrailSegment[];
  initialTrailId?: number;
}

export const TrailMapViewer: React.FC<TrailMapViewerProps> = ({
  mountainId,
  mountainName,
  trails,
  trailPoints,
  trailSegments = [],
  initialTrailId,
}) => {
  const [mapMode, setMapMode] = useState<'2d' | '3d'>('2d');
  const [selectedTrailId, setSelectedTrailId] = useState<number | 'all'>(
    initialTrailId ?? trails[0]?.id ?? 'all'
  );
  const [selectedPointId, setSelectedPointId] = useState<number | null>(null);
  const [hoveredCursor, setHoveredCursor] = useState<{
    distanceKm: number;
    lat: number;
    lng: number;
    altitude: number;
    name: string;
  } | null>(null);
  const [offlineFeedback, setOfflineFeedback] = useState<string | null>(null);
  const [offlineSvgPreview, setOfflineSvgPreview] = useState<string | null>(null);

  const activeTrail = useMemo(() => {
    if (selectedTrailId === 'all') return trails[0];
    return trails.find((t) => t.id === selectedTrailId) ?? trails[0];
  }, [trails, selectedTrailId]);

  const activeTrailPoints = useMemo(() => {
    if (!activeTrail) return [];
    return trailPoints
      .filter((p) => p.trail_id === activeTrail.id)
      .sort((a, b) => a.order_no - b.order_no);
  }, [trailPoints, activeTrail]);

  const visibleWaypoints = useMemo(() => {
    const filtered =
      selectedTrailId === 'all'
        ? trailPoints
        : trailPoints.filter((p) => p.trail_id === selectedTrailId);
    return [...filtered].sort((a, b) => a.order_no - b.order_no);
  }, [trailPoints, selectedTrailId]);

  const activeSegments = useMemo(() => {
    if (!activeTrail) return [];
    return trailSegments.filter((s) => s.trail_id === activeTrail.id);
  }, [trailSegments, activeTrail]);

  const elevationSummary = useMemo(() => {
    if (!activeTrail) return null;
    return buildElevationProfile(activeTrailPoints, activeTrail, activeSegments);
  }, [activeTrail, activeTrailPoints, activeSegments]);

  const selectedPoint = useMemo(
    () => trailPoints.find((p) => p.id === selectedPointId) ?? null,
    [trailPoints, selectedPointId]
  );

  const selectedPointMeta = useMemo(() => {
    if (!selectedPoint) return null;
    const trail = trails.find((t) => t.id === selectedPoint.trail_id);
    const pts = trailPoints
      .filter((p) => p.trail_id === selectedPoint.trail_id)
      .sort((a, b) => a.order_no - b.order_no);
    const prof = buildElevationProfile(pts, trail, trailSegments.filter((s) => s.trail_id === selectedPoint.trail_id));
    const entry = prof.profile.find((p) => p.pointId === selectedPoint.id);
    return {
      trailName: trail?.name ?? '',
      distanceKm: entry?.distanceKm ?? 0,
      estMinutesFromPrev: entry?.estMinutesFromPrev ?? 0,
    };
  }, [selectedPoint, trails, trailPoints, trailSegments]);

  const hasOfflinePack = useMemo(() => {
    if (!activeTrail) return false;
    return getOfflineMapPacks().some((p) => p.trail_id === activeTrail.id);
  }, [activeTrail, offlineFeedback]);

  const handleSaveOfflinePack = () => {
    if (!activeTrail) return;
    const pack = saveOfflineMapPack({
      mountainId,
      mountainName,
      trail: activeTrail,
      trailPoints: activeTrailPoints,
    });
    setOfflineSvgPreview(pack.vector_svg);
    setOfflineFeedback(`Paket peta offline & vektor jalur "${activeTrail.name}" tersimpan di peramban.`);
  };

  return (
    <div className="space-y-4">
      {/* Top Mode & Action Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-800" />
              Peta Geografis &amp; Navigasi {mountainName}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Beralih antara Peta 2D Topografi dan visualisasi medan 3D berinterpolasi elevasi.
            </p>
          </div>

          {/* Toggle 2D / 3D */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setMapMode('2d')}
              aria-pressed={mapMode === '2d'}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                mapMode === '2d'
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              Peta 2D
            </button>
            <button
              type="button"
              onClick={() => setMapMode('3d')}
              aria-pressed={mapMode === '3d'}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                mapMode === '3d'
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Compass className="w-4 h-4" />
              Peta 3D
            </button>
          </div>
        </div>

        {/* Trail Filter + Offline Pack & Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" /> Pilih jalur:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedTrailId('all');
                setSelectedPointId(null);
              }}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedTrailId === 'all'
                  ? 'bg-emerald-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Semua ({trails.length})
            </button>
            {trails.map((t, idx) => {
              const color = TRAIL_COLORS[idx % TRAIL_COLORS.length];
              const active = selectedTrailId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTrailId(t.id);
                    setSelectedPointId(null);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  {t.name}
                  {t.status === 'tutup' ? ' (Tutup)' : ''}
                </button>
              );
            })}
          </div>

          {activeTrail && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveOfflinePack}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-800 text-white hover:bg-emerald-900 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {hasOfflinePack ? 'Perbarui Peta Offline' : 'Unduh peta offline'}
              </button>
              <button
                type="button"
                onClick={() => downloadTrailGPX(activeTrail, mountainName, activeTrailPoints)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap"
              >
                <FileCode2 className="w-3.5 h-3.5" /> GPX
              </button>
              <button
                type="button"
                onClick={() => downloadTrailGeoJSON(activeTrail, mountainName, activeTrailPoints)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap"
              >
                <FileCode2 className="w-3.5 h-3.5" /> GeoJSON
              </button>
            </div>
          )}
        </div>

        {offlineFeedback && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{offlineFeedback}</span>
            {offlineSvgPreview && (
              <button
                type="button"
                onClick={() => setOfflineSvgPreview((prev) => (prev ? null : 'show'))}
                className="underline font-semibold text-emerald-800"
              >
                Tutup pratinjau vektor offline
              </button>
            )}
          </div>
        )}

        {offlineSvgPreview && (
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <p className="text-xs font-bold text-slate-800 mb-2">
              Pratinjau Peta Vektor Offline Tersimpan (Tanpa Ketergantungan Internet):
            </p>
            <img
              src={`data:image/svg+xml;utf8,${encodeURIComponent(offlineSvgPreview)}`}
              alt={`Peta vektor offline ${activeTrail?.name}`}
              className="w-full max-w-xl rounded-lg border border-slate-200 bg-white"
            />
          </div>
        )}
      </div>

      {/* Main Map Area (2D Leaflet or 3D Three.js DEM) */}
      {mapMode === '2d' ? (
        <TrailMap2D
          mountainId={mountainId}
          trails={trails}
          trailPoints={trailPoints}
          trailSegments={trailSegments}
          selectedTrailId={selectedTrailId}
          selectedPointId={selectedPointId}
          syncedCursor={hoveredCursor}
          onSelectPoint={(pt) => setSelectedPointId(pt.id)}
        />
      ) : (
        <TrailMap3D
          mountainId={mountainId}
          mountainName={mountainName}
          trails={trails}
          trailPoints={trailPoints}
          initialTrailId={selectedTrailId}
          selectedPointId={selectedPointId}
          syncedCursor={hoveredCursor}
          hideWrapperHeader
          onSelectPoint={(pt) => setSelectedPointId(pt.id)}
        />
      )}

      {/* Rich Point Detail Panel */}
      {selectedPoint && selectedPointMeta && (
        <div className="bg-white border-2 border-orange-300 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-orange-100 text-orange-900">
                {MARKER_STYLES[selectedPoint.type]?.label || selectedPoint.type} ·{' '}
                {selectedPointMeta.trailName}
              </span>
              <h4 className="text-base font-bold text-slate-900 mt-1">{selectedPoint.name}</h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPointId(null)}
              className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              Tutup Detail
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Koordinat</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {selectedPoint.lat.toFixed(4)}, {selectedPoint.lng.toFixed(4)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Ketinggian</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {selectedPoint.altitude} mdpl
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Jarak Basecamp</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {selectedPointMeta.distanceKm} km
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Est. dari Pos Lalu</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {selectedPointMeta.estMinutesFromPrev > 0
                  ? `${selectedPointMeta.estMinutesFromPrev} menit`
                  : 'Titik Awal'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
              <span className="text-sky-700 flex items-center gap-1">
                <Droplets className="w-3 h-3" /> Sumber Air
              </span>
              <span className="font-bold text-sky-950 capitalize">
                {selectedPoint.water_availability ?? 'tidak'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-emerald-700 flex items-center gap-1">
                <Wifi className="w-3 h-3" /> Sinyal / Camp
              </span>
              <span className="font-bold text-emerald-950 capitalize">
                {selectedPoint.signal_status ?? 'tidak ada'} ·{' '}
                {selectedPoint.camp_capacity ? `${selectedPoint.camp_capacity} tenda` : 'non-camp'}
              </span>
            </div>
          </div>

          {selectedPoint.hazard_note && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              <span>
                <strong>Peringatan Bahaya:</strong> {selectedPoint.hazard_note}
              </span>
            </div>
          )}

          <p className="text-xs text-slate-700 leading-relaxed">{selectedPoint.notes}</p>
        </div>
      )}

      {/* Waypoint Quick Selector Chips */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <p className="text-xs font-semibold text-slate-700 mb-2.5 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-800" />
          Daftar Pos &amp; Titik Jalur ({visibleWaypoints.length} titik — klik untuk detail):
        </p>
        <div className="flex flex-wrap gap-2">
          {visibleWaypoints.map((pt, idx) => {
            const isSel = selectedPointId === pt.id;
            const style = MARKER_STYLES[pt.type] ?? MARKER_STYLES.pos;
            return (
              <button
                key={pt.id}
                type="button"
                onClick={() => setSelectedPointId(pt.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors text-left flex items-center gap-1.5 ${
                  isSel
                    ? 'bg-orange-600 text-white border-orange-700'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: isSel ? '#FFFFFF' : style.color }}
                />
                <span className="font-semibold">
                  {idx + 1}. {pt.name}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    isSel ? 'text-orange-100' : 'text-slate-500'
                  }`}
                >
                  {pt.altitude}m
                </span>
                {pt.water_availability === 'ada' && (
                  <Droplets
                    className={`w-3 h-3 ${isSel ? 'text-white' : 'text-sky-600'}`}
                    aria-label="Ada sumber air"
                  />
                )}
                {(pt.camp_capacity ?? 0) > 0 && (
                  <Tent
                    className={`w-3 h-3 ${isSel ? 'text-white' : 'text-amber-600'}`}
                    aria-label="Area camp"
                  />
                )}
                {pt.signal_status === 'ada' && (
                  <Radio
                    className={`w-3 h-3 ${isSel ? 'text-white' : 'text-emerald-600'}`}
                    aria-label="Ada sinyal"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Elevation Profile Chart */}
      {activeTrail && (
        <ElevationProfileChart
          trail={activeTrail}
          points={activeTrailPoints}
          segments={activeSegments}
          selectedPointId={selectedPointId}
          onSelectPoint={(id) => setSelectedPointId(id)}
          onHoverProfile={setHoveredCursor}
        />
      )}

      {/* Mandatory Map Simulation Disclaimer */}
      <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
        <strong>Catatan Navigasi:</strong> Data peta bersifat simulasi/pendekatan. Gunakan peta resmi pengelola untuk navigasi.
      </p>
    </div>
  );
};
