'use client';

import React, {
  useState,
  useEffect,
  useMemo,
  Suspense,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Snowflake,
  Minus,
  Plus,
  ShoppingBag,
  AlertCircle,
  Check,
  Truck,
  ChevronRight,
  ChevronDown,
  ZoomIn,
  X,
  Trash2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/axios';
import {
  evaluateCartItemPricing,
  getErrorMessage,
  getProductStock,
  hasExplicitStock,
} from '@/lib/utils';
import { formatAngka, formatRupiah } from '@/lib/format';
import { ProductCatalogResponse } from '@/types/api';
import { isCartItemAvailable, useCartStore } from '@/store/cart-store';
import { useAuthStore } from '@/store/auth-store';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';
import ShopSidebar from '@/components/shop/sidebar';
import ShopHeader from '@/components/shop/shop-header';
import ShopFooter from '@/components/shop/footer';
import QuantityStepper from '@/components/shop/quantity-stepper';
import EmptyState from '@/components/shop/empty-state';
import ProductCard, {
  formatGramLabel,
  extractProductPromo,
  resolveProductImageUrl,
} from '@/components/shop/product-card';

const emptySubscribe = () => () => {};

interface ParsedDescriptionSection {
  key: 'deskripsi' | 'keunggulan' | 'penyajian' | 'penyimpanan';
  label: string;
  rawContent: string;
  bullets: string[];
}

/**
 * Memecah teks deskripsi secara aman jika terdapat penanda bagian
 * ("Keunggulan Produk", "Cara Penyajian", "Penyimpanan", dsb.)
 * tanpa mengubah isi kalimat dan tanpa menghapus kata.
 */
function parseProductDescription(rawText: string): {
  hasMarkers: boolean;
  fullText: string;
  sections: ParsedDescriptionSection[];
} {
  const cleaned = (rawText || '').trim();
  const defaultText =
    cleaned ||
    'Produk frozen food pilihan yang disimpan pada suhu standar rantai dingin -18°C untuk menjaga kualitas rasa, tekstur, dan nutrisi hingga tiba di tangan Anda.';

  const markerRegex =
    /(?:^|\n|\r|[.!?]\s+)(?=(?:Deskripsi(?:\s+Produk)?|Keunggulan(?:\s+Produk)?|Cara\s+Penyajian|Saran\s+Penyajian|Petunjuk\s+Penyajian|Cara\s+Penyimpanan|Petunjuk\s+Penyimpanan|Penyimpanan)\s*[:\-])/i;

  if (!markerRegex.test(defaultText)) {
    return {
      hasMarkers: false,
      fullText: defaultText,
      sections: [
        {
          key: 'deskripsi',
          label: 'Deskripsi',
          rawContent: defaultText,
          bullets: [],
        },
      ],
    };
  }

  const headerPattern =
    /(Deskripsi(?:\s+Produk)?|Keunggulan(?:\s+Produk)?|Cara\s+Penyajian|Saran\s+Penyajian|Petunjuk\s+Penyajian|Cara\s+Penyimpanan|Petunjuk\s+Penyimpanan|Penyimpanan)\s*[:\-]\s*/gi;

  const matches: {
    key: ParsedDescriptionSection['key'];
    label: string;
    startIndex: number;
    contentStart: number;
  }[] = [];

  let match: RegExpExecArray | null;
  while ((match = headerPattern.exec(defaultText)) !== null) {
    const rawHeader = match[1].toLowerCase();
    let key: ParsedDescriptionSection['key'] = 'deskripsi';
    let label = 'Deskripsi';

    if (rawHeader.includes('keunggulan')) {
      key = 'keunggulan';
      label = 'Keunggulan';
    } else if (rawHeader.includes('penyajian')) {
      key = 'penyajian';
      label = 'Cara Penyajian';
    } else if (rawHeader.includes('penyimpanan')) {
      key = 'penyimpanan';
      label = 'Penyimpanan';
    }

    matches.push({
      key,
      label,
      startIndex: match.index,
      contentStart: match.index + match[0].length,
    });
  }

  if (matches.length === 0) {
    return {
      hasMarkers: false,
      fullText: defaultText,
      sections: [
        {
          key: 'deskripsi',
          label: 'Deskripsi',
          rawContent: defaultText,
          bullets: [],
        },
      ],
    };
  }

  const sections: ParsedDescriptionSection[] = [];

  // Teks pembuka sebelum penanda pertama dimasukkan sebagai Deskripsi
  const introText = defaultText.slice(0, matches[0].startIndex).trim();
  if (introText) {
    sections.push({
      key: 'deskripsi',
      label: 'Deskripsi',
      rawContent: introText,
      bullets: [],
    });
  }

  matches.forEach((m, idx) => {
    const nextStart =
      idx + 1 < matches.length
        ? matches[idx + 1].startIndex
        : defaultText.length;
    const content = defaultText.slice(m.contentStart, nextStart).trim();
    if (!content) return;

    const shouldBullet = m.key === 'keunggulan' || m.key === 'penyajian';
    const bullets = shouldBullet
      ? content
          .split(/(?:\r?\n|•|\s+-\s+|(?<=[.!?])\s+)/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0)
      : [];

    const existing = sections.find((s) => s.key === m.key);
    if (existing) {
      existing.rawContent = `${existing.rawContent}\n${content}`;
      existing.bullets = [...existing.bullets, ...bullets];
    } else {
      sections.push({
        key: m.key,
        label: m.label,
        rawContent: content,
        bullets,
      });
    }
  });

  return {
    hasMarkers: sections.length > 1,
    fullText: defaultText,
    sections,
  };
}

/**
 * Mengekstrak daftar gambar produk (mendukung produk dengan 1 atau banyak gambar).
 */
function extractProductGallery(product: ProductCatalogResponse): string[] {
  const raw = product as unknown as Record<string, unknown>;
  const list: string[] = [];

  if (product.gambar && product.gambar.trim() !== '') {
    const resolved = resolveProductImageUrl(product.gambar);
    if (resolved) list.push(resolved);
  }

  const extraCandidates = [raw.galeri, raw.images, raw.fotoTambahan];
  extraCandidates.forEach((candidate) => {
    if (Array.isArray(candidate)) {
      candidate.forEach((item) => {
        if (typeof item === 'string' && item.trim() !== '') {
          const resolved = resolveProductImageUrl(item);
          if (resolved && !list.includes(resolved)) {
            list.push(resolved);
          }
        }
      });
    }
  });

  return list;
}

/**
 * Mengecek apakah data produk mendukung klaim Halal.
 */
function supportsHalalBadge(product: ProductCatalogResponse): boolean {
  const raw = product as unknown as Record<string, unknown>;
  if (raw.isHalal === true || Boolean(raw.sertifikatHalal)) {
    return true;
  }
  const combined = `${product.namaProduk || ''} ${product.kategori || ''} ${
    product.deskripsiProduk || ''
  }`.toLowerCase();
  return combined.includes('halal');
}

/**
 * Mengekstrak tabel harga bertingkat B2B jika API mengirimkannya.
 */
function extractB2BTiers(
  product: ProductCatalogResponse
): { minQty: number; maxQty?: number; price: number; label?: string }[] {
  const tiers: {
    minQty: number;
    maxQty?: number;
    price: number;
    label?: string;
  }[] = [];

  if (Array.isArray(product.tieringPrices) && product.tieringPrices.length > 0) {
    product.tieringPrices.forEach((t) => {
      if (t.minQty > 0 && t.hargaPerUnit > 0) {
        tiers.push({
          minQty: t.minQty,
          maxQty: t.maxQty,
          price: t.hargaPerUnit,
          label: t.maxQty
            ? `${t.minQty} – ${t.maxQty} unit`
            : `Min. ${t.minQty} unit`,
        });
      }
    });
    return tiers;
  }

  const raw = product as unknown as Record<string, unknown>;
  if (Array.isArray(raw.tierPrices)) {
    raw.tierPrices.forEach((t) => {
      if (t && typeof t === 'object') {
        const obj = t as Record<string, unknown>;
        const minQty = Number(obj.minQty ?? obj.minQuantity ?? 0);
        const price = Number(obj.price ?? obj.harga ?? obj.hargaPerUnit ?? 0);
        if (minQty > 0 && price > 0) {
          tiers.push({ minQty, price });
        }
      }
    });
  }

  return tiers;
}

function ProductDetailContent() {
  const params = useParams<{ id: string }>();
  const productId = params?.id || '';
  return <ProductDetailInner key={productId} productId={productId} />;
}

function ProductDetailInner({ productId }: { productId: string }) {
  const user = useAuthStore((state) => state.user);
  const cartItems = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [qty, setQty] = useState(1);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [toastProduct, setToastProduct] = useState<string | null>(null);
  const [selectedTabKey, setActiveTabKey] =
    useState<ParsedDescriptionSection['key']>('deskripsi');

  useBodyScrollLock(isCartDrawerOpen);

  // Tutup lightbox atau drawer dengan tombol Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
        setIsCartDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Query detail produk
  const {
    data: product,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ProductCatalogResponse>({
    queryKey: ['product', productId],
    queryFn: async () => {
      const response = await api.get<ProductCatalogResponse>(
        `/api/products/${productId}`
      );
      return response.data;
    },
    enabled: Boolean(productId),
    retry: 1,
  });

  // Query daftar katalog produk (menggunakan endpoint & queryKey yang sudah ada)
  const { data: catalogProducts = [], isLoading: isLoadingCatalog } = useQuery<
    ProductCatalogResponse[]
  >({
    queryKey: ['catalog-products'],
    queryFn: async () => {
      const res = await api.get<ProductCatalogResponse[]>('/api/products');
      return res.data;
    },
  });

  // Perbarui judul halaman & meta description secara dinamis
  useEffect(() => {
    if (!product) return;
    document.title = `${product.namaProduk} • Lezzat Frozen Food`;

    const summaryDesc = (
      product.deskripsiProduk ||
      `Beli ${product.namaProduk} segar dengan jaminan rantai dingin -18°C di Lezzat Frozen Food.`
    ).slice(0, 155);

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', summaryDesc);
  }, [product]);

  const explicitStock = product ? hasExplicitStock(product) : false;
  const safeStock = product ? getProductStock(product) : 0;
  const isOutOfStock =
    !product ||
    product.isActive === false ||
    (explicitStock && safeStock <= 0) ||
    safeStock <= 0;
  const isLowStock = !isOutOfStock && explicitStock && safeStock <= 10;

  const galleryImages = useMemo(
    () => (product ? extractProductGallery(product) : []),
    [product]
  );
  const activeImageUrl = galleryImages[selectedImageIdx] || galleryImages[0] || null;

  const { discountPercent, originalPrice, finalPrice, labelDeal } = useMemo(
    () =>
      product
        ? extractProductPromo(product)
        : {
            discountPercent: 0,
            originalPrice: null,
            finalPrice: 0,
            labelDeal: null,
          },
    [product]
  );

  const showHalalChip = useMemo(
    () => (product ? supportsHalalBadge(product) : false),
    [product]
  );

  const b2bTiers = useMemo(
    () => (product ? extractB2BTiers(product) : []),
    [product]
  );

  const parsedDescription = useMemo(
    () => parseProductDescription(product?.deskripsiProduk || ''),
    [product?.deskripsiProduk]
  );

  // Pastikan activeTabKey selalu valid tanpa setState di dalam useEffect
  const activeTabKey =
    parsedDescription.sections.length > 0 &&
    !parsedDescription.sections.some((s) => s.key === selectedTabKey)
      ? parsedDescription.sections[0].key
      : selectedTabKey;

  // 4. Filter "Produk Serupa" (Satu kategori, bukan produk yang sedang dibuka, urutkan promo/FEFO & stok tersedia dulu, habis di akhir, maks 8)
  const similarProducts = useMemo(() => {
    if (!product) return [];
    const currentCategory = (product.kategori || '').trim().toLowerCase();
    if (!currentCategory) return [];

    const sameCategory = catalogProducts.filter(
      (p) =>
        p.isActive !== false &&
        p.idProduk !== product.idProduk &&
        (p.kategori || '').trim().toLowerCase() === currentCategory
    );

    return sameCategory
      .sort((a, b) => {
        const stockA = getProductStock(a);
        const stockB = getProductStock(b);
        const availA = stockA > 0 ? 1 : 0;
        const availB = stockB > 0 ? 1 : 0;
        if (availA !== availB) return availB - availA;

        // Produk dengan diskon atau batch FEFO stok terbatas diutamakan
        const promoA =
          extractProductPromo(a).discountPercent > 0 ||
          (stockA > 0 && stockA <= 10)
            ? 1
            : 0;
        const promoB =
          extractProductPromo(b).discountPercent > 0 ||
          (stockB > 0 && stockB <= 10)
            ? 1
            : 0;
        if (promoA !== promoB) return promoB - promoA;

        return stockA - stockB;
      })
      .slice(0, 8);
  }, [catalogProducts, product]);

  // 5. Filter "Produk Lainnya" (Kategori lain, tanpa duplikasi dengan Produk Serupa & tanpa produk yang sedang dibuka, maks 8)
  const otherProducts = useMemo(() => {
    if (!product) return [];
    const similarIds = new Set(similarProducts.map((p) => p.idProduk));

    const candidates = catalogProducts.filter(
      (p) =>
        p.isActive !== false &&
        p.idProduk !== product.idProduk &&
        !similarIds.has(p.idProduk)
    );

    return candidates
      .sort((a, b) => {
        const availA = getProductStock(a) > 0 ? 1 : 0;
        const availB = getProductStock(b) > 0 ? 1 : 0;
        if (availA !== availB) return availB - availA;
        return 0;
      })
      .slice(0, 8);
  }, [catalogProducts, product, similarProducts]);

  const triggerAddedToast = (productName: string) => {
    setToastProduct(productName);
  };

  useEffect(() => {
    if (!toastProduct) return;
    const timer = setTimeout(() => setToastProduct(null), 4000);
    return () => clearTimeout(timer);
  }, [toastProduct]);

  const handleAddMainProduct = () => {
    if (!product || isOutOfStock) return;
    addItem(product, qty);
    triggerAddedToast(product.namaProduk);
  };

  const displayCartItems = useMemo(
    () => (mounted ? cartItems : []),
    [mounted, cartItems]
  );

  const { cartProductCount, totalCartQty, cartSubtotal } = useMemo(() => {
    let totalQty = 0;
    let totalAmount = 0;
    for (const item of displayCartItems) {
      const safeItemQty =
        Number.isNaN(item.qty) || item.qty < 1 ? 1 : Math.floor(item.qty);
      totalQty += safeItemQty;
      if (item.selected && isCartItemAvailable(item)) {
        totalAmount += evaluateCartItemPricing(
          item.product,
          safeItemQty,
          user?.tipeAkun
        ).finalSubtotal;
      }
    }
    return {
      cartProductCount: displayCartItems.length,
      totalCartQty: totalQty,
      cartSubtotal: totalAmount,
    };
  }, [displayCartItems, user?.tipeAkun]);

  const hasValidVolume = Boolean(product?.volume && Number(product.volume) > 0);
  const currentPricing = product
    ? evaluateCartItemPricing(product, qty, user?.tipeAkun)
    : null;
  const currentSubtotal = currentPricing ? currentPricing.finalSubtotal : 0;

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main pb-28 md:pb-20">
        <ShopHeader />

        <div className="max-w-[1200px] mx-auto pt-5 sm:pt-6 space-y-6">
          {/* Breadcrumb Ringkas di Bawah Header */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--ff-text-tertiary)] min-w-0"
          >
            <Link
              href="/"
              className="font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)] rounded"
            >
              Beranda
            </Link>

            {product?.kategori && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <Link
                  href={`/?kategori=${encodeURIComponent(
                    product.kategori
                  )}#katalog`}
                  className="font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] transition-colors truncate max-w-[180px] focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)] rounded"
                >
                  {product.kategori}
                </Link>
              </>
            )}

            {product?.namaProduk && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span
                  aria-current="page"
                  className="font-semibold text-[var(--ff-text-primary)] truncate max-w-[220px] sm:max-w-[360px]"
                >
                  {product.namaProduk}
                </span>
              </>
            )}
          </nav>

          {/* Skeleton Loading Hero */}
          {isLoading && (
            <section
              aria-busy="true"
              aria-label="Memuat detail produk"
              className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] shadow-xs p-5 sm:p-7"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
                <div className="lg:col-span-5">
                  <div className="aspect-square w-full rounded-[12px] ff-shimmer" />
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <div className="h-8 w-4/5 rounded ff-shimmer" />
                  <div className="h-8 w-40 rounded ff-shimmer" />
                  <div className="h-4 w-3/4 rounded ff-shimmer" />
                  <div className="h-20 w-full rounded-[12px] ff-shimmer" />
                  <div className="h-16 w-full rounded-[12px] ff-shimmer" />
                  <div className="h-12 w-full rounded-[10px] ff-shimmer" />
                </div>
              </div>
            </section>
          )}

          {/* Error State & Produk Tidak Ditemukan */}
          {!isLoading && (isError || !product) && (
            <EmptyState
              tone="danger"
              icon={<AlertCircle className="w-6 h-6" aria-hidden="true" />}
              title="Produk tidak ditemukan"
              description={getErrorMessage(
                error,
                'Maaf, produk yang Anda cari sedang tidak tersedia atau gagal dimuat.'
              )}
              action={
                <>
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[var(--ff-surface)] hover:bg-[var(--ff-bg)] border border-[var(--ff-border)] text-[var(--ff-text-primary)] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Coba lagi</span>
                  </button>
                  <Link
                    href="/"
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold transition-colors"
                  >
                    <span>Kembali ke katalog</span>
                  </Link>
                </>
              }
              className="my-6"
            />
          )}

          {/* Konten Utama Produk */}
          {!isLoading && !isError && product && (
            <>
              {/* Hero Produk Dua Kolom */}
              <section className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] shadow-xs p-5 sm:p-7">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                  {/* Kolom Kiri: Galeri Foto */}
                  <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
                    <div className="relative aspect-square w-full rounded-[12px] overflow-hidden bg-[var(--ff-bg)] border border-[var(--ff-border)] flex items-center justify-center group">
                      {activeImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setIsLightboxOpen(true)}
                          aria-label={`Perbesar foto ${product.namaProduk}`}
                          className="w-full h-full relative block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeImageUrl}
                            alt={product.namaProduk}
                            className="w-full h-full object-cover motion-safe:group-hover:scale-[1.03] transition-transform duration-300 motion-reduce:transition-none"
                          />
                          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ff-surface)]/95 border border-[var(--ff-border)] text-[var(--ff-text-primary)] text-xs font-semibold shadow-xs">
                            <ZoomIn className="w-3.5 h-3.5 text-[var(--ff-primary)]" aria-hidden="true" />
                            <span>Perbesar</span>
                          </span>
                        </button>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-[var(--ff-text-tertiary)] p-6 text-center">
                          <Snowflake className="w-14 h-14 mb-2" aria-hidden="true" />
                          <span className="text-xs font-medium">
                            {product.kategori || 'Lezzat Frozen Food'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Thumbnail Galeri */}
                    {galleryImages.length > 1 && (
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {galleryImages.map((imgUrl, idx) => {
                          const isSelected = idx === selectedImageIdx;
                          return (
                            <button
                              key={imgUrl}
                              type="button"
                              onClick={() => setSelectedImageIdx(idx)}
                              aria-label={`Pilih gambar ${idx + 1} untuk ${product.namaProduk}`}
                              className={`w-16 h-16 rounded-[10px] overflow-hidden border shrink-0 cursor-pointer transition-[border-color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)] ${
                                isSelected
                                  ? 'border-[var(--ff-primary)] ring-2 ring-[var(--ff-primary)]/20'
                                  : 'border-[var(--ff-border)] opacity-75 hover:opacity-100'
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={imgUrl}
                                alt={`${product.namaProduk} - gambar ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Kolom Kanan: Info, Harga, Spesifikasi & Pembelian */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="space-y-2">
                      {discountPercent > 0 && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--ff-accent)] text-white text-xs font-semibold tabular-nums">
                          {labelDeal || `Hemat ${discountPercent}%`}
                        </span>
                      )}

                      <h1 className="font-heading text-2xl sm:text-[28px] font-bold tracking-[-0.015em] text-[var(--ff-text-primary)] leading-tight">
                        {product.namaProduk}
                      </h1>
                    </div>

                    {/* Harga & Baris Info Ringkas (tanpa blok chip) */}
                    <div className="space-y-3 pb-4 border-b border-[var(--ff-border)]">
                      <div className="flex items-baseline flex-wrap gap-2.5 tabular-nums">
                        <span
                          className={`font-heading text-2xl sm:text-[28px] font-bold ${
                            originalPrice
                              ? 'text-[var(--ff-accent-text)]'
                              : 'text-[var(--ff-text-primary)]'
                          }`}
                        >
                          {formatRupiah(finalPrice || product.hargaEceran)}
                        </span>
                        {originalPrice && (
                          <span className="text-sm text-[var(--ff-text-tertiary)] line-through font-normal">
                            {formatRupiah(originalPrice)}
                          </span>
                        )}
                        <span className="text-xs text-[var(--ff-text-tertiary)] font-medium">
                          / {formatGramLabel(product.berat)}
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13px] text-[var(--ff-text-secondary)] leading-relaxed tabular-nums">
                        {[
                          'Suhu simpan -18°C',
                          showHalalChip ? 'Halal dan higienis' : null,
                          'Gratis ongkir ≤ 5 km',
                          'Sameday sebelum 15.00 WIB',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    {/* Ringkasan Deskripsi + Satu Tautan Detail Lengkap */}
                    <div className="space-y-1.5">
                      <p className="text-sm sm:text-base text-[var(--ff-text-secondary)] leading-relaxed max-w-[65ch] line-clamp-3">
                        {parsedDescription.sections[0]?.rawContent ||
                          parsedDescription.fullText}
                      </p>
                      {parsedDescription.fullText.length > 160 && (
                        <a
                          href="#informasi-produk"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ff-primary)] hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)] rounded"
                        >
                          <span>Lihat detail lengkap</span>
                        </a>
                      )}
                    </div>

                    {/* Daftar Spesifikasi Ringkas Satu Blok */}
                    <dl className="rounded-[12px] bg-[var(--ff-bg)] border border-[var(--ff-border)] divide-y divide-[var(--ff-border)] text-sm">
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-[var(--ff-text-secondary)]">
                          Berat bersih
                        </dt>
                        <dd className="font-semibold text-[var(--ff-text-primary)] tabular-nums">
                          {formatGramLabel(product.berat)}
                        </dd>
                      </div>

                      {hasValidVolume && (
                        <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                          <dt className="text-[var(--ff-text-secondary)]">
                            Volume
                          </dt>
                          <dd className="font-semibold text-[var(--ff-text-primary)] tabular-nums">
                            {formatAngka(Number(product.volume))} ml
                          </dd>
                        </div>
                      )}

                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-[var(--ff-text-secondary)]">
                          Ketersediaan
                        </dt>
                        <dd className="tabular-nums">
                          {isOutOfStock ? (
                            <span className="font-semibold text-[var(--ff-text-tertiary)]">
                              Stok habis
                            </span>
                          ) : isLowStock ? (
                            <span className="font-semibold text-[var(--ff-accent-text)]">
                              Sisa {formatAngka(safeStock)} pack
                            </span>
                          ) : explicitStock ? (
                            <span className="font-semibold text-[var(--ff-success-text)]">
                              Tersedia ({formatAngka(safeStock)} pack)
                            </span>
                          ) : (
                            <span className="font-semibold text-[var(--ff-success-text)]">
                              Tersedia
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    {/* Tabel Harga Bertingkat B2B Tenang */}
                    {b2bTiers.length > 0 && (
                      <div className="rounded-[12px] border border-[var(--ff-border)] overflow-hidden">
                        <div className="px-4 py-2.5 bg-[var(--ff-bg)] border-b border-[var(--ff-border)]">
                          <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--ff-text-primary)]">
                            Harga khusus mitra B2B
                          </h2>
                        </div>
                        <table className="w-full text-sm tabular-nums">
                          <thead className="bg-[var(--ff-surface)] border-b border-[var(--ff-border)] text-xs text-[var(--ff-text-tertiary)]">
                            <tr>
                              <th className="text-left font-medium px-4 py-2">
                                Minimal pembelian
                              </th>
                              <th className="text-right font-medium px-4 py-2">
                                Harga per unit
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--ff-border)] bg-[var(--ff-surface)]">
                            {b2bTiers.map((tier) => (
                              <tr key={tier.minQty}>
                                <td className="px-4 py-2.5 text-[var(--ff-text-secondary)]">
                                  {tier.label || `Min. ${tier.minQty} unit`}
                                </td>
                                <td className="px-4 py-2.5 text-right font-semibold text-[var(--ff-text-primary)]">
                                  {formatRupiah(tier.price)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Estimasi Tiba: Satu Baris Berikon */}
                    <p className="flex items-center gap-2 text-xs sm:text-sm text-[var(--ff-text-secondary)] tabular-nums">
                      <Truck
                        className="w-4 h-4 text-[var(--ff-primary)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Estimasi tiba hari ini untuk pesanan sebelum 15.00 WIB
                        (operasional 09.00–21.00 WIB, radius hingga 50 km).
                      </span>
                    </p>

                    {/* Area Beli (Stepper Bersama + Tombol Utama Indigo + Subtotal) */}
                    <div className="pt-2 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-[var(--ff-text-secondary)]">
                          Jumlah pembelian
                        </span>
                        <span className="font-medium text-[var(--ff-text-secondary)] tabular-nums">
                          Subtotal{' '}
                          <strong className="text-base font-bold text-[var(--ff-text-primary)]">
                            {formatRupiah(currentSubtotal)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <QuantityStepper
                          value={qty}
                          min={1}
                          max={safeStock}
                          disabled={isOutOfStock}
                          onChange={setQty}
                          itemName={product.namaProduk}
                          size="md"
                        />

                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={handleAddMainProduct}
                          className={`flex-1 min-w-[200px] min-h-[44px] h-11 inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold px-6 text-sm transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)] ${
                            isOutOfStock
                              ? 'bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] border border-[var(--ff-border)] cursor-not-allowed'
                              : 'bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white active:scale-[0.98]'
                          }`}
                        >
                          <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {isOutOfStock
                              ? 'Stok habis'
                              : 'Tambah ke keranjang'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Bagian Deskripsi Terstruktur */}
              <section
                id="informasi-produk"
                className="scroll-mt-20 bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] shadow-xs p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ff-border)]">
                  <h2 className="font-heading text-base sm:text-lg font-bold text-[var(--ff-text-primary)]">
                    Informasi produk
                  </h2>

                  {parsedDescription.hasMarkers && (
                    <div
                      role="tablist"
                      aria-label="Bagian informasi produk"
                      className="hidden sm:flex items-center gap-1.5"
                    >
                      {parsedDescription.sections.map((sec) => {
                        const isActive = activeTabKey === sec.key;
                        return (
                          <button
                            key={sec.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveTabKey(sec.key)}
                            className={`min-h-[38px] px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ff-primary)] ${
                              isActive
                                ? 'bg-[var(--ff-primary)] text-white'
                                : 'bg-[var(--ff-surface)] border border-[var(--ff-border)] text-[var(--ff-text-secondary)] hover:text-[var(--ff-text-primary)]'
                            }`}
                          >
                            {sec.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Isi Jika Tidak Ada Penanda: Tampilkan Seluruh Teks Apa Adanya sebagai Satu Paragraf */}
                {!parsedDescription.hasMarkers ? (
                  <div className="max-w-[65ch] text-sm sm:text-base text-[#4B5068] leading-relaxed whitespace-pre-line">
                    {parsedDescription.fullText}
                  </div>
                ) : (
                  <>
                    {/* Tampilan Panel Tab untuk Layar Tablet & Desktop */}
                    <div className="hidden sm:block">
                      {parsedDescription.sections.map((sec) => {
                        if (sec.key !== activeTabKey) return null;
                        return (
                          <div
                            key={sec.key}
                            role="tabpanel"
                            className="max-w-[65ch] text-sm sm:text-base text-[#4B5068] leading-relaxed space-y-2.5"
                          >
                            {sec.bullets.length > 1 ? (
                              <ul className="list-disc pl-5 space-y-2">
                                {sec.bullets.map((item, idx) => (
                                  <li key={idx} className="leading-relaxed">
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="whitespace-pre-line leading-relaxed">
                                {sec.rawContent}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Tampilan Accordion untuk Layar Mobile */}
                    <div className="sm:hidden divide-y divide-[#E6E8F0]">
                      {parsedDescription.sections.map((sec) => {
                        const isOpen = activeTabKey === sec.key;
                        return (
                          <div key={sec.key} className="py-2.5 first:pt-0 last:pb-0">
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => setActiveTabKey(sec.key)}
                              className="w-full min-h-[44px] flex items-center justify-between py-2 text-left font-heading text-sm font-bold text-[#171725] cursor-pointer"
                            >
                              <span>{sec.label}</span>
                              <ChevronDown
                                className={`w-4 h-4 text-[#5F6479] transition-transform ${
                                  isOpen ? 'rotate-180 text-[#4737FF]' : ''
                                }`}
                              />
                            </button>
                            {isOpen && (
                              <div className="pt-2 pb-1 max-w-[65ch] text-sm text-[#4B5068] leading-relaxed">
                                {sec.bullets.length > 1 ? (
                                  <ul className="list-disc pl-5 space-y-1.5">
                                    {sec.bullets.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="whitespace-pre-line">
                                    {sec.rawContent}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>

              {/* Skeleton Rekomendasi saat daftar katalog sedang dimuat */}
              {isLoadingCatalog && (
                <section
                  aria-busy="true"
                  className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-5 space-y-4 animate-pulse"
                >
                  <div className="h-6 w-56 rounded-lg bg-slate-100" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-64 rounded-xl bg-slate-100"
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* 4. SECTION "PRODUK SERUPA" */}
              {!isLoadingCatalog && similarProducts.length > 0 && (
                <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                        Produk Serupa di {product.kategori || 'Kategori Ini'}
                      </h2>
                      <p className="text-xs text-[#5F6479] mt-0.5">
                        Pilihan sejenis yang siap dikirim dengan standar rantai
                        dingin -18°C
                      </p>
                    </div>

                    <Link
                      href={`/?kategori=${encodeURIComponent(
                        product.kategori || ''
                      )}#katalog-produk`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#4737FF] hover:underline shrink-0"
                    >
                      <span>Lihat semua</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Mobile: Horizontal Scroll-Snap | Tablet & Desktop: Auto-fill Grid min 190px, maks 4 kolom */}
                  <div className="flex sm:grid sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] lg:grid-cols-4 gap-3.5 sm:gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-2 sm:pb-0 -mx-1 px-1 sm:mx-0 sm:px-0">
                    {similarProducts.map((item) => (
                      <div
                        key={item.idProduk}
                        className="min-w-[200px] max-w-[230px] sm:min-w-0 sm:max-w-none shrink-0 snap-start"
                      >
                        <ProductCard
                          product={item}
                          onAddedToCart={(p) => triggerAddedToast(p.namaProduk)}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 5. SECTION "PRODUK LAINNYA" */}
              {!isLoadingCatalog && otherProducts.length > 0 && (
                <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                        Produk Lainnya
                      </h2>
                      <p className="text-xs text-[#5F6479] mt-0.5">
                        Jelajahi produk frozen food pilihan dari kategori
                        lainnya
                      </p>
                    </div>

                    <Link
                      href="/#katalog-produk"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#4737FF] hover:underline shrink-0"
                    >
                      <span>Lihat semua produk</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="flex sm:grid sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] lg:grid-cols-4 gap-3.5 sm:gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-2 sm:pb-0 -mx-1 px-1 sm:mx-0 sm:px-0">
                    {otherProducts.map((item) => (
                      <div
                        key={item.idProduk}
                        className="min-w-[200px] max-w-[230px] sm:min-w-0 sm:max-w-none shrink-0 snap-start"
                      >
                        <ProductCard
                          product={item}
                          onAddedToCart={(p) => triggerAddedToast(p.namaProduk)}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Fallback jika Produk Serupa & Produk Lainnya sama-sama kosong */}
              {!isLoadingCatalog &&
                similarProducts.length === 0 &&
                otherProducts.length === 0 && (
                  <section className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-sm font-bold text-[var(--ff-text-primary)]">
                        Ingin melihat produk lainnya?
                      </h2>
                      <p className="text-xs text-[var(--ff-text-tertiary)]">
                        Temukan lebih banyak pilihan produk beku di halaman
                        utama kami.
                      </p>
                    </div>
                    <Link
                      href="/#katalog"
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-xs font-semibold transition-colors"
                    >
                      <span>Lihat katalog lengkap</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </section>
                )}
            </>
          )}

          <ShopFooter />
        </div>
      </main>

      {/* Sticky Bottom Bar untuk Layar Mobile (Safe-area padding, target sentuh >= 44px) */}
      {!isLoading && !isError && product && (
        <div className="fixed bottom-0 left-0 right-0 z-30 md:hidden bg-[var(--ff-surface)] border-t border-[var(--ff-border)] px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-sm">
          <div className="flex items-center justify-between gap-2.5 max-w-lg mx-auto">
            <div className="min-w-0">
              <span className="text-xs text-[var(--ff-text-tertiary)] font-medium block leading-tight tabular-nums">
                Subtotal ({formatAngka(qty)} item)
              </span>
              <span className="font-heading text-base font-bold text-[var(--ff-text-primary)] block truncate tabular-nums">
                {formatRupiah(currentSubtotal)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <QuantityStepper
                value={qty}
                min={1}
                max={safeStock}
                disabled={isOutOfStock}
                onChange={setQty}
                itemName={product.namaProduk}
                size="md"
              />

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddMainProduct}
                className={`h-11 inline-flex items-center justify-center gap-1.5 rounded-[10px] font-semibold px-3.5 text-xs transition-[background-color,transform] duration-150 cursor-pointer ${
                  isOutOfStock
                    ? 'bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] border border-[var(--ff-border)] cursor-not-allowed'
                    : 'bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white active:scale-[0.98]'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isOutOfStock ? 'Habis' : 'Tambah'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast "Ditambahkan ke keranjang" */}
      {toastProduct && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 inset-x-4 sm:inset-x-auto sm:right-4 sm:w-full sm:max-w-sm z-[55] rounded-[12px] bg-[var(--ff-surface)] border border-[var(--ff-border)] shadow-sm p-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#ECFDF5] text-[#0F5132] flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--ff-text-primary)]">
                Ditambahkan ke keranjang
              </p>
              <p className="text-xs text-[var(--ff-text-tertiary)] truncate">
                {toastProduct}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setToastProduct(null);
              setIsCartDrawerOpen(true);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-[10px] bg-[var(--ff-pill-indigo-bg)] hover:bg-[var(--ff-primary)] text-[var(--ff-primary)] hover:text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
          >
            Lihat keranjang
          </button>
        </div>
      )}

      {/* Drawer Keranjang */}
      {mounted &&
        isCartDrawerOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keranjang Belanja Anda"
            className="fixed inset-0 z-[999] !m-0 flex justify-end overflow-hidden"
          >
            <div
              aria-hidden="true"
              onClick={() => setIsCartDrawerOpen(false)}
              className="fixed inset-0 bg-slate-950/40 transition-opacity"
            />
            <aside
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-sm bg-[var(--ff-surface)] h-full shadow-sm border-l border-[var(--ff-border)] p-5 flex flex-col justify-between"
            >
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E6E8F0]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#4737FF]/10 text-[#4737FF] flex items-center justify-center">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-heading text-sm font-extrabold text-[#171725]">
                        Keranjang Anda
                      </h2>
                      <p className="text-xs text-[#5F6479] tabular-nums">
                        {formatAngka(cartProductCount)} produk (
                        {formatAngka(totalCartQty)} pcs)
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCartDrawerOpen(false)}
                    aria-label="Tutup keranjang"
                    className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

              {displayCartItems.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#5F6479] flex items-center justify-center mx-auto">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-[#171725]">
                    Keranjang Anda masih kosong
                  </p>
                  <p className="text-xs text-[#5F6479]">
                    Tambahkan produk pilihan Anda untuk mulai berbelanja.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayCartItems.map((cartItem) => {
                    const { product: itemProd, qty: itemQty } = cartItem;
                    const safeItemQty =
                      Number.isNaN(itemQty) || itemQty < 1
                        ? 1
                        : Math.floor(itemQty);
                    const itemStock = getProductStock(itemProd);
                    const itemAvailable = isCartItemAvailable(cartItem);
                    const itemPricing = evaluateCartItemPricing(
                      itemProd,
                      safeItemQty,
                      user?.tipeAkun
                    );
                    const thumbUrl = resolveProductImageUrl(itemProd.gambar);

                    return (
                      <div
                        key={itemProd.idProduk}
                        className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-[#E6E8F0]"
                      >
                        <div className="w-14 h-14 rounded-xl bg-white overflow-hidden shrink-0 flex items-center justify-center border border-[#E6E8F0]">
                          {thumbUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumbUrl}
                              alt={itemProd.namaProduk}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Snowflake className="w-4 h-4 text-[#4737FF]/45" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-sm font-bold text-[#171725] truncate">
                              {itemProd.namaProduk}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeItem(itemProd.idProduk)}
                              aria-label={`Hapus ${itemProd.namaProduk}`}
                              className="w-10 h-10 sm:w-8 sm:h-8 -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center text-[#5F6479] hover:text-[#B91C1C] hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {itemPricing.hasDiscount ? (
                            <div className="flex items-baseline gap-1.5 mt-0.5 mb-2 tabular-nums">
                              <span className="text-xs text-[#5F6479] line-through">
                                {formatRupiah(itemPricing.originalUnitPrice)}
                              </span>
                              <span className="text-xs font-extrabold text-[#C2410C]">
                                {formatRupiah(itemPricing.effectiveUnitPrice)}
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs font-extrabold text-[#4737FF] mt-0.5 mb-2 tabular-nums">
                              {formatRupiah(itemPricing.originalUnitPrice)}
                            </p>
                          )}

                          <div className="inline-flex items-center rounded-xl bg-white border border-[#E6E8F0]">
                            <button
                              type="button"
                              disabled={!itemAvailable || safeItemQty <= 1}
                              onClick={() =>
                                updateQuantity(
                                  itemProd.idProduk,
                                  safeItemQty - 1
                                )
                              }
                              aria-label="Kurangi jumlah"
                              className="w-10 h-10 sm:w-8 sm:h-8 rounded-l-xl flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-slate-50 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold text-[#171725] min-w-[24px] text-center tabular-nums">
                              {formatAngka(safeItemQty)}
                            </span>
                            <button
                              type="button"
                              disabled={
                                !itemAvailable || safeItemQty >= itemStock
                              }
                              onClick={() =>
                                updateQuantity(
                                  itemProd.idProduk,
                                  safeItemQty + 1
                                )
                              }
                              aria-label="Tambah jumlah"
                              className="w-10 h-10 sm:w-8 sm:h-8 rounded-r-xl flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-slate-50 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E6E8F0] space-y-3">
              <div className="space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between text-[#4B5068]">
                  <span>Pengiriman</span>
                  <span className="font-bold text-[#0F5132]">
                    Gratis ≤ 5 km
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-[#171725] pt-2 border-t border-[#E6E8F0]">
                  <span>Subtotal</span>
                  <span className="text-[#4737FF]">
                    {formatRupiah(cartSubtotal)}
                  </span>
                </div>
              </div>

              <Link
                href={displayCartItems.length > 0 ? '/cart' : '#'}
                aria-disabled={displayCartItems.length === 0}
                onClick={() => setIsCartDrawerOpen(false)}
                className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[10px] py-3 px-4 text-sm font-semibold transition-colors ${
                  displayCartItems.length > 0
                    ? 'bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white'
                    : 'bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] pointer-events-none'
                }`}
              >
                <span>Lihat keranjang</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              </div>
            </aside>
          </div>,
          document.body
        )}

      {/* Lightbox Sederhana untuk Zoom Gambar */}
      {isLightboxOpen && activeImageUrl && product && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau gambar ${product.namaProduk}`}
          onClick={() => setIsLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-[var(--ff-surface)] rounded-[12px] p-3 shadow-sm border border-[var(--ff-border)]"
          >
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Tutup pratinjau gambar"
              className="absolute top-5 right-5 z-10 w-11 h-11 sm:w-9 sm:h-9 rounded-[10px] bg-[var(--ff-surface)] hover:bg-[var(--ff-bg)] text-[var(--ff-text-primary)] border border-[var(--ff-border)] flex items-center justify-center shadow-xs cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="aspect-square w-full rounded-[10px] overflow-hidden bg-[var(--ff-bg)] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeImageUrl}
                alt={product.namaProduk}
                className="w-full h-full object-contain"
              />
            </div>

            <p className="text-center text-sm font-semibold text-[var(--ff-text-primary)] mt-2.5">
              {product.namaProduk}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="lezzat-shell">
          <ShopSidebar hideMobileTopbar />
          <main className="lezzat-main">
            <div className="max-w-[1200px] mx-auto">
              <div className="bg-[var(--ff-surface)] rounded-[12px] border border-[var(--ff-border)] p-8 ff-shimmer h-96" />
            </div>
          </main>
        </div>
      }
    >
      <ProductDetailContent />
    </Suspense>
  );
}