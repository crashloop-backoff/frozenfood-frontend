import React from 'react';
import { ProductCatalogResponse } from '@/types/api';
import { cn, formatRupiah } from '@/lib/utils';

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
    (isClearance ||
      (dealPriceCandidate !== null && dealPriceCandidate < basePrice)) &&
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
    const apiPct =
      typeof product.diskonPersen === 'number' && product.diskonPersen > 0
        ? Math.round(product.diskonPersen)
        : overridePercent && overridePercent > 0
          ? overridePercent
          : 0;
    if (apiPct > 0 && apiPct < 100) {
      const calculatedClearance = Math.round((basePrice * (100 - apiPct)) / 100);
      return {
        isClearance: true,
        discountPercent: apiPct,
        originalPrice: basePrice,
        effectivePrice: calculatedClearance,
        finalPrice: calculatedClearance,
        labelDeal:
          product.labelDeal ||
          (apiPct >= 50
            ? `Cuci Gudang (-${apiPct}%)`
            : `Promo Hemat (-${apiPct}%)`),
        stokClearance,
        nearestExpDate,
      };
    }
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

export interface PriceBlockProps {
  product: ProductCatalogResponse;
  promoPercent?: number;
  isOutOfStock?: boolean;
  reservePromoSpace?: boolean;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
}

/**
 * Komponen tampilan harga tunggal untuk katalog, hero, dan bagian promo
 * agar harga normal, harga promo, dan persentase hemat tampil seragam.
 */
export function PriceBlock({
  product,
  promoPercent,
  isOutOfStock = false,
  reservePromoSpace = false,
  size = 'md',
  align = 'left',
  className,
}: PriceBlockProps) {
  const promo = extractProductPromo(product, promoPercent);
  const hasPromo =
    promo.discountPercent > 0 &&
    promo.originalPrice !== null &&
    promo.originalPrice > promo.effectivePrice;

  const finalPriceSizeClass =
    size === 'sm'
      ? 'text-base font-bold'
      : 'text-base md:@[220px]:text-lg font-bold';

  const alignClass =
    align === 'right' ? 'items-end justify-end' : 'items-start justify-start';

  return (
    <div
      className={cn(
        'w-full flex flex-col gap-0.5 md:gap-1',
        align === 'right' && 'items-end',
        className
      )}
    >
      {hasPromo && promo.originalPrice !== null ? (
        <div
          className={cn(
            'w-full flex flex-wrap items-center gap-1.5 min-h-0 md:min-h-[20px]',
            align === 'right' && 'justify-end'
          )}
        >
          <span className="text-[11px] md:text-xs md:@[220px]:text-[13px] leading-tight text-[#5F6479] line-through font-medium tabular-nums">
            {formatRupiah(promo.originalPrice)}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-[#C2410C] border border-orange-200/80 text-[11px] md:text-xs font-semibold leading-none tabular-nums">
            -{promo.discountPercent}%
          </span>
        </div>
      ) : reservePromoSpace ? (
        <div className="max-md:hidden w-full min-h-[20px]" aria-hidden="true" />
      ) : null}

      <div
        className={cn(
          'w-full flex flex-wrap gap-x-2 gap-y-0.5',
          alignClass
        )}
      >
        <span
          className={`${finalPriceSizeClass} tabular-nums leading-tight ${
            isOutOfStock ? 'text-[#5F6479]' : 'text-[#171725] tracking-tight'
          }`}
        >
          {formatRupiah(promo.effectivePrice)}
        </span>
      </div>
    </div>
  );
}

export default PriceBlock;
