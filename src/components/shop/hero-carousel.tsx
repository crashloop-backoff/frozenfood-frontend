'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Snowflake,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Pause,
  Play,
} from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { formatRupiah } from '@/lib/format';
import {
  extractProductPromo,
  resolveProductImageUrl,
} from '@/components/shop/product-card';

interface HeroCarouselProps {
  featuredProducts?: ProductCatalogResponse[];
}

interface HeroSlide {
  id: number;
  eyebrow: string;
  title: string;
  desc: string;
  ctaText: string;
  ctaHref: string;
  secondaryText: string;
  secondaryHref: string;
}

const SLIDE_INTERVAL_MS = 6000;

const SLIDES: HeroSlide[] = [
  {
    id: 1,
    eyebrow: BRAND_NAME,
    title: 'Makanan beku -18°C, siap kirim di Yogyakarta',
    desc: 'Pilihan bahan beku untuk rumah tangga dan mitra kuliner dengan rotasi stok terpantau serta gratis ongkir hingga 5 km.',
    ctaText: 'Belanja katalog',
    ctaHref: '#katalog',
    secondaryText: 'Pesanan saya',
    secondaryHref: '/orders',
  },
  {
    id: 2,
    eyebrow: 'Mitra usaha dan reseller',
    title: 'Pasokan grosir untuk resto, kafe, dan katering',
    desc: 'Harga grosir bertingkat otomatis untuk akun Mitra Bisnis (B2B), lengkap dengan nota PDF resmi.',
    ctaText: 'Daftar mitra usaha',
    ctaHref: '/register',
    secondaryText: 'Masuk akun mitra',
    secondaryHref: '/login',
  },
  {
    id: 3,
    eyebrow: 'Pengiriman rantai dingin',
    title: 'Pesan sebelum 15.00 WIB, dikirim hari yang sama',
    desc: 'Ongkir transparan hingga radius 50 km dalam cooler box berinsulasi pada jam operasional 09.00–21.00 WIB.',
    ctaText: 'Lihat keranjang',
    ctaHref: '/cart',
    secondaryText: 'Lacak pengiriman',
    secondaryHref: '/orders',
  },
  {
    id: 4,
    eyebrow: 'Rotasi stok FEFO',
    title: 'Stok beku dipantau berdasarkan masa kedaluwarsa',
    desc: 'Setiap pesanan dipilihkan dari stok segar yang diawasi berkala di ruang penyimpanan bersuhu -18°C.',
    ctaText: 'Belanja katalog',
    ctaHref: '#katalog',
    secondaryText: 'Profil akun',
    secondaryHref: '/profile',
  },
];

function formatSlideNumber(num: number): string {
  return String(num).padStart(2, '0');
}

