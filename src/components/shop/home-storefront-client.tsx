'use client';

import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Snowflake,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  Layers,
  CheckCircle2,
  Building2,
  Clock,
  FileText,
  ArrowRight,
  Flame,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { getErrorMessage, getProductStock } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';
import PriceBlock from '@/components/shop/price-block';
import ProductCard, {
  extractProductPromo,
  formatProductExpDate,
  resolveProductImageUrl,
} from '@/components/shop/product-card';
import HeroCarousel from '@/components/shop/hero-carousel';
import IncompleteProfileBanner from '@/components/auth/incomplete-profile-banner';
import CustomerAvatar from '@/components/shop/customer-avatar';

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
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 via-indigo-50/70 to-slate-100">
        <Snowflake className="h-6 w-6 text-[#4737FF]/60" aria-hidden="true" />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 767px) 96px, 116px"
      unoptimized
      onError={() => setFailedSrc(src)}
      className="object-cover object-center transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 motion-reduce:transition-none"
    />
  );
}

const emptySubscribe = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function getClientMidnightMs(): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

export interface HomeStorefrontClientProps {
  initialProducts: ProductCatalogResponse[] | null;
  benefitsSlot: React.ReactNode;
  footerSlot: React.ReactNode;
}

export default function HomeStorefrontClient({
  initialProducts,
  benefitsSlot,
  footerSlot,
}: HomeStorefrontClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlCategoryParam = searchParams.get('kategori')?.trim() || '';

  const user = useAuthStore((state) => state.user);
  const addItem = useCartStore((state) => state.addItem);
  const rawCartProductCount = useCartStore((state) => state.items.length);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );
  const todayMs = useMemo(() => (mounted ? getClientMidnightMs() : null), [mounted]);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [addedDealId, setAddedDealId] = useState<string | null>(null);
  const [expandedFilterKey, setExpandedFilterKey] = useState<string | null>(
    null
  );
  const [isDealsHoverPaused, setIsDealsHoverPaused] = useState(false);
  const [isDealsUserPaused, setIsDealsUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [activeDealIndex, setActiveDealIndex] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setPrefersReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener('change', syncPreference);
    return () => mq.removeEventListener('change', syncPreference);
  }, []);

  const dealsSliderRef = useRef<HTMLDivElement>(null);

  const getDealStepWidth = (slider: HTMLDivElement) => {
    const firstCard = slider.firstElementChild as HTMLElement | null;
    if (firstCard && firstCard.offsetWidth > 0) {
      return firstCard.offsetWidth + 14;
    }
    return Math.max(280, Math.round(slider.clientWidth * 0.85));
  };

  const scrollDealsSlider = (direction: 'left' | 'right') => {
    const slider = dealsSliderRef.current;
    if (!slider) return;
    const step = getDealStepWidth(slider);
    if (direction === 'right') {
      const isAtEnd =
        slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 20;
      if (isAtEnd) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: step, behavior: 'smooth' });
      }
    } else {
      const isAtStart = slider.scrollLeft <= 12;
      if (isAtStart) {
        slider.scrollTo({ left: slider.scrollWidth, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: -step, behavior: 'smooth' });
      }
    }
  };

  const scrollDealsToIndex = (index: number) => {
    const slider = dealsSliderRef.current;
    if (!slider) return;
    const step = getDealStepWidth(slider);
    slider.scrollTo({ left: index * step, behavior: 'smooth' });
    setActiveDealIndex(index);
  };

  const handleDealsScroll = () => {
    const slider = dealsSliderRef.current;
    if (!slider) return;
    const step = getDealStepWidth(slider);
    if (step <= 0) return;
    const nextIndex = Math.round(slider.scrollLeft / step);
    setActiveDealIndex((prev) => (prev === nextIndex ? prev : nextIndex));
  };

  const {
    data: products = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ProductCatalogResponse[]>({
    queryKey: ['catalog-products'],
    queryFn: async () => {
      const res = await api.get<ProductCatalogResponse[]>('/api/products');
      return res.data;
    },
    initialData: initialProducts ?? undefined,
  });

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    activeProducts.forEach((p) => {
      const cat = (p.kategori || 'Lainnya').trim();
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({
      name,
      count,
    }));
  }, [activeProducts]);

  const selectedCategory = useMemo(() => {
    if (!urlCategoryParam) return 'ALL';
    const matched = categories.find(
      (c) => c.name.toLowerCase() === urlCategoryParam.toLowerCase()
    );
    return matched ? matched.name : urlCategoryParam;
  }, [urlCategoryParam, categories]);

  const setSelectedCategory = (nextCategory: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!nextCategory || nextCategory === 'ALL') {
      params.delete('kategori');
    } else {
      params.set('kategori', nextCategory);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { hasRealPromo, fefoDealProducts } = useMemo(() => {
    const available = activeProducts.filter((p) => getProductStock(p) > 0);
    const realClearanceItems = available.filter((p) => {
      const promo = extractProductPromo(p);
      return promo.isClearance && promo.discountPercent > 0;
    });

    const isPromoMode = realClearanceItems.length > 0;
    const sourceList = isPromoMode
      ? realClearanceItems
      : [...available]
          .sort((a, b) => getProductStock(a) - getProductStock(b))
          .slice(0, 8);

    const mapped = sourceList.map((product) => {
      const totalStock = getProductStock(product);
      const promo = extractProductPromo(product);

      const originalPrice = promo.originalPrice ?? product.hargaEceran;
      const effectivePrice = promo.effectivePrice;
      const displayStock =
        promo.stokClearance > 0 ? promo.stokClearance : totalStock;

      let daysLeft: number | null = null;
      if (promo.nearestExpDate && todayMs !== null) {
        const expDate = new Date(`${promo.nearestExpDate}T00:00:00`);
        if (!Number.isNaN(expDate.getTime())) {
          const diffDays = Math.ceil(
            (expDate.getTime() - todayMs) / (1000 * 60 * 60 * 24)
          );
          daysLeft = Math.max(0, diffDays);
        }
      }

      return {
        product,
        totalStock,
        stokClearance: promo.stokClearance,
        displayStock,
        nearestExpDate: promo.nearestExpDate,
        daysLeft,
        discountPct: promo.discountPercent,
        originalPrice,
        discountedPrice: effectivePrice,
      };
    });

    return { hasRealPromo: isPromoMode, fefoDealProducts: mapped };
  }, [activeProducts, todayMs]);

  const nearestExpFormatted = useMemo(() => {
    let earliestExpStr: string | null = null;
    let earliestExpMs: number | null = null;

    for (const item of fefoDealProducts) {
      if (item.nearestExpDate) {
        const parsedMs = Date.parse(`${item.nearestExpDate}T00:00:00Z`);
        if (!Number.isNaN(parsedMs)) {
          if (earliestExpMs === null || parsedMs < earliestExpMs) {
            earliestExpMs = parsedMs;
            earliestExpStr = item.nearestExpDate;
          }
        } else if (!earliestExpStr) {
          earliestExpStr = item.nearestExpDate;
        }
      }
    }

    return earliestExpStr
      ? formatProductExpDate(earliestExpStr)?.formatted ?? null
      : null;
  }, [fefoDealProducts]);

  const isDealsAutoPaused =
    isDealsUserPaused || isDealsHoverPaused || prefersReducedMotion;

  useEffect(() => {
    if (isDealsAutoPaused || fefoDealProducts.length <= 1) return;
    const timer = setInterval(() => {
      const slider = dealsSliderRef.current;
      if (!slider) return;
      if (slider.scrollWidth <= slider.clientWidth + 8) return;
      const firstCard = slider.firstElementChild as HTMLElement | null;
      const step =
        firstCard && firstCard.offsetWidth > 0
          ? firstCard.offsetWidth + 14
          : Math.max(280, Math.round(slider.clientWidth * 0.85));
      const isAtEnd =
        slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 20;
      if (isAtEnd) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: step, behavior: 'smooth' });
      }
    }, 4200);

    return () => clearInterval(timer);
  }, [isDealsAutoPaused, fefoDealProducts.length]);

  const filteredProducts = useMemo(() => {
    return activeProducts.filter((product) => {
      const matchesCat =
        selectedCategory === 'ALL' ||
        (product.kategori || 'Lainnya').toLowerCase() ===
          selectedCategory.toLowerCase();

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        product.namaProduk.toLowerCase().includes(q) ||
        (product.kategori && product.kategori.toLowerCase().includes(q)) ||
        (product.deskripsiProduk &&
          product.deskripsiProduk.toLowerCase().includes(q));

      const matchesStock = !onlyAvailable || getProductStock(product) > 0;

      return matchesCat && matchesSearch && matchesStock;
    });
  }, [activeProducts, selectedCategory, searchQuery, onlyAvailable]);

  const handleQuickAddDeal = (
    product: ProductCatalogResponse,
    discountedPrice: number,
    discountPct: number
  ) => {
    if (getProductStock(product) <= 0) return;
    const itemToAdd =
      discountPct > 0 &&
      !product.hargaClearance &&
      !product.hargaSetelahDiskon
        ? {
            ...product,
            isClearance: true,
            hargaClearance: discountedPrice,
            hargaSetelahDiskon: discountedPrice,
            diskonPersen: discountPct,
          }
        : product;
    addItem(itemToAdd, 1);
    setAddedDealId(product.idProduk);
    setTimeout(() => setAddedDealId(null), 1300);
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setOnlyAvailable(false);
    setSelectedCategory('ALL');
    setExpandedFilterKey(null);
  };

  const filterKey = `${selectedCategory}::${searchQuery
    .trim()
    .toLowerCase()}::${onlyAvailable ? '1' : '0'}`;
  const isCatalogExpanded = expandedFilterKey === filterKey;

  const cartProductCount = mounted ? rawCartProductCount : 0;

  return (
    <div className="max-w-[1360px] w-full min-w-0 mx-auto space-y-5 sm:space-y-6 max-md:pb-[88px]">
      <IncompleteProfileBanner />

      {/* Header Bar Pencarian, Foto Profil & Keranjang (Selaras Tema Indigo-Violet) */}
      <div className="bg-[linear-gradient(115deg,#312E81_0%,#4737FF_52%,#6D28D9_100%)] rounded-2xl border border-white/15 shadow-md shadow-indigo-950/15 p-3.5 sm:p-4 max-md:bg-none max-md:bg-transparent max-md:border-0 max-md:shadow-none max-md:p-0 max-md:rounded-none flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-xl max-md:min-w-0 max-md:w-full max-md:max-w-none">
          <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Cari produk"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk"
            className="md:hidden w-full h-[44px] rounded-xl border border-[#E6E8F0] bg-white shadow-xs pl-10 pr-3.5 py-2 text-base text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus-visible:outline-2 focus-visible:outline-[#4737FF] transition-colors"
          />
          <input
            type="search"
            aria-label="Cari produk"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari bakso, nugget, dimsum, sosis premium..."
            className="max-md:hidden w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-white/25 bg-white/95 focus:bg-white pl-10 pr-3.5 py-2 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] shadow-xs focus:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors"
          />
        </div>

        <div className="max-md:hidden flex items-center gap-2.5">
          {mounted && user && (
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-sm text-white">
              <CustomerAvatar
                user={user as unknown as Record<string, unknown>}
                size="sm"
                enablePreview
              />
              <Link
                href="/profile"
                className="hidden sm:flex items-center gap-1.5 hover:text-indigo-100 transition-colors"
              >
                <span className="text-indigo-100">Halo,</span>
                <strong className="font-semibold text-white">
                  {user.nama}
                </strong>
                <span className="px-2 py-0.5 rounded-md bg-white text-[#3730A3] text-xs font-bold">
                  {user.tipeAkun}
                </span>
              </Link>
            </div>
          )}

          <Link
            href="/cart"
            aria-label={
              cartProductCount > 0
                ? `Keranjang belanja (${cartProductCount} produk)`
                : 'Keranjang belanja'
            }
            className="max-md:hidden min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D04500] hover:bg-[#B83D00] border border-white/20 text-white text-sm font-semibold shadow-sm shadow-black/20 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ShoppingBag className="w-4 h-4 text-white" />
            <span>Keranjang</span>
            {cartProductCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-white text-[#C2410C] text-xs font-bold tabular-nums">
                {cartProductCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Banner Hero */}
      <HeroCarousel featuredProducts={activeProducts} />

      {/* Strip Keunggulan Utama (Server Component Slot) */}
      {benefitsSlot}

      {/* FOOD DEALS: Panel gelap selaras tema hero + auto-slide seperti banner */}
      {fefoDealProducts.length > 0 && (
        <section
          id="fefo-deals"
          aria-label="Promo hemat pilihan"
          onMouseEnter={() => setIsDealsHoverPaused(true)}
          onMouseLeave={() => setIsDealsHoverPaused(false)}
          className="relative overflow-hidden max-md:scroll-mt-[72px] rounded-[20px] border border-white/15 bg-[linear-gradient(125deg,#1E1B4B_0%,#3730A3_45%,#5B21B6_82%,#6D28D9_100%)] shadow-xl shadow-indigo-950/20 text-white p-4 md:p-6 space-y-4 min-w-0"
        >
          {/* Sorotan radial halus di sudut & hairline atas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(247,92,3,0.28)_0%,transparent_68%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(129,140,248,0.2)_0%,transparent_70%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />

          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                aria-hidden="true"
                className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F75C03] to-[#D04500] border border-white/20 shadow-md shadow-orange-950/30 flex items-center justify-center text-white shrink-0"
              >
                <Flame className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-heading text-xl md:text-[22px] font-extrabold tracking-tight leading-tight text-white">
                  {hasRealPromo
                    ? 'Promo Hemat Pilihan'
                    : 'Stok Terbatas Pilihan'}
                </h2>
                <p className="text-xs md:text-[13px] text-indigo-100/90 mt-0.5 tabular-nums truncate">
                  {nearestExpFormatted
                    ? `Batch FEFO • kedaluwarsa terdekat ${nearestExpFormatted}`
                    : 'Stok pilihan rantai dingin -18°C siap kirim hari ini'}
                </p>
              </div>
            </div>

            {fefoDealProducts.length > 1 && (
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDealsUserPaused((prev) => !prev)}
                  aria-pressed={isDealsUserPaused}
                  aria-label={
                    isDealsUserPaused
                      ? 'Putar otomatis promo'
                      : 'Jeda otomatis promo'
                  }
                  className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 inline-flex items-center justify-center gap-1.5 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {isDealsUserPaused || prefersReducedMotion ? (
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
                  onClick={() => scrollDealsSlider('left')}
                  aria-label="Geser produk promo ke kiri"
                  className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollDealsSlider('right')}
                  aria-label="Geser produk promo ke kanan"
                  className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={dealsSliderRef}
            onScroll={handleDealsScroll}
            className="relative flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {fefoDealProducts.map(
              ({
                product,
                totalStock,
                stokClearance,
                displayStock,
                nearestExpDate,
                daysLeft,
                discountPct,
                originalPrice,
                discountedPrice,
              }) => {
                const isAdded = addedDealId === product.idProduk;
                const imgUrl = resolveProductImageUrl(product.gambar);
                const dealExpInfo = formatProductExpDate(
                  nearestExpDate,
                  daysLeft
                );
                const hasItemPromo =
                  discountPct > 0 && originalPrice > discountedPrice;
                const hasUsedRatio =
                  stokClearance > 0 && totalStock > stokClearance;
                const usedStock = hasUsedRatio ? totalStock - stokClearance : 0;
                const progressPercent = hasUsedRatio
                  ? Math.max(8, Math.round((usedStock / totalStock) * 100))
                  : Math.min(90, Math.max(15, 100 - displayStock));

                return (
                  <article
                    key={product.idProduk}
                    className="w-[85%] max-w-[340px] md:w-[calc((100%-0.875rem)/2)] lg:w-[calc((100%-1.75rem)/3)] md:max-w-none shrink-0 snap-start group flex flex-row items-center gap-3 rounded-2xl bg-white p-2.5 md:p-3 border border-white/80 shadow-md shadow-indigo-950/20 hover:shadow-lg motion-safe:hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none text-[#171725]"
                  >
                    <Link
                      href={`/products/${product.idProduk}`}
                      className="relative w-24 h-24 md:w-[116px] md:h-[116px] shrink-0 rounded-xl overflow-hidden bg-slate-100 block ring-1 ring-slate-200/70"
                    >
                      <DealProductImage
                        key={`${product.idProduk}-${imgUrl ?? 'none'}`}
                        src={imgUrl}
                        alt={product.namaProduk}
                      />

                      {hasItemPromo && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#D04500] text-white text-[11px] font-bold leading-none shadow-sm tabular-nums pointer-events-none">
                          -{discountPct}%
                        </span>
                      )}
                    </Link>

                    <div className="flex flex-1 min-w-0 flex-col justify-between gap-1.5">
                      <Link
                        href={`/products/${product.idProduk}`}
                        className="font-heading text-[14px] font-semibold text-[#171725] hover:text-[#4737FF] line-clamp-2 block leading-[1.25] transition-colors"
                      >
                        {product.namaProduk}
                      </Link>

                      {displayStock > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-orange-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#F75C03] to-[#D04500]"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-[#C2410C] whitespace-nowrap shrink-0 tabular-nums">
                            Sisa {displayStock} pack
                          </span>
                        </div>
                      )}

                      <PriceBlock
                        product={product}
                        size="sm"
                        className="[&_.line-through+span]:hidden"
                      />

                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickAddDeal(
                              product,
                              discountedPrice,
                              discountPct
                            )
                          }
                          className={`w-full justify-center h-9 px-3 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                            isAdded
                              ? 'bg-[#0F5132] border border-transparent shadow-2xs'
                              : 'bg-[#D04500] hover:bg-[#B83D00] shadow-sm shadow-[#D04500]/25'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-white shrink-0" />
                          <span>
                            {isAdded
                              ? 'Masuk!'
                              : hasItemPromo
                                ? 'Ambil Promo'
                                : '+ Keranjang'}
                          </span>
                        </button>

                        {dealExpInfo && (
                          <p className="text-[11px] leading-tight text-[#5F6479] truncate tabular-nums">
                            Berlaku s.d. {dealExpInfo.formatted}
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              }
            )}
          </div>

          {fefoDealProducts.length > 1 && (
            <div className="relative pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {fefoDealProducts.map((item, idx) => {
                  const safeActive = Math.min(
                    activeDealIndex,
                    fefoDealProducts.length - 1
                  );
                  const isCurrent = safeActive === idx;
                  return (
                    <button
                      key={item.product.idProduk}
                      type="button"
                      onClick={() => scrollDealsToIndex(idx)}
                      aria-label={`Pilih promo ${idx + 1}: ${item.product.namaProduk}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className="min-w-[32px] min-h-[32px] max-md:min-w-[44px] max-md:min-h-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white shrink-0"
                    >
                      <span
                        className={`h-2 rounded-full transition-all ${
                          isCurrent
                            ? 'w-6 bg-[#FF7A2F]'
                            : 'w-2 bg-white/35 hover:bg-white/65'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDealsUserPaused((prev) => !prev)}
                  aria-pressed={isDealsUserPaused}
                  aria-label={
                    isDealsUserPaused
                      ? 'Putar otomatis promo'
                      : 'Jeda otomatis promo'
                  }
                  className="h-11 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 inline-flex items-center justify-center gap-1.5 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
                >
                  {isDealsUserPaused || prefersReducedMotion ? (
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
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. KATALOG LENGKAP FROZEN FOOD & SATU BAR FILTER */}
      <section id="katalog" className="max-md:scroll-mt-[72px] space-y-4 min-w-0">
        <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 max-md:p-3 space-y-4 max-md:space-y-3 min-w-0">
          <div className="min-w-0">
            <h2 className="font-heading text-xl sm:text-2xl max-md:text-[22px] max-md:leading-snug font-bold text-[#171725]">
              Katalog Lengkap {BRAND_NAME}
            </h2>
            <p className="text-sm max-md:text-[13px] max-md:truncate text-[#5F6479] mt-0.5 tabular-nums">
              Menampilkan {filteredProducts.length} produk siap kirim
            </p>
          </div>

          {/* SATU Bar Filter: Chip Kategori + Toggle Stok Tersedia (+ Segarkan ikon di mobile) */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 max-md:gap-2.5 min-w-0">
            <div className="relative min-w-0 flex-1">
              <div
                role="tablist"
                aria-label="Filter kategori produk"
                className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-0.5 max-md:pr-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'ALL'}
                  onClick={() => setSelectedCategory('ALL')}
                  className={`snap-start min-h-[40px] max-md:min-h-[44px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                    selectedCategory === 'ALL'
                      ? 'bg-[#4737FF] text-white font-semibold shadow-sm'
                      : 'bg-slate-50 border border-[#E6E8F0] text-[#4B5068] font-medium hover:bg-slate-100 hover:text-[#171725]'
                  }`}
                >
                  Semua ({activeProducts.length})
                </button>
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedCategory(cat.name)}
                      className={`snap-start min-h-[40px] max-md:min-h-[44px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                        isActive
                          ? 'bg-[#4737FF] text-white font-semibold shadow-sm'
                          : 'bg-slate-50 border border-[#E6E8F0] text-[#4B5068] font-medium hover:bg-slate-100 hover:text-[#171725]'
                      }`}
                    >
                      {cat.name} ({cat.count})
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="md:hidden pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0 max-md:w-full">
              <button
                type="button"
                role="switch"
                aria-checked={onlyAvailable}
                onClick={() => setOnlyAvailable((prev) => !prev)}
                className={`min-h-[40px] max-md:min-h-[44px] max-md:flex-1 inline-flex items-center justify-between lg:justify-start gap-2.5 px-3.5 py-2 rounded-full border text-sm font-medium shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                  onlyAvailable
                    ? 'bg-indigo-50 border-[#4737FF]/40 text-[#3730A3] font-semibold'
                    : 'bg-slate-50 border-[#E6E8F0] text-[#171725] hover:bg-slate-100'
                }`}
              >
                <span>Stok tersedia</span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    onlyAvailable ? 'bg-[#4737FF]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      onlyAvailable ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => refetch()}
                aria-label="Segarkan katalog"
                title="Segarkan katalog"
                className="md:hidden w-11 h-11 rounded-full bg-slate-50 hover:bg-slate-100 border border-[#E6E8F0] text-[#4737FF] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-[#E6E8F0] bg-white animate-pulse overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-slate-100" />
                <div className="p-3.5 sm:p-4 space-y-3">
                  <div className="h-5 w-20 rounded-full bg-slate-100" />
                  <div className="h-4 w-full rounded bg-slate-100" />
                  <div className="h-5 w-1/2 rounded bg-slate-100" />
                  <div className="h-10 w-full rounded-xl bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-6 text-center max-w-md mx-auto">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
            <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
              Gagal Memuat Katalog Produk
            </h3>
            <p className="text-sm text-[#4B5068] mb-4">
              {getErrorMessage(
                error,
                'Gagal memuat daftar produk. Periksa koneksi internet Anda lalu coba lagi.'
              )}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="min-h-[40px] max-md:min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang Katalog</span>
            </button>
          </div>
        )}

        {!isLoading && !isError && filteredProducts.length === 0 && (
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-8 text-center">
            <Layers className="w-8 h-8 text-[#4737FF]/50 mx-auto mb-2" />
            <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
              Produk tidak ditemukan
            </h3>
            <p className="text-sm text-[#4B5068] mb-4">
              Coba ubah kata kunci pencarian atau reset filter kategori.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[40px] max-md:min-h-[44px] px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}

        {!isLoading && !isError && filteredProducts.length > 0 && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.idProduk}
                  product={product}
                  className={
                    !isCatalogExpanded
                      ? 'max-md:[&:nth-child(n+9)]:hidden'
                      : undefined
                  }
                />
              ))}
            </div>

            {!isCatalogExpanded && filteredProducts.length > 8 && (
              <div className="md:hidden pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setExpandedFilterKey(filterKey)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-indigo-50 border border-[#4737FF]/35 text-[#3730A3] text-sm font-semibold shadow-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
                >
                  <span>
                    Tampilkan lebih banyak ({filteredProducts.length - 8}{' '}
                    lainnya)
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* 4. TENTANG LEZZAT FROZEN FOOD (Ringkas & sesuai peran akun) */}
      <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 min-w-0 space-y-2.5">
          <span className="ff-eyebrow inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-[#3730A3] text-xs font-semibold">
            {mounted && user?.tipeAkun === 'B2B'
              ? 'AKUN MITRA BISNIS (B2B)'
              : `TENTANG ${BRAND_NAME.toUpperCase()}`}
          </span>
          <h2 className="font-heading text-lg sm:text-xl font-bold text-[#171725]">
            {mounted && user?.tipeAkun === 'B2B'
              ? 'Harga Grosir Bertingkat Otomatis Aktif di Akun Anda'
              : 'Solusi Rantai Dingin Terpadu untuk Rumah Tangga & Bisnis Kuliner'}
          </h2>
          <p className="text-sm text-[#4B5068] leading-relaxed">
            {mounted && user?.tipeAkun === 'B2B' ? (
              <>
                Setiap produk dengan penawaran grosir otomatis menyesuaikan
                harga bertingkat sesuai jumlah pesanan di keranjang, lengkap
                dengan unduhan Nota PDF resmi.
              </>
            ) : (
              <>
                <strong>{BRAND_NAME}</strong> menghadirkan produk beku
                berkualitas yang dikelola berdasarkan masa kedaluwarsa terdekat
                dengan pengiriman berpendingin untuk rumah tangga maupun mitra
                kuliner.
              </>
            )}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            {mounted && user?.tipeAkun === 'B2B' ? (
              <a
                href="#katalog"
                className="min-h-[40px] max-md:min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D04500] hover:bg-[#B83D00] text-white text-sm font-semibold transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Belanja Katalog Grosir</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            ) : (
              <Link
                href="/register"
                className="min-h-[40px] max-md:min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold transition-colors"
              >
                <Building2 className="w-4 h-4" />
                <span>Gabung Mitra B2B / Pelanggan</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/orders"
              className="min-h-[40px] max-md:min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#171725] text-sm font-semibold transition-colors"
            >
              <FileText className="w-4 h-4 text-[#4737FF]" />
              <span>Lacak Pesanan &amp; Nota PDF</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0] space-y-1">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4737FF] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <p className="font-heading font-semibold text-[#171725]">
              Jadwal Sameday
            </p>
            <p className="text-xs text-[#4B5068] leading-relaxed">
              Buka 09.00–21.00 WIB. Pesan sebelum 15.00 WIB dikirim hari ini.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0] space-y-1">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#0F5132] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <p className="font-heading font-semibold text-[#171725]">
              Nota PDF Resmi
            </p>
            <p className="text-xs text-[#4B5068] leading-relaxed">
              Pembayaran QRIS &amp; Virtual Account disertai unduhan nota PDF.
            </p>
          </div>
        </div>
      </section>

      {/* Footer Slot */}
      {footerSlot}
    </div>
  );
}
