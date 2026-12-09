'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Snowflake,
  ShieldCheck,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Clock,
  Award,
  Flame,
  Truck,
  Layers,
  ArrowRight,
  Pause,
  Play,
} from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import PriceBlock from '@/components/shop/price-block';
import { resolveProductImageUrl } from '@/components/shop/product-card';

interface HeroCarouselProps {
  featuredProducts?: ProductCatalogResponse[];
}

interface HeroSlide {
  id: number;
  badge: string;
  title: string;
  desc: string;
  highlight: string;
  subHighlight: string;
  ctaText: string;
  ctaHref: string;
  ctaIsPurchase: boolean;
  secondaryText: string;
  secondaryHref: string;
}

const SLIDES: HeroSlide[] = [
  {
    id: 1,
    badge: BRAND_NAME,
    title: 'Kualitas Beku Terbaik, Segar Sampai di Meja Makan.',
    desc: 'Belanja frozen food pilihan keluarga & mitra kuliner di Yogyakarta. Dijaga ketat pada suhu -18°C dengan stok segar terpantau.',
    highlight: 'Gratis Ongkir ≤ 5 km',
    subHighlight: 'Kurir Motor Toko & Ekspedisi',
    ctaText: 'Belanja Katalog',
    ctaHref: '#katalog',
    ctaIsPurchase: true,
    secondaryText: 'Pesanan Saya',
    secondaryHref: '/orders',
  },
  {
    id: 2,
    badge: 'Program Mitra Usaha & Reseller',
    title: 'Pasokan Grosir Stabil untuk Resto, Kafe & Katering.',
    desc: 'Nikmati harga grosir bertingkat otomatis khusus akun Mitra Bisnis (B2B), stok produk terjamin segar, serta Nota PDF resmi.',
    highlight: 'Harga Grosir Otomatis',
    subHighlight: 'Faktur & Nota Pesanan Resmi',
    ctaText: 'Daftar Mitra Usaha',
    ctaHref: '/register',
    ctaIsPurchase: false,
    secondaryText: 'Masuk Akun Mitra',
    secondaryHref: '/login',
  },
  {
    id: 3,
    badge: 'Pengiriman Cepat & Terjaga',
    title: 'Pesan Sebelum 15.00 WIB, Dikirim di Hari yang Sama!',
    desc: 'Ongkir transparan hingga radius 50 km. Dikemas rapat dalam cooler box berinsulasi agar kualitas beku tetap terjaga.',
    highlight: 'Kirim Hari Ini',
    subHighlight: 'Operasional 09.00 – 21.00 WIB',
    ctaText: 'Lihat Keranjang',
    ctaHref: '/cart',
    ctaIsPurchase: true,
    secondaryText: 'Lacak Pengiriman',
    secondaryHref: '/orders',
  },
  {
    id: 4,
    badge: 'Jaminan Mutu & Kesegaran',
    title: 'Rotasi Stok Terpantau, Selalu Segar Setiap Hari.',
    desc: 'Setiap produk yang Anda pesan dipilihkan dari stok segar yang terpantau masa kedaluwarsanya secara berkala.',
    highlight: '100% Terjamin Segar',
    subHighlight: 'Higienis, Halal & Rantai Dingin',
    ctaText: 'Belanja Katalog',
    ctaHref: '#katalog',
    ctaIsPurchase: true,
    secondaryText: 'Profil Akun',
    secondaryHref: '/profile',
  },
];

