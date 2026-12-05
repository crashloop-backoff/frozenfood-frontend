'use client';

import { useEffect } from 'react';

let activeScrollLockCount = 0;
let originalBodyOverflow = '';

/**
 * Mengunci scroll pada `document.body` saat drawer/modal terbuka dan
 * memulihkannya secara aman saat ditutup atau komponen unmount
 * (reference-counted agar aman untuk modal bertumpuk seperti ConfirmDialog di atas drawer).
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;

    if (activeScrollLockCount === 0) {
      originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeScrollLockCount += 1;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = originalBodyOverflow;
      }
    };
  }, [locked]);
}