export default function HeroCarousel({
  featuredProducts = [],
}: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<'next' | 'prev'>('next');
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isFocusPaused, setIsFocusPaused] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const productsWithImages = useMemo(
    () => featuredProducts.filter((p) => Boolean(p.gambar)),
    [featuredProducts]
  );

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

  const isAutoSlidePaused =
    isUserPaused ||
    isHoverPaused ||
    isFocusPaused ||
    isTouchPaused ||
    isTabHidden ||
    prefersReducedMotion;

  const goToSlide = useCallback((nextIdx: number, direction: 'next' | 'prev') => {
    setSlideDirection(direction);
    setActiveIndex(nextIdx);
  }, []);

  const handlePrev = useCallback(() => {
    setSlideDirection('prev');
    setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  const handleNext = useCallback(() => {
    setSlideDirection('next');
    setActiveIndex((prev) => (prev + 1) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (isAutoSlidePaused) return;
    const timer = setInterval(() => {
      setSlideDirection('next');
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isAutoSlidePaused]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (touchResumeTimerRef.current) {
      clearTimeout(touchResumeTimerRef.current);
    }
    setIsTouchPaused(true);
    const touch = e.touches[0];
    if (touch) {
      touchStartXRef.current = touch.clientX;
      touchStartYRef.current = touch.clientY;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    const touch = e.changedTouches[0];

    if (startX !== null && startY !== null && touch) {
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          handleNext();
        } else {
          handlePrev();
        }
      }
    }

    touchStartXRef.current = null;
    touchStartYRef.current = null;
    touchResumeTimerRef.current = setTimeout(() => {
      setIsTouchPaused(false);
    }, 800);
  };

  const handleFocusCapture = () => {
    setIsFocusPaused(true);
  };

  const handleBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsFocusPaused(false);
    }
  };

  return (
    <section
      id="hero-banner"
      role="region"
      aria-roledescription="carousel"
      aria-label={`Sorotan utama ${BRAND_NAME}`}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="ff-hero-enter ff-hero-gradient rounded-2xl text-white overflow-hidden shadow-sm focus:outline-none"
    >
      <div className="p-6 sm:p-8 lg:p-10">
        {/* Stack semua slide dalam satu CSS grid agar tinggi stabil tanpa layout shift */}
        <div
          aria-live={isAutoSlidePaused ? 'polite' : 'off'}
          className="grid"
        >
          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const matchedProduct =
              productsWithImages[
                idx % Math.max(1, productsWithImages.length)
              ] ||
              featuredProducts[idx % Math.max(1, featuredProducts.length)] ||
              null;

            const resolvedImg = matchedProduct
              ? resolveProductImageUrl(matchedProduct.gambar)
              : null;
            const showProductImg =
              Boolean(resolvedImg) && !failedImages[resolvedImg as string];
            const promoInfo = matchedProduct
              ? extractProductPromo(matchedProduct)
              : null;

            const inactiveOffsetClass = prefersReducedMotion
              ? 'translate-x-0'
              : slideDirection === 'next'
                ? 'translate-x-4'
                : '-translate-x-4';

            return (
              <div
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`Slide ${idx + 1} dari ${SLIDES.length}: ${slide.title}`}
                aria-hidden={!isActive}
                className={`col-start-1 row-start-1 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center ${
                  prefersReducedMotion
                    ? 'transition-none'
                    : 'transition-[opacity,transform] duration-450 ease-[cubic-bezier(0.22,1,0.36,1)]'
                } ${
                  isActive
                    ? 'opacity-100 translate-x-0 z-10'
                    : `opacity-0 ${inactiveOffsetClass} pointer-events-none select-none z-0`
                }`}
              >
                {/* Kolom Kiri (Desktop) / Bawah (Mobile): Teks Putih */}
                <div className="lg:col-span-7 order-last lg:order-first min-w-0 space-y-4 sm:space-y-5">
                  <div className="space-y-2.5 sm:space-y-3">
                    <p className="text-[13px] sm:text-sm font-medium text-white/85">
                      {slide.eyebrow}
                    </p>

                    {idx === 0 ? (
                      <h1 className="font-heading text-[clamp(1.5rem,3.1vw,2.65rem)] font-bold tracking-[-0.02em] leading-[1.12] text-white">
                        {slide.title}
                      </h1>
                    ) : (
                      <h2 className="font-heading text-[clamp(1.5rem,3.1vw,2.65rem)] font-bold tracking-[-0.02em] leading-[1.12] text-white">
                        {slide.title}
                      </h2>
                    )}

                    <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-xl">
                      {slide.desc}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    {slide.ctaHref.startsWith('#') ? (
                      <a
                        href={slide.ctaHref}
                        tabIndex={isActive ? 0 : -1}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-white hover:bg-white/92 text-[var(--ff-primary)] text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <span>{slide.ctaText}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <Link
                        href={slide.ctaHref}
                        tabIndex={isActive ? 0 : -1}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-white hover:bg-white/92 text-[var(--ff-primary)] text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <span>{slide.ctaText}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </Link>
                    )}

                    <Link
                      href={slide.secondaryHref}
                      tabIndex={isActive ? 0 : -1}
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-white hover:underline underline-offset-4 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-lg px-1"
                    >
                      {slide.secondaryText}
                    </Link>
                  </div>
                </div>

                {/* Kolom Kanan (Desktop) / Atas (Mobile): Kartu Foto Produk */}
                <div className="lg:col-span-5 order-first lg:order-last min-w-0">
                  <div className="rounded-2xl overflow-hidden bg-[var(--ff-surface)] shadow-sm">
                    <div className="relative aspect-[16/10] lg:aspect-[4/3] w-full bg-[var(--ff-bg)] overflow-hidden">
                      {showProductImg && resolvedImg ? (
                        <Image
                          src={resolvedImg}
                          alt={matchedProduct?.namaProduk || slide.title}
                          fill
                          priority={idx === 0}
                          sizes="(max-width: 1023px) 100vw, 42vw"
                          unoptimized
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [resolvedImg]: true,
                            }))
                          }
                          className="object-cover object-center"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center bg-[var(--ff-bg)]">
                          <Snowflake
                            className="w-8 h-8 text-[var(--ff-primary)]"
                            aria-hidden="true"
                          />
                          <p className="font-heading text-sm font-semibold text-[var(--ff-text-primary)]">
                            {BRAND_NAME}
                          </p>
                        </div>
                      )}
                    </div>

                    {matchedProduct && (
                      <Link
                        href={`/products/${matchedProduct.idProduk}`}
                        tabIndex={isActive ? 0 : -1}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-[var(--ff-surface)] hover:bg-[var(--ff-bg)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ff-primary)]"
                      >
                        <p className="text-sm font-semibold text-[var(--ff-text-primary)] truncate">
                          {matchedProduct.namaProduk}
                        </p>
                        {promoInfo && (
                          <span
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              promoInfo.discountPercent > 0
                                ? 'text-[var(--ff-accent-text)]'
                                : 'text-[var(--ff-primary)]'
                            }`}
                          >
                            {formatRupiah(promoInfo.effectivePrice)}
                          </span>
                        )}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bilah Indikator Progres Putih Transparan + Kontrol */}
        <div className="mt-6 sm:mt-8 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-[180px] max-w-md">
            <span className="text-xs font-medium text-white/90 tabular-nums shrink-0">
              {formatSlideNumber(activeIndex + 1)} / {formatSlideNumber(SLIDES.length)}
            </span>

            <div className="flex items-center gap-2 flex-1">
              {SLIDES.map((s, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      goToSlide(idx, idx >= activeIndex ? 'next' : 'prev')
                    }
                    aria-label={`Pilih slide ${idx + 1}: ${s.title}`}
                    aria-current={isCurrent ? 'true' : undefined}
                    className="group flex-1 min-h-[44px] py-4 inline-flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
                  >
                    <span className="relative block w-full h-[3px] rounded-full bg-white/30 overflow-hidden">
                      {isCurrent && (
                        <span
                          key={`progress-${activeIndex}`}
                          data-paused={isAutoSlidePaused ? 'true' : 'false'}
                          className={`block h-full w-full bg-white rounded-full ${
                            prefersReducedMotion
                              ? ''
                              : 'ff-hero-progress'
                          }`}
                        />
                      )}
                      {idx < activeIndex && (
                        <span className="block h-full w-full bg-white/65 rounded-full" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsUserPaused((prev) => !prev)}
              aria-pressed={isUserPaused}
              aria-label={
                isUserPaused || prefersReducedMotion
                  ? 'Putar geser otomatis hero'
                  : 'Jeda geser otomatis hero'
              }
              className="min-h-[44px] sm:min-h-[40px] px-3 rounded-[10px] bg-white/15 hover:bg-white/25 border border-white/25 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {isUserPaused || prefersReducedMotion ? (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Putar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Jeda</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrev}
              aria-label="Slide sebelumnya"
              className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] rounded-[10px] bg-white/15 hover:bg-white/25 border border-white/25 inline-flex items-center justify-center text-white active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Slide berikutnya"
              className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] rounded-[10px] bg-white/15 hover:bg-white/25 border border-white/25 inline-flex items-center justify-center text-white active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
