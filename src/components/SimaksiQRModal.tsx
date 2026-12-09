import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Clock, Download, Leaf, Printer, ShieldAlert, Users, X } from 'lucide-react';
import type { Booking, Mountain, Trail, TrailPoint } from '../types';
import { formatRupiah, formatTanggalID } from '../services/quota';
import { MOUNTAIN_EXTRAS } from '../services/mockData';
import { getOfflineSimaksiByBookingId, saveSimaksiForOffline } from '../services/offlineStore';

interface SimaksiQRModalProps {
  booking: Booking;
  mountain: Mountain;
  trail: Trail;
  trailPoints: TrailPoint[];
  onClose: () => void;
}

export const SimaksiQRModal: React.FC<SimaksiQRModalProps> = ({
  booking,
  mountain,
  trail,
  trailPoints,
  onClose,
}) => {
  const [savedOffline, setSavedOffline] = useState<boolean>(
    () => Boolean(getOfflineSimaksiByBookingId(booking.id))
  );

  const extras = MOUNTAIN_EXTRAS[mountain.id] ?? MOUNTAIN_EXTRAS[1];
  const qrPayload = JSON.stringify({
    code: booking.booking_code,
    mountain: mountain.name,
    trail: trail.name,
    start: booking.start_date,
    end: booking.end_date,
    deadline: booking.agreed_descent_deadline,
    count: booking.group_size,
    payment: booking.payment_status,
  });

  const handleSaveOffline = () => {
    saveSimaksiForOffline({
      booking,
      mountain,
      trail,
      trail_points: trailPoints,
    });
    setSavedOffline(true);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Simaksi Digital ${booking.booking_code}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl my-auto overflow-hidden">
        {/* Header */}
        <div className="bg-emerald-950 text-white px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-300">
              Surat Izin Masuk Kawasan Konservasi (Simaksi Digital)
            </p>
            <h3 className="text-xl font-display font-bold mt-0.5">{mountain.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Simaksi Digital"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors no-print"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Unduh simaksi dan peta sebelum naik, sinyal di jalur bisa tidak tersedia.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-5 items-center border border-slate-200 rounded-xl p-4 bg-slate-50">
            <div className="sm:col-span-2 flex flex-col items-center justify-center bg-white p-4 rounded-xl border border-slate-200">
              <QRCodeSVG value={qrPayload} size={148} level="M" />
              <p className="font-mono font-bold text-sm text-slate-900 mt-3 tracking-wider">
                {booking.booking_code}
              </p>
            </div>

            <div className="sm:col-span-3 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-600">Status Pembayaran</span>
                <span
                  className={`font-bold ${
                    booking.payment_status === 'lunas' ? 'text-emerald-800' : 'text-amber-700'
                  }`}
                >
                  {booking.payment_status === 'lunas' ? 'LUNAS' : booking.payment_status.toUpperCase()}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-600">Jalur Pendakian</span>
                <span className="font-semibold text-slate-900">{trail.name}</span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-600">Jadwal Naik – Turun</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatTanggalID(booking.start_date)} – {formatTanggalID(booking.end_date)}
                </span>
              </div>
              {booking.agreed_descent_deadline && (
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-600 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-orange-600" /> Batas Turun
                  </span>
                  <span className="font-mono font-bold text-orange-800 tabular-nums">
                    {booking.agreed_descent_deadline}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-600">Rombongan &amp; Pemandu</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {booking.group_size} Orang {booking.need_guide ? '· +Pemandu' : ''}
                </span>
              </div>
              {booking.trash_declaration && (
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-600 flex items-center gap-1">
                    <Leaf className="w-3.5 h-3.5 text-emerald-700" /> EcoTrack
                  </span>
                  <span className="font-semibold text-emerald-900">
                    {booking.trash_declaration.total_items_up} item naik · {booking.trash_declaration.eco_status}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Total Biaya</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatRupiah(booking.total_price)}
                </span>
              </div>
            </div>
          </div>

          {booking.climbers && booking.climbers.length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-800" />
                Daftar Anggota Rombongan
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Nama</th>
                      <th className="py-2 px-3">No. Identitas</th>
                      <th className="py-2 px-3">Usia</th>
                      <th className="py-2 px-3">Kontak Darurat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {booking.climbers.map((c, idx) => (
                      <tr key={c.id ?? idx}>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {c.name} {idx === 0 ? '(Ketua)' : ''}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                          {c.id_number}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-slate-700">{c.age} th</td>
                        <td className="py-2 px-3 font-mono text-slate-700">
                          {c.emergency_contact}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-200 rounded-xl p-3.5">
              <h5 className="font-bold text-slate-900 mb-1.5">Kontak Darurat Resmi</h5>
              <p className="text-slate-700">
                {extras.emergencyContacts.basecampName}:{' '}
                <span className="font-mono font-semibold">{extras.emergencyContacts.basecampPhone}</span>
              </p>
              <p className="text-slate-700 mt-1">
                {extras.emergencyContacts.sarName}:{' '}
                <span className="font-mono font-semibold">{extras.emergencyContacts.sarPhone}</span>
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3.5">
              <h5 className="font-bold text-slate-900 mb-1.5">SOP Inti Pendakian</h5>
              <ul className="space-y-1 text-slate-600 list-disc pl-4">
                {extras.sop.slice(0, 2).map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 no-print">
            <button
              type="button"
              onClick={handleSaveOffline}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
                savedOffline
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : 'bg-orange-600 text-white hover:bg-orange-700'
              }`}
            >
              {savedOffline ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Tersimpan untuk Offline
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Simpan untuk Offline
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              Cetak Simaksi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
