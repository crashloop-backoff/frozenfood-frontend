'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * Mengembalikan `true` hanya setelah komponen berjalan di sisi client (mounted),
 * aman terhadap SSR/prerendering Next.js tanpa memicu cascading setState di useEffect.
 */
export function useIsClientMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );
}
