'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ShoppingBag,
  Check,
  Snowflake,
  Layers,
  MessageCircleQuestion,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { ProductCatalogResponse } from '@/types/api';
import {
  cn,
  formatRupiah,
  getProductStock,
  hasExplicitStock,
} from '@/lib/utils';
import { useCartStore } from '@/store/cart-store';
import { useAuthStore } from '@/store/auth-store';
import { useChatStore } from '@/store/chat-store';
import PriceBlock, {
  extractProductPromo,
  type ProductPromoInfo,
} from '@/components/shop/price-block';

export { extractProductPromo, type ProductPromoInfo };

export interface ProductCardProps {
  product: ProductCatalogResponse;
  promoPercent?: number;
  onAddedToCart?: (product: ProductCatalogResponse) => void;
  className?: string;
}

const LOW_STOCK_THRESHOLD = 20;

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

const emptySubscribe = () => () => {};

export default function ProductCard({
  product,
  promoPercent,
  onAddedToCart,
  className,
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
  const showLowStockLine =
    !isOutOfStock && stock > 0 && stock <= LOW_STOCK_THRESHOLD;
  const isB2B = mounted && user?.tipeAkun === 'B2B';
  const hasValidWeight =
    Number.isFinite(Number(product.berat)) && Number(product.berat) > 0;
  const categoryLabel = product.kategori?.trim() || '';

  const { discountPercent, originalPrice, effectivePrice } =
    extractProductPromo(product, promoPercent);
  const hasPromo =
    discountPercent > 0 &&
    originalPrice !== null &&
    originalPrice > effectivePrice;

  const lowestTier = useMemo(() => {
    if (!isB2B || !Array.isArray(product.tieringPrices)) return null;
    const validTiers = product.tieringPrices.filter(
      (t) =>
        typeof t.minQty === 'number' &&
        t.minQty > 0 &&
        typeof t.hargaPerUnit === 'number' &&
        t.hargaPerUnit > 0
    );
    if (validTiers.length === 0) return null;
    return validTiers.reduce((best, cur) =>
      cur.hargaPerUnit < best.hargaPerUnit ||
      (cur.hargaPerUnit === best.hargaPerUnit && cur.minQty < best.minQty)
        ? cur
        : best
    );
  }, [isB2B, product.tieringPrices]);

  const imageUrl = resolveProductImageUrl(product.gambar);
  const showImage = Boolean(imageUrl) && failedImageUrl !== imageUrl;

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
      className={cn(
        'relative min-w-0 @container group rounded-2xl border border-[#E6E8F0] hover:border-indigo-200 bg-white shadow-xs hover:shadow-md motion-safe:hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none flex flex-col overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#4737FF]',
        className
      )}
    >
      {/* Foto Produk 4:3 */}
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden shrink-0">
        {showImage && imageUrl ? (
          <Image
            src={imageUrl}
            alt={product.namaProduk}
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1535px) 25vw, 20vw"
            unoptimized
            onError={() => setFailedImageUrl(imageUrl)}
            className={`object-cover motion-safe:group-hover:scale-105 transition-transform duration-300 motion-reduce:transition-none ${
              isOutOfStock ? 'grayscale-[40%] opacity-60' : ''
            }`}
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-indigo-50/60 to-slate-100 px-4 text-center ${
              isOutOfStock ? 'opacity-65' : ''
            }`}
          >
            <Snowflake className="h-7 w-7 text-[#4737FF]/60" />
            <span className="text-xs font-medium text-[#5F6479] line-clamp-1">
              {categoryLabel || 'Foto produk belum tersedia'}
            </span>
          </div>
        )}

        {hasPromo && (
          <div className="absolute top-2.5 left-2.5 pointer-events-none">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#D04500] text-white text-xs font-bold shadow-sm tabular-nums">
              -{discountPercent}%
            </span>
          </div>
        )}

        {hasValidWeight && (
          <div className="absolute bottom-2.5 right-2.5 pointer-events-none">
            <span className="px-2.5 py-0.5 rounded-lg bg-white/95 text-[#171725] text-xs font-bold shadow-2xs shrink-0 tabular-nums">
              {formatGramLabel(product.berat)}
            </span>
          </div>
        )}
      </div>

      {/* Konten Kartu */}
      <div className="pt-2 px-2.5 pb-2.5 md:p-3.5 md:@[220px]:p-4 flex-1 flex flex-col justify-between gap-1.5 md:gap-3 w-full">
        <div className="flex-1 flex flex-col gap-1 md:gap-2 w-full">
          {categoryLabel && (
            <div>
              <span className="inline-block px-2 md:px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/70 text-[#3730A3] text-[11px] md:text-xs leading-tight font-semibold truncate max-w-full">
                {categoryLabel}
              </span>
            </div>
          )}

          <h3 className="w-full font-heading text-[13px] md:text-[14px] md:@[220px]:text-[15px] font-semibold text-[#171725] group-hover:text-[#4737FF] transition-colors line-clamp-2 min-h-0 md:min-h-[2.55rem] leading-[1.25] md:leading-[1.35]">
            <Link
              href={`/products/${product.idProduk}`}
              className="focus:outline-none after:content-[''] after:absolute after:inset-0"
            >
              {product.namaProduk}
            </Link>
          </h3>

          <div className="max-md:mt-auto space-y-0.5 md:space-y-2 w-full">
            <PriceBlock
              product={product}
              promoPercent={promoPercent}
              isOutOfStock={isOutOfStock}
              reservePromoSpace
            />

            {showLowStockLine && (
              <p className="text-[11px] md:text-xs leading-tight font-semibold text-[#C2410C] tabular-nums">
                Sisa {stock} pack
              </p>
            )}

            {lowestTier && (
              <p className="inline-flex items-center gap-1 md:gap-1.5 md:px-2.5 md:py-1 md:rounded-lg md:bg-indigo-50/80 md:border md:border-indigo-200/70 text-[#3730A3] text-[11px] md:text-xs leading-tight font-semibold tabular-nums max-w-full">
                <Layers className="hidden md:inline-block w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Mulai {formatRupiah(lowestTier.hargaPerUnit)} untuk ≥{' '}
                  {lowestTier.minQty} pcs
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Dua Tombol di atas stretched-link */}
        <div className="relative z-10 pt-1.5 md:pt-2.5 border-t border-[#E6E8F0] w-full flex items-center gap-1.5 md:@[220px]:gap-2 mt-auto">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAddToCart}
            aria-label={
              isOutOfStock
                ? `${product.namaProduk} stok habis`
                : `Tambah ${product.namaProduk} ke keranjang`
            }
            className={`flex-1 min-w-0 h-11 md:h-10 md:@[220px]:h-11 px-2 md:@[220px]:px-2.5 rounded-xl text-xs md:@[265px]:text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 md:@[220px]:gap-1.5 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
              isOutOfStock
                ? 'bg-slate-100 text-[#5F6479] cursor-not-allowed'
                : added
                  ? 'bg-[#0F5132] border border-transparent text-white cursor-pointer'
                  : 'bg-[#D04500] hover:bg-[#B83D00] text-white shadow-sm shadow-[#D04500]/20 active:scale-[0.98] cursor-pointer'
            }`}
          >
            {isOutOfStock ? (
              <span>Stok habis</span>
            ) : added ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Masuk</span>
              </>
            ) : (
              <>
                <ShoppingBag className="hidden md:@[210px]:inline-block w-3.5 h-3.5 md:@[265px]:w-4 md:@[265px]:h-4 shrink-0" />
                <span>+ Keranjang</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAskProduct}
            title={`Tanya admin tentang ${product.namaProduk}`}
            aria-label="Tanya admin tentang produk ini"
            className="h-11 w-11 md:h-10 md:w-10 md:@[220px]:h-11 md:@[228px]:w-auto md:@[228px]:px-2.5 md:@[265px]:px-3 rounded-xl bg-white border border-[#4737FF]/35 text-[#3730A3] hover:border-[#4737FF] hover:bg-indigo-50/60 text-xs md:@[265px]:text-sm font-semibold inline-flex items-center justify-center gap-1 md:@[228px]:gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          >
            <MessageCircleQuestion className="w-4 h-4 shrink-0" />
            <span className="hidden md:@[228px]:inline">Tanya</span>
          </button>
        </div>
      </div>
    </article>
  );
}
