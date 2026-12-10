'use client';

import { useEffect, useRef, useState } from 'react';

export interface UseRevealOptions {
  threshold?: number;
  rootMargin?: string;
}

/**
 * Mengamati kemunculan elemen satu kali menggunakan IntersectionObserver
 * untuk animasi fade-up halus berbasis CSS (.ff-reveal).
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseRevealOptions = {}
) {
  const { threshold = 0.01, rootMargin = '0px 0px 60px 0px' } = options;
  const ref = useRef<T | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || isRevealed) return;

    const alreadyInOrAboveView =
      typeof window !== 'undefined' &&
      el.getBoundingClientRect().top <= window.innerHeight + 60;

    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      alreadyInOrAboveView ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      const raf = requestAnimationFrame(() => setIsRevealed(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting ||
            entry.boundingClientRect.top <= window.innerHeight + 60
          ) {
            setIsRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [isRevealed, threshold, rootMargin]);

  return { ref, isRevealed };
}
