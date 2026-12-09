'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  Snowflake,
  Zap,
} from 'lucide-react';
import { ProductCatalogResponse } from '@/types/api';
import { formatRupiah } from '@/lib/format';
import {
  formatGramLabel,
  resolveProductImageUrl,
} from '@/components/shop/product-card';
import { useReveal } from '@/hooks/use-reveal';

export interface FoodDealItem {
  product: ProductCatalogResponse;
  totalStock: number;
  stokClearance: number;
  displayStock: number;
  nearestExpDate: string | null;
  daysLeft: number | null;
  discountPct: number;
  originalPrice: number;
  discountedPrice: number;
}

export interface FoodDealsSectionProps {
  items: FoodDealItem[];
  hasRealPromo: boolean;
  nearestExpFormatted?: string | null;
  berakhirPada?: string | null;
  addedDealId: string | null;
  onAddDeal: (
    product: ProductCatalogResponse,
    discountedPrice: number,
    discountPct: number
  ) => void;
}

const DEALS_INTERVAL_MS = 5000;
const CRITICAL_STOCK_THRESHOLD = 10;

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function parseCountdown(targetMs: number, nowMs: number) {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return {
    ended: diffSec <= 0,
    hh: pad2(hours),
    mm: pad2(minutes),
    ss: pad2(seconds),
  };
}

function CountdownBadge({ berakhirPada }: { berakhirPada: string }) {
  const targetMs = useMemo(() => {
    const parsed = Date.parse(berakhirPada);
    return Number.isFinite(parsed) ? parsed : null;
  }, [berakhirPada]);

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (targetMs === null) return;
    const syncNow = () => setNowMs(Date.now());
    const raf = requestAnimationFrame(syncNow);
    const id = setInterval(syncNow, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [targetMs]);

  if (targetMs === null || nowMs === null) return null;
  const { ended, hh, mm, ss } = parseCountdown(targetMs, nowMs);
  if (ended) return null;

  return (
    <div
      aria-label={`Berakhir dalam ${hh} jam ${mm} menit ${ss} detik`}
      className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-white text-[var(--ff-accent-text)] text-xs font-bold tabular-nums shrink-0"
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="inline-flex items-center gap-0.5">
        <span key={`h-${hh}`} className="ff-digit-tick">
          {hh}
        </span>
        <span>:</span>
        <span key={`m-${mm}`} className="ff-digit-tick">
          {mm}
        </span>
        <span>:</span>
        <span key={`s-${ss}`} className="ff-digit-tick">
          {ss}
        </span>
      </span>
    </div>
  );
}

function DealProductImage({
  src,
  alt,
}: {
  src: string | null;
  alt: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (!showImage || !src) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--ff-bg)]">
        <Snowflake
          className="h-6 w-6 text-[var(--ff-text-tertiary)]"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="96px"
      unoptimized
      onError={() => setFailedSrc(src)}
      className="object-cover object-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none"
    />
  );
}

