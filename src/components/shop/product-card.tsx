'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  Check,
  Snowflake,
  Layers,
  Flame,
  CalendarClock,
  MessageCircleQuestion,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { ProductCatalogResponse } from '@/types/api';
import {
  formatRupiah,
  getProductStock,
  hasExplicitStock,
} from '@/lib/utils';
import { useCartStore } from '@/store/cart-store';
import { useAuthStore } from '@/store/auth-store';
import { useChatStore } from '@/store/chat-store';

export interface ProductCardProps {
  product: ProductCatalogResponse;
  promoPercent?: number;
  onAddedToCart?: (product: ProductCatalogResponse) => void;
}

const numberFormatterId = new Intl.NumberFormat('id-ID');
const expDateFormatterId = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatGramLabel(rawBerat: number | undefined | null): string {
  const val = Number(rawBerat || 0);
  if (!Number.isFinite(val) || val <= 0) return '500 g';
  const grams = Math.round(val);
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${kg.toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`;
  }
  return `${numberFormatterId.format(grams)} g`;
}

/**
 * Mengurai tanggal "YYYY-MM-DD" menggunakan Date.UTC + timeZone: 'UTC'
 * agar bebas pergeseran zona waktu di semua perangkat/browser -> "18 Nov 2026".
 */
export function formatProductExpDate(
  rawDate: string | null | undefined,
  sisaHariFromApi?: number | null
): {
  formatted: string;
  isUrgent: boolean;
} | null {
  if (!rawDate || rawDate.trim() === '') return null;
  const cleaned = rawDate.replace(/^exp\s*:\s*/i, '').trim();
  if (!cleaned) return null;

  const ymdMatch = cleaned.match(/(\d{4})-(\d{2})-(\d{2})/);
  let utcDate: Date | null = null;

  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (year > 1970 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      utcDate = new Date(Date.UTC(year, month - 1, day));
    }
  } else {
    const parsed = new Date(cleaned);
    if (!Number.isNaN(parsed.getTime())) {
      utcDate = new Date(
        Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
      );
    }
  }

  if (!utcDate || Number.isNaN(utcDate.getTime())) {
    return {
      formatted: cleaned,
      isUrgent:
        typeof sisaHariFromApi === 'number' && sisaHariFromApi <= 7,
    };
  }

  const isUrgent =
    typeof sisaHariFromApi === 'number' ? sisaHariFromApi <= 7 : false;

  return {
    formatted: expDateFormatterId.format(utcDate),
    isUrgent,
  };
}

export function resolveProductImageUrl(
  rawUrl?: string | null
): string | null {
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

export interface ProductPromoInfo {
  isClearance: boolean;
  discountPercent: number;
  originalPrice: number | null;
  effectivePrice: number;
  finalPrice: number;
  labelDeal: string | null;
  stokClearance: number;
  nearestExpDate: string | null;
}

export function extractProductPromo(
  product: ProductCatalogResponse,
  overridePercent?: number
): ProductPromoInfo {
  const raw = product as unknown as Record<string, unknown>;
  const basePrice = Number(product.hargaEceran || 0);

  const firstBatch =
    Array.isArray(product.activeBatches) && product.activeBatches.length > 0
      ? product.activeBatches[0]
      : null;

  const nearestExpDate =
    typeof product.nearestExpDate === 'string' &&
    product.nearestExpDate.trim() !== ''
      ? product.nearestExpDate.trim()
      : firstBatch &&
          typeof firstBatch.tanggalExp === 'string' &&
          firstBatch.tanggalExp.trim() !== ''
        ? firstBatch.tanggalExp.trim()
        : typeof raw.tanggalExp === 'string' && raw.tanggalExp.trim() !== ''
          ? raw.tanggalExp.trim()
          : null;

  const isClearance = Boolean(product.isClearance ?? raw.isClearance);
  const stokClearance =
    typeof product.stokClearance === 'number' ? product.stokClearance : 0;

  const dealPriceCandidate =
    typeof product.hargaClearance === 'number' && product.hargaClearance > 0
      ? product.hargaClearance
      : typeof product.hargaSetelahDiskon === 'number' &&
          product.hargaSetelahDiskon > 0
        ? product.hargaSetelahDiskon
        : firstBatch &&
            firstBatch.isDeal &&
            typeof firstBatch.hargaEfektif === 'number' &&
            firstBatch.hargaEfektif > 0
          ? firstBatch.hargaEfektif
          : null;

  if (
    (isClearance || (dealPriceCandidate !== null && dealPriceCandidate < basePrice)) &&
    dealPriceCandidate !== null &&
    dealPriceCandidate < basePrice
  ) {
    const apiPct =
      typeof product.diskonPersen === 'number' && product.diskonPersen > 0
        ? Math.round(product.diskonPersen)
        : null;
    const pct =
      apiPct ??
      Math.max(
        1,
        Math.round(((basePrice - dealPriceCandidate) / basePrice) * 100)
      );
    return {
      isClearance: true,
      discountPercent: pct,
      originalPrice: basePrice,
      effectivePrice: dealPriceCandidate,
      finalPrice: dealPriceCandidate,
      labelDeal:
        product.labelDeal ||
        (pct >= 50 ? `Cuci Gudang (-${pct}%)` : `Promo Hemat (-${pct}%)`),
      stokClearance,
      nearestExpDate,
    };
  }

  if (isClearance && basePrice > 0) {
    const pct =
      typeof product.diskonPersen === 'number' && product.diskonPersen > 0
        ? Math.round(product.diskonPersen)
        : overridePercent ?? 50;
    const calculatedClearance = Math.round((basePrice * (100 - pct)) / 100);
    return {
      isClearance: true,
      discountPercent: pct,
      originalPrice: basePrice,
      effectivePrice: calculatedClearance,
      finalPrice: calculatedClearance,
      labelDeal:
        product.labelDeal ||
        (pct >= 50 ? `Cuci Gudang (-${pct}%)` : `Promo Hemat (-${pct}%)`),
      stokClearance,
      nearestExpDate,
    };
  }

  if (overridePercent && overridePercent > 0 && overridePercent < 90) {
    const discounted = Math.round((basePrice * (100 - overridePercent)) / 100);
    return {
      isClearance: false,
      discountPercent: overridePercent,
      originalPrice: basePrice,
      effectivePrice: discounted,
      finalPrice: discounted,
      labelDeal: `PROMO SPESIAL (-${overridePercent}%)`,
      stokClearance: 0,
      nearestExpDate,
    };
  }

  return {
    isClearance: false,
    discountPercent: 0,
    originalPrice: null,
    effectivePrice: basePrice,
    finalPrice: basePrice,
    labelDeal: null,
    stokClearance: 0,
    nearestExpDate,
  };
}

const emptySubscribe = () => () => {};

export default function ProductCard({
  product,
  promoPercent,
  onAddedToCart,
}: ProductCardProps) {
  const addItem = useCartStore((state) => state.addItem);
  const user = useAuthStore((state) => state.user);
  const openChatWithProduct = useChatStore(
    (state) => state.openChatWithProduct
  );
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [added, setAdded] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const explicitStock = hasExplicitStock(product);
  const stock = getProductStock(product);
  const isOutOfStock =
    product.isActive === false || (explicitStock && stock <= 0) || stock <= 0;
  const isLowStock = !isOutOfStock && explicitStock && stock <= 10;
  const isB2B = mounted && user?.tipeAkun === 'B2B';
  const hasValidWeight =
    Number.isFinite(Number(product.berat)) && Number(product.berat) > 0;
  const categoryLabel = product.kategori?.trim() || '';

  const {
    isClearance,
    discountPercent,
    originalPrice,
    effectivePrice,
    stokClearance,
    nearestExpDate,
  } = extractProductPromo(product, promoPercent);

  const raw = product as unknown as Record<string, unknown>;
  const hasTiering =
    Array.isArray(raw.tieringPrices) && raw.tieringPrices.length > 0;

  const firstBatchSisaHari =
    Array.isArray(product.activeBatches) && product.activeBatches.length > 0
      ? product.activeBatches[0].sisaHariExpired
      : null;

  const imageUrl = resolveProductImageUrl(product.gambar);
  const showImage = Boolean(imageUrl) && failedImageUrl !== imageUrl;
  const expInfo = formatProductExpDate(
    nearestExpDate,
    product.sisaHariExpired ?? firstBatchSisaHari ?? (isClearance ? 7 : null)
  );

  const handleAddToCart = () => {
    if (isOutOfStock) return;

    const itemToAdd =
      discountPercent > 0 &&
      !product.hargaClearance &&
      !product.hargaSetelahDiskon
        ? {
            ...product,
            isClearance: true,
            hargaClearance: effectivePrice,
            hargaSetelahDiskon: effectivePrice,
            diskonPersen: discountPercent,
          }
        : product;

    addItem(itemToAdd, 1);
    setAdded(true);
    if (onAddedToCart) {
      onAddedToCart(product);
    }
    setTimeout(() => setAdded(false), 1400);
  };

  const handleAskProduct = () => {
    openChatWithProduct(product, effectivePrice, discountPercent);
  };

  return (
    <article
      className={`relative @container group rounded-2xl border border-[#E6E8F0] hover:border-indigo-200 bg-white shadow-xs hover:shadow-md motion-safe:hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none flex flex-col overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#4737FF] ${
        isOutOfStock ? 'opacity-80' : ''
      }`}
    >
      {/* Foto Produk + Overlay Badge (Minimal 12px & Kontras WCAG AA) */}
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden shrink-0">
        {showImage && imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={product.namaProduk}
            loading="lazy"
            onError={() => setFailedImageUrl(imageUrl)}
            className={`w-full h-full object-cover motion-safe:group-hover:scale-105 transition-transform duration-300 motion-reduce:transition-none ${
              isOutOfStock ? 'grayscale-[45%] opacity-75' : ''
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-indigo-50/60 to-slate-100 px-4 text-center">
            <Snowflake className="h-7 w-7 text-[#4737FF]/60" />
            <span className="text-xs font-medium text-[#5F6479] line-clamp-1">
              {categoryLabel || 'Foto produk belum tersedia'}
            </span>
          </div>
        )}

        {/* Overlay Foto (Maksimal 2 badge: kiri atas status/promo & kanan bawah berat bersih jika tersedia) */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 pointer-events-none">
          {isOutOfStock ? (
            <span className="px-2.5 py-0.5 rounded-lg bg-slate-800 text-white text-xs font-bold shadow-2xs">
              Habis
            </span>
          ) : isClearance ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#D04500] text-white text-xs font-bold shadow-sm tabular-nums">
              <Flame className="w-3.5 h-3.5 fill-white text-white shrink-0" />
              <span>Promo -{discountPercent}%</span>
            </span>
          ) : discountPercent > 0 ? (
            <span className="px-2.5 py-0.5 rounded-lg bg-[#D04500] text-white text-xs font-bold shadow-sm tabular-nums">
              Promo -{discountPercent}%
            </span>
          ) : isLowStock ? (
            <span className="px-2.5 py-0.5 rounded-lg bg-[#D04500] text-white text-xs font-bold shadow-sm">
              Stok terbatas
            </span>
          ) : null}
        </div>

        {hasValidWeight && (
          <div className="absolute bottom-2.5 right-2.5 pointer-events-none">
            <span className="px-2.5 py-0.5 rounded-lg bg-white/95 text-[#171725] text-xs font-bold shadow-2xs shrink-0 tabular-nums">
              {formatGramLabel(product.berat)}
            </span>
          </div>
        )}
      </div>

      {/* Bagian Bawah Kartu: 4 Baris Vertikal Terpisah Selebar Penuh Kartu */}
      <div className="p-3.5 @[220px]:p-4 flex-1 flex flex-col justify-between gap-3 w-full">
        <div className="space-y-2 w-full">
          {/* 1. Baris Meta: Chip Kategori (kiri) & Tanggal Exp (kanan) */}
          {(categoryLabel || expInfo) && (
            <div className="w-full flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-h-[24px]">
              {categoryLabel && (
                <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/70 text-[#3730A3] text-xs font-semibold truncate max-w-full">
                  {categoryLabel}
                </span>
              )}

              {expInfo && (
                <span
                  className={`inline-flex items-center gap-1 text-xs shrink-0 tabular-nums ml-auto ${
                    expInfo.isUrgent
                      ? 'font-semibold text-[#C2410C]'
                      : 'font-medium text-[#5F6479]'
                  }`}
                >
                  <CalendarClock
                    className={`hidden @[210px]:inline-block w-3.5 h-3.5 shrink-0 ${
                      expInfo.isUrgent ? 'text-[#C2410C]' : 'text-[#5F6479]'
                    }`}
                  />
                  <span>Exp {expInfo.formatted}</span>
                </span>
              )}
            </div>
          )}

          {/* 2. Baris Nama Produk: 14-15px semi-bold maks 2 baris */}
          <h3 className="w-full font-heading text-[14px] @[220px]:text-[15px] font-semibold text-[#171725] group-hover:text-[#4737FF] transition-colors line-clamp-2 min-h-[2.55rem] leading-[1.35]">
            <Link
              href={`/products/${product.idProduk}`}
              className="focus:outline-none after:content-[''] after:absolute after:inset-0"
            >
              {product.namaProduk}
            </Link>
          </h3>

          {/* Info Stok & Badge Grosir B2B (khusus role B2B yang punya harga grosir bertingkat) */}
          <div className="w-full flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
            {isOutOfStock ? (
              <span className="font-semibold text-[#5F6479]">Stok habis</span>
            ) : isClearance ? (
              <span className="font-semibold text-[#C2410C]">
                {stokClearance > 0
                  ? `Sisa ${stokClearance} promo`
                  : `Stok: ${stock} unit`}
              </span>
            ) : (
              <span
                className={`font-semibold ${
                  isLowStock ? 'text-[#C2410C]' : 'text-[#0F5132]'
                }`}
              >
                Stok: {stock} unit
              </span>
            )}

            {isB2B && hasTiering && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/70 text-[#3730A3] font-semibold">
                <Layers className="w-3 h-3 shrink-0" />
                <span>Grosir B2B</span>
              </span>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-[#E6E8F0] space-y-3 w-full mt-auto">
          {/* 3. Baris Harga (Bold 16-18px, kontras WCAG AA) */}
          <div className="w-full flex flex-col gap-1">
            {originalPrice && discountPercent > 0 ? (
              <div className="w-full flex flex-wrap items-center gap-2 min-h-[22px]">
                <span className="text-xs @[220px]:text-[13px] leading-tight text-[#5F6479] line-through font-medium tabular-nums">
                  {formatRupiah(originalPrice)}
                </span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-[#C2410C] border border-orange-200/80 text-xs font-semibold leading-none tabular-nums">
                  -{discountPercent}%
                </span>
              </div>
            ) : (
              <div className="w-full min-h-[22px]" aria-hidden="true" />
            )}

            <div className="w-full flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className={`text-base @[220px]:text-lg font-bold tabular-nums leading-tight ${
                  isOutOfStock
                    ? 'text-[#5F6479]'
                    : 'text-[#171725] tracking-tight'
                }`}
              >
                {formatRupiah(effectivePrice)}
              </span>
              <span className="text-xs font-medium text-[#5F6479]">
                Harga satuan
              </span>
            </div>
          </div>

          {/* 4. Baris Tombol: Aksi beli oranye, tombol Tanya outline */}
          <div className="relative z-10 w-full flex items-center gap-2">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToCart}
              aria-label={
                isOutOfStock
                  ? `${product.namaProduk} habis`
                  : `Tambah ${product.namaProduk} ke keranjang`
              }
              className={`flex-1 min-w-0 h-10 @[220px]:h-11 px-2.5 @[220px]:px-3 rounded-xl text-xs @[210px]:text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                isOutOfStock
                  ? 'bg-slate-100 text-[#5F6479] cursor-not-allowed'
                  : added
                    ? 'bg-[#0F5132] border border-transparent text-white'
                    : 'bg-[#D04500] hover:bg-[#B83D00] text-white shadow-sm shadow-[#D04500]/20 active:scale-[0.98]'
              }`}
            >
              {added ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Masuk</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="hidden @[210px]:inline-block w-4 h-4 shrink-0" />
                  <span>+ Keranjang</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleAskProduct}
              title={`Tanya admin tentang ${product.namaProduk}`}
              aria-label="Tanya admin tentang produk ini"
              className="h-10 w-10 @[220px]:h-11 @[220px]:w-11 @[250px]:w-auto @[250px]:px-3 rounded-xl bg-white border border-[#4737FF]/35 text-[#3730A3] hover:border-[#4737FF] hover:bg-indigo-50/60 text-xs @[250px]:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
            >
              <MessageCircleQuestion className="w-4 h-4 shrink-0" />
              <span className="hidden @[250px]:inline">Tanya</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
