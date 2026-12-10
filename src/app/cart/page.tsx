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
  Layers,
  Minus,
  Plus,
  ShoppingBag,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/axios';
import {
  evaluateCartItemPricing,
  formatRupiah,
  getProductStock,
} from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import {
  CartItem,
  isCartItemAvailable,
  useCartStore,
} from '@/store/cart-store';
import { clearCheckoutDraft } from '@/store/checkout-store';
import type { TipeAkun } from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';

const emptySubscribe = () => () => {};
const numberFormatterId = new Intl.NumberFormat('id-ID');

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

              {/* Badge Promo FEFO / Harga Grosir & Info Stok */}
              <div className="flex flex-wrap items-center gap-1.5">
                {promoBadges.map((label) => {
                  const wholesale = isWholesalePromoLabel(label);
                  return (
                    <span
                      key={label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                        wholesale
                          ? 'bg-[#E7EFFF] text-[#3529BF]'
                          : 'bg-[#FFEDD5] text-[#C2410C]'
                      }`}
                    >
                      {wholesale ? (
                        <Layers className="w-3 h-3 shrink-0" />
                      ) : (
                        <Flame className="w-3 h-3 shrink-0" />
                      )}
                      <span>{label}</span>
                    </span>
                  );
                })}

                {showWholesaleTeaser && minWholesaleTier && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[#4B5068] text-xs font-semibold tabular-nums">
                    <Layers className="w-3 h-3 text-[#4737FF] shrink-0" />
                    <span>
                      Grosir mulai {minWholesaleTier.minQty} pcs (
                      {formatRupiah(minWholesaleTier.hargaPerUnit)})
                    </span>
                  </span>
                )}

                {!isAvailable ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#E5484D]/25 text-[#B91C1C] text-xs font-bold">
                    {stock <= 0 ? 'Stok habis' : 'Produk tidak tersedia'}
                  </span>
                ) : stock <= 5 ? (
                  <span className="text-xs font-semibold text-[#B45309] tabular-nums">
                    Sisa stok: {numberFormatterId.format(stock)} pcs
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#5F6479] tabular-nums">
                    Sisa stok: {numberFormatterId.format(stock)} pcs
                  </span>
                )}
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

          {/* Baris bawah: Stepper jumlah & Subtotal baris */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center rounded-xl bg-[#F8FAFF] border border-[#E6E8F0]">
              <button
                type="button"
                disabled={!isAvailable || safeQty <= 1}
                onClick={() => onUpdateQuantity(product.idProduk, safeQty - 1)}
                aria-label={`Kurangi jumlah ${product.namaProduk}`}
                className="w-9 h-9 rounded-l-xl inline-flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-white disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#4B5068] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[34px] px-1.5 text-center text-sm font-extrabold text-[#171725] tabular-nums"
              >
                {numberFormatterId.format(safeQty)}
              </span>
              <button
                type="button"
                disabled={!isAvailable || safeQty >= stock}
                onClick={() => onUpdateQuantity(product.idProduk, safeQty + 1)}
                aria-label={`Tambah jumlah ${product.namaProduk}`}
                title={
                  isAvailable && safeQty >= stock
                    ? `Maksimal sesuai stok tersedia (${stock})`
                    : 'Tambah jumlah'
                }
                className="w-9 h-9 rounded-r-xl inline-flex items-center justify-center text-[#4B5068] hover:text-[#4737FF] hover:bg-white disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#4B5068] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-right tabular-nums">
              {pricing.hasDiscount && (
                <span className="block text-xs text-[#5F6479] line-through">
                  {formatRupiah(pricing.originalSubtotal)}
                </span>
              )}
              <span
                className={`text-sm sm:text-base font-extrabold ${
                  !isAvailable
                    ? 'text-[#5F6479]'
                    : pricing.hasDiscount
                      ? 'text-[#C2410C]'
                      : 'text-[#171725]'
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
      <ShopSidebar />

      <main className="lezzat-main pb-24 xl:pb-10">
        <div className="mb-4">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-[#4B5068] hover:text-[#4737FF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Katalog</span>
          </Link>
        </div>

        <div className="mb-5">
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            {user?.tipeAkun === 'B2B'
              ? 'KERANJANG MITRA GROSIR'
              : 'KERANJANG BELANJA'}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Keranjang Anda
          </h1>
          <p className="text-sm text-[#4B5068] mt-1 leading-relaxed">
            Centang produk yang ingin dibeli, sesuaikan jumlah pesanan, lalu
            lanjutkan ke halaman checkout.
          </p>
        </div>

        {!mounted ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start animate-pulse">
            <div className="xl:col-span-2 ff-card bg-white p-5 space-y-4">
              <div className="h-6 w-48 rounded-lg bg-[#E6E8F0]" />
              <div className="h-24 rounded-xl bg-[#F1F3F8]" />
              <div className="h-24 rounded-xl bg-[#F1F3F8]" />
            </div>
            <div className="ff-card bg-white p-6 space-y-4">
              <div className="h-6 w-40 rounded-lg bg-[#E6E8F0]" />
              <div className="h-4 w-full rounded-lg bg-[#F1F3F8]" />
              <div className="h-12 w-full rounded-xl bg-[#E6E8F0]" />
            </div>
          </div>
        ) : isAdminAccount ? (
          <div
            role="status"
            className="ff-card bg-white p-8 text-center max-w-lg mx-auto my-8 space-y-4 border border-[#F59E0B]/40"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading text-xl font-extrabold text-[#171725]">
                Akun Admin Tidak Dapat Berbelanja
              </h2>
              <p className="text-sm text-[#4B5068] leading-relaxed">
                Akun bertipe <strong>ADMIN</strong> digunakan untuk mengelola
                toko, stok, dan pengiriman. Untuk berbelanja sebagai pelanggan,
                silakan masuk menggunakan akun <strong>B2C</strong> atau{' '}
                <strong>B2B</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/admin/dashboard"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-bold shadow-sm shadow-[#4737FF]/25 transition-all"
              >
                <span>Buka Panel Admin</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] text-[#171725] text-sm font-bold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Katalog</span>
              </Link>
            </div>
          </div>
        ) : displayItems.length === 0 ? (
          <div className="ff-card bg-white p-8 sm:p-10 text-center max-w-lg mx-auto my-8 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading text-xl font-extrabold text-[#171725]">
                Keranjang Belanja Masih Kosong
              </h2>
              <p className="text-sm text-[#4B5068] leading-relaxed">
                Yuk jelajahi pilihan frozen food segar bersuhu -18°C di katalog
                dan tambahkan produk favorit Anda ke keranjang.
              </p>
            </div>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold shadow-sm shadow-[#C2410C]/25 transition-all"
            >
              <span>Belanja ke Katalog</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            {/* Kolom Kiri: Daftar Produk Keranjang */}
            <section
              aria-label="Daftar produk di keranjang"
              className="xl:col-span-2 ff-card bg-white overflow-hidden"
            >
              {/* Toolbar Pilih Semua & Hapus Dipilih */}
              <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFF] border-b border-[#E6E8F0] flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="cart-select-all"
                  className={`inline-flex items-center gap-2.5 text-sm font-bold select-none ${
                    selectionStats.selectableCount > 0
                      ? 'text-[#171725] cursor-pointer'
                      : 'text-[#5F6479] cursor-not-allowed'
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
                    Pilih Semua ({selectionStats.selectedCount}/
                    {selectionStats.totalCount})
                  </span>
                </label>

                {selectionStats.selectedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => removeItems(selectionStats.selectedIds)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-[#5F6479] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Dipilih</span>
                  </button>
                )}
              </div>

              {/* Daftar Baris Produk */}
              <div className="divide-y divide-[#E6E8F0]">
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
              className="xl:sticky xl:top-6 ff-card bg-white p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E8F0]">
                <h2 className="font-heading text-lg font-extrabold text-[#171725]">
                  Ringkasan Belanja
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E7EFFF] text-[#3529BF] text-xs font-bold tabular-nums">
                  {summary.selectedProductCount} produk
                </span>
              </div>

              <div className="space-y-2.5 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2 text-[#4B5068]">
                  <span>
                    Subtotal
                    {summary.selectedTotalQty > 0
                      ? ` (${numberFormatterId.format(summary.selectedTotalQty)} pcs)`
                      : ''}
                  </span>
                  <span className="font-semibold text-[#171725]">
                    {formatRupiah(displayedSubtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5068]">Total Diskon</span>
                  <span
                    className={
                      summary.totalDiscount > 0
                        ? 'font-bold text-[#0F5132]'
                        : 'font-semibold text-[#5F6479]'
                    }
                  >
                    {summary.totalDiscount > 0
                      ? `- ${formatRupiah(summary.totalDiscount)}`
                      : 'Rp 0'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[#4B5068]">
                  <span>Ongkir</span>
                  <span className="text-xs font-semibold text-[#0F5132]">
                    Dihitung di checkout
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-base font-extrabold text-[#171725] pt-3 border-t border-[#E6E8F0]">
                  <span>Estimasi Total</span>
                  <span className="text-[#4737FF]">
                    {formatRupiah(summary.finalSubtotal)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {summary.selectedProductCount > 0 ? (
                  <Link
                    href="/checkout"
                    prefetch={false}
                    onClick={handleProceedToCheckout}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-3 px-5 text-sm shadow-md shadow-[#C2410C]/25 transition-all"
                  >
                    <span>
                      Lanjut ke Checkout ({summary.selectedProductCount} produk)
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled
                      aria-describedby="cart-checkout-helper"
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F1F3F8] text-[#5F6479] font-extrabold py-3 px-5 text-sm cursor-not-allowed"
                    >
                      <span>Lanjut ke Checkout (0 produk)</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                    <p
                      id="cart-checkout-helper"
                      className="flex items-start gap-1.5 text-xs font-semibold text-[#92400E] bg-[#FEF3C7]/70 border border-[#D97706]/30 rounded-xl px-3 py-2 leading-snug"
                    >
                      <Info className="w-4 h-4 shrink-0 text-[#B45309] mt-0.5" />
                      <span>
                        Pilih minimal 1 produk untuk melanjutkan checkout
                      </span>
                    </p>
                  </>
                )}

                <div className="pt-1 flex items-center justify-center gap-1.5 text-xs text-[#5F6479]">
                  <Snowflake className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
                  <span>Gratis ongkir ≤ 5 km • Dijaga beku -18°C</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
