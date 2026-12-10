'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ShoppingBag,
  Check,
  Snowflake,
  MessageCircle,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { ProductCatalogResponse } from '@/types/api';
import {
  cn,
  getProductStock,
  hasExplicitStock,
} from '@/lib/utils';
import {
  formatAngka,
  formatDesimal,
  formatRupiah,
  formatTanggal,
} from '@/lib/format';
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
  style?: React.CSSProperties;
  'data-revealed'?: string;
}

const LOW_STOCK_THRESHOLD = 20;

export function formatGramLabel(rawBerat: number | undefined | null): string {
  const val = Number(rawBerat || 0);
  if (!Number.isFinite(val) || val <= 0) return '500 g';
  const grams = Math.round(val);
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${formatDesimal(kg, { maxDecimals: 2 })} kg`;
  }
  return `${formatAngka(grams)} g`;
}

/**
 * Mengurai tanggal "YYYY-MM-DD" secara deterministik tanpa Intl -> "18 Nov 2026".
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

  const isUrgent =
    typeof sisaHariFromApi === 'number' ? sisaHariFromApi <= 7 : false;

  const ymdMatch = cleaned.match(/(\d{4})-(\d{2})-(\d{2})/);
  const targetInput = ymdMatch
    ? `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`
    : cleaned;
  const formatted = formatTanggal(targetInput, {
    shortMonth: true,
    includeYear: true,
  });

  return {
    formatted: formatted === '-' ? cleaned : formatted,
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
  style,
  'data-revealed': dataRevealed,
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
  const isCriticalStock = !isOutOfStock && stock > 0 && stock <= 10;
  const showLowStockLine =
    !isOutOfStock && stock > 10 && stock <= LOW_STOCK_THRESHOLD;
  const isB2B = mounted && user?.tipeAkun === 'B2B';
  const hasValidWeight =
    Number.isFinite(Number(product.berat)) && Number(product.berat) > 0;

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
    setTimeout(() => setAdded(false), 1200);
  };

  const handleAskProduct = () => {
    openChatWithProduct(product, effectivePrice, discountPercent);
  };

  return (
    <article
      style={style}
      data-revealed={dataRevealed}
      className={cn(
        'relative min-w-0 group rounded-[12px] border border-[var(--ff-border)] hover:border-[#cbd5e1] bg-[var(--ff-surface)] shadow-xs hover:shadow-sm motion-safe:hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none flex flex-col overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ff-cta)]',
        className
      )}
    >
      {/* Foto Produk 4:3 */}
      <div className="relative aspect-[4/3] w-full bg-[var(--ff-bg)] overflow-hidden shrink-0">
        {showImage && imageUrl ? (
          <Image
            src={imageUrl}
            alt={product.namaProduk}
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw"
            unoptimized
            onError={() => setFailedImageUrl(imageUrl)}
            className={`object-cover object-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none ${
              isOutOfStock ? 'opacity-55 grayscale-[30%]' : ''
            }`}
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--ff-bg)] px-4 text-center ${
              isOutOfStock ? 'opacity-60' : ''
            }`}
          >
            <Snowflake
              className="h-7 w-7 text-[var(--ff-text-tertiary)]"
              aria-hidden="true"
            />
          </div>
        )}

        {hasPromo && !isOutOfStock && (
          <div className="absolute top-2.5 left-2.5 pointer-events-none">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--ff-deal)] text-white text-xs font-semibold leading-tight tabular-nums">
              -{discountPercent}%
            </span>
          </div>
        )}
      </div>

      {/* Konten Kartu */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3 w-full">
        <div className="flex-1 flex flex-col gap-1.5 w-full">
          <h3 className="w-full font-heading text-sm sm:text-[15px] font-semibold text-[var(--ff-text-primary)] group-hover:text-[var(--ff-cta)] transition-colors line-clamp-2 min-h-[2.45rem] sm:min-h-[2.6rem] leading-[1.35]">
            <Link
              href={`/products/${product.idProduk}`}
              className="focus:outline-none after:content-[''] after:absolute after:inset-0"
            >
              {product.namaProduk}
            </Link>
          </h3>

          {hasValidWeight && (
            <p className="text-xs text-[var(--ff-text-tertiary)] tabular-nums">
              {formatGramLabel(product.berat)}
            </p>
          )}

          <div className="mt-auto pt-1 space-y-1 w-full">
            <PriceBlock
              product={product}
              promoPercent={promoPercent}
              isOutOfStock={isOutOfStock}
              reservePromoSpace
            />

            {isOutOfStock ? (
              <p className="text-xs font-medium text-[var(--ff-text-tertiary)]">
                Stok habis
              </p>
            ) : isCriticalStock ? (
              <p className="text-xs font-semibold text-[var(--ff-danger-text)] tabular-nums">
                Sisa {stock} pack
              </p>
            ) : showLowStockLine ? (
              <p className="text-xs font-medium text-[var(--ff-deal-text)] tabular-nums">
                Sisa {stock} pack
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] tabular-nums">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[var(--ff-success)] shrink-0"
                />
                <span>Stok {formatAngka(stock)} pack</span>
              </p>
            )}

            {lowestTier && !isOutOfStock && (
              <p className="text-xs text-[var(--ff-text-secondary)] tabular-nums truncate">
                Grosir mulai {formatRupiah(lowestTier.hargaPerUnit)} (≥{' '}
                {lowestTier.minQty} pcs)
              </p>
            )}
          </div>
        </div>

        {/* Aksi di atas stretched-link */}
        <div className="relative z-10 pt-2 border-t border-[var(--ff-border)] w-full space-y-1.5 mt-auto">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAddToCart}
            aria-label={
              isOutOfStock
                ? `${product.namaProduk} stok habis`
                : `Tambah ${product.namaProduk} ke keranjang`
            }
            className={`w-full min-h-[44px] px-3 rounded-[10px] text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
              isOutOfStock
                ? 'bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] border border-[var(--ff-border)] cursor-not-allowed'
                : added
                  ? 'bg-[var(--ff-success-text)] text-white cursor-pointer'
                  : 'bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white active:scale-[0.98] cursor-pointer'
            }`}
          >
            {isOutOfStock ? (
              <span>Stok habis</span>
            ) : added ? (
              <>
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Ditambahkan</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tambah</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAskProduct}
            title={`Tanya admin tentang ${product.namaProduk}`}
            aria-label={`Tanya admin tentang ${product.namaProduk}`}
            className="w-full min-h-[36px] rounded-lg text-xs font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-cta)] hover:bg-[var(--ff-bg)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Tanya admin</span>
          </button>
        </div>
      </div>
    </article>
  );
}
