'use client';

import React, { useEffect, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet';
import { SafeMapContainer } from './safe-map-container';
import { GarisRute, KoordinatTitik, StopKurir } from '@/types/api';
import { BRAND_NAME } from '@/lib/brand';
import { formatWaktuSingkat } from '@/lib/utils';
import {
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  createNumberedStopIcon,
  createStoreIcon,
  ensureLeafletDefaultIcons,
  isLeafletMapAlive,
} from './leaflet-setup';
import {
  DEFAULT_FIT_OPTIONS,
  TombolTampilanAwal,
} from './tombol-tampilan-awal';
import { PenjagaScrollZoom } from './penjaga-scroll-zoom';

export interface PetaRuteProps {
  toko: KoordinatTitik;
  stops: StopKurir[];
  garisRute: GarisRute | null;
  sumberRute: 'RUTE_ASLI' | 'PERKIRAAN';
  tampilkanGarisPerkiraan?: boolean;
  className?: string;
}

const SINGLE_POINT_ZOOM = 15;

function FitBoundsHelper({
  bounds,
  singlePoint,
}: {
  bounds?: L.LatLngBounds;
  singlePoint?: [number, number];
}) {
  const map = useMap();

  useEffect(() => {
    if (!isLeafletMapAlive(map)) return;
    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, { ...DEFAULT_FIT_OPTIONS, animate: false });
      return;
    }
    if (singlePoint) {
      map.setView(singlePoint, SINGLE_POINT_ZOOM, { animate: false });
    }
  }, [map, bounds, singlePoint]);

  return null;
}

