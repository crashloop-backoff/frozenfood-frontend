'use client';

import React, { useState, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ShoppingBag,
  Search,
  ArrowRight,
  Package,
  Clock,
  RefreshCw,
  AlertCircle,
  FileText,
  LogIn,
  Info,
  X,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
<<<<<<< HEAD
import {
  formatRupiah,
  formatWaktuSingkat,
  getErrorMessage,
  isSettledPaymentStatus,
  normalizeOrderQuery,
  UUID_REGEX,
} from '@/lib/utils';
=======
import { getErrorMessage } from '@/lib/utils';
import { formatRupiah, formatTanggalWaktuWib } from '@/lib/format';
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
import { OrderResponse } from '@/types/api';
import { useAuthStore } from '@/store/auth-store';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import { PageHeading } from '@/components/shop/page-heading';
import { StatusPill, getUnifiedStatusInfo } from '@/components/shop/status-pill';
import { EmptyState } from '@/components/shop/empty-state';

const emptySubscribe = () => () => {};
<<<<<<< HEAD

function getOrderStatusLabel(status: string): string {
  const s = (status || '').trim().toUpperCase();
  if (s === 'PENDING' || s === 'MENUNGGU_PEMBAYARAN') return 'Menunggu Pembayaran';
  if (isSettledPaymentStatus(s)) return 'Sudah Dibayar';
  if (s === 'DIPROSES') return 'Sedang Diproses';
  if (s === 'DIKIRIM') return 'Sedang Dikirim';
  if (s === 'SELESAI') return 'Selesai';
  if (s === 'DIBATALKAN') return 'Dibatalkan';
  if (s === 'GAGAL') return 'Gagal';
  if (s === 'EXPIRED') return 'Kedaluwarsa';
  return status
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function getOrderStatusBadge(status: string): string {
  const s = (status || '').trim().toUpperCase();
  if (isSettledPaymentStatus(s) || s === 'SELESAI') {
    return 'bg-[#ECFDF5] text-[#0F5132] border border-[#159A68]/30';
  }
  if (s === 'DIPROSES' || s === 'DIKIRIM') {
    return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#2563EB]/30';
  }
  if (s === 'DIBATALKAN' || s === 'GAGAL' || s === 'EXPIRED') {
    return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#E5484D]/30';
  }
  return 'bg-orange-50 text-[#C2410C] border border-orange-200';
}
=======
const ORDERS_PAGE_SIZE = 10;
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374

export default function OrdersHistoryPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [trackOrderId, setTrackOrderId] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackInfo, setTrackInfo] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [visibleCount, setVisibleCount] = useState<number>(ORDERS_PAGE_SIZE);

  const activeUser = mounted ? user : null;

  const {
    data: myOrders = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<OrderResponse[]>({
    queryKey: ['my-orders', activeUser?.idUser],
    queryFn: async () => {
      const res = await api.get<OrderResponse[]>('/api/orders/my');
      return res.data;
    },
    enabled: Boolean(activeUser),
  });

  const cleanQuery = useMemo(
    () => normalizeOrderQuery(trackOrderId),
    [trackOrderId]
  );

  const filteredOrders = useMemo(() => {
    return myOrders.filter((order) => {
      const matchesStatus =
        statusFilter === 'ALL' ||
        (order.status || '').toUpperCase() === statusFilter;
      if (!matchesStatus) return false;
      if (!cleanQuery) return true;

      const orderIdLower = (order.idOrder || '').toLowerCase();
      if (orderIdLower.includes(cleanQuery)) return true;

      return Boolean(
        order.items?.some((item) =>
          (item.namaProduk || '').toLowerCase().includes(cleanQuery)
        )
      );
    });
  }, [myOrders, statusFilter, cleanQuery]);

  const visibleOrders = useMemo(
    () => filteredOrders.slice(0, visibleCount),
    [filteredOrders, visibleCount]
  );

  const hasMoreOrders = filteredOrders.length > visibleCount;

  const statusTabs = useMemo(() => {
    const unique = Array.from(
      new Set(
        myOrders.map((o) => (o.status || '').toUpperCase()).filter(Boolean)
      )
    );
    return ['ALL', ...unique];
  }, [myOrders]);

  const handleTrackById = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackInfo(null);

    const query = normalizeOrderQuery(trackOrderId);
    if (!query) {
      setTrackError('Masukkan nomor pesanan yang ingin dilacak.');
      return;
    }

    // 1. Prioritaskan exact UUID di daftar pesanan lokal
    const exactMatch = myOrders.find(
      (o) => (o.idOrder || '').toLowerCase() === query
    );
    if (exactMatch) {
      router.push(`/orders/${exactMatch.idOrder}`);
      return;
    }

    // 2. Cari kecocokan prefix nomor pesanan di daftar pesanan lokal
    const prefixMatches = myOrders.filter((o) =>
      (o.idOrder || '').toLowerCase().startsWith(query)
    );

    if (prefixMatches.length === 1) {
      router.push(`/orders/${prefixMatches[0].idOrder}`);
      return;
    }

    if (prefixMatches.length > 1) {
      if (statusFilter !== 'ALL') {
        const visiblePrefixMatches = prefixMatches.filter(
          (o) => (o.status || '').toUpperCase() === statusFilter
        );
        if (visiblePrefixMatches.length < prefixMatches.length) {
          setStatusFilter('ALL');
        }
      }
      setTrackInfo(
        `Ditemukan ${prefixMatches.length} pesanan yang cocok. Silakan pilih pesanan yang dimaksud dari daftar di bawah.`
      );
      return;
    }

    // 3. Jika tidak ada di daftar lokal, hanya redirect bila format UUID penuh valid
    if (UUID_REGEX.test(query)) {
      router.push(`/orders/${encodeURIComponent(query)}`);
      return;
    }

    setTrackError('Nomor pesanan tidak ditemukan pada riwayat akun Anda.');
  };

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main">
        <ShopHeader />

        <div className="max-w-4xl mx-auto pt-5 sm:pt-6">
          <PageHeading
            title="Pesanan Saya"
            description="Pantau riwayat belanja, status pengiriman, dan unduh nota pesanan Anda."
            className="mb-6"
            action={
              activeUser ? (
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                >
                  <RefreshCw className="w-4 h-4 text-[var(--ff-primary)]" />
                  <span>Muat ulang</span>
                </button>
              ) : undefined
            }
          />

          {/* Form Lacak Cepat via Nomor Pesanan */}
          <section className="ff-card bg-white p-5 sm:p-6 mb-6">
            <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)] mb-1">
              Lacak pesanan dengan nomor pesanan
            </h2>
            <p className="text-sm text-[var(--ff-text-secondary)] mb-4">
              Masukkan nomor pesanan untuk melihat status pengiriman,
              pembayaran, atau mengunduh Nota PDF.
            </p>

            <form
              onSubmit={handleTrackById}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={trackOrderId}
                  onChange={(e) => {
                    setTrackOrderId(e.target.value);
<<<<<<< HEAD
                    setTrackError(null);
                    setTrackInfo(null);
                  }}
                  placeholder="Cari nomor pesanan (mis. #E04EB640) atau nama produk..."
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-10 py-2.5 text-base sm:text-sm font-mono text-[#171725] placeholder:font-sans placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
=======
                    if (trackError) setTrackError(null);
                  }}
                  aria-label="Nomor pesanan"
                  placeholder="Masukkan nomor pesanan Anda..."
                  className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm font-mono text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                />
                {trackOrderId && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      setTrackOrderId('');
                      setTrackError(null);
                      setTrackInfo(null);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#5F6479] hover:text-[#171725] hover:bg-[#E6E8F0]/60 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
              >
                <span>Lihat status pesanan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {trackInfo && (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-xl bg-[#EFF6FF] border border-[#2563EB]/25 px-3.5 py-2.5 text-xs text-[#1D4ED8] font-medium"
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{trackInfo}</span>
              </div>
            )}

            {trackError && (
<<<<<<< HEAD
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl bg-[#FEF2F2] border border-[#E5484D]/30 px-3.5 py-2.5 text-xs text-[#B91C1C] font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{trackError}</span>
              </div>
=======
              <p
                role="alert"
                className="mt-2 text-xs text-[var(--ff-danger-text)] font-medium"
              >
                {trackError}
              </p>
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
            )}
          </section>

          {/* Filter Status Pesanan (Gaya chip filter beranda) */}
          {activeUser && myOrders.length > 0 && statusTabs.length > 1 && (
            <div
              role="tablist"
              aria-label="Filter status pesanan"
              className="flex items-center gap-2 overflow-x-auto pb-3 mb-4"
            >
              {statusTabs.map((st) => {
                const isActive = statusFilter === st;
                const label =
                  st === 'ALL'
                    ? `Semua (${myOrders.length})`
                    : getUnifiedStatusInfo(st, 'order').label;

                return (
                  <button
                    key={st}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setStatusFilter(st);
                      setVisibleCount(ORDERS_PAGE_SIZE);
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                      isActive
                        ? 'bg-[var(--ff-primary)] text-white'
                        : 'bg-[var(--ff-surface-muted)] text-[var(--ff-text-secondary)] hover:bg-[var(--ff-pill-indigo)] hover:text-[var(--ff-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Daftar Riwayat Pesanan Akun */}
          {!activeUser ? (
            <EmptyState
              icon={<LogIn className="w-6 h-6" />}
              title="Masuk untuk melihat riwayat pesanan"
              description={`Silakan masuk ke akun ${BRAND_NAME} Anda agar seluruh riwayat pesanan dan status pengirimannya tampil di sini.`}
              className="my-6"
              actions={
                <Link
                  href="/login"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                >
                  <span>Masuk ke akun</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              }
            />
          ) : isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="ff-card bg-white p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-[10px] ff-shimmer" />
                      <div className="space-y-2">
                        <div className="h-4 w-36 rounded ff-shimmer" />
                        <div className="h-3 w-28 rounded ff-shimmer" />
                      </div>
                    </div>
                    <div className="h-6 w-24 rounded-full ff-shimmer" />
                  </div>
                  <div className="h-14 w-full rounded-[10px] ff-shimmer" />
                  <div className="flex items-center justify-between pt-2">
                    <div className="h-6 w-28 rounded ff-shimmer" />
                    <div className="h-10 w-44 rounded-[10px] ff-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <EmptyState
              tone="danger"
              icon={<AlertCircle className="w-6 h-6" />}
              title="Gagal memuat riwayat pesanan"
              description={getErrorMessage(
                error,
                'Tidak dapat mengambil daftar pesanan Anda.'
              )}
              className="my-6"
              actions={
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba lagi</span>
                </button>
              }
            />
          ) : filteredOrders.length === 0 ? (
<<<<<<< HEAD
            cleanQuery && myOrders.length > 0 ? (
              <div className="ff-card bg-white p-10 text-center my-4">
                <Search className="w-10 h-10 text-[#4737FF]/60 mx-auto mb-3" />
                <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                  Pesanan Tidak Ditemukan
                </h3>
                <p className="text-sm text-[#4B5068] mb-5">
                  Tidak ada pesanan yang cocok dengan kata kunci{' '}
                  <strong className="font-mono text-[#171725]">
                    {trackOrderId.trim()}
                  </strong>
                  {statusFilter !== 'ALL'
                    ? ` pada status ${getOrderStatusLabel(statusFilter)}`
                    : ''}
                  .
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTrackOrderId('');
                    setTrackError(null);
                    setTrackInfo(null);
                    setStatusFilter('ALL');
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] text-[#171725] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#4737FF]" />
                  <span>Reset Pencarian</span>
                </button>
              </div>
            ) : (
              <div className="ff-card bg-white p-10 text-center my-4">
                <ShoppingBag className="w-10 h-10 text-[#4737FF]/60 mx-auto mb-3" />
                <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                  Belum Ada Riwayat Pesanan
                </h3>
                <p className="text-sm text-[#4B5068] mb-5">
                  Anda belum memiliki riwayat pesanan pada kategori ini. Mari
                  mulai belanja produk frozen food pilihan Anda.
                </p>
                <Link
                  href="/"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-bold shadow-sm shadow-[#F75C03]/25 transition-all"
                >
                  <span>Belanja Sekarang</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )
=======
            <EmptyState
              icon={<ShoppingBag className="w-6 h-6" />}
              title="Belum ada riwayat pesanan"
              description="Anda belum memiliki riwayat pesanan pada filter ini. Mulai pilih produk frozen food dari katalog kami."
              className="my-4"
              actions={
                <Link
                  href="/"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                >
                  <span>Lihat katalog</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              }
            />
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
          ) : (
            <div className="space-y-4">
              {visibleOrders.map((order) => {
                const totalQty =
                  order.items?.reduce((acc, i) => acc + i.quantity, 0) || 0;
                const shortOrderCode = order.idOrder.slice(0, 8).toUpperCase();

                return (
                  <article
                    key={order.idOrder}
                    className="ff-card ff-card-interactive bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-3.5 border-b border-[var(--ff-border)]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-[10px] bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] flex items-center justify-center shrink-0">
                          <Package className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              title={order.idOrder}
                              className="font-heading text-sm sm:text-base font-bold text-[var(--ff-text-primary)] tabular-nums"
                            >
                              Pesanan #{shortOrderCode}
                            </h3>
                            {order.tipeOrder === 'B2B' && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] text-xs font-semibold">
                                Grosir
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--ff-text-muted)] flex items-center gap-1 mt-0.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            {order.createdAt
                              ? formatTanggalWaktuWib(order.createdAt)
                              : '-'}
                          </span>
                        </div>
                      </div>

                      <StatusPill status={order.status} domain="order" />
                    </div>

                    {/* Ringkasan Item */}
                    {order.items && order.items.length > 0 && (
                      <div className="mb-4 space-y-2 bg-[var(--ff-bg)] rounded-[10px] p-3.5 border border-[var(--ff-border)]">
                        {order.items.slice(0, 3).map((item) => (
                          <div
                            key={item.idOrderItem}
                            className="flex items-center justify-between gap-2 text-sm text-[var(--ff-text-secondary)]"
                          >
                            <span className="truncate pr-2">
                              <strong className="text-[var(--ff-text-primary)] tabular-nums">
                                {item.quantity}x
                              </strong>{' '}
                              {item.namaProduk}
                            </span>
                            <span className="font-semibold text-[var(--ff-text-primary)] shrink-0 tabular-nums">
                              {formatRupiah(item.subtotalItem)}
                            </span>
                          </div>
                        ))}
                        {order.items.length > 3 && (
                          <p className="text-xs text-[var(--ff-text-muted)] pt-1 tabular-nums">
                            +{order.items.length - 3} produk lainnya
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--ff-border)]">
                      <div>
                        <span className="text-xs text-[var(--ff-text-muted)] block tabular-nums">
                          Total tagihan ({totalQty} pack)
                        </span>
                        <span className="font-heading text-lg font-bold text-[var(--ff-text-primary)] tabular-nums">
                          {formatRupiah(order.totalTagihan)}
                        </span>
                      </div>

                      <Link
                        href={`/orders/${order.idOrder}`}
                        className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold active:scale-[0.98] transition-[border-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                      >
                        <FileText className="w-4 h-4 text-[var(--ff-primary)]" />
                        <span>Detail, pengiriman &amp; nota</span>
                      </Link>
                    </div>
                  </article>
                );
              })}

              {hasMoreOrders && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((prev) => prev + ORDERS_PAGE_SIZE)
                    }
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                  >
                    <span>
                      Muat lebih banyak ({filteredOrders.length - visibleCount}{' '}
                      tersisa)
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
