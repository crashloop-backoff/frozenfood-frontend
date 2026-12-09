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
import {
  formatRupiah,
  formatWaktuSingkat,
  getErrorMessage,
  isSettledPaymentStatus,
  normalizeOrderQuery,
  UUID_REGEX,
} from '@/lib/utils';
import { OrderResponse } from '@/types/api';
import { useAuthStore } from '@/store/auth-store';
import ShopSidebar from '@/components/shop/sidebar';

const emptySubscribe = () => () => {};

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

  const statusTabs = useMemo(() => {
    const unique = Array.from(
      new Set(myOrders.map((o) => (o.status || '').toUpperCase()).filter(Boolean))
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
      <ShopSidebar />

      <main className="lezzat-main">
        <div className="max-w-4xl mx-auto">
          {/* Header Pesanan */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="ff-eyebrow text-[#4737FF]">
                {BRAND_NAME} • Riwayat &amp; Lacak Pesanan
              </p>
              <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
                Pesanan Saya
              </h1>
            </div>

            {activeUser && (
              <button
                type="button"
                onClick={() => refetch()}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F1F3F8] text-[#171725] text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#4737FF]" />
                <span>Muat Ulang</span>
              </button>
            )}
          </div>

          {/* Form Lacak Cepat via Nomor Pesanan */}
          <section className="ff-card bg-white p-5 sm:p-6 mb-6">
            <h2 className="font-heading text-base font-bold text-[#171725] mb-1">
              Lacak Pesanan dengan Nomor Pesanan
            </h2>
            <p className="text-sm text-[#4B5068] mb-3.5">
              Masukkan nomor pesanan Anda untuk melihat status pengiriman,
              pembayaran, atau mengunduh Nota PDF.
            </p>

            <form
              onSubmit={handleTrackById}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={trackOrderId}
                  onChange={(e) => {
                    setTrackOrderId(e.target.value);
                    setTrackError(null);
                    setTrackInfo(null);
                  }}
                  placeholder="Cari nomor pesanan (mis. #E04EB640) atau nama produk..."
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-10 py-2.5 text-base sm:text-sm font-mono text-[#171725] placeholder:font-sans placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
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
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <span>Lihat Status Pesanan</span>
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
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl bg-[#FEF2F2] border border-[#E5484D]/30 px-3.5 py-2.5 text-xs text-[#B91C1C] font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{trackError}</span>
              </div>
            )}
          </section>

          {/* Filter Status Pesanan (Muncul jika ada pesanan) */}
          {activeUser && myOrders.length > 0 && statusTabs.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4">
              {statusTabs.map((st) => {
                const isActive = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer tabular-nums ${
                      isActive
                        ? 'bg-[#4737FF] text-white shadow-sm shadow-[#4737FF]/25'
                        : 'bg-white border border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF] hover:text-[#171725]'
                    }`}
                  >
                    {st === 'ALL'
                      ? `Semua (${myOrders.length})`
                      : getOrderStatusLabel(st)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Daftar Riwayat Pesanan Akun */}
          {!activeUser ? (
            <div className="ff-card bg-white p-8 text-center my-6">
              <LogIn className="w-10 h-10 text-[#4737FF]/60 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                Masuk untuk Melihat Riwayat Pesanan
              </h3>
              <p className="text-sm text-[#4B5068] mb-5 max-w-md mx-auto">
                Silakan masuk ke akun {BRAND_NAME} Anda agar daftar seluruh
                pesanan ritel maupun grosir otomatis ditampilkan di sini.
              </p>
              <Link
                href="/login"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150"
              >
                <span>Masuk ke Akun</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : isLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="ff-card bg-white p-6 h-36" />
              ))}
            </div>
          ) : isError ? (
            <div className="ff-card bg-white p-8 border border-[#E5484D]/30 text-center my-6">
              <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                Gagal Memuat Riwayat Pesanan
              </h3>
              <p className="text-sm text-[#4B5068] mb-4">
                {getErrorMessage(
                  error,
                  'Tidak dapat mengambil daftar pesanan Anda.'
                )}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Coba Lagi</span>
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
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
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const totalQty =
                  order.items?.reduce((acc, i) => acc + i.quantity, 0) || 0;

                return (
                  <div
                    key={order.idOrder}
                    className="ff-card ff-card-interactive bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-[#E6E8F0]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                          <Package className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-extrabold text-[#171725] tabular-nums">
                              #{order.idOrder.slice(0, 8)}...
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                                order.tipeOrder === 'B2B'
                                  ? 'bg-[#FFEDD5] text-[#C2410C]'
                                  : 'bg-[#E7EFFF] text-[#4737FF]'
                              }`}
                            >
                              {order.tipeOrder === 'B2B' ? 'Grosir' : 'Ritel'}
                            </span>
                          </div>
                          <span className="text-xs text-[#5F6479] flex items-center gap-1 mt-0.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            {order.createdAt
                              ? formatWaktuSingkat(order.createdAt)
                              : '-'}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${getOrderStatusBadge(
                          order.status
                        )}`}
                      >
                        {getOrderStatusLabel(order.status)}
                      </span>
                    </div>

                    {/* Ringkasan Item */}
                    {order.items && order.items.length > 0 && (
                      <div className="mb-4 space-y-2 bg-[#F8FAFF] rounded-2xl p-3.5 border border-[#E6E8F0]/70">
                        {order.items.slice(0, 3).map((item) => (
                          <div
                            key={item.idOrderItem}
                            className="flex items-center justify-between gap-2 text-sm text-[#4B5068]"
                          >
                            <span className="truncate pr-2">
                              <strong className="text-[#171725] tabular-nums">
                                {item.quantity}x
                              </strong>{' '}
                              {item.namaProduk}
                            </span>
                            <span className="font-bold text-[#171725] shrink-0 tabular-nums">
                              {formatRupiah(item.subtotalItem)}
                            </span>
                          </div>
                        ))}
                        {order.items.length > 3 && (
                          <p className="text-xs text-[#5F6479] pt-1 tabular-nums">
                            +{order.items.length - 3} produk lainnya...
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E6E8F0]">
                      <div>
                        <span className="text-xs text-[#5F6479] block tabular-nums">
                          Total Tagihan ({totalQty} unit)
                        </span>
                        <span className="font-heading text-lg font-extrabold text-[#4737FF] tabular-nums">
                          {formatRupiah(order.totalTagihan)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/orders/${order.idOrder}`}
                          className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Detail, Pengiriman &amp; Nota</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}