'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { formatRupiah } from '@/lib/utils';

interface HeroCarouselProps {
  featuredProducts?: ProductCatalogResponse[];
}

function getFullImageUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || rawUrl.trim() === '') return null;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const baseUrl = (
    api.defaults.baseURL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8080'
  ).replace(/\/+$/, '');
  return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

const SLIDES = [
  {
    id: 1,
    badge: BRAND_NAME,
    title: 'Kualitas Beku Terbaik, Segar Sampai di Meja Makan.',
    desc: 'Pusat belanja frozen food pilihan keluarga & mitra kuliner di Yogyakarta. Dijaga ketat pada suhu rantai dingin -18°C dengan jaminan stok selalu segar.',
    highlight: 'Gratis Ongkir ≤ 5 km',
    subHighlight: 'Kurir Motor Toko & Ekspedisi',
    ctaText: 'Belanja Katalog',
    ctaHref: '#katalog-produk',
    secondaryText: 'Pesanan Saya',
    secondaryHref: '/orders',
    fallbackImg:
      'https://images.unsplash.com/photo-1625938144755-652e08e359b7?w=800&auto=format&fit=crop&q=80',
  },
  {
    id: 2,
    badge: 'Program Mitra Usaha & Reseller',
    title: 'Pasokan Grosir Stabil untuk Resto, Kafe & Katering.',
    desc: 'Nikmati harga grosir bertingkat otomatis untuk mitra usaha, stok produk terjamin segar, serta unduhan Nota PDF resmi di setiap transaksi.',
    highlight: 'Harga Grosir Otomatis',
    subHighlight: 'Faktur & Nota Pesanan Resmi',
    ctaText: 'Daftar Mitra Usaha',
    ctaHref: '/register',
    secondaryText: 'Masuk Akun Mitra',
    secondaryHref: '/login',
    fallbackImg:
      'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop&q=80',
  },
  {
    id: 3,
    badge: 'Pengiriman Cepat & Terjaga',
    title: 'Pesan Sebelum 15.00 WIB, Dikirim di Hari yang Sama!',
    desc: 'Perhitungan ongkir otomatis dan transparan hingga radius 50 km. Dikemas rapat dalam cooler box berinsulasi agar kualitas beku tetap terjaga.',
    highlight: 'Kirim Hari Ini',
    subHighlight: 'Operasional 09.00 – 21.00 WIB',
    ctaText: 'Checkout Sekarang',
    ctaHref: '/checkout',
    secondaryText: 'Lacak Pengiriman',
    secondaryHref: '/orders',
    fallbackImg:
      'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&auto=format&fit=crop&q=80',
  },
  {
    id: 4,
    badge: 'Jaminan Mutu & Kesegaran',
    title: 'Rotasi Stok Terpantau, Tanpa Khawatir Produk Lama.',
    desc: 'Setiap produk yang Anda pesan dipilihkan dari stok segar yang terpantau tanggal kedaluwarsanya secara berkala.',
    highlight: '100% Terjamin Segar',
    subHighlight: 'Higienis, Halal & Rantai Dingin',
    ctaText: 'Lihat Semua Produk',
    ctaHref: '#katalog-produk',
    secondaryText: 'Profil Akun',
    secondaryHref: '/profile',
    fallbackImg:
      'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=800&auto=format&fit=crop&q=80',
  },
];

const MARQUEE_ITEMS = [
  'Jaminan rantai dingin -18°C terjaga sampai tujuan',
  'Gratis ongkir radius ≤ 5 km dengan kurir motor toko',
  'Stok segar dengan tanggal kedaluwarsa terpantau',
  'Tersedia harga grosir khusus mitra usaha & reseller',
  'Pesan sebelum 15.00 WIB dikirim hari ini',
  'Pembayaran praktis via QRIS & Virtual Account',
  'Nota PDF resmi otomatis di setiap pesanan',
];

