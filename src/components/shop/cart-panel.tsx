'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Minus,
  Plus,
  Snowflake,
  ShoppingBag,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { isCartItemAvailable, useCartStore } from '@/store/cart-store';
import { useAuthStore } from '@/store/auth-store';
import {
  evaluateCartItemPricing,
  getProductStock,
} from '@/lib/utils';
import { formatRupiah } from '@/lib/format';
import { resolveProductImageUrl } from '@/components/shop/product-card';

const emptySubscribe = () => () => {};

export default function CartPanel() {
  const items = useCartStore((state) => state.items);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const user = useAuthStore((state) => state.user);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const displayItems = useMemo(() => (mounted ? items : []), [mounted, items]);
  const { totalItems, subtotal, originalSubtotal, totalSaved } = useMemo(() => {
    let totalQty = 0;
    let finalTotal = 0;
    let origTotal = 0;
    let savedTotal = 0;

    for (const item of displayItems) {
      const safeQty =
        Number.isNaN(item.qty) || item.qty < 1 ? 1 : Math.floor(item.qty);
      totalQty += safeQty;
      if (item.selected && isCartItemAvailable(item)) {
        const pricing = evaluateCartItemPricing(
          item.product,
          safeQty,
          user?.tipeAkun
        );
        finalTotal += pricing.finalSubtotal;
        origTotal += pricing.originalSubtotal;
        savedTotal += pricing.savedAmount;
      }
    }

    return {
      totalItems: totalQty,
      subtotal: finalTotal,
      originalSubtotal: origTotal,
      totalSaved: savedTotal,
    };
  }, [displayItems, user?.tipeAkun]);

  return (
    <aside className="lezzat-cart hidden xl:flex xl:flex-col xl:w-[310px] shrink-0 bg-white border-l border-[#E6E8F0] p-5 h-dvh sticky top-0 justify-between">
      <div className="flex-1 overflow-y-auto pr-1">
        {/* Header Keranjang */}
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#E6E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <h2 className="font-heading text-base font-extrabold text-[#171725]">
              Keranjang Anda
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#FFEDD5] text-[#C2410C] text-xs font-extrabold tabular-nums">
            {totalItems} item
          </span>
        </div>

        {/* Kondisi Keranjang Kosong */}
        {displayItems.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] text-[#4737FF]/60 flex items-center justify-center mx-auto mb-3">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <p className="font-heading text-sm font-bold text-[#171725] mb-1">
              Keranjang masih kosong
            </p>
            <p className="text-xs text-[#5F6479] leading-relaxed">
              Pilih produk frozen food favorit Anda dari katalog untuk mulai
              belanja.
            </p>
          </div>
        ) : (
          /* Daftar Item di Keranjang */
          <div className="space-y-3.5">
            {displayItems.map((cartItem) => {
              const { product, qty } = cartItem;
              const safeQty =
                Number.isNaN(qty) || qty < 1 ? 1 : Math.floor(qty);
              const stock = getProductStock(product);
              const available = isCartItemAvailable(cartItem);
              const pricing = evaluateCartItemPricing(
                product,
                safeQty,
                user?.tipeAkun
              );
              const imgUrl = resolveProductImageUrl(product.gambar);

              return (
                <div
                  key={product.idProduk}
                  className="flex items-start gap-3 p-3 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] hover:border-[#D1CDFF] transition-colors"
                >
                  <div className="w-14 h-14 rounded-xl bg-[#E7EFFF] overflow-hidden shrink-0 flex items-center justify-center">
                    {imgUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgUrl}
                        alt={product.namaProduk}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Snowflake className="w-5 h-5 text-[#4737FF]/50" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-sm font-bold text-[#171725] truncate">
                        {product.namaProduk}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(product.idProduk)}
                        aria-label={`Hapus ${product.namaProduk}`}
                        className="w-8 h-8 -mt-1 -mr-1 rounded-lg flex items-center justify-center text-[#5F6479] hover:text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {pricing.hasDiscount ? (
                      <div className="mt-0.5 mb-2 space-y-1 tabular-nums">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs text-[#5F6479] line-through">
                            {formatRupiah(pricing.originalUnitPrice)}
                          </span>
                          <span className="text-xs font-extrabold text-[#C2410C]">
                            {formatRupiah(pricing.effectiveUnitPrice)}
                          </span>
                        </div>
                        {pricing.primaryPromoLabel && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#FFEDD5] text-[#C2410C] text-xs font-bold">
                            {pricing.primaryPromoLabel}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-extrabold text-[#4737FF] mt-0.5 mb-2 tabular-nums">
                        {formatRupiah(product.hargaEceran)}
                      </p>
                    )}

                    {/* Tombol Kuantitas (- 1 +) */}
                    <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#E6E8F0] px-1 py-0.5">
                      <button
                        type="button"
                        disabled={!available || safeQty <= 1}
                        onClick={() =>
                          updateQuantity(product.idProduk, safeQty - 1)
                        }
                        aria-label="Kurangi jumlah"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-slate-50 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-extrabold text-[#171725] min-w-[20px] text-center tabular-nums">
                        {safeQty}
                      </span>
                      <button
                        type="button"
                        disabled={!available || safeQty >= stock}
                        onClick={() =>
                          updateQuantity(product.idProduk, safeQty + 1)
                        }
                        aria-label="Tambah jumlah"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-slate-50 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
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

      {/* Ringkasan & Tombol Checkout */}
      <div className="pt-4 border-t border-[#E6E8F0] mt-4">
        <div className="space-y-2 text-xs mb-4 tabular-nums">
          {totalSaved > 0 && (
            <>
              <div className="flex justify-between text-[#5F6479]">
                <span>Harga Normal</span>
                <span className="line-through">
                  {formatRupiah(originalSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#0F5132] font-bold">
                <span>Hemat Promo &amp; Grosir</span>
                <span>- {formatRupiah(totalSaved)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-[#4B5068]">
            <span>Subtotal</span>
            <span className="font-semibold text-[#171725]">
              {formatRupiah(subtotal)}
            </span>
          </div>
          <div className="flex justify-between text-[#4B5068]">
            <span>Pengiriman</span>
            <span className="font-bold text-[#0F5132]">Gratis ≤ 5 km</span>
          </div>
          <div className="flex justify-between text-sm font-extrabold text-[#171725] pt-2.5 border-t border-[#E6E8F0]">
            <span>Total</span>
            <span className="text-[#4737FF]">{formatRupiah(subtotal)}</span>
          </div>
        </div>

        <Link
          href={displayItems.length > 0 ? '/cart' : '#'}
          aria-disabled={displayItems.length === 0}
          className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl py-3 px-5 text-sm font-bold transition-all ${
            displayItems.length > 0
              ? 'bg-[#F75C03] hover:bg-[#D94800] text-white shadow-md shadow-[#F75C03]/25'
              : 'bg-[#F1F3F8] text-[#5F6479] pointer-events-none'
          }`}
        >
          <span>Lihat Keranjang</span>
          <ArrowRight className="w-4 h-4" />
        </Link>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#5F6479]">
          <Snowflake className="w-3.5 h-3.5 text-[#4737FF]" />
          <span>Dijaga beku -18°C hingga tiba di rumah</span>
        </div>
      </div>
    </aside>
  );
}