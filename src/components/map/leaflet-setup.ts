'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import L from 'leaflet';

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const DEFAULT_PIN_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40">
    <path d="M14 1C6.82 1 1 6.82 1 14c0 9.75 13 24.5 13 24.5S27 23.75 27 14C27 6.82 21.18 1 14 1z" fill="#4737FF" stroke="#FFFFFF" stroke-width="2"/>
    <circle cx="14" cy="14" r="5" fill="#FFFFFF"/>
  </svg>`
);

let defaultIconFixed = false;

/**
 * Memperbaiki ikon marker bawaan Leaflet agar tidak bergantung pada deteksi
 * path relatif CSS yang rentan rusak di bundler (Next.js / Turbopack).
 */
export function ensureLeafletDefaultIcons(): void {
  if (defaultIconFixed || typeof window === 'undefined') return;
  defaultIconFixed = true;

  delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconUrl: `data:image/svg+xml;charset=utf-8,${DEFAULT_PIN_SVG}`,
    iconRetinaUrl: `data:image/svg+xml;charset=utf-8,${DEFAULT_PIN_SVG}`,
    shadowUrl: '',
    iconSize: [28, 40],
    iconAnchor: [14, 40],
    popupAnchor: [0, -36],
    shadowSize: [0, 0],
  });
}

export function createStoreIcon(): L.DivIcon {
  return L.divIcon({
    className: 'lezzat-store-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:56px;height:32px;padding:0 10px;border-radius:9999px;background:#101018;color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(16,16,24,0.35);font-weight:800;font-size:12px;letter-spacing:0.04em;line-height:1;">TOKO</div>`,
    iconSize: [56, 32],
    iconAnchor: [28, 16],
    popupAnchor: [0, -18],
  });
}