export default function HeroCarousel({
  featuredProducts = [],
}: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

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
  const isMarqueePaused = isUserPaused || prefersReducedMotion;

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
      <div className="relative ff-hero-gradient text-white p-4 sm:p-6 overflow-hidden">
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
                featuredProducts[idx % Math.max(1, featuredProducts.length)];

              const resolvedImg = getFullImageUrl(matchedProduct?.gambar);
              const displayImg = resolvedImg || slide.fallbackImg;
              const displayTitle =
                matchedProduct?.namaProduk ||
                'Koleksi Bakso, Dimsum & Nugget Premium';
              const displayPrice = matchedProduct
                ? formatRupiah(matchedProduct.hargaEceran)
                : slide.highlight;

              return (
                <div
                  key={slide.id}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
                >
                  <div className="lg:col-span-7 space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold text-white">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{slide.badge}</span>
                    </div>

                    {idx === 0 ? (
                      <h1 className="font-heading text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight">
                        {slide.title}
                      </h1>
                    ) : (
                      <h2 className="font-heading text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight">
                        {slide.title}
                      </h2>
                    )}

                    <p className="text-sm text-white/90 leading-relaxed max-w-xl">
                      {slide.desc}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2.5">
                      {slide.ctaHref.startsWith('#') ? (
                        <a
                          href={slide.ctaHref}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-bold shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <Flame className="w-4 h-4 shrink-0" />
                          <span>{slide.ctaText}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </a>
                      ) : (
                        <Link
                          href={slide.ctaHref}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-bold shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <Flame className="w-4 h-4 shrink-0" />
                          <span>{slide.ctaText}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </Link>
                      )}

                      <Link
                        href={slide.secondaryHref}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <span>{slide.secondaryText}</span>
                      </Link>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-white/95">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/12">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>Halal &amp; Higienis</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/12">
                        <Truck className="w-3.5 h-3.5 text-white shrink-0" />
                        <span>{slide.highlight}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/12">
                        <Layers className="w-3.5 h-3.5 text-white shrink-0" />
                        <span>{slide.subHighlight}</span>
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="rounded-2xl bg-white/15 backdrop-blur-xs p-3">
                      <div className="aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={displayImg}
                          alt={displayTitle}
                          className="w-full h-full object-cover"
                        />

                        <div className="absolute top-2 left-2 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F5132] text-white text-xs font-bold shadow-xs">
                          <Snowflake className="w-3.5 h-3.5 shrink-0" />
                          <span>-18°C Segar</span>
                        </div>

                        <div className="absolute bottom-2 left-2 right-2 bg-white/95 backdrop-blur-xs rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-xs">
                          <div className="truncate pr-1">
                            <span className="text-xs text-[#4737FF] font-bold block leading-tight">
                              Sorotan #{idx + 1}
                            </span>
                            <p className="font-bold text-[#171725] truncate mt-0.5">
                              {displayTitle}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[#C2410C] text-white text-xs font-bold shrink-0 tabular-nums">
                            {displayPrice}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs text-white/95 px-1 tabular-nums">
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

        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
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
                      ? 'w-7 bg-[#F75C03]'
                      : 'w-2 bg-white/45 hover:bg-white/75'
                  }`}
                />
              </button>
            ))}
            <span className="ml-1 text-xs font-semibold text-white/90 hidden sm:inline tabular-nums">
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
                  ? 'Putar otomatis banner dan teks pengumuman'
                  : 'Jeda otomatis banner dan teks pengumuman'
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

      {/* Satu pengumuman tenang tanpa teks ALL CAPS */}
      <div className="bg-slate-50 text-[#4B5068] py-2.5 border-t border-[#E6E8F0] overflow-hidden">
        <div
          className="ff-marquee-track"
          data-paused={isMarqueePaused ? 'true' : undefined}
        >
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div
              key={idx}
              className="inline-flex items-center gap-2 px-5 text-xs font-medium text-[#4B5068] whitespace-nowrap"
            >
              <span>{item}</span>
              <span aria-hidden="true" className="text-[#4737FF] font-bold ml-3">
                •
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}