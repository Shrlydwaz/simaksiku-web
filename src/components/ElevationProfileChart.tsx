import React, { useMemo, useState } from 'react';
import { Activity, Clock, Gauge, Mountain as MountainIcon, TrendingDown, TrendingUp } from 'lucide-react';
import type { Trail, TrailPoint, TrailSegment } from '../types';
import { buildElevationProfile, type ElevationProfilePoint } from '../services/geo';
import { MARKER_STYLES, SEGMENT_DIFFICULTY_COLORS } from '../3d/mapConfig';

interface ElevationProfileChartProps {
  trail: Trail;
  points: TrailPoint[];
  segments?: TrailSegment[];
  selectedPointId?: number | null;
  onSelectPoint?: (pointId: number) => void;
  onHoverProfile?: (hover: {
    distanceKm: number;
    lat: number;
    lng: number;
    altitude: number;
    name: string;
  } | null) => void;
}

function formatDurationMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

export const ElevationProfileChart: React.FC<ElevationProfileChartProps> = ({
  trail,
  points,
  segments,
  selectedPointId,
  onSelectPoint,
  onHoverProfile,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const summary = useMemo(
    () => buildElevationProfile(points, trail, segments),
    [points, trail, segments]
  );

  if (summary.profile.length === 0) {
    return (
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
        Belum ada titik elevasi untuk jalur ini.
      </div>
    );
  }

  const width = 760;
  const height = 220;
  const padL = 54;
  const padR = 22;
  const padT = 22;
  const padB = 34;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minAlt = Math.max(0, Math.min(...summary.profile.map((p) => p.altitude)) - 150);
  const maxAlt = Math.max(minAlt + 300, Math.max(...summary.profile.map((p) => p.altitude)) + 150);
  const maxDist = Math.max(0.5, summary.totalDistanceKm);

  const toX = (dist: number) => padL + (dist / maxDist) * plotW;
  const toY = (alt: number) => padT + plotH - ((alt - minAlt) / (maxAlt - minAlt)) * plotH;

  const linePoints = summary.profile.map((p) => `${toX(p.distanceKm).toFixed(1)},${toY(p.altitude).toFixed(1)}`).join(' ');
  const areaPoints = `${padL},${padT + plotH} ${linePoints} ${toX(maxDist).toFixed(1)},${padT + plotH}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minAlt + t * (maxAlt - minAlt)));
  const hoveredPt: ElevationProfilePoint | null =
    hoveredIdx !== null ? summary.profile[hoveredIdx] ?? null : null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-emerald-800" />
            Profil Elevasi &amp; Estimasi Naismith — {trail.name}
          </h4>
          <p className="text-xs text-slate-600">
            Arahkan kursor atau sentuh titik pos untuk menyinkronkan posisi pada peta.
          </p>
        </div>

        {/* Metrics Summary */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-semibold flex items-center gap-1 tabular-nums">
            <TrendingUp className="w-3.5 h-3.5" /> +{summary.totalAscentM} m
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-900 border border-sky-200 font-semibold flex items-center gap-1 tabular-nums">
            <TrendingDown className="w-3.5 h-3.5" /> -{summary.totalDescentM} m
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-semibold flex items-center gap-1 tabular-nums">
            <Gauge className="w-3.5 h-3.5" /> Maks {summary.maxSlopePct}%
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 font-semibold flex items-center gap-1 tabular-nums">
            <Clock className="w-3.5 h-3.5" /> Est. {formatDurationMinutes(summary.estTotalMinutes)}
          </span>
        </div>
      </div>

      {/* SVG Elevation Chart */}
      <div className="relative overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[520px] h-auto select-none"
          onMouseLeave={() => {
            setHoveredIdx(null);
            onHoverProfile?.(null);
          }}
        >
          <defs>
            <linearGradient id={`elevFill-${trail.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#166534" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#166534" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y Labels */}
          {yTicks.map((alt) => {
            const y = toY(alt);
            return (
              <g key={alt}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748B"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {alt}m
                </text>
              </g>
            );
          })}

          {/* Area under elevation curve */}
          <polygon points={areaPoints} fill={`url(#elevFill-${trail.id})`} />

          {/* Slope-colored segment lines */}
          {summary.profile.slice(1).map((pt, idx) => {
            const prev = summary.profile[idx];
            const color = SEGMENT_DIFFICULTY_COLORS[pt.difficulty] ?? '#EA580C';
            return (
              <line
                key={`${prev.name}-${pt.name}-${idx}`}
                x1={toX(prev.distanceKm)}
                y1={toY(prev.altitude)}
                x2={toX(pt.distanceKm)}
                y2={toY(pt.altitude)}
                stroke={color}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            );
          })}

          {/* Hover Vertical Cursor */}
          {hoveredPt && (
            <line
              x1={toX(hoveredPt.distanceKm)}
              y1={padT}
              x2={toX(hoveredPt.distanceKm)}
              y2={padT + plotH}
              stroke="#EA580C"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          )}

          {/* Waypoint Markers + X Distance Labels */}
          {summary.profile.map((pt, idx) => {
            const cx = toX(pt.distanceKm);
            const cy = toY(pt.altitude);
            const isSelected = pt.pointId !== undefined && pt.pointId === selectedPointId;
            const isHovered = idx === hoveredIdx;
            const dotColor =
              MARKER_STYLES[(pt.type as keyof typeof MARKER_STYLES) ?? 'pos']?.color ?? '#0284C7';
            return (
              <g
                key={`${pt.name}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredIdx(idx);
                  onHoverProfile?.({
                    distanceKm: pt.distanceKm,
                    lat: pt.lat,
                    lng: pt.lng,
                    altitude: pt.altitude,
                    name: pt.name,
                  });
                }}
                onClick={() => {
                  if (pt.pointId !== undefined) onSelectPoint?.(pt.pointId);
                }}
              >
                <circle cx={cx} cy={cy} r={14} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected || isHovered ? 6.5 : 4.5}
                  fill={isSelected ? '#EA580C' : dotColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#475569"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.distanceKm} km
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredPt && (
          <div className="mt-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs inline-flex flex-wrap items-center gap-3">
            <span className="font-bold">{hoveredPt.name}</span>
            <span className="font-mono tabular-nums">{hoveredPt.altitude} mdpl</span>
            <span className="font-mono tabular-nums">Jarak {hoveredPt.distanceKm} km</span>
            {hoveredPt.estMinutesFromPrev > 0 && (
              <span className="text-amber-300">
                +{formatDurationMinutes(hoveredPt.estMinutesFromPrev)} dari pos sebelumnya (kemiringan {hoveredPt.slopePct}%)
              </span>
            )}
          </div>
        )}
      </div>

      {/* Segment Breakdown Strip */}
      {summary.segments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
          {summary.segments.map((seg, idx) => (
            <div
              key={`${seg.fromName}-${seg.toName}-${idx}`}
              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col justify-between gap-1"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-900 leading-snug">
                  {idx + 1}. {seg.fromName} → {seg.toName}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase text-white shrink-0"
                  style={{ backgroundColor: SEGMENT_DIFFICULTY_COLORS[seg.difficulty] }}
                >
                  {seg.difficulty}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-mono tabular-nums">
                <span>{seg.distanceKm} km</span>
                <span>·</span>
                <span>+{seg.ascentM}m</span>
                <span>·</span>
                <span>{seg.slopePct}%</span>
                <span>·</span>
                <span className="font-sans font-semibold text-emerald-800">
                  {formatDurationMinutes(seg.estMinutes)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-500 flex items-center gap-1">
        <MountainIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        Estimasi waktu menggunakan pendekatan Naismith untuk jalur tropis dan dapat berubah sesuai cuaca &amp; kondisi fisik pendaki.
      </p>
    </div>
  );
};