export default function PetaRuteInner({
  toko,
  stops,
  garisRute,
  sumberRute,
  tampilkanGarisPerkiraan = false,
  className = 'h-[420px] w-full',
}: PetaRuteProps) {
  ensureLeafletDefaultIcons();

  const storeIcon = useMemo(() => createStoreIcon(), []);

  // GeoJSON memakai urutan [lng, lat] -> wajib dibalik menjadi [lat, lng] untuk Leaflet.
  const polylinePositions = useMemo<[number, number][]>(() => {
    if (
      (!tampilkanGarisPerkiraan && sumberRute !== 'RUTE_ASLI') ||
      !garisRute ||
      garisRute.type !== 'LineString' ||
      !Array.isArray(garisRute.coordinates)
    ) {
      return [];
    }
    const coords = garisRute.coordinates
      .filter(
        (coord): coord is [number, number] =>
          Array.isArray(coord) &&
          coord.length >= 2 &&
          typeof coord[0] === 'number' &&
          typeof coord[1] === 'number' &&
          Number.isFinite(coord[0]) &&
          Number.isFinite(coord[1])
      )
      .map<[number, number]>(([lng, lat]) => [lat, lng]);
    return coords.length >= 2 ? coords : [];
  }, [garisRute, sumberRute, tampilkanGarisPerkiraan]);

  // Garis lurus putus-putus pulang-pergi saat geometri jalan belum tersedia
  const fallbackPolylinePositions = useMemo<[number, number][]>(() => {
    if (
      !tampilkanGarisPerkiraan ||
      polylinePositions.length >= 2 ||
      stops.length === 0
    ) {
      return [];
    }
    const pts: [number, number][] = [[toko.latitude, toko.longitude]];
    for (const s of stops) {
      pts.push([s.latitude, s.longitude]);
    }
    pts.push([toko.latitude, toko.longitude]);
    return pts;
  }, [
    tampilkanGarisPerkiraan,
    polylinePositions.length,
    stops,
    toko.latitude,
    toko.longitude,
  ]);

  const initialView = useMemo(() => {
    const pts: [number, number][] = [[toko.latitude, toko.longitude]];
    for (const s of stops) {
      pts.push([s.latitude, s.longitude]);
    }
    for (const pt of polylinePositions) {
      pts.push(pt);
    }

    if (pts.length <= 1) {
      return {
        bounds: undefined as L.LatLngBounds | undefined,
        singlePoint: [toko.latitude, toko.longitude] as [number, number],
      };
    }

    const computed = L.latLngBounds(pts);
    if (
      !computed.isValid() ||
      computed.getSouthWest().equals(computed.getNorthEast())
    ) {
      return {
        bounds: undefined as L.LatLngBounds | undefined,
        singlePoint: pts[0],
      };
    }

    return {
      bounds: computed,
      singlePoint: undefined as [number, number] | undefined,
    };
  }, [toko.latitude, toko.longitude, stops, polylinePositions]);

  const tokoCoords = useMemo<[number, number]>(
    () => [toko.latitude, toko.longitude],
    [toko.latitude, toko.longitude]
  );

  return (
    <div
      className={`relative z-0 isolate overflow-hidden rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] ${className}`}
    >
      <SafeMapContainer
        center={tokoCoords}
        zoom={13}
        scrollWheelZoom={false}
        className="relative z-0 rounded-xl h-full w-full"
      >
        <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />

        <PenjagaScrollZoom />

        <FitBoundsHelper
          bounds={initialView.bounds}
          singlePoint={initialView.singlePoint}
        />

        <TombolTampilanAwal
          bounds={initialView.bounds}
          center={initialView.singlePoint}
          fitOptions={DEFAULT_FIT_OPTIONS}
          singlePointZoom={SINGLE_POINT_ZOOM}
          fokusToko={tokoCoords}
        />

        {/* Marker Toko */}
        <Marker position={tokoCoords} icon={storeIcon}>
          <Popup>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-[#171725]">Toko {BRAND_NAME}</p>
              <p className="text-[#4B5068]">Titik berangkat &amp; pulang kurir</p>
            </div>
          </Popup>
        </Marker>

        {/* Marker Bernomor untuk Setiap Titik Antar */}
        {stops.map((stop) => (
          <Marker
            key={stop.idDelivery}
            position={[stop.latitude, stop.longitude]}
            icon={createNumberedStopIcon(stop.urutan)}
          >
            <Popup>
              <div className="text-xs space-y-1 max-w-[220px]">
                <p className="font-extrabold text-[#C2410C]">
                  Titik #{stop.urutan} • Pesanan #{stop.idOrder.slice(0, 8)}
                </p>
                <p className="text-[#171725] font-medium leading-snug">
                  {stop.alamatTujuan}
                </p>
                <p className="text-[#4B5068] tabular-nums">
                  Jarak: <strong>{stop.jarakDariSebelumnyaKm} km</strong> • Tiba:{' '}
                  <strong>{formatWaktuSingkat(stop.estimasiTiba)}</strong> (+
                  {stop.menitDariBerangkat} mnt)
                </p>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Polyline Rute Asli OSRM */}
        {polylinePositions.length >= 2 && (
          <Polyline
            positions={polylinePositions}
            pathOptions={{
              color: '#4737FF',
              weight: 4,
              opacity: 0.88,
            }}
          />
        )}

        {/* Garis Putus-Putus Perkiraan saat geometri jalan belum tersedia */}
        {fallbackPolylinePositions.length >= 2 && (
          <Polyline
            positions={fallbackPolylinePositions}
            pathOptions={{
              color: '#64748B',
              weight: 3,
              opacity: 0.85,
              dashArray: '8 8',
            }}
          />
        )}
      </SafeMapContainer>

      {/* Dipindah ke kiri atas agar tidak menabrak pill instruksi bawah di layar 375px */}
      {fallbackPolylinePositions.length >= 2 && (
        <div className="pointer-events-none absolute top-3 left-12 z-[1000] max-w-[calc(100%-7.5rem)] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-[#171725] shadow-sm backdrop-blur-xs">
          <span
            aria-hidden="true"
            className="inline-block w-4 shrink-0 border-t-2 border-dashed border-[#64748B]"
          />
          <span className="truncate">
            Garis perkiraan
            <span className="hidden sm:inline"> (bukan rute jalan)</span>
          </span>
        </div>
      )}
    </div>
  );
}
