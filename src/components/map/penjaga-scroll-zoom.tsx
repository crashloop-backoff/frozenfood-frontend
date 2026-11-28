'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';

const emptySubscribe = () => () => {};

function useIsTouchDevice(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () =>
      Boolean(
        L.Browser.mobile ||
          (typeof window !== 'undefined' &&
            window.matchMedia?.('(pointer: coarse)').matches)
      ),
    () => false
  );
}

/**
 * Menonaktifkan scroll-wheel zoom pada peta secara default agar halaman tetap
 * mudah di-scroll tanpa "terjebak" zoom peta.
 * - Desktop: klik peta -> aktifkan scroll-zoom (pill petunjuk menghilang).
 *   Kursor keluar peta (mouseout) -> nonaktifkan kembali scroll-zoom.
 * - Perangkat sentuh / mobile: drag peta hanya aktif dengan 2 jari supaya
 *   scroll halaman 1 jari tetap berjalan lancar, dengan petunjuk 2 jari.
 */
export function PenjagaScrollZoom() {
  const map = useMap();
  const isTouch = useIsTouchDevice();
  const [aktif, setAktif] = useState(false);

  useEffect(() => {
    map.scrollWheelZoom.disable();

    const handleClick = () => {
      if (!isTouch) {
        map.scrollWheelZoom.enable();
        setAktif(true);
      }
    };

    const handleMouseOut = () => {
      map.scrollWheelZoom.disable();
      setAktif(false);
    };

    map.on('click', handleClick);
    map.on('mouseout', handleMouseOut);

    const container = map.getContainer();

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        map.dragging.enable();
        setAktif(true);
      } else {
        map.dragging.disable();
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        map.dragging.disable();
        setAktif(false);
      }
    };

    if (isTouch) {
      map.dragging.disable();
      container.addEventListener('touchstart', handleTouchStart, {
        passive: true,
      });
      container.addEventListener('touchend', handleTouchEnd, {
        passive: true,
      });
    }

    return () => {
      map.off('click', handleClick);
      map.off('mouseout', handleMouseOut);
      if (isTouch) {
        container.removeEventListener('touchstart', handleTouchStart);
        container.removeEventListener('touchend', handleTouchEnd);
      }
    };
  }, [map, isTouch]);

  if (aktif) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-7 left-1/2 -translate-x-1/2 z-[1000] max-w-[calc(100%-1.5rem)] rounded-full bg-[#171725]/85 px-3 py-1 text-xs font-medium text-white shadow-sm backdrop-blur-xs text-center truncate"
    >
      {isTouch
        ? 'Gunakan 2 jari untuk menggeser peta'
        : 'Klik peta untuk zoom dengan scroll'}
    </div>
  );
}

export default PenjagaScrollZoom;