export default function HeroCarousel({
  featuredProducts = [],
}: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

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

  const isAutoSlidePaused =
    isUserPaused || isHoverPaused || prefersReducedMotion;

  useEffect(() => {
    if (isAutoSlidePaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [isAutoSlidePaused]);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % SLIDES.length);
  };

  return (
    <section
      aria-label="Sorotan dan promo utama"
      className="rounded-2xl overflow-hidden border border-[#E6E8F0] shadow-xs bg-white"
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
    >
      <div className="relative bg-[linear-gradient(115deg,#4338CA_0%,#4737FF_45%,#6D28D9_100%)] text-white p-4 sm:p-6 max-md:p-5 overflow-hidden">
        <div className="relative overflow-hidden">
          <div
            className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {SLIDES.map((slide, idx) => {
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
              const displayTitle = matchedProduct?.namaProduk || null;
              const displayCategory =
                matchedProduct?.kategori?.trim() || 'Pilihan Toko';

              const primaryCtaClass = slide.ctaIsPurchase
                ? 'min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 max-md:px-3 py-2.5 max-md:w-full rounded-xl bg-[#D04500] hover:bg-[#B83D00] text-white text-sm font-semibold shadow-sm shadow-[#D04500]/25 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
                : 'min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 max-md:px-3 py-2.5 max-md:w-full rounded-xl bg-white hover:bg-indigo-50 text-[#3730A3] text-sm font-semibold shadow-sm active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

              return (
                <div
                  key={slide.id}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-5 max-md:gap-3.5 items-center"
                >
                  <div className="lg:col-span-7 min-w-0 space-y-3 max-md:space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1B4B]/65 border border-white/20 text-xs font-semibold text-white">
                      <Sparkles className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                      <span>{slide.badge}</span>
                    </div>

                    {idx === 0 ? (
                      <h1 className="font-heading text-xl sm:text-2xl lg:text-3xl max-md:text-[26px] max-md:leading-[1.2] font-extrabold leading-tight">
                        {slide.title}
                      </h1>
                    ) : (
                      <h2 className="font-heading text-xl sm:text-2xl lg:text-3xl max-md:text-[26px] max-md:leading-[1.2] font-extrabold leading-tight">
                        {slide.title}
                      </h2>
                    )}

                    <p className="text-sm text-white/95 leading-relaxed max-w-xl max-md:line-clamp-3">
                      {slide.desc}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2.5 max-md:grid max-md:grid-cols-2 max-md:gap-2">
                      {slide.ctaHref.startsWith('#') ? (
                        <a href={slide.ctaHref} className={primaryCtaClass}>
                          <Flame className="w-4 h-4 shrink-0 max-md:hidden" />
                          <span className="truncate">{slide.ctaText}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </a>
                      ) : (
                        <Link href={slide.ctaHref} className={primaryCtaClass}>
                          {slide.ctaIsPurchase && (
                            <Flame className="w-4 h-4 shrink-0 max-md:hidden" />
                          )}
                          <span className="truncate">{slide.ctaText}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </Link>
                      )}

                      <Link
                        href={slide.secondaryHref}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 max-md:px-3 py-2.5 max-md:w-full rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 max-md:bg-[#1E1B4B]/75 max-md:border-white/55 text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <span className="truncate">{slide.secondaryText}</span>
                      </Link>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-white max-md:flex-nowrap max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#1E1B4B]/65 border border-white/20 max-md:shrink-0 max-md:whitespace-nowrap">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>Halal &amp; Higienis</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#1E1B4B]/65 border border-white/20 max-md:shrink-0 max-md:whitespace-nowrap">
                        <Truck className="w-3.5 h-3.5 text-white shrink-0" />
                        <span>{slide.highlight}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#1E1B4B]/65 border border-white/20 max-md:shrink-0 max-md:whitespace-nowrap">
                        <Layers className="w-3.5 h-3.5 text-white shrink-0" />
                        <span>{slide.subHighlight}</span>
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-5 min-w-0">
                    <div className="rounded-2xl bg-white/15 backdrop-blur-xs p-3 max-md:p-2">
                      <div className="aspect-[16/9] max-md:aspect-auto max-md:h-[156px] max-md:max-h-[160px] rounded-xl overflow-hidden bg-indigo-950/50 relative">
                        {showProductImg && resolvedImg ? (
                          <Image
                            src={resolvedImg}
                            alt={displayTitle || slide.badge}
                            fill
                            sizes="(max-width: 1023px) 100vw, 40vw"
                            unoptimized
                            onError={() =>
                              setFailedImages((prev) => ({
                                ...prev,
                                [resolvedImg]: true,
                              }))
                            }
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[linear-gradient(135deg,#312E81_0%,#4737FF_55%,#6D28D9_100%)] px-4 text-center">
                            <Snowflake className="w-9 h-9 text-indigo-100" />
                            <span className="font-heading text-sm font-bold text-white">
                              {BRAND_NAME}
                            </span>
                            <span className="text-xs text-indigo-100">
                              {slide.highlight}
                            </span>
                          </div>
                        )}

                        <div className="absolute top-2 left-2 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F5132] text-white text-xs font-bold shadow-xs">
                          <Snowflake className="w-3.5 h-3.5 shrink-0" />
                          <span>-18°C Segar</span>
                        </div>

                        {matchedProduct && displayTitle && (
                          <Link
                            href={`/products/${matchedProduct.idProduk}`}
                            className="absolute bottom-2 left-2 right-2 bg-white/95 hover:bg-white backdrop-blur-xs rounded-xl px-3 py-2 flex items-center justify-between gap-2.5 text-xs shadow-xs transition-colors"
                          >
                            <div className="min-w-0 pr-1">
                              <span className="text-xs text-[#3730A3] font-bold block leading-tight truncate">
                                {displayCategory}
                              </span>
                              <p className="font-semibold text-[#171725] truncate mt-0.5">
                                {displayTitle}
                              </p>
                            </div>
                            <PriceBlock
                              product={matchedProduct}
                              size="sm"
                              align="right"
                              className="w-auto shrink-0"
                            />
                          </Link>
                        )}
                      </div>

                      <div className="mt-2.5 max-md:mt-1.5 flex items-center justify-between gap-2 text-xs text-white px-1 tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Sameday ≤ 15.00 WIB</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Award className="w-3.5 h-3.5 shrink-0" />
                          <span>Stok Terjamin Segar</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3 max-md:mt-3 max-md:pt-2.5 border-t border-white/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-0.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Pilih banner ${idx + 1}`}
                aria-current={activeIndex === idx ? 'true' : undefined}
                onClick={() => setActiveIndex(idx)}
                className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-xl hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <span
                  className={`h-2 rounded-full transition-all ${
                    activeIndex === idx
                      ? 'w-7 bg-[#FF7A2F]'
                      : 'w-2 bg-white/40 hover:bg-white/70'
                  }`}
                />
              </button>
            ))}
            <span className="ml-1 text-xs font-semibold text-white hidden sm:inline tabular-nums">
              {activeIndex + 1} / {SLIDES.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsUserPaused((prev) => !prev)}
              aria-pressed={isUserPaused}
              aria-label={
                isUserPaused
                  ? 'Putar otomatis banner'
                  : 'Jeda otomatis banner'
              }
              className="h-11 sm:h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center justify-center gap-1.5 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            >
              {isUserPaused || prefersReducedMotion ? (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>Putar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>Jeda</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Banner sebelumnya"
              className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Banner berikutnya"
              className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}