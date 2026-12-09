'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  RefreshCw,
  AlertCircle,
  Search,
  ArrowRight,
  ShoppingBag,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { getErrorMessage, getProductStock } from '@/lib/utils';
import { getWibYmdFromMs } from '@/lib/format';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';
import ShopHeader from '@/components/shop/shop-header';
import HeroCarousel from '@/components/shop/hero-carousel';
import FoodDealsSection, {
  type FoodDealItem,
} from '@/components/shop/food-deals-section';
import ProductCard, {
  extractProductPromo,
  formatProductExpDate,
} from '@/components/shop/product-card';
import IncompleteProfileBanner from '@/components/auth/incomplete-profile-banner';
import { useReveal } from '@/hooks/use-reveal';

function getClientWibMidnightMs(): number {
  const todayWibYmd = getWibYmdFromMs(Date.now());
  return Date.parse(`${todayWibYmd}T00:00:00Z`);
}

export interface HomeStorefrontClientProps {
  initialProducts: ProductCatalogResponse[] | null;
  benefitsSlot?: React.ReactNode;
  footerSlot: React.ReactNode;
}

function ScrollRevealCard({
  index,
  hiddenOnMobile,
  children,
}: {
  index: number;
  hiddenOnMobile?: boolean;
  children: React.ReactNode;
}) {
  const { ref, isRevealed } = useReveal<HTMLDivElement>({
    threshold: 0.05,
    rootMargin: '0px 0px -12px 0px',
  });

  return (
    <div
      ref={ref}
      style={{ '--i': index % 4 } as React.CSSProperties}
      data-revealed={isRevealed ? 'true' : 'false'}
      className={`ff-reveal min-w-0 flex flex-col [&>article]:flex-1 ${
        hiddenOnMobile ? 'max-md:hidden' : ''
      }`}
    >
      {children}
    </div>
  );
}

