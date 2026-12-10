'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ChevronUp,
  Info,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { evaluateCartItemPricing } from '@/lib/utils';
import { formatDesimal, formatRupiah } from '@/lib/format';
import type { CartItem } from '@/store/cart-store';
import type { DeliveryEstimateResponse, OrderResponse, TipeAkun } from '@/types/api';

interface CheckoutSummaryProps {
  items: CartItem[];
  tipeAkun?: TipeAkun;
  subtotal: number;
  originalSubtotal: number;
  totalSaved: number;
  estimate: DeliveryEstimateResponse | null;
  isEstimating: boolean;
  isPihakKetiga: boolean;
  pratinjauTotalKeseluruhan: number;
  pendingOrder: OrderResponse | null;
  infoNotice: string | null;
  submitError: string | null;
  isSubmitting: boolean;
  missingReason: string | null;
  onEditCart: () => void;
  onStartFreshCheckout: () => void;
}

function formatJarakId(km: number): string {
  return formatDesimal(km, { minDecimals: 1, maxDecimals: 1 });
}

function SummaryItemsAndPrices({
  items,
  tipeAkun,
  subtotal,
  originalSubtotal,
  totalSaved,
  estimate,
  isEstimating,
  isPihakKetiga,
  pratinjauTotalKeseluruhan,
}: Pick<
  CheckoutSummaryProps,
  | 'items'
  | 'tipeAkun'
  | 'subtotal'
  | 'originalSubtotal'
  | 'totalSaved'
  | 'estimate'
  | 'isEstimating'
  | 'isPihakKetiga'
  | 'pratinjauTotalKeseluruhan'
>) {
  const displayedSubtotal = totalSaved > 0 ? originalSubtotal : subtotal;

  return (
    <>
      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        {items.map(({ product, qty }) => {
          const safeQty = Number.isNaN(qty) || qty < 1 ? 1 : qty;
          const pricing = evaluateCartItemPricing(product, safeQty, tipeAkun);

          return (
            <div
              key={product.idProduk}
              className="flex flex-col gap-1.5 text-sm pb-3 border-b border-[#E6E8F0] last:border-b-0 last:pb-0"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="font-bold text-[#171725] leading-snug break-words">
                    {product.namaProduk}
                  </p>
                  {pricing.hasDiscount ? (
                    <div className="mt-1 space-y-0.5">
                      {pricing.lines.map((line, idx) => (
                        <p key={idx} className="text-xs text-[#4B5068]">
                          {line.qty} ×{' '}
                          {line.isDiscounted && (
                            <span className="line-through text-[#5F6479] mr-1">
                              {formatRupiah(pricing.originalUnitPrice)}
                            </span>
                          )}
                          <strong
                            className={
                              line.isDiscounted
                                ? 'text-[#C2410C]'
                                : 'text-[#171725]'
                            }
                          >
                            {formatRupiah(line.unitPrice)}
                          </strong>{' '}
                          {line.isDiscounted && (
                            <span className="inline-block ml-1 px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-xs font-bold">
                              {line.label}
                            </span>
                          )}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#4B5068] mt-0.5">
                      {safeQty} × {formatRupiah(product.hargaEceran)}
                    </p>
                  )}
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  {pricing.hasDiscount && (
                    <span className="block text-xs text-[#5F6479] line-through">
                      {formatRupiah(pricing.originalSubtotal)}
                    </span>
                  )}
                  <span
                    className={`text-sm font-extrabold ${
                      pricing.hasDiscount ? 'text-[#C2410C]' : 'text-[#171725]'
                    }`}
                  >
                    {formatRupiah(pricing.finalSubtotal)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rincian Harga: Subtotal, Diskon, Ongkir (+ dasar jarak), Total */}
      <div className="space-y-2.5 text-sm pt-3 border-t border-[#E6E8F0]">
        <div className="flex items-center justify-between gap-2 text-[#4B5068]">
          <span>Subtotal</span>
          <span className="font-semibold text-[#171725] tabular-nums">
            {formatRupiah(displayedSubtotal)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#4B5068]">Diskon</span>
          <span
            className={`font-semibold tabular-nums ${
              totalSaved > 0 ? 'text-[#0F5132] font-bold' : 'text-[#5F6479]'
            }`}
          >
            {totalSaved > 0 ? `- ${formatRupiah(totalSaved)}` : 'Rp 0'}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#4B5068]">Ongkir</span>
            {isEstimating ? (
              <span
                aria-label="Menghitung ongkir"
                className="inline-block h-5 w-24 rounded-lg bg-[#F1F3F8] animate-pulse"
              />
            ) : (
              <span
                className={`font-bold text-right tabular-nums ${
                  !estimate
                    ? 'text-[#5F6479]'
                    : isPihakKetiga
                      ? 'text-[#B45309]'
                      : 'text-[#0F5132]'
                }`}
              >
                {!estimate
                  ? 'Belum dihitung'
                  : isPihakKetiga
                    ? 'Menunggu konfirmasi admin'
                    : estimate.ongkir === 0
                      ? 'Gratis'
                      : formatRupiah(estimate.ongkir)}
              </span>
            )}
          </div>
          <p className="text-xs text-[#5F6479] leading-snug">
            {isEstimating
              ? 'Sedang menghitung jarak pengiriman dari toko...'
              : !estimate
                ? 'Ongkir dihitung otomatis berdasarkan jarak lokasi Anda dari toko.'
                : isPihakKetiga
                  ? `Berdasarkan jarak ${formatJarakId(estimate.jarakKm)} km dari toko • Ongkir pihak ketiga dikonfirmasi admin.`
                  : estimate.ongkir === 0
                    ? `Berdasarkan jarak ${formatJarakId(estimate.jarakKm)} km dari toko (gratis ongkir jarak dekat).`
                    : `Berdasarkan jarak ${formatJarakId(estimate.jarakKm)} km dari toko (${estimate.jarakDibulatkanKm} km dibulatkan).`}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 text-base font-extrabold text-[#171725] pt-3 border-t border-[#E6E8F0]">
          <span>Total</span>
          {isEstimating ? (
            <span
              aria-label="Menghitung total"
              className="inline-block h-6 w-28 rounded-lg bg-[#F1F3F8] animate-pulse"
            />
          ) : (
            <span className="text-right text-[#4737FF] tabular-nums">
              {!estimate
                ? formatRupiah(subtotal)
                : isPihakKetiga
                  ? 'Menunggu konfirmasi admin'
                  : formatRupiah(pratinjauTotalKeseluruhan)}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

function PayActionBlock({
  pendingOrder,
  infoNotice,
  submitError,
  isSubmitting,
  isEstimating,
  isPihakKetiga,
  missingReason,
  onStartFreshCheckout,
  helperId,
}: Pick<
  CheckoutSummaryProps,
  | 'pendingOrder'
  | 'infoNotice'
  | 'submitError'
  | 'isSubmitting'
  | 'isEstimating'
  | 'isPihakKetiga'
  | 'missingReason'
  | 'onStartFreshCheckout'
> & { helperId: string }) {
  const isBusy = isSubmitting || isEstimating || Boolean(infoNotice);
  const isBlocked = Boolean(missingReason);

  return (
    <div className="space-y-3">
      {pendingOrder && !infoNotice && (
        <div className="rounded-2xl bg-orange-50/80 border border-orange-200 p-3.5 text-sm text-[#9A3412] leading-snug">
          Pesanan <strong>#{pendingOrder.idOrder.slice(0, 8)}</strong> sudah
          tercatat. Tekan tombol di bawah untuk melanjutkan tanpa memotong stok
          ulang.
        </div>
      )}

      {infoNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#159A68]/35 bg-[#ECFDF5] p-3.5 text-sm font-semibold text-[#0F5132]"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#159A68]" />
          <span>{infoNotice}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#E5484D]/35 bg-[#FEF2F2] p-3.5 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#E5484D]" />
          <span className="font-medium leading-snug">{submitError}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isBusy}
        aria-describedby={missingReason ? helperId : undefined}
        className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold py-3 px-5 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)] ${
          isBlocked && !pendingOrder
            ? 'bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white'
            : 'bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:bg-[var(--ff-bg)] disabled:text-[var(--ff-text-tertiary)] text-white'
        }`}
      >
        {pendingOrder ? (
          <>
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>
              {isSubmitting
                ? 'Melanjutkan Proses...'
                : 'Coba Lagi Lanjutkan Proses'}
            </span>
          </>
        ) : (
          <>
            <Truck className="w-4 h-4 shrink-0" />
            <span>
              {isSubmitting
                ? 'Memproses Pesanan...'
                : isPihakKetiga
                  ? 'Buat Pesanan (Tunggu Ongkir Admin)'
                  : 'Buat Pesanan & Bayar'}
            </span>
          </>
        )}
      </button>

      {pendingOrder && !infoNotice && (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onStartFreshCheckout}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF] disabled:opacity-50 text-[#171725] font-bold py-2.5 px-4 text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-4 h-4 text-[#4737FF] shrink-0" />
          <span>Mulai Checkout Baru</span>
        </button>
      )}

      {missingReason && !pendingOrder && !infoNotice && (
        <p
          id={helperId}
          className="flex items-start gap-1.5 text-xs font-semibold text-[#9A3412] bg-orange-50/80 border border-orange-200 rounded-xl px-3 py-2 leading-snug"
        >
          <Info className="w-4 h-4 shrink-0 text-[#F75C03] mt-0.5" />
          <span>{missingReason}</span>
        </p>
      )}
    </div>
  );
}

export function CheckoutSummary(props: CheckoutSummaryProps) {
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const totalItemQty = props.items.reduce(
    (sum, item) => sum + (Number.isNaN(item.qty) || item.qty < 1 ? 1 : item.qty),
    0
  );

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileSheetOpen]);

  const mobileTotalLabel = props.isEstimating
    ? 'Menghitung...'
    : !props.estimate
      ? formatRupiah(props.subtotal)
      : props.isPihakKetiga
        ? 'Tunggu ongkir admin'
        : formatRupiah(props.pratinjauTotalKeseluruhan);

  return (
    <>
      {/* Desktop Sticky Sidebar (selalu terlihat di samping pada xl) */}
      <aside
        aria-label="Ringkasan pesanan"
        className="hidden xl:block xl:sticky xl:top-20 ff-card bg-[var(--ff-surface)] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--ff-border)]">
          <div className="space-y-1 min-w-0">
            <h2 className="font-heading text-lg font-bold text-[var(--ff-text-primary)] leading-tight">
              Ringkasan pesanan
            </h2>
            <span className="inline-block text-xs font-medium text-[var(--ff-text-tertiary)] tabular-nums">
              {totalItemQty} produk
            </span>
          </div>
          <Link
            href="/cart"
<<<<<<< HEAD
            onClick={props.onEditCart}
            className="text-xs font-bold text-[#4737FF] hover:text-[#3529BF] hover:underline shrink-0 pt-1 transition-colors"
=======
            className="text-xs font-semibold text-[var(--ff-primary)] hover:text-[var(--ff-primary-hover)] hover:underline shrink-0 pt-1 transition-colors"
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
          >
            Ubah keranjang
          </Link>
        </div>

        <SummaryItemsAndPrices {...props} />

        <PayActionBlock {...props} helperId="checkout-pay-helper-desktop" />
      </aside>

      {/* Mobile / Tablet Expandable Bottom Bar (< xl) */}
      {mobileSheetOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileSheetOpen(false)}
          className="xl:hidden fixed inset-0 z-[54] bg-slate-950/45"
        />
      )}

      <div
        aria-label="Ringkasan pesanan mobile"
        className={`xl:hidden fixed bottom-0 inset-x-0 bg-[var(--ff-surface)] border-t border-[var(--ff-border)] shadow-sm ${
          mobileSheetOpen ? 'z-[55]' : 'z-40'
        }`}
      >
        {mobileSheetOpen && (
          <div
            id="mobile-checkout-summary-sheet"
            className="max-h-[68vh] overflow-y-auto px-4 pt-4 pb-3 border-b border-[#E6E8F0] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-[#4737FF] shrink-0" />
                <h2 className="font-heading text-base font-extrabold text-[#171725] truncate">
                  Ringkasan Pesanan ({totalItemQty} produk)
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Link
                  href="/cart"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    props.onEditCart();
                  }}
                  className="min-h-[44px] inline-flex items-center px-2.5 rounded-xl text-xs font-bold text-[#4737FF] hover:bg-[#E7EFFF]/60 transition-colors"
                >
                  Ubah Keranjang
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Tutup ringkasan pesanan"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#4B5068] hover:bg-[#F1F3F8] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <SummaryItemsAndPrices {...props} />

            {props.pendingOrder && !props.infoNotice && (
              <div className="space-y-2.5 pt-2 border-t border-[#E6E8F0]">
                <div className="rounded-2xl bg-orange-50/80 border border-orange-200 p-3 text-xs text-[#9A3412] leading-snug">
                  Pesanan{' '}
                  <strong>#{props.pendingOrder.idOrder.slice(0, 8)}</strong>{' '}
                  sudah tercatat. Tekan <strong>Lanjutkan</strong> untuk
                  meneruskan tanpa memotong stok ulang, atau mulai sesi baru.
                </div>
                <button
                  type="button"
                  disabled={props.isSubmitting}
                  onClick={() => {
                    setMobileSheetOpen(false);
                    props.onStartFreshCheckout();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF] disabled:opacity-50 text-[#171725] font-bold py-2.5 px-4 text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4 text-[#4737FF] shrink-0" />
                  <span>Mulai Checkout Baru</span>
                </button>
              </div>
            )}
          </div>
        )}

        <div className="px-4 py-3 space-y-2">
          {props.pendingOrder && !props.infoNotice && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/90 border border-orange-200 px-3 py-2 text-xs text-[#9A3412]">
              <span className="truncate font-semibold">
                Pesanan #{props.pendingOrder.idOrder.slice(0, 8)} tercatat
              </span>
              <button
                type="button"
                disabled={props.isSubmitting}
                onClick={props.onStartFreshCheckout}
                className="font-extrabold text-[#4737FF] hover:underline shrink-0 cursor-pointer disabled:opacity-50"
              >
                Mulai Checkout Baru
              </button>
            </div>
          )}

          {props.missingReason && !props.pendingOrder && !props.infoNotice && (
            <p
              id="checkout-pay-helper-mobile"
              className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5"
            >
              <Info className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
              <span className="truncate">{props.missingReason}</span>
            </p>
          )}

          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              aria-expanded={mobileSheetOpen}
              aria-controls="mobile-checkout-summary-sheet"
              onClick={() => setMobileSheetOpen((v) => !v)}
              className="min-h-[44px] min-w-0 flex-1 text-left rounded-xl px-2 py-1 hover:bg-[#F8FAFF] transition-colors cursor-pointer"
            >
              <span className="text-xs font-semibold text-[#4B5068] inline-flex items-center gap-1">
                <span>Ringkasan ({totalItemQty})</span>
                <ChevronUp
                  className={`w-4 h-4 text-[#4737FF] transition-transform duration-150 ${
                    mobileSheetOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
              <span className="block font-heading text-base font-extrabold text-[#4737FF] tabular-nums truncate">
                {mobileTotalLabel}
              </span>
            </button>

            <button
              type="submit"
              disabled={
                props.isSubmitting ||
                props.isEstimating ||
                Boolean(props.infoNotice)
              }
              aria-describedby={
                props.missingReason ? 'checkout-pay-helper-mobile' : undefined
              }
              className="min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:bg-[var(--ff-bg)] disabled:text-[var(--ff-text-tertiary)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {props.isSubmitting
                ? 'Memproses...'
                : props.pendingOrder
                  ? 'Lanjutkan'
                  : props.isPihakKetiga
                    ? 'Buat Pesanan'
                    : 'Bayar Sekarang'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
