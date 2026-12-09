'use client';

import React, {
  useState,
  useMemo,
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
  Sparkles,
  Utensils,
  Fish,
  Beef,
  Soup,
  Cookie,
  Flame,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { formatRupiah, getErrorMessage, getProductStock } from '@/lib/utils';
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

function getCategoryVisual(categoryName: string) {
  const lower = categoryName.toLowerCase();
  if (
    lower.includes('ikan') ||
    lower.includes('seafood') ||
    lower.includes('udang') ||
    lower.includes('cumi')
  ) {
    return { Icon: Fish, desc: 'Olahan laut segar bebas pengawet' };
  }
  if (
    lower.includes('sapi') ||
    lower.includes('daging') ||
    lower.includes('beef') ||
    lower.includes('sosis')
  ) {
    return { Icon: Beef, desc: 'Potongan & olahan daging pilihan' };
  }
  if (
    lower.includes('bakso') ||
    lower.includes('dimsum') ||
    lower.includes('kuah') ||
    lower.includes('dumpling')
  ) {
    return { Icon: Soup, desc: 'Kenyal, gurih & praktis disajikan' };
  }
  if (
    lower.includes('nugget') ||
    lower.includes('ayam') ||
    lower.includes('chicken') ||
    lower.includes('karaage')
  ) {
    return { Icon: Utensils, desc: 'Lauk praktis favorit keluarga' };
  }
  if (
    lower.includes('kentang') ||
    lower.includes('snack') ||
    lower.includes('camilan') ||
    lower.includes('roti')
  ) {
    return { Icon: Cookie, desc: 'Camilan renyah pendamping santai' };
  }
  return { Icon: Snowflake, desc: 'Kualitas rantai dingin -18°C' };
}

function DealProductImage({
  src,
  alt,
  category,
}: {
  src: string | null;
  alt: string;
  category?: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (!showImage || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-indigo-50/70 to-slate-100 px-3 text-center">
        <Snowflake className="h-7 w-7 text-[#4737FF]/60" />
        <span className="text-xs font-medium text-[#5F6479] line-clamp-1">
          {category?.trim() || 'Foto produk belum tersedia'}
        </span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 639px) 34vw, 152px"
      unoptimized
      onError={() => setFailedSrc(src)}
      className="object-cover object-center transition-transform duration-500 ease-out motion-safe:group-hover:scale-105 motion-reduce:transition-none"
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

  const dealsSliderRef = useRef<HTMLDivElement>(null);

  const scrollDealsSlider = (direction: 'left' | 'right') => {
    const slider = dealsSliderRef.current;
    if (!slider) return;
    const step = Math.max(280, Math.round(slider.clientWidth * 0.85));
    if (direction === 'right') {
      const isAtEnd =
        slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 24;
      if (isAtEnd) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: step, behavior: 'smooth' });
      }
    } else {
      slider.scrollBy({ left: -step, behavior: 'smooth' });
    }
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
    const map = new Map<string, { count: number; sampleImg?: string }>();
    activeProducts.forEach((p) => {
      const cat = (p.kategori || 'Lainnya').trim();
      const prev = map.get(cat) || { count: 0, sampleImg: undefined };
      map.set(cat, {
        count: prev.count + 1,
        sampleImg: prev.sampleImg || p.gambar || undefined,
      });
    });
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      count: info.count,
      sampleImg: info.sampleImg,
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
      const savedAmount =
        promo.discountPercent > 0
          ? Math.max(0, originalPrice - effectivePrice)
          : 0;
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
        isRealClearance: promo.isClearance && promo.discountPercent > 0,
        totalStock,
        stokClearance: promo.stokClearance,
        displayStock,
        nearestExpDate: promo.nearestExpDate,
        daysLeft,
        discountPct: promo.discountPercent,
        originalPrice,
        discountedPrice: effectivePrice,
        savedAmount,
      };
    });

    return { hasRealPromo: isPromoMode, fefoDealProducts: mapped };
  }, [activeProducts, todayMs]);

  const fefoUrgencyMeta = useMemo(() => {
    if (fefoDealProducts.length === 0) {
      return {
        nearestExpFormatted: null as string | null,
        minDiscountPct: 0,
        maxDiscountPct: 0,
      };
    }

    let earliestExpStr: string | null = null;
    let earliestExpMs: number | null = null;
    let minDiscountPct = Infinity;
    let maxDiscountPct = 0;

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

      if (item.discountPct > 0) {
        if (item.discountPct < minDiscountPct) minDiscountPct = item.discountPct;
        if (item.discountPct > maxDiscountPct) maxDiscountPct = item.discountPct;
      }
    }

    const nearestExpFormatted = earliestExpStr
      ? formatProductExpDate(earliestExpStr)?.formatted ?? null
      : null;

    return {
      nearestExpFormatted,
      minDiscountPct: minDiscountPct === Infinity ? 0 : minDiscountPct,
      maxDiscountPct,
    };
  }, [fefoDealProducts]);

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

      {/* Header Bar Pencarian, Foto Profil & Keranjang */}
      <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-3.5 sm:p-4 max-md:bg-transparent max-md:border-0 max-md:shadow-none max-md:p-0 max-md:rounded-none flex flex-wrap items-center justify-between gap-3">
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
            className="max-md:hidden w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#E6E8F0] bg-slate-50 focus:bg-white pl-10 pr-3.5 py-2 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus-visible:outline-2 focus-visible:outline-[#4737FF] transition-colors"
          />
        </div>

        <div className="max-md:hidden flex items-center gap-2.5">
          {mounted && user && (
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-[#E6E8F0] text-sm">
              <CustomerAvatar
                user={user as unknown as Record<string, unknown>}
                size="sm"
                enablePreview
              />
              <Link
                href="/profile"
                className="hidden sm:flex items-center gap-1.5 hover:text-[#4737FF] transition-colors"
              >
                <span className="text-[#4B5068]">Halo,</span>
                <strong className="font-semibold text-[#171725]">
                  {user.nama}
                </strong>
                <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/70 text-[#3730A3] text-xs font-bold">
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
            className="max-md:hidden min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D04500] hover:bg-[#B83D00] text-white text-sm font-semibold shadow-sm shadow-[#D04500]/20 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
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

      {/* 1. SHOP BY CATEGORY */}
      {categories.length > 0 && (
        <section
          id="kategori-pilihan"
          className="max-md:scroll-mt-[72px] bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 max-md:p-3.5 space-y-4 max-md:space-y-3 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="ff-eyebrow inline-flex items-center gap-1.5 text-xs font-semibold text-[#4737FF]">
                <Sparkles className="w-3.5 h-3.5 text-[#F75C03]" />
                <span>PILIHAN KATEGORI</span>
              </span>
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#171725] mt-0.5">
                Belanja Berdasarkan Kategori
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                document
                  .getElementById('katalog')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="max-md:min-h-[44px] max-md:inline-flex max-md:items-center text-sm font-semibold text-[#3730A3] hover:text-[#4737FF] hover:underline cursor-pointer tabular-nums"
            >
              Semua Kategori ({activeProducts.length}) →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 max-md:flex max-md:overflow-x-auto max-md:snap-x max-md:snap-mandatory max-md:scroll-smooth max-md:pb-1 max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden">
            {categories.map((cat) => {
              const visual = getCategoryVisual(cat.name);
              const Icon = visual.Icon;
              const isSelected = selectedCategory === cat.name;

              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(isSelected ? 'ALL' : cat.name);
                    document
                      .getElementById('katalog')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`group text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[120px] max-md:w-[152px] max-md:shrink-0 max-md:snap-start max-md:min-h-[112px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                    isSelected
                      ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs'
                      : 'bg-slate-50 border-[#E6E8F0] hover:bg-indigo-50/70 hover:border-indigo-200 text-[#171725]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-transform group-hover:scale-105 ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-50 text-[#4737FF]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-[#4B5068] border border-[#E6E8F0]'
                      }`}
                    >
                      {cat.count} item
                    </span>
                  </div>

                  <div className="mt-3">
                    <p
                      className={`font-heading text-sm font-semibold line-clamp-1 ${
                        isSelected ? 'text-white' : 'text-[#171725]'
                      }`}
                    >
                      {cat.name}
                    </p>
                    <p
                      className={`text-xs line-clamp-1 mt-0.5 ${
                        isSelected ? 'text-indigo-50' : 'text-[#5F6479]'
                      }`}
                    >
                      {visual.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. PROMO HEMAT PILIHAN (Latar lebih ringan dari hero) */}
      {fefoDealProducts.length > 0 && (
        <section
          id="fefo-deals"
          className="max-md:scroll-mt-[72px] rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 via-white to-orange-50 shadow-xs text-[#171725] p-4 sm:p-5 max-md:p-3.5 space-y-4 max-md:space-y-3 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-indigo-200/60">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D04500] text-white text-xs font-bold shadow-2xs">
                  <Flame className="w-3.5 h-3.5 shrink-0 text-white" />
                  <span>{hasRealPromo ? 'Promo Hemat' : 'Stok Terbatas'}</span>
                </span>
                {hasRealPromo && fefoUrgencyMeta.maxDiscountPct > 0 && (
                  <span className="inline-flex items-center rounded-full bg-orange-100 border border-orange-300/80 px-2.5 py-0.5 text-xs font-bold text-[#9A3412] tabular-nums">
                    {fefoUrgencyMeta.minDiscountPct ===
                    fefoUrgencyMeta.maxDiscountPct
                      ? `Hemat ${fefoUrgencyMeta.maxDiscountPct}%`
                      : `Hemat ${fefoUrgencyMeta.minDiscountPct}%–${fefoUrgencyMeta.maxDiscountPct}%`}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-heading font-bold tracking-tight text-xl sm:text-2xl leading-tight text-[#171725]">
                  {hasRealPromo
                    ? 'Promo Hemat Pilihan'
                    : 'Stok Terbatas Pilihan'}
                </h2>
                {fefoUrgencyMeta.nearestExpFormatted && (
                  <span className="inline-flex items-center rounded-full border border-indigo-200/80 bg-white px-3 py-1 text-xs font-semibold text-[#3730A3] tabular-nums">
                    Batch FEFO • Exp terdekat:{' '}
                    {fefoUrgencyMeta.nearestExpFormatted}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollDealsSlider('left')}
                aria-label="Geser produk promo ke kiri"
                className="w-10 h-10 max-md:w-11 max-md:h-11 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-[#3730A3] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollDealsSlider('right')}
                aria-label="Geser produk promo ke kanan"
                className="w-10 h-10 max-md:w-11 max-md:h-11 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-[#3730A3] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={dealsSliderRef}
            className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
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
                savedAmount,
              }) => {
                const isAdded = addedDealId === product.idProduk;
                const imgUrl = resolveProductImageUrl(product.gambar);
                const dealExpInfo = formatProductExpDate(
                  nearestExpDate,
                  daysLeft
                );
                const dealCategory = product.kategori?.trim() || '';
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
                    className="w-[82vw] max-w-[320px] max-md:w-[85%] max-md:max-w-[340px] sm:w-[320px] lg:w-[calc((100%-1.75rem)/3)] lg:max-w-none shrink-0 snap-start group flex flex-col overflow-hidden rounded-2xl bg-white shadow-xs border border-[#E6E8F0] text-[#171725]"
                  >
                    <Link
                      href={`/products/${product.idProduk}`}
                      className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 block shrink-0"
                    >
                      <DealProductImage
                        key={`${product.idProduk}-${imgUrl ?? 'none'}`}
                        src={imgUrl}
                        alt={product.namaProduk}
                        category={dealCategory}
                      />

                      {hasItemPromo && (
                        <div className="absolute top-2.5 left-2.5 pointer-events-none">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#D04500] text-white text-xs font-bold shadow-sm tabular-nums">
                            -{discountPct}%
                          </span>
                        </div>
                      )}
                    </Link>

                    <div className="flex flex-1 min-w-0 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
                      <div className="space-y-2">
                        {hasItemPromo && savedAmount > 0 && (
                          <div>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200/80 text-[#C2410C] text-xs font-semibold tabular-nums">
                              Hemat {formatRupiah(savedAmount)}
                            </span>
                          </div>
                        )}

                        <Link
                          href={`/products/${product.idProduk}`}
                          className="font-heading text-[14px] sm:text-[15px] font-semibold text-[#171725] hover:text-[#4737FF] line-clamp-2 block min-h-[2.55rem] leading-[1.35]"
                        >
                          {product.namaProduk}
                        </Link>

                        {displayStock > 0 && (
                          <div>
                            <div className="flex justify-between gap-2 text-xs text-[#5F6479] mb-1 tabular-nums">
                              <span>
                                {hasUsedRatio
                                  ? `Terpakai ${usedStock}/${totalStock}`
                                  : hasItemPromo
                                    ? 'Stok Promo'
                                    : 'Tersedia'}
                              </span>
                              <span className="font-semibold text-[#C2410C]">
                                Sisa {displayStock} pack
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-orange-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#D04500]"
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <PriceBlock product={product} reservePromoSpace />
                      </div>

                      <div className="pt-2.5 border-t border-[#E6E8F0] space-y-1.5 mt-auto">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickAddDeal(
                              product,
                              discountedPrice,
                              discountPct
                            )
                          }
                          className={`w-full justify-center min-h-[40px] max-md:min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 shrink-0 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                            isAdded
                              ? 'bg-[#0F5132] border border-transparent shadow-2xs'
                              : 'bg-[#D04500] hover:bg-[#B83D00] shadow-sm shadow-[#D04500]/20'
                          }`}
                        >
                          <ShoppingBag className="w-4 h-4 text-white shrink-0" />
                          <span>
                            {isAdded
                              ? 'Masuk!'
                              : hasItemPromo
                                ? 'Ambil Promo'
                                : '+ Keranjang'}
                          </span>
                        </button>

                        {dealExpInfo && (
                          <p className="text-xs text-[#5F6479] text-center tabular-nums">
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