export default function FoodDealsSection({
  items,
  hasRealPromo,
  nearestExpFormatted,
  berakhirPada,
  addedDealId,
  onAddDeal,
}: FoodDealsSectionProps) {
  const { ref: revealRef, isRevealed } = useReveal<HTMLElement>();
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const touchResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isFocusPaused, setIsFocusPaused] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const minDaysLeft = useMemo(() => {
    let min: number | null = null;
    for (const item of items) {
      if (typeof item.daysLeft === 'number') {
        if (min === null || item.daysLeft < min) {
          min = item.daysLeft;
        }
      }
    }
    return min;
  }, [items]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setPrefersReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener('change', syncPreference);
    return () => mq.removeEventListener('change', syncPreference);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (touchResumeTimerRef.current) {
        clearTimeout(touchResumeTimerRef.current);
      }
    };
  }, []);

  const getStepWidth = useCallback((slider: HTMLDivElement) => {
    const firstCard = slider.firstElementChild as HTMLElement | null;
    if (firstCard && firstCard.offsetWidth > 0) {
      return firstCard.offsetWidth + 12;
    }
    return Math.max(260, Math.round(slider.clientWidth * 0.8));
  }, []);

  const scrollSlider = useCallback(
    (direction: 'left' | 'right') => {
      const slider = sliderRef.current;
      if (!slider) return;
      const step = getStepWidth(slider);
      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

      if (direction === 'right') {
        const isAtEnd =
          slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 20;
        if (isAtEnd) {
          slider.scrollTo({ left: 0, behavior });
        } else {
          slider.scrollBy({ left: step, behavior });
        }
      } else {
        const isAtStart = slider.scrollLeft <= 12;
        if (isAtStart) {
          slider.scrollTo({ left: slider.scrollWidth, behavior });
        } else {
          slider.scrollBy({ left: -step, behavior });
        }
      }
    },
    [getStepWidth, prefersReducedMotion]
  );

  const isAutoPaused =
    isUserPaused ||
    isHoverPaused ||
    isFocusPaused ||
    isTouchPaused ||
    isTabHidden ||
    prefersReducedMotion;

  useEffect(() => {
    if (isAutoPaused || items.length <= 1) return;
    const timer = setInterval(() => {
      const slider = sliderRef.current;
      if (!slider) return;
      if (slider.scrollWidth <= slider.clientWidth + 8) return;
      scrollSlider('right');
    }, DEALS_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [isAutoPaused, items.length, scrollSlider]);

  if (items.length === 0) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollSlider('left');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollSlider('right');
    }
  };

  const handleTouchStart = () => {
    if (touchResumeTimerRef.current) {
      clearTimeout(touchResumeTimerRef.current);
    }
    setIsTouchPaused(true);
  };

  const handleTouchEnd = () => {
    touchResumeTimerRef.current = setTimeout(() => {
      setIsTouchPaused(false);
    }, 1200);
  };

  const handleBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsFocusPaused(false);
    }
  };

  const hasExplicitEnd = Boolean(berakhirPada && !Number.isNaN(Date.parse(berakhirPada)));

  return (
    <section
      id="fefo-deals"
      ref={revealRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Flash Deals"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
      onFocusCapture={() => setIsFocusPaused(true)}
      onBlurCapture={handleBlurCapture}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      data-revealed={isRevealed ? 'true' : 'false'}
      className="ff-reveal ff-flash-ribbon scroll-mt-20 rounded-2xl p-3 lg:p-4 text-white space-y-3 min-w-0 focus:outline-none"
    >
      {/* Kepala Pita Satu Baris Ringkas */}
      <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-white text-[var(--ff-accent)] inline-flex items-center justify-center shrink-0 ff-zap-pulse"
          >
            <Zap className="w-4 h-4 fill-current" />
          </span>

          <h2 className="font-heading text-[16px] sm:text-[20px] font-bold leading-none text-white whitespace-nowrap shrink-0">
            Flash Deals
          </h2>

          <p className="hidden lg:block text-[13px] font-medium text-white/95 truncate">
            {hasRealPromo
              ? 'Harga turun karena batch mendekati kedaluwarsa. Stok terbatas.'
              : 'Batch suhu -18°C dengan sisa stok terbatas siap kirim hari ini.'}
          </p>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {hasExplicitEnd && berakhirPada ? (
            <CountdownBadge berakhirPada={berakhirPada} />
          ) : (nearestExpFormatted || minDaysLeft !== null) ? (
            <div className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 h-7 sm:h-8 rounded-full bg-white text-[var(--ff-accent-text)] text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap shrink-0">
              {nearestExpFormatted && (
                <span className="hidden md:inline">
                  Berlaku sampai {nearestExpFormatted}
                </span>
              )}
              {nearestExpFormatted && minDaysLeft !== null && (
                <span className="hidden md:inline" aria-hidden="true">
                  ·
                </span>
              )}
              {minDaysLeft !== null && (
                <span>
                  {minDaysLeft === 0
                    ? 'Hari terakhir'
                    : `Sisa ${minDaysLeft} hari`}
                </span>
              )}
            </div>
          ) : null}

          {items.length > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsUserPaused((prev) => !prev)}
                aria-pressed={isUserPaused}
                aria-label={
                  isUserPaused || prefersReducedMotion
                    ? 'Putar geser otomatis Flash Deals'
                    : 'Jeda geser otomatis Flash Deals'
                }
                className="w-7 h-7 sm:w-auto sm:h-8 sm:px-2.5 rounded-lg bg-black/20 hover:bg-black/30 border border-white/25 inline-flex items-center justify-center gap-1 text-white text-xs font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {isUserPaused || prefersReducedMotion ? (
                  <>
                    <Play className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Putar</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Jeda</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => scrollSlider('left')}
                aria-label="Geser Flash Deals ke kiri"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-black/20 hover:bg-black/30 border border-white/25 inline-flex items-center justify-center text-white active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => scrollSlider('right')}
                aria-label="Geser Flash Deals ke kanan"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-black/20 hover:bg-black/30 border border-white/25 inline-flex items-center justify-center text-white active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Rel Carousel Kartu Horizontal Kompak (maks tinggi kartu 132px) */}
      <div
        ref={sliderRef}
        aria-live={isAutoPaused ? 'polite' : 'off'}
        className="flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map(
          (
            {
              product,
              totalStock,
              stokClearance,
              displayStock,
              discountPct,
              originalPrice,
              discountedPrice,
            },
            idx
          ) => {
            const isAdded = addedDealId === product.idProduk;
            const imgUrl = resolveProductImageUrl(product.gambar);
            const hasValidWeight =
              Number.isFinite(Number(product.berat)) &&
              Number(product.berat) > 0;
            const hasItemPromo =
              discountPct > 0 && originalPrice > discountedPrice;
            const effectiveDiscountPct =
              discountPct > 0
                ? discountPct
                : originalPrice > discountedPrice && originalPrice > 0
                  ? Math.round(
                      ((originalPrice - discountedPrice) / originalPrice) * 100
                    )
                  : 0;
            const isCriticalStock =
              displayStock > 0 && displayStock <= CRITICAL_STOCK_THRESHOLD;

            const hasUsedRatio =
              stokClearance > 0 && totalStock > stokClearance;
            const usedStock = hasUsedRatio ? totalStock - stokClearance : 0;
            const progressPercent = hasUsedRatio
              ? Math.max(10, Math.round((usedStock / totalStock) * 100))
              : isCriticalStock
                ? Math.min(92, Math.max(68, 100 - displayStock * 3))
                : Math.min(88, Math.max(18, 100 - displayStock));

            return (
              <article
                key={product.idProduk}
                style={{ '--i': Math.min(idx, 8) } as React.CSSProperties}
                data-revealed={isRevealed ? 'true' : 'false'}
                className="ff-deal-sheen group w-[80%] md:w-[calc((100%-0.75rem)/2)] lg:w-[calc((100%-1.5rem)/3)] xl:w-[calc((100%-2.25rem)/4)] shrink-0 snap-start h-[132px] max-h-[132px] rounded-[12px] bg-[var(--ff-surface)] text-[var(--ff-text-primary)] py-2 px-2.5 shadow-xs hover:shadow-sm motion-safe:hover:-translate-y-0.5 transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none flex items-center gap-2.5"
              >
                {/* Gambar Persegi 88-92px di Kiri */}
                <Link
                  href={`/products/${product.idProduk}`}
                  className="relative w-[88px] h-[88px] sm:w-[92px] sm:h-[92px] xl:w-[88px] xl:h-[88px] rounded-[10px] overflow-hidden bg-[var(--ff-bg)] shrink-0 block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <DealProductImage
                    key={`${product.idProduk}-${imgUrl ?? 'none'}`}
                    src={imgUrl}
                    alt={product.namaProduk}
                  />
                  {effectiveDiscountPct > 0 && (
                    <span className="ff-discount-pop absolute top-1 left-1 h-5 px-1.5 rounded-full bg-[var(--ff-accent)] text-white text-[12px] font-bold leading-none inline-flex items-center justify-center tabular-nums pointer-events-none">
                      -{effectiveDiscountPct}%
                    </span>
                  )}
                </Link>

                {/* Konten Kanan Kompak (pas di dalam 116px tinggi dalam) */}
                <div className="flex-1 min-w-0 h-full flex flex-col justify-between gap-0.5">
                  <h3 className="font-heading text-[14px] font-semibold leading-[1.12] text-[var(--ff-text-primary)] line-clamp-2">
                    <Link
                      href={`/products/${product.idProduk}`}
                      className="hover:text-[var(--ff-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)] rounded"
                    >
                      {product.namaProduk}
                    </Link>
                  </h3>

                  {/* Harga + Berat */}
                  <div className="flex items-baseline justify-between gap-1 min-w-0 tabular-nums">
                    <div className="flex items-baseline gap-1 min-w-0 truncate">
                      <span className="text-[18px] font-bold leading-none text-[var(--ff-accent-text)]">
                        {formatRupiah(discountedPrice)}
                      </span>
                      {hasItemPromo && (
                        <span className="text-[12px] leading-none text-[var(--ff-text-tertiary)] line-through truncate">
                          {formatRupiah(originalPrice)}
                        </span>
                      )}
                    </div>
                    {hasValidWeight && (
                      <span className="text-[12px] leading-none text-[var(--ff-text-tertiary)] shrink-0">
                        {formatGramLabel(product.berat)}
                      </span>
                    )}
                  </div>

                  {/* Batang Stok 4px + Label */}
                  {displayStock > 0 && (
                    <div className="space-y-0.5 min-w-0">
                      <div className="w-full h-1 rounded-full bg-[var(--ff-accent-soft)] overflow-hidden">
                        <div
                          className={`ff-stock-fill h-full rounded-full ${
                            isCriticalStock
                              ? 'bg-[var(--ff-danger)]'
                              : 'bg-[var(--ff-accent)]'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                      <p
                        className={`text-[12px] leading-none tabular-nums truncate ${
                          isCriticalStock
                            ? 'font-semibold text-[var(--ff-danger-text)]'
                            : 'font-medium text-[var(--ff-text-secondary)]'
                        }`}
                      >
                        {isCriticalStock
                          ? `Hampir habis · Sisa ${displayStock} pack`
                          : `Sisa ${displayStock} pack`}
                      </p>
                    </div>
                  )}

                  {/* Tombol Tambah Oranye Solid 36px */}
                  <button
                    type="button"
                    onClick={() =>
                      onAddDeal(product, discountedPrice, effectiveDiscountPct)
                    }
                    aria-label={`Tambah ${product.namaProduk} ke keranjang`}
                    className={`w-full h-9 px-3 rounded-[8px] text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)] ${
                      isAdded
                        ? 'bg-[var(--ff-success-text)] text-white'
                        : 'bg-[var(--ff-accent)] hover:bg-[var(--ff-accent-hover)] text-white'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Ditambahkan</span>
                      </>
                    ) : (
                      <span>Tambah</span>
                    )}
                  </button>
                </div>
              </article>
            );
          }
        )}
      </div>
    </section>
  );
}