export function createNumberedStopIcon(urutan: number): L.DivIcon {
  return L.divIcon({
    className: 'lezzat-stop-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#C2410C;color:#ffffff;border:3px solid #ffffff;box-shadow:0 4px 10px rgba(194,65,12,0.38);font-weight:800;font-size:13px;">${urutan}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

interface LeafletDomElement extends HTMLElement {
  _leaflet_id?: number;
}

interface InternalLeafletMap extends L.Map {
  _container?: LeafletDomElement;
  _containerId?: number;
  _mapPane?: HTMLElement;
  __lezzatGuarded?: boolean;
  __lezzatRemoved?: boolean;
}

function clearElementLeafletId(el: Element | null | undefined): void {
  if (!el) return;
  const domEl = el as LeafletDomElement;
  if ('_leaflet_id' in domEl) {
    try {
      delete domEl._leaflet_id;
    } catch {
      domEl._leaflet_id = undefined;
    }
  }
}

/**
 * Mengecek apakah instance L.Map masih aktif (belum di-remove dan pane masih utuh).
 */
export function isLeafletMapAlive(map: L.Map | null | undefined): boolean {
  if (!map) return false;
  const internal = map as InternalLeafletMap;
  return !internal.__lezzatRemoved && Boolean(internal._mapPane);
}

/**
 * Menjaga instance L.Map agar:
 * 1. `map.remove()` bersifat idempoten dan tidak pernah melempar
 *    "Map container is being reused by another instance" akibat double-remove
 *    saat React Strict Mode / Next.js HMR / Activity cleanup.
 * 2. `map.addLayer()` & `map.removeLayer()` menjadi no-op aman jika map sudah
 *    dihancurkan, mencegah crash `appendChild` pada `<TileLayer>` / `<Marker>`.
 */
export function guardLeafletMapInstance(map: L.Map): void {
  const internal = map as InternalLeafletMap;
  if (internal.__lezzatGuarded) return;
  internal.__lezzatGuarded = true;

  const originalRemove = map.remove.bind(map);
  const originalAddLayer = map.addLayer.bind(map);
  const originalRemoveLayer = map.removeLayer.bind(map);

  map.addLayer = function safeAddLayer(layer: L.Layer): L.Map {
    if (internal.__lezzatRemoved || !internal._mapPane) {
      return map;
    }
    return originalAddLayer(layer);
  };

  map.removeLayer = function safeRemoveLayer(layer: L.Layer): L.Map {
    if (internal.__lezzatRemoved || !internal._mapPane) {
      return map;
    }
    return originalRemoveLayer(layer);
  };

  map.remove = function safeRemove(): L.Map {
    const container =
      internal._container ??
      (map.getContainer?.() as LeafletDomElement | undefined);

    if (internal.__lezzatRemoved) {
      clearElementLeafletId(container);
      return map;
    }

    internal.__lezzatRemoved = true;

    try {
      if (
        container &&
        internal._containerId !== undefined &&
        container._leaflet_id !== internal._containerId
      ) {
        container._leaflet_id = internal._containerId;
      }
      return originalRemove();
    } catch {
      return map;
    } finally {
      clearElementLeafletId(container);
    }
  };
}

/**
 * Membersihkan properti `_leaflet_id` yang tertinggal pada wrapper dan elemen
 * `.leaflet-container` di dalamnya setelah instance dihancurkan atau sebelum mount baru.
 */
export function scrubLeafletContainerDom(
  wrapperEl: HTMLElement | null | undefined
): void {
  if (!wrapperEl) return;
  clearElementLeafletId(wrapperEl);
  const containers = wrapperEl.querySelectorAll('.leaflet-container');
  containers.forEach((node) => {
    clearElementLeafletId(node);
  });
}

export function cleanupLeafletMapInstance(
  map: L.Map | null | undefined,
  wrapperEl: HTMLElement | null | undefined
): void {
  if (map) {
    guardLeafletMapInstance(map);
    map.remove();
  }
  scrubLeafletContainerDom(wrapperEl);
}

interface LeafletMountStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string | null;
  getServerSnapshot: () => null;
  activate: () => void;
  deactivate: () => void;
}

let globalLeafletMountSeq = 0;

function createLeafletMountStore(): LeafletMountStore {
  let currentKey: string | null = null;
  const listeners = new Set<() => void>();

  const emit = () => {
    listeners.forEach((listener) => listener());
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return currentKey;
    },
    getServerSnapshot() {
      return null;
    },
    activate() {
      if (currentKey === null) {
        globalLeafletMountSeq += 1;
        currentKey = `leaflet-map-${globalLeafletMountSeq}`;
        emit();
      }
    },
    deactivate() {
      if (currentKey !== null) {
        currentKey = null;
        emit();
      }
    },
  };
}

/**
 * Hook lifecycle aman untuk `<MapContainer>` pada React 19 Strict Mode,
 * Next.js HMR, dan Next.js 16 Cache Components (`<Activity>` hide/show).
 * Menghasilkan `mapKey` unik per siklus mount aktif dan membersihkan instance
 * Leaflet serta `_leaflet_id` secara tuntas sebelum unmount/remount.
 */
export function useSafeLeafletContainer() {
  const [store] = useState(createLeafletMountStore);
  const mapKey = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot
  );

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const handleMapRef = useCallback((map: L.Map | null) => {
    if (map) {
      guardLeafletMapInstance(map);
      mapInstanceRef.current = map;
    }
  }, []);

  const handleMapReady = useCallback(function onLeafletReady(
    this: L.Map | void,
    ...args: unknown[]
  ) {
    const eventLike = args[0] as { target?: L.Map } | undefined;
    const candidate =
      eventLike?.target instanceof L.Map
        ? eventLike.target
        : this instanceof L.Map
          ? this
          : null;
    if (candidate) {
      guardLeafletMapInstance(candidate);
      mapInstanceRef.current = candidate;
    }
  }, []);

  useLayoutEffect(() => {
    const wrapperNode = wrapperRef.current;
    scrubLeafletContainerDom(wrapperNode);
    store.activate();

    return () => {
      cleanupLeafletMapInstance(mapInstanceRef.current, wrapperNode);
      mapInstanceRef.current = null;
      store.deactivate();
    };
  }, [store]);

  return {
    mapKey,
    wrapperRef,
    handleMapRef,
    handleMapReady,
  };
}
