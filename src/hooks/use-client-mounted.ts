'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * Mengembalikan `true` hanya setelah komponen berjalan di sisi client (mounted),
 * aman dari hydration mismatch Next.js tanpa memicu setState di dalam useEffect.
 */
export function useClientMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );
}
