'use client';

import React, {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Flame,
  Info,
  ShoppingBag,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/axios';
import {
  evaluateCartItemPricing,
  getProductStock,
} from '@/lib/utils';
import { formatAngka, formatRupiah } from '@/lib/format';
import { useAuthStore } from '@/store/auth-store';
import {
  CartItem,
  isCartItemAvailable,
  useCartStore,
} from '@/store/cart-store';
import { clearCheckoutDraft } from '@/store/checkout-store';
import type { TipeAkun } from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
import ShopHeader from '@/components/shop/shop-header';
import PageHeading from '@/components/shop/page-heading';
import QuantityStepper from '@/components/shop/quantity-stepper';
import EmptyState from '@/components/shop/empty-state';

const emptySubscribe = () => () => {};

function resolveCartImageUrl(rawUrl?: string | null): string | null {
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

function isWholesalePromoLabel(label: string): boolean {
  const lower = label.toLowerCase();
  return lower.includes('grosir') || lower.includes('mitra');
}

function CartProductThumbnail({
  src,
  alt,
  dimmed,
}: {
  src: string | null;
  alt: string;
  dimmed?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && failedSrc !== src);

  return (
    <div
      className={`w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[#E7EFFF] border border-[#E6E8F0] overflow-hidden shrink-0 flex items-center justify-center ${
        dimmed ? 'opacity-60 grayscale' : ''
      }`}
    >
      {showImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailedSrc(src)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex flex-col items-center justify-center text-[#4737FF]/55"
        >
          <Snowflake className="w-6 h-6" />
        </div>
      )}
    </div>
  );
}

interface CartItemRowProps {
  item: CartItem;
  tipeAkun?: TipeAkun;
  onToggleSelect: (productId: string) => void;
  onUpdateQuantity: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
}

const CartItemRow = memo(function CartItemRow({
  item,
  tipeAkun,
  onToggleSelect,
  onUpdateQuantity,
  onRemoveItem,
}: CartItemRowProps) {
  const { product, qty, selected } = item;
  const stock = getProductStock(product);
  const isAvailable = isCartItemAvailable(item);
  const safeQty = Number.isNaN(qty) || qty < 1 ? 1 : Math.floor(qty);
  const isChecked = isAvailable && selected;

  const pricing = useMemo(
    () => evaluateCartItemPricing(product, safeQty, tipeAkun),
    [product, safeQty, tipeAkun]
  );

  const imgUrl = useMemo(
    () => resolveCartImageUrl(product.gambar),
    [product.gambar]
  );

  const promoBadges = useMemo(() => {
    const uniqueLabels = new Set<string>();
    for (const line of pricing.lines) {
      if (line.isDiscounted && line.label) {
        uniqueLabels.add(line.label);
      }
    }
    return Array.from(uniqueLabels);
  }, [pricing.lines]);

  const minWholesaleTier = useMemo(() => {
    if (
      !Array.isArray(product.tieringPrices) ||
      product.tieringPrices.length === 0
    ) {
      return null;
    }
    return [...product.tieringPrices].sort((a, b) => a.minQty - b.minQty)[0];
  }, [product.tieringPrices]);

  const showWholesaleTeaser =
    isAvailable &&
    minWholesaleTier !== null &&
    safeQty < minWholesaleTier.minQty;

  const checkboxId = `cart-select-${product.idProduk}`;

  return (
    <article
      className={`p-4 sm:p-5 transition-colors ${
        !isAvailable
          ? 'bg-[#F8FAFC]/80'
          : isChecked
            ? 'bg-white'
            : 'bg-white/75'
      }`}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        {/* Checkbox seleksi per item */}
        <div className="pt-1 shrink-0">
          <label
            htmlFor={checkboxId}
            className={`inline-flex items-center justify-center w-9 h-9 -m-2 rounded-xl transition-colors ${
              isAvailable
                ? 'cursor-pointer hover:bg-[#E7EFFF]/60'
                : 'cursor-not-allowed'
            }`}
          >
            <input
              id={checkboxId}
              type="checkbox"
              checked={isChecked}
              disabled={!isAvailable}
              onChange={() => onToggleSelect(product.idProduk)}
              aria-label={`Pilih ${product.namaProduk}`}
              className="w-4 h-4 rounded border-[#CBD5E1] accent-[#4737FF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
        </div>

        {/* Foto produk */}
        <Link
          href={`/products/${product.idProduk}`}
          className="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          aria-label={`Lihat detail ${product.namaProduk}`}
        >
          <CartProductThumbnail
            src={imgUrl}
            alt={product.namaProduk}
            dimmed={!isAvailable}
          />
        </Link>

        {/* Informasi produk + kontrol jumlah + subtotal */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <Link
                href={`/products/${product.idProduk}`}
                className={`font-heading text-sm sm:text-base font-extrabold leading-snug break-words hover:text-[#4737FF] transition-colors block ${
                  isAvailable ? 'text-[#171725]' : 'text-[#5F6479]'
                }`}
              >
                {product.namaProduk}
              </Link>

              {/* Badge Promo & Info Stok / Grosir */}
              <div className="space-y-1">
                {promoBadges.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {promoBadges.map((label) => {
                      const wholesale = isWholesalePromoLabel(label);
                      return (
                        <span
                          key={label}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                            wholesale
                              ? 'bg-[var(--ff-pill-indigo-bg)] text-[var(--ff-primary-hover)]'
                              : 'bg-[var(--ff-accent-soft)] text-[var(--ff-accent-text)]'
                          }`}
                        >
                          {!wholesale && (
                            <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{label}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
                  {!isAvailable ? (
                    <span className="font-semibold text-[var(--ff-danger-text)]">
                      {stock <= 0 ? 'Stok habis' : 'Produk tidak tersedia'}
                    </span>
                  ) : stock <= 10 ? (
                    <span className="font-semibold text-[var(--ff-danger-text)]">
                      Sisa {formatAngka(stock)} pack
                    </span>
                  ) : (
                    <span className="text-[var(--ff-text-tertiary)]">
                      Stok {formatAngka(stock)} pack
                    </span>
                  )}

                  {showWholesaleTeaser && minWholesaleTier && (
                    <span className="text-[var(--ff-text-secondary)]">
                      Grosir mulai {minWholesaleTier.minQty} pcs (
                      {formatRupiah(minWholesaleTier.hargaPerUnit)})
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Tombol hapus per item */}
            <button
              type="button"
              onClick={() => onRemoveItem(product.idProduk)}
              aria-label={`Hapus ${product.namaProduk} dari keranjang`}
              title="Hapus produk"
              className="min-w-[38px] min-h-[38px] -mt-1 -mr-1 rounded-xl inline-flex items-center justify-center text-[#5F6479] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Harga satuan (tampilkan harga coret jika ada diskon promo/grosir) */}
          <div className="space-y-1 tabular-nums">
            <div className="flex flex-wrap items-baseline gap-2">
              {pricing.hasDiscount ? (
                <>
                  <span className="text-xs text-[#5F6479] line-through">
                    {formatRupiah(pricing.originalUnitPrice)}
                  </span>
                  <span className="text-sm font-extrabold text-[#C2410C]">
                    {formatRupiah(pricing.effectiveUnitPrice)}
                  </span>
                  <span className="text-xs text-[#5F6479]">/ pcs</span>
                </>
              ) : (
                <>
                  <span className="text-sm font-bold text-[#171725]">
                    {formatRupiah(pricing.originalUnitPrice)}
                  </span>
                  <span className="text-xs text-[#5F6479]">/ pcs</span>
                </>
              )}
            </div>

            {/* Rincian multi-batch FEFO jika dalam 1 item terdapat kombinasi harga promo & normal */}
            {pricing.hasDiscount && pricing.lines.length > 1 && (
              <div className="text-xs text-[#4B5068] space-y-0.5">
                {pricing.lines.map((line, idx) => (
                  <p key={line.batchId ?? idx}>
                    {line.qty} ×{' '}
                    <span
                      className={
                        line.isDiscounted
                          ? 'font-bold text-[#C2410C]'
                          : 'font-semibold text-[#171725]'
                      }
                    >
                      {formatRupiah(line.unitPrice)}
                    </span>{' '}
                    <span className="text-[#5F6479]">({line.label})</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Baris bawah: Stepper jumlah bersama & Subtotal baris */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <QuantityStepper
              value={safeQty}
              min={1}
              max={stock}
              disabled={!isAvailable}
              onChange={(nextQty) => onUpdateQuantity(product.idProduk, nextQty)}
              itemName={product.namaProduk}
              size="sm"
            />

            <div className="text-right tabular-nums">
              {pricing.hasDiscount && (
                <span className="block text-xs text-[var(--ff-text-tertiary)] line-through">
                  {formatRupiah(pricing.originalSubtotal)}
                </span>
              )}
              <span
                className={`text-sm sm:text-base font-bold ${
                  !isAvailable
                    ? 'text-[var(--ff-text-tertiary)]'
                    : pricing.hasDiscount
                      ? 'text-[var(--ff-accent-text)]'
                      : 'text-[var(--ff-text-primary)]'
                }`}
              >
                {formatRupiah(pricing.finalSubtotal)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});

export default function CartPage() {
  const user = useAuthStore((state) => state.user);
  const items = useCartStore((state) => state.items);
  const toggleSelectItem = useCartStore((state) => state.toggleSelectItem);
  const toggleSelectAll = useCartStore((state) => state.toggleSelectAll);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const removeItems = useCartStore((state) => state.removeItems);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const selectAllRef = useRef<HTMLInputElement>(null);

  const isAdminAccount = mounted && user?.tipeAkun === 'ADMIN';
  const displayItems = useMemo(() => (mounted ? items : []), [mounted, items]);

  const selectionStats = useMemo(() => {
    let selectableCount = 0;
    let selectedCount = 0;
    const selectedIds: string[] = [];

    for (const item of displayItems) {
      if (isCartItemAvailable(item)) {
        selectableCount += 1;
        if (item.selected) {
          selectedCount += 1;
          selectedIds.push(item.product.idProduk);
        }
      }
    }

    const allSelectableChecked =
      selectableCount > 0 && selectedCount === selectableCount;
    const isIndeterminate =
      selectedCount > 0 && selectedCount < selectableCount;

    return {
      totalCount: displayItems.length,
      selectableCount,
      selectedCount,
      selectedIds,
      allSelectableChecked,
      isIndeterminate,
    };
  }, [displayItems]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectionStats.isIndeterminate;
    }
  }, [selectionStats.isIndeterminate]);

  // Ringkasan belanja dihitung HANYA dari item yang tercentang (selected === true & stok tersedia)
  const summary = useMemo(() => {
    let originalSubtotal = 0;
    let finalSubtotal = 0;
    let totalDiscount = 0;
    let selectedProductCount = 0;
    let selectedTotalQty = 0;

    for (const item of displayItems) {
      if (!item.selected || !isCartItemAvailable(item)) continue;
      const safeQty =
        Number.isNaN(item.qty) || item.qty < 1 ? 1 : Math.floor(item.qty);
      const pricing = evaluateCartItemPricing(
        item.product,
        safeQty,
        user?.tipeAkun
      );
      selectedProductCount += 1;
      selectedTotalQty += safeQty;
      originalSubtotal += pricing.originalSubtotal;
      finalSubtotal += pricing.finalSubtotal;
      totalDiscount += pricing.savedAmount;
    }

    return {
      originalSubtotal,
      finalSubtotal,
      totalDiscount,
      selectedProductCount,
      selectedTotalQty,
    };
  }, [displayItems, user?.tipeAkun]);

  const displayedSubtotal =
    summary.totalDiscount > 0
      ? summary.originalSubtotal
      : summary.finalSubtotal;

  const handleProceedToCheckout = () => {
    clearCheckoutDraft({ resetSession: true });
  };

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main pb-28 xl:pb-20">
        <ShopHeader />

        <div className="max-w-[1200px] mx-auto pt-5 sm:pt-6 space-y-6">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Kembali ke katalog</span>
            </Link>
          </div>

          <PageHeading
            title="Keranjang belanja"
            description="Centang produk yang ingin dibeli, sesuaikan jumlah pesanan, lalu lanjutkan ke halaman checkout."
          />

          {!mounted ? (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
              <div className="xl:col-span-2 ff-card p-5 space-y-4">
                <div className="h-6 w-48 rounded ff-shimmer" />
                <div className="h-24 rounded-[10px] ff-shimmer" />
                <div className="h-24 rounded-[10px] ff-shimmer" />
              </div>
              <div className="ff-card p-6 space-y-4">
                <div className="h-6 w-40 rounded ff-shimmer" />
                <div className="h-4 w-full rounded ff-shimmer" />
                <div className="h-12 w-full rounded-[10px] ff-shimmer" />
              </div>
            </div>
          ) : isAdminAccount ? (
            <EmptyState
              tone="warning"
              icon={<AlertTriangle className="w-6 h-6" aria-hidden="true" />}
              title="Akun admin tidak dapat berbelanja"
              description="Akun bertipe ADMIN digunakan untuk mengelola toko, stok, dan pengiriman. Masuk dengan akun B2C atau B2B untuk berbelanja."
              action={
                <>
                  <Link
<<<<<<< HEAD
                    href="/checkout"
                    prefetch={false}
                    onClick={handleProceedToCheckout}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-3 px-5 text-sm shadow-md shadow-[#C2410C]/25 transition-all"
=======
                    href="/admin/dashboard"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold transition-colors"
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                  >
                    <span>Buka panel admin</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] border border-[var(--ff-border)] bg-[var(--ff-surface)] hover:bg-[var(--ff-bg)] text-[var(--ff-text-primary)] text-sm font-semibold transition-colors"
                  >
                    <span>Kembali ke katalog</span>
                  </Link>
                </>
              }
              className="my-8"
            />
          ) : displayItems.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="w-6 h-6" aria-hidden="true" />}
              title="Keranjang belanja masih kosong"
              description="Jelajahi pilihan makanan beku bersuhu -18°C di katalog dan tambahkan produk ke keranjang."
              action={
                <Link
                  href="/"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150"
                >
                  <span>Belanja ke katalog</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              }
              className="my-8"
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
              {/* Kolom Kiri: Daftar Produk Keranjang */}
              <section
                aria-label="Daftar produk di keranjang"
                className="xl:col-span-2 ff-card overflow-hidden"
              >
                {/* Toolbar Pilih Semua & Hapus Dipilih */}
                <div className="px-4 sm:px-5 py-3.5 bg-[var(--ff-bg)] border-b border-[var(--ff-border)] flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="cart-select-all"
                    className={`inline-flex items-center gap-2.5 text-sm font-semibold select-none ${
                      selectionStats.selectableCount > 0
                        ? 'text-[var(--ff-text-primary)] cursor-pointer'
                        : 'text-[var(--ff-text-tertiary)] cursor-not-allowed'
                    }`}
                  >
                    <input
                      ref={selectAllRef}
                      id="cart-select-all"
                      type="checkbox"
                      checked={selectionStats.allSelectableChecked}
                      disabled={selectionStats.selectableCount === 0}
                      onChange={(e) => toggleSelectAll(e.target.checked)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#4737FF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <span className="tabular-nums">
                      Pilih semua ({selectionStats.selectedCount}/
                      {selectionStats.totalCount})
                    </span>
                  </label>

                  {selectionStats.selectedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => removeItems(selectionStats.selectedIds)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-danger-text)] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hapus dipilih</span>
                    </button>
                  )}
                </div>

                {/* Daftar Baris Produk */}
                <div className="divide-y divide-[var(--ff-border)]">
                  {displayItems.map((item) => (
                    <CartItemRow
                      key={item.product.idProduk}
                      item={item}
                      tipeAkun={user?.tipeAkun}
                      onToggleSelect={toggleSelectItem}
                      onUpdateQuantity={updateQuantity}
                      onRemoveItem={removeItem}
                    />
                  ))}
                </div>
              </section>

              {/* Kolom Kanan: Kartu Ringkasan Belanja (Sticky di Desktop) */}
              <aside
                aria-label="Ringkasan belanja"
                className="xl:sticky xl:top-20 ff-card p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--ff-border)]">
                  <h2 className="font-heading text-base sm:text-lg font-bold text-[var(--ff-text-primary)]">
                    Ringkasan belanja
                  </h2>
                  <span className="text-xs font-medium text-[var(--ff-text-tertiary)] tabular-nums">
                    {summary.selectedProductCount} produk
                  </span>
                </div>

                <div className="space-y-2.5 text-sm tabular-nums">
                  <div className="flex items-center justify-between gap-2 text-[var(--ff-text-secondary)]">
                    <span>
                      Subtotal
                      {summary.selectedTotalQty > 0
                        ? ` (${formatAngka(summary.selectedTotalQty)} pcs)`
                        : ''}
                    </span>
                    <span className="font-semibold text-[var(--ff-text-primary)]">
                      {formatRupiah(displayedSubtotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ff-text-secondary)]">
                      Total diskon
                    </span>
                    <span
                      className={
                        summary.totalDiscount > 0
                          ? 'font-semibold text-[var(--ff-success-text)]'
                          : 'font-medium text-[var(--ff-text-tertiary)]'
                      }
                    >
                      {summary.totalDiscount > 0
                        ? `- ${formatRupiah(summary.totalDiscount)}`
                        : 'Rp 0'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[var(--ff-text-secondary)]">
                    <span>Ongkir</span>
                    <span className="text-xs font-medium text-[var(--ff-text-tertiary)]">
                      Dihitung di checkout
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-base font-bold text-[var(--ff-text-primary)] pt-3 border-t border-[var(--ff-border)]">
                    <span>Estimasi total</span>
                    <span className="text-[var(--ff-primary)]">
                      {formatRupiah(summary.finalSubtotal)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {summary.selectedProductCount > 0 ? (
                    <Link
                      href="/checkout"
                      prefetch={false}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white font-semibold py-3 px-5 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                    >
                      <span>
                        Lanjut ke Checkout ({summary.selectedProductCount}{' '}
                        produk)
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled
                        aria-describedby="cart-checkout-helper"
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] border border-[var(--ff-border)] font-semibold py-3 px-5 text-sm cursor-not-allowed"
                      >
                        <span>Lanjut ke Checkout (0 produk)</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                      <p
                        id="cart-checkout-helper"
                        className="flex items-start gap-1.5 text-xs font-medium text-[var(--ff-accent-text)] bg-[var(--ff-accent-soft)]/70 border border-[var(--ff-accent)]/25 rounded-[10px] px-3 py-2 leading-snug"
                      >
                        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Pilih minimal 1 produk untuk melanjutkan checkout.
                        </span>
                      </p>
                    </>
                  )}

                  <div className="pt-1 flex items-center justify-center gap-1.5 text-xs text-[var(--ff-text-tertiary)]">
                    <Snowflake
                      className="w-3.5 h-3.5 text-[var(--ff-primary)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Gratis ongkir ≤ 5 km · Dijaga beku -18°C</span>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </div>
      </main>

      {/* Bar Bawah Lengket Mobile/Tablet (< xl) */}
      {mounted && !isAdminAccount && displayItems.length > 0 && (
        <div className="xl:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--ff-surface)] border-t border-[var(--ff-border)] px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-sm">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0 tabular-nums">
              <span className="text-xs text-[var(--ff-text-tertiary)] block">
                Estimasi total ({summary.selectedProductCount} produk)
              </span>
              <span className="font-heading text-base font-bold text-[var(--ff-primary)] block truncate">
                {formatRupiah(summary.finalSubtotal)}
              </span>
            </div>

            {summary.selectedProductCount > 0 ? (
              <Link
                href="/checkout"
                prefetch={false}
                className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.98] transition-[background-color,transform] duration-150"
              >
                <span>Lanjut ke Checkout</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[var(--ff-bg)] text-[var(--ff-text-tertiary)] border border-[var(--ff-border)] text-sm font-semibold shrink-0 cursor-not-allowed"
              >
                Pilih produk
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