export default function HomeStorefrontClient({
  initialProducts,
  footerSlot,
}: HomeStorefrontClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlCategoryParam = searchParams.get('kategori')?.trim() || '';

  const user = useAuthStore((state) => state.user);
  const addItem = useCartStore((state) => state.addItem);

  const [todayMs, setTodayMs] = useState<number | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setTodayMs(getClientWibMidnightMs());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get('q')?.trim() || ''
  );
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [addedDealId, setAddedDealId] = useState<string | null>(null);
  const [expandedFilterKey, setExpandedFilterKey] = useState<string | null>(
    null
  );

  const { ref: catalogRevealRef, isRevealed: isCatalogRevealed } =
    useReveal<HTMLElement>();
  const { ref: aboutRevealRef, isRevealed: isAboutRevealed } =
    useReveal<HTMLElement>();
  const { ref: footerRevealRef, isRevealed: isFooterRevealed } =
    useReveal<HTMLDivElement>();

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

  // Sumber data Stok Terbatas (dipisahkan dari tampilan agar mudah diganti endpoint flash-deals)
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

    const mapped: FoodDealItem[] = sourceList.map((product) => {
      const totalStock = getProductStock(product);
      const promo = extractProductPromo(product);

      const originalPrice = promo.originalPrice ?? product.hargaEceran;
      const effectivePrice = promo.effectivePrice;
      const displayStock =
        promo.stokClearance > 0 ? promo.stokClearance : totalStock;

      let daysLeft: number | null = null;
      if (
        typeof product.sisaHariExpired === 'number' &&
        Number.isFinite(product.sisaHariExpired)
      ) {
        daysLeft = Math.max(0, Math.round(product.sisaHariExpired));
      } else if (promo.nearestExpDate && todayMs !== null) {
        const expMs = Date.parse(`${promo.nearestExpDate}T00:00:00Z`);
        if (Number.isFinite(expMs)) {
          const diffDays = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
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
    setTimeout(() => setAddedDealId(null), 1200);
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
  const isB2B = todayMs !== null && user?.tipeAkun === 'B2B';

  return (
    <div className="w-full min-w-0">
      {/* 1. Header Putih Sticky */}
      <ShopHeader searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      <div className="max-w-[1360px] w-full min-w-0 mx-auto pt-6 sm:pt-8 space-y-6 sm:space-y-10 max-md:pb-[88px]">
        <IncompleteProfileBanner />

        {/* 2. Hero Carousel Dua Kolom (geser otomatis 6 detik) */}
        <HeroCarousel featuredProducts={activeProducts} />

        {/* 3. Flash Deals (geser otomatis 5 detik) */}
        <FoodDealsSection
          items={fefoDealProducts}
          hasRealPromo={hasRealPromo}
          nearestExpFormatted={nearestExpFormatted}
          addedDealId={addedDealId}
          onAddDeal={handleQuickAddDeal}
        />

        {/* 5. Katalog Produk & Filter */}
        <section
          id="katalog"
          ref={catalogRevealRef}
          data-revealed={isCatalogRevealed ? 'true' : 'false'}
          className="ff-reveal scroll-mt-20 space-y-6 min-w-0"
        >
          <span id="katalog-produk" className="sr-only" aria-hidden="true" />

          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-3 min-w-0">
                <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-[-0.015em] leading-tight text-[var(--ff-text-primary)]">
                  Katalog
                </h2>
                <span className="text-sm text-[var(--ff-text-tertiary)] tabular-nums">
                  {filteredProducts.length} produk
                </span>
              </div>

              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-medium text-[var(--ff-cta)] hover:underline cursor-pointer"
                >
                  Hapus pencarian
                </button>
              )}
            </div>

            {/* Bar Filter Kategori + Sakelar Stok Tersedia */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 min-w-0">
              <div className="relative min-w-0 flex-1">
                <div
                  role="tablist"
                  aria-label="Filter kategori produk"
                  className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-0.5 pr-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === 'ALL'}
                    onClick={() => setSelectedCategory('ALL')}
                    className={`snap-start min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
                      selectedCategory === 'ALL'
                        ? 'bg-[var(--ff-cta)] text-white font-semibold'
                        : 'bg-[var(--ff-surface)] border border-[var(--ff-border)] text-[var(--ff-text-secondary)] font-medium hover:text-[var(--ff-text-primary)] hover:border-[#cbd5e1]'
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
                        className={`snap-start min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
                          isActive
                            ? 'bg-[var(--ff-cta)] text-white font-semibold'
                            : 'bg-[var(--ff-surface)] border border-[var(--ff-border)] text-[var(--ff-text-secondary)] font-medium hover:text-[var(--ff-text-primary)] hover:border-[#cbd5e1]'
                        }`}
                      >
                        {cat.name} ({cat.count})
                      </button>
                    );
                  })}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--ff-bg)] to-transparent"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlyAvailable}
                  onClick={() => setOnlyAvailable((prev) => !prev)}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-between lg:justify-start gap-3 px-4 py-2 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-border)] text-sm font-medium text-[var(--ff-text-primary)] hover:border-[#cbd5e1] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
                >
                  <span>Stok tersedia</span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
                      onlyAvailable ? 'bg-[var(--ff-cta)]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                        onlyAvailable ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Loading Shimmer */}
          {isLoading && (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-surface)] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] w-full ff-shimmer" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 w-4/5 rounded ff-shimmer" />
                    <div className="h-3 w-1/3 rounded ff-shimmer" />
                    <div className="h-5 w-1/2 rounded ff-shimmer" />
                    <div className="h-11 w-full rounded-[10px] ff-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error State */}
          {!isLoading && isError && (
            <div className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] p-8 text-center max-w-md mx-auto space-y-3">
              <AlertCircle
                className="w-7 h-7 text-[var(--ff-danger)] mx-auto"
                aria-hidden="true"
              />
              <h3 className="font-heading text-base font-semibold text-[var(--ff-text-primary)]">
                Gagal memuat katalog produk
              </h3>
              <p className="text-sm text-[var(--ff-text-secondary)]">
                {getErrorMessage(
                  error,
                  'Periksa koneksi internet Anda lalu coba muat ulang.'
                )}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Muat ulang</span>
              </button>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !isError && filteredProducts.length === 0 && (
            <div className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] p-10 text-center space-y-3">
              <Search
                className="w-7 h-7 text-[var(--ff-text-tertiary)] mx-auto"
                aria-hidden="true"
              />
              <h3 className="font-heading text-base font-semibold text-[var(--ff-text-primary)]">
                Produk tidak ditemukan
              </h3>
              <p className="text-sm text-[var(--ff-text-secondary)] max-w-sm mx-auto">
                Tidak ada produk yang cocok dengan filter atau kata kunci saat
                ini. Coba ubah pencarian atau tampilkan semua kategori.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
                >
                  Reset filter
                </button>
              </div>
            </div>
          )}

          {/* Grid Katalog: 2 mobile, 3 tablet, 4 desktop (>= 1280px) */}
          {!isLoading && !isError && filteredProducts.length > 0 && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                {filteredProducts.map((product, idx) => (
                  <ScrollRevealCard
                    key={product.idProduk}
                    index={idx}
                    hiddenOnMobile={!isCatalogExpanded && idx >= 8}
                  >
                    <ProductCard product={product} />
                  </ScrollRevealCard>
                ))}
              </div>

              {!isCatalogExpanded && filteredProducts.length > 8 && (
                <div className="md:hidden pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setExpandedFilterKey(filterKey)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[var(--ff-surface)] hover:bg-[var(--ff-bg)] border border-[var(--ff-border)] text-[var(--ff-cta)] text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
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

        {/* 6. Ringkasan Layanan & Mitra B2B (tanpa hiperbola/ikon dekoratif) */}
        <section
          ref={aboutRevealRef}
          data-revealed={isAboutRevealed ? 'true' : 'false'}
          className="ff-reveal bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
        >
          <div className="lg:col-span-7 min-w-0 space-y-3">
            <p className="text-xs font-medium text-[var(--ff-text-tertiary)]">
              {isB2B ? 'Akun Mitra Bisnis (B2B)' : BRAND_NAME}
            </p>
            <h2 className="font-heading text-xl sm:text-2xl font-bold tracking-[-0.015em] text-[var(--ff-text-primary)]">
              {isB2B
                ? 'Harga grosir bertingkat aktif di akun Anda'
                : 'Belanja eceran maupun pasokan usaha kuliner'}
            </h2>
            <p className="text-sm sm:text-base text-[var(--ff-text-secondary)] leading-relaxed">
              {isB2B
                ? 'Setiap produk dengan harga grosir otomatis menyesuaikan tarif bertingkat di keranjang, disertai nota PDF resmi untuk setiap transaksi.'
                : `${BRAND_NAME} mengelola stok makanan beku berdasarkan masa kedaluwarsa terdekat (FEFO) di ruang simpan -18°C dengan pengiriman berinsulasi untuk rumah tangga dan mitra kuliner.`}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              {isB2B ? (
                <a
                  href="#katalog"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>Belanja katalog grosir</span>
                </a>
              ) : (
                <Link
                  href="/register"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
                >
                  <span>Daftar akun mitra atau pelanggan</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              )}

              <Link
                href="/orders"
                className="min-h-[44px] inline-flex items-center text-sm font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-cta)] hover:underline underline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded px-1"
              >
                Lacak pesanan &amp; nota PDF
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-[12px] bg-[var(--ff-bg)] border border-[var(--ff-border)] space-y-1.5">
              <p className="font-heading text-sm font-semibold text-[var(--ff-text-primary)]">
                Pengiriman sameday
              </p>
              <p className="text-xs text-[var(--ff-text-secondary)] leading-relaxed tabular-nums">
                Operasional 09.00–21.00 WIB. Pesanan sebelum 15.00 WIB dikirim di
                hari yang sama.
              </p>
            </div>

            <div className="p-4 rounded-[12px] bg-[var(--ff-bg)] border border-[var(--ff-border)] space-y-1.5">
              <p className="font-heading text-sm font-semibold text-[var(--ff-text-primary)]">
                Nota PDF resmi
              </p>
              <p className="text-xs text-[var(--ff-text-secondary)] leading-relaxed">
                Pembayaran QRIS dan Virtual Account dilengkapi unduhan nota PDF
                otomatis.
              </p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <div
          ref={footerRevealRef}
          data-revealed={isFooterRevealed ? 'true' : 'false'}
          className="ff-reveal"
        >
          {footerSlot}
        </div>
      </div>
    </div>
  );
}
