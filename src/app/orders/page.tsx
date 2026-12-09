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
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { getErrorMessage } from '@/lib/utils';
import { formatRupiah, formatTanggalWaktuWib } from '@/lib/format';
import { OrderResponse } from '@/types/api';
import { useAuthStore } from '@/store/auth-store';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import { PageHeading } from '@/components/shop/page-heading';
import { StatusPill, getUnifiedStatusInfo } from '@/components/shop/status-pill';
import { EmptyState } from '@/components/shop/empty-state';

const emptySubscribe = () => () => {};
const ORDERS_PAGE_SIZE = 10;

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

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return myOrders;
    return myOrders.filter(
      (o) => (o.status || '').toUpperCase() === statusFilter
    );
  }, [myOrders, statusFilter]);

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
    const cleanId = trackOrderId.trim().replace(/^#/, '');
    if (!cleanId) {
      setTrackError('Masukkan nomor pesanan yang ingin dilacak.');
      return;
    }
    router.push(`/orders/${encodeURIComponent(cleanId)}`);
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
                    if (trackError) setTrackError(null);
                  }}
                  aria-label="Nomor pesanan"
                  placeholder="Masukkan nomor pesanan Anda..."
                  className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm font-mono text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
              >
                <span>Lihat status pesanan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {trackError && (
              <p
                role="alert"
                className="mt-2 text-xs text-[var(--ff-danger-text)] font-medium"
              >
                {trackError}
              </p>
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
