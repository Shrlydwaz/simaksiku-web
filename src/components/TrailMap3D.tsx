import React from 'react';
import { Mountain } from 'lucide-react';
import type { Trail, TrailPoint } from '../types';

interface TrailMap3DProps {
  mountainId?: number;
  mountainName?: string;
  trails?: Trail[];
  trailPoints?: TrailPoint[];
  initialTrailId?: number | 'all';
  selectedPointId?: number | null;
  syncedCursor?: { lat: number; lng: number; altitude: number; name: string } | null;
  onSelectPoint?: (point: TrailPoint, trailName: string, distanceKm: number) => void;
  hideWrapperHeader?: boolean;
}

export const TrailMap3D: React.FC<TrailMap3DProps> = ({ mountainName }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
      <Mountain className="w-9 h-9 text-emerald-800 mx-auto mb-2" />
      <h3 className="text-sm font-bold text-slate-900">
        Tampilan 3D Dinonaktifkan {mountainName ? `(${mountainName})` : ''}
      </h3>
      <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
        Gunakan Peta 2D Topografi Asli / OpenStreetMap dan grafik profil elevasi agar aplikasi tetap ringan dan cepat.
      </p>
    </div>
  );
};