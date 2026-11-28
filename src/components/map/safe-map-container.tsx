'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  LeafletContext,
  type LeafletContextInterface,
  createLeafletContext,
} from '@react-leaflet/core';
import { Map as LeafletMap } from 'leaflet';
import type { MapContainerProps } from 'react-leaflet';

/**
 * Pengganti drop-in untuk MapContainer react-leaflet v5 yang aman terhadap
 * React 19 Strict Mode, React <Activity> (Next.js cacheComponents), dan Fast Refresh.
 *
 * MapContainer bawaan react-leaflet@5.0.0 membuat instance Leaflet di dalam ref callback
 * (terkunci ref) tetapi memanggil `map.remove()` di cleanup useEffect tanpa membuat ulang map.
 * Ketika Strict Mode atau <Activity> membersihkan efek lalu menjalankan ulang efek anak
 * (<TileLayer>, <Marker>, dll.), `map._panes` sudah kosong sehingga memicu:
 * `TypeError: Cannot read properties of undefined (reading 'appendChild')`.
 *
 * Di sini pembuatan dan pembersihan LeafletMap dibuat simetris di dalam useEffect sehingga
 * anak hanya terpasang pada instance map yang masih aktif.
 */
export const SafeMapContainer = forwardRef<LeafletMap | null, MapContainerProps>(
  function SafeMapContainer(
    {
      bounds,
      boundsOptions,
      center,
      children,
      className,
      id,
      placeholder,
      style,
      whenReady,
      zoom,
      ...options
    },
    forwardedRef
  ) {
    // Bekukan props kontainer seperti MapContainer asli agar re-render tidak menimpa
    // class runtime Leaflet (mis. `leaflet-container`, `leaflet-grab`).
    const [containerProps] = useState({ className, id, style });
    const [context, setContext] = useState<LeafletContextInterface | null>(null);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRemovedRef = useRef(false);
    const initConfigRef = useRef({
      bounds,
      boundsOptions,
      center,
      whenReady,
      zoom,
      options,
    });

    useImperativeHandle<LeafletMap | null, LeafletMap | null>(
      forwardedRef,
      () => context?.map ?? null,
      [context]
    );

    // Guard untuk React 19 <Activity> (hidden -> visible):
    // Jika map sudah dihapus saat hidden dan state null belum ter-render,
    // kosongkan context secara sinkron sebelum passive useEffect anak berjalan.
    useLayoutEffect(() => {
      if (mapRemovedRef.current) {
        setContext(null);
      }
    }, []);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const leafletContainer = container as HTMLDivElement & {
        _leaflet_id?: number;
      };
      if (leafletContainer._leaflet_id != null) {
        delete leafletContainer._leaflet_id;
        container.replaceChildren();
      }

      const cfg = initConfigRef.current;
      const map = new LeafletMap(container, cfg.options);

      if (cfg.center != null && cfg.zoom != null) {
        map.setView(cfg.center, cfg.zoom);
      } else if (cfg.bounds != null) {
        map.fitBounds(cfg.bounds, cfg.boundsOptions);
      }

      if (cfg.whenReady != null) {
        map.whenReady(cfg.whenReady);
      }

      mapRemovedRef.current = false;
      setContext(createLeafletContext(map));

      return () => {
        mapRemovedRef.current = true;
        setContext(null);
        map.remove();
      };
    }, []);

    const contents = context ? (
      <LeafletContext value={context}>{children}</LeafletContext>
    ) : (
      (placeholder ?? null)
    );

    return (
      <div {...containerProps} ref={containerRef}>
        {contents}
      </div>
    );
  }
);

export default SafeMapContainer;
