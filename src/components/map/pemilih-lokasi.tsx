'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, MapPin, Navigation } from 'lucide-react';
import { useIsClientMounted } from './use-client-mounted';

function PemilihLokasiLoading({
  heightClassName = 'h-[340px] sm:h-[400px]',
}: {
  heightClassName?: string;
}) {
  return (
    <div
      className={`${heightClassName} w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] animate-pulse flex items-center justify-center text-sm font-semibold text-[#5F6479]`}
    >
      Memuat peta pemilih lokasi...
    </div>
  );
}

const PemilihLokasiDynamic = dynamic(() => import('./pemilih-lokasi-inner'), {
  ssr: false,
  loading: () => <PemilihLokasiLoading />,
});

export interface PemilihLokasiProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  disabled?: boolean;
  heightClassName?: string;
}

function getFriendlyGeoError(err?: GeolocationPositionError): string {
  if (!err) {
    return 'Lokasi belum bisa dideteksi otomatis. Anda tetap bisa klik langsung titik alamat pada peta di bawah.';
  }
  switch (err.code) {
    case 1: // PERMISSION_DENIED
      return 'Izin akses lokasi ditolak browser. Aktifkan izin lokasi di pengaturan browser bila ingin pakai GPS, atau langsung klik titik rumah Anda pada peta di bawah.';
    case 2: // POSITION_UNAVAILABLE
      return 'Sinyal lokasi perangkat belum tersedia saat ini. Silakan klik langsung titik tujuan pada peta di bawah.';
    case 3: // TIMEOUT
      return 'Pencarian lokasi GPS terlalu lama. Silakan coba lagi atau klik langsung titik tujuan pada peta di bawah.';
    default:
      return 'Lokasi belum bisa dideteksi otomatis. Silakan klik langsung titik tujuan pada peta di bawah.';
  }
}

export function PemilihLokasi({
  latitude,
  longitude,
  onChange,
  disabled = false,
  heightClassName = 'h-[340px] sm:h-[400px]',
}: PemilihLokasiProps) {
  const isClientMounted = useIsClientMounted();
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const safeLat = Number.isFinite(latitude) ? latitude : -7.7925;
  const safeLng = Number.isFinite(longitude) ? longitude : 110.365;

  const handleUseCurrentLocation = () => {
    if (disabled) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        'Browser ini belum mendukung deteksi lokasi otomatis. Silakan klik langsung titik tujuan pada peta di bawah.'
      );
      return;
    }

    setIsLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        onChange(lat, lng);
        setIsLocating(false);
      },
      (err) => {
        setGeoError(getFriendlyGeoError(err));
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <p className="text-sm font-semibold text-[#171725] flex items-start sm:items-center gap-2">
          <MapPin className="w-4 h-4 text-[#4737FF] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Klik peta atau geser pin biru untuk menandai lokasi pengiriman
          </span>
        </p>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocating || disabled}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E7EFFF] hover:bg-[#D1CDFF] disabled:opacity-50 text-[#3529BF] text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed self-stretch sm:self-auto shrink-0"
        >
          <Navigation className="w-4 h-4 shrink-0" />
          <span>
            {isLocating ? 'Mencari lokasi...' : 'Gunakan lokasi saya'}
          </span>
        </button>
      </div>

      {geoError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#D97706]/40 bg-[#FEF3C7]/75 p-3.5 text-sm text-[#78350F] leading-relaxed"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#B45309]" />
          <div>
            <p className="font-bold text-[#92400E]">
              Lokasi otomatis belum aktif
            </p>
            <p className="mt-0.5">{geoError}</p>
          </div>
        </div>
      )}

      {isClientMounted ? (
        <PemilihLokasiDynamic
          latitude={safeLat}
          longitude={safeLng}
          onChange={(lat, lng) => {
            setGeoError(null);
            onChange(lat, lng);
          }}
          disabled={disabled}
          heightClassName={heightClassName}
        />
      ) : (
        <PemilihLokasiLoading heightClassName={heightClassName} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] px-3.5 py-2.5 text-xs text-[#4B5068]">
        <span>Koordinat pin saat ini</span>
        <span className="font-mono font-bold text-[#171725] tabular-nums">
          {safeLat.toFixed(6)}, {safeLng.toFixed(6)}
        </span>
      </div>
    </div>
  );
}

export default PemilihLokasi;
