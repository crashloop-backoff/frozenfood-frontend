'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
  Suspense,
} from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import axios from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Download,
  RefreshCw,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  MapPin,
  User,
  Package,
  Info,
  QrCode,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/axios';
<<<<<<< HEAD
import {
  readCachedOrderSession,
  saveCachedOrderSession,
} from '@/lib/session';
import {
  BRAND_NAME,
  ENABLE_DEMO_TOOLS,
} from '@/lib/brand';
=======
import { readCachedOrderSession } from '@/lib/session';
import { ENABLE_DEMO_TOOLS } from '@/lib/brand';
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
import {
  getMetodeDelivInfo,
  getPelaksanaInfo,
  getSumberRuteInfo,
} from '@/lib/label-pengiriman';
import {
  formatEstimasiTiba,
  getErrorMessage,
  isSettledPaymentStatus,
  normalizeOrderQuery,
  UUID_REGEX,
} from '@/lib/utils';
import {
  formatRupiah,
  formatTanggalWaktuWib,
  getWibYmdFromMs,
} from '@/lib/format';
import { useAuthStore } from '@/store/auth-store';
import { clearCheckoutDraft } from '@/store/checkout-store';
import {
  DeliveryResponse,
  PaymentResponse,
  OrderResponse,
  SnapTokenResponse,
} from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import { PageHeading } from '@/components/shop/page-heading';
import { StatusPill } from '@/components/shop/status-pill';
import { EmptyState } from '@/components/shop/empty-state';
import { DeliveryTrackingCard } from '@/components/orders/delivery-tracking-card';
import { DELIVERY_PLANNING_KEYS } from '@/hooks/use-delivery-planning';

declare global {
  interface Window {
    snap?: {
      pay: (
        snapToken: string,
        callbacks: {
          onSuccess?: (result: Record<string, unknown>) => void;
          onPending?: (result: Record<string, unknown>) => void;
          onError?: (result: Record<string, unknown>) => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

function parseValidPayment(raw: unknown): PaymentResponse | null {
  if (!raw) return null;
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object') return null;

  const candidate = item as Record<string, unknown>;
  const target =
    candidate.data && typeof candidate.data === 'object'
      ? (candidate.data as Record<string, unknown>)
      : candidate;

  const gatewayRef =
    typeof target.gatewayRef === 'string' ? target.gatewayRef.trim() : '';
  const idPayment =
    typeof target.idPayment === 'string' ? target.idPayment.trim() : '';

  if (!gatewayRef && !idPayment) {
    return null;
  }

  return {
    idPayment,
    idOrder: String(target.idOrder || ''),
    gatewayRef,
    midtransOrderId:
      typeof target.midtransOrderId === 'string'
        ? target.midtransOrderId
        : null,
    metodePay: String(target.metodePay || 'QRIS'),
    jumlah: typeof target.jumlah === 'number' ? target.jumlah : 0,
    status: String(target.status || 'PENDING'),
    paidAt: typeof target.paidAt === 'string' ? target.paidAt : null,
    expiredAt: typeof target.expiredAt === 'string' ? target.expiredAt : null,
    createdAt: String(target.createdAt || ''),
    updatedAt: String(target.updatedAt || ''),
  };
}

<<<<<<< HEAD
const FAILED_OR_EXPIRED_PAYMENT_STATUSES = new Set([
  'EXPIRED',
  'KEDALUWARSA',
  'GAGAL',
  'FAILED',
  'DIBATALKAN',
  'CANCELLED',
  'CANCELED',
  'DENY',
]);

function isFailedOrExpiredPaymentStatus(status?: string | null): boolean {
  if (!status) return false;
  return FAILED_OR_EXPIRED_PAYMENT_STATUSES.has(status.trim().toUpperCase());
}

function getPaymentStatusLabel(status?: string | null): string {
  const s = (status || '').trim().toUpperCase();
  if (isSettledPaymentStatus(s)) return 'Lunas';
  if (s === 'PENDING' || s === 'MENUNGGU') return 'Menunggu Pembayaran';
  if (s === 'EXPIRED' || s === 'KEDALUWARSA') return 'Kedaluwarsa';
  if (isFailedOrExpiredPaymentStatus(s)) return 'Gagal / Dibatalkan';
  return status || 'Menunggu Pembayaran';
}

=======
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
function getPaymentMethodLabel(metode?: string | null): string {
  const m = (metode || '').toUpperCase();
  if (m === 'TRANSFER') return 'Transfer Virtual Account';
  if (m === 'QRIS') return 'QRIS';
  return metode || '-';
}

function parseValidDelivery(raw: unknown): DeliveryResponse | null {
  if (!raw) return null;
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object') return null;

  const candidate = item as Record<string, unknown>;
  const target =
    candidate.data && typeof candidate.data === 'object'
      ? (candidate.data as Record<string, unknown>)
      : candidate;

  if (!target.idDelivery && !target.statusDelivery) {
    return null;
  }

  return target as unknown as DeliveryResponse;
}

const emptySubscribe = () => () => {};

function OrderStatusContent() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const rawIdOrder = typeof params?.id === 'string' ? params.id : '';
  const decodedIdOrder = useMemo(() => {
    try {
      return decodeURIComponent(rawIdOrder);
    } catch {
      return rawIdOrder;
    }
  }, [rawIdOrder]);

  const idOrder = rawIdOrder;
  const isValidOrderUuid = UUID_REGEX.test(idOrder);
  const normalizedShortQuery = useMemo(
    () => normalizeOrderQuery(decodedIdOrder),
    [decodedIdOrder]
  );
  const isNormalizedFullUuid = UUID_REGEX.test(normalizedShortQuery);
  const displayShortOrderId = (
    normalizedShortQuery ||
    decodedIdOrder ||
    idOrder
  )
    .slice(0, 8)
    .toUpperCase();

  const shouldAutoLaunchPay = searchParams.get('pay') === '1';
  const searchQueryString = searchParams.toString();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

<<<<<<< HEAD
  const activeUser = mounted ? user : null;
  const todayYmd = useMemo(() => (mounted ? getTodayWibYmd() : ''), [mounted]);

  const shouldResolveShortId =
    mounted &&
    !isValidOrderUuid &&
    !isNormalizedFullUuid &&
    normalizedShortQuery.length > 0 &&
    Boolean(activeUser);

  const {
    data: resolvedShortOrderId,
    isLoading: isLoadingShortOrderId,
    isFetching: isFetchingShortOrderId,
    refetch: refetchShortOrderId,
  } = useQuery<string | null>({
    queryKey: [
      'resolve-order-short-id',
      activeUser?.idUser,
      normalizedShortQuery,
    ],
    queryFn: async () => {
      try {
        const res = await api.get<OrderResponse[]>('/api/orders/my');
        const orders = Array.isArray(res.data) ? res.data : [];
        const exact = orders.find(
          (o) => (o.idOrder || '').toLowerCase() === normalizedShortQuery
        );
        if (exact) return exact.idOrder;
        const matched = orders.find((o) =>
          (o.idOrder || '').toLowerCase().startsWith(normalizedShortQuery)
        );
        return matched ? matched.idOrder : null;
      } catch {
        return null;
      }
    },
    enabled: shouldResolveShortId,
    retry: false,
  });

  const redirectTargetOrderId = !isValidOrderUuid
    ? isNormalizedFullUuid
      ? normalizedShortQuery
      : (resolvedShortOrderId ?? null)
    : null;

  useEffect(() => {
    if (!redirectTargetOrderId) return;
    const nextPath = `/orders/${redirectTargetOrderId}`;
    const nextUrl = searchQueryString
      ? `${nextPath}?${searchQueryString}`
      : nextPath;
    router.replace(nextUrl);
  }, [redirectTargetOrderId, searchQueryString, router]);

  const isResolvingShortId =
    !isValidOrderUuid &&
    (!mounted ||
      Boolean(redirectTargetOrderId) ||
      (shouldResolveShortId &&
        (isLoadingShortOrderId || isFetchingShortOrderId)));

=======
  const [todayYmd, setTodayYmd] = useState<string>('');
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setTodayYmd(getWibYmdFromMs(Date.now()));
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
  const cachedSession = useMemo(
    () =>
      mounted && isValidOrderUuid
        ? readCachedOrderSession(idOrder, user?.idUser)
        : null,
    [mounted, isValidOrderUuid, idOrder, user?.idUser]
  );
  const cachedOrder = cachedSession?.order ?? null;
  const [createdPayment, setCreatedPayment] = useState<PaymentResponse | null>(
    null
  );
  const scopedCreatedPayment =
    createdPayment && createdPayment.idOrder === idOrder
      ? createdPayment
      : null;
  const cachedPayment = useMemo(
    () =>
      scopedCreatedPayment ??
      (cachedSession?.payment ? parseValidPayment(cachedSession.payment) : null),
    [scopedCreatedPayment, cachedSession]
  );

  const [selectedPayMethod, setSelectedPayMethod] = useState<
    'QRIS' | 'TRANSFER'
  >('QRIS');
  const [isDownloadingNota, setIsDownloadingNota] = useState(false);
  const [notaError, setNotaError] = useState<string | null>(null);

  const [isSnapScriptLoaded, setIsSnapScriptLoaded] = useState(false);
  const [isSnapScriptError, setIsSnapScriptError] = useState(false);
  const [snapReloadNonce, setSnapReloadNonce] = useState(0);
  const [isOpeningMidtrans, setIsOpeningMidtrans] = useState(false);
  const [isSyncingPayment, setIsSyncingPayment] = useState(false);
  const [isCreatingPay, setIsCreatingPay] = useState(false);
  const [payErrorState, setPayErrorState] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const [payNoticeState, setPayNoticeState] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const lastAutoLaunchedOrderIdRef = useRef<string | null>(null);

  const setPayError = useCallback(
    (message: string | null) => {
      setPayErrorState(message ? { orderId: idOrder, message } : null);
    },
    [idOrder]
  );

  const setPayNotice = useCallback(
    (message: string | null) => {
      setPayNoticeState(message ? { orderId: idOrder, message } : null);
    },
    [idOrder]
  );

  const isSnapReady =
    isSnapScriptLoaded ||
    (mounted && typeof window !== 'undefined' && Boolean(window.snap));

  const {
    data: orderResult,
    isLoading: isLoadingOrder,
    isFetching: isFetchingOrder,
    refetch: refetchOrder,
  } = useQuery<{ order: OrderResponse | null; notFound: boolean }>({
    queryKey: ['order-detail', idOrder],
    queryFn: async () => {
      try {
        const res = await api.get<OrderResponse>(`/api/orders/${idOrder}`);
        if (isSettledPaymentStatus(res.data?.status)) {
          setPayErrorState(null);
          setIsSnapScriptError(false);
        }
        return { order: res.data, notFound: false };
      } catch (err) {
        if (
          axios.isAxiosError(err) &&
          (err.response?.status === 404 ||
            err.response?.status === 400 ||
            err.response?.status === 403)
        ) {
          return { order: null, notFound: true };
        }
        return { order: null, notFound: false };
      }
    },
    enabled: isValidOrderUuid,
    retry: false,
  });

  const orderData = orderResult?.order ?? null;

  const {
    data: deliveryData,
    isLoading: isLoadingDelivery,
    isError: isErrorDelivery,
    error: errorDelivery,
    refetch: refetchDelivery,
  } = useQuery<DeliveryResponse | null>({
    queryKey: ['delivery-order', idOrder],
    queryFn: async () => {
      try {
        const res = await api.get(`/api/deliveries/order/${idOrder}`);
        return parseValidDelivery(res.data);
      } catch (err) {
        if (
          axios.isAxiosError(err) &&
          (err.response?.status === 404 ||
            err.response?.status === 400 ||
            err.response?.status === 403)
        ) {
          return null;
        }
        throw err;
      }
    },
    enabled: isValidOrderUuid,
    retry: false,
  });

  const {
    data: paymentData,
    isLoading: isLoadingPayment,
    isFetching: isFetchingPayment,
    isError: isErrorPayment,
    error: errorPayment,
    refetch: refetchPayment,
  } = useQuery<PaymentResponse | null>({
    queryKey: ['payment-order', idOrder],
    queryFn: async () => {
      try {
        const res = await api.get<PaymentResponse[]>(
          `/api/payments/order/${idOrder}`
        );
        const parsed = parseValidPayment(res.data);
        if (parsed && isSettledPaymentStatus(parsed.status)) {
          setPayErrorState(null);
          setIsSnapScriptError(false);
          const existingCache = readCachedOrderSession(
            idOrder,
            useAuthStore.getState().user?.idUser
          );
          if (existingCache) {
            saveCachedOrderSession(
              idOrder,
              existingCache.ownerUserId,
              {
                order: existingCache.order,
                delivery: existingCache.delivery,
                payment: parsed,
              }
            );
          }
        }
        return parsed;
      } catch (err) {
        if (
          axios.isAxiosError(err) &&
          (err.response?.status === 404 ||
            err.response?.status === 400 ||
            err.response?.status === 403)
        ) {
          return null;
        }
        throw err;
      }
    },
    enabled: isValidOrderUuid,
    retry: false,
  });

  const activeOrder =
    !isValidOrderUuid || orderResult?.notFound
      ? null
      : (orderData ?? cachedOrder ?? null);
  const delivery = !isValidOrderUuid ? null : (deliveryData ?? null);
  const payment =
    !isValidOrderUuid || orderResult?.notFound
      ? null
      : (paymentData ?? cachedPayment ?? null);

  const isPaymentSettled =
    isSettledPaymentStatus(payment?.status) ||
    isSettledPaymentStatus(activeOrder?.status);
  const isPaymentFailedOrExpired =
    !isPaymentSettled &&
    (isFailedOrExpiredPaymentStatus(payment?.status) ||
      isFailedOrExpiredPaymentStatus(activeOrder?.status));
  const isPaymentFinal = isPaymentSettled || isPaymentFailedOrExpired;

  const payError =
    isPaymentSettled || payErrorState?.orderId !== idOrder
      ? null
      : payErrorState.message;
  const payNotice =
    payNoticeState?.orderId === idOrder ? payNoticeState.message : null;

  const shouldLoadSnapScript =
    isValidOrderUuid &&
    !isLoadingOrder &&
    !isLoadingPayment &&
    !isPaymentFinal;

  useEffect(() => {
    if (!shouldLoadSnapScript) return;
    if (typeof window === 'undefined' || window.snap) return;

    const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || '';
    const isProduction =
      process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === 'true';
    const snapScriptSrc = isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js';

    let settled = false;
    let loadTimeout: ReturnType<typeof setTimeout> | null = null;

    const clearLoadTimeout = () => {
      if (loadTimeout !== null) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
    };

    const handleLoad = () => {
      if (settled) return;
      settled = true;
      clearLoadTimeout();
      setIsSnapScriptError(false);
      setIsSnapScriptLoaded(true);
    };

    const handleError = () => {
      if (settled) return;
      settled = true;
      clearLoadTimeout();
      const failedEl = document.getElementById('midtrans-snap-script');
      if (failedEl) {
        failedEl.setAttribute('data-load-failed', 'true');
        failedEl.remove();
      }
      setIsSnapScriptLoaded(false);
      setIsSnapScriptError(true);
      setPayError(
        'Gagal memuat skrip pembayaran Midtrans. Periksa koneksi internet Anda lalu klik tombol Muat Ulang Skrip Pembayaran.'
      );
    };

    loadTimeout = setTimeout(() => {
      if (!window.snap) {
        handleError();
      }
    }, 12_000);

    const existingScript = document.getElementById('midtrans-snap-script');
    if (existingScript) {
      if (existingScript.getAttribute('data-load-failed') === 'true') {
        existingScript.remove();
      } else {
        existingScript.addEventListener('load', handleLoad);
        existingScript.addEventListener('error', handleError);
        return () => {
          settled = true;
          clearLoadTimeout();
          existingScript.removeEventListener('load', handleLoad);
          existingScript.removeEventListener('error', handleError);
        };
      }
    }

    const script = document.createElement('script');
    script.id = 'midtrans-snap-script';
    script.src = snapScriptSrc;
    script.setAttribute('data-client-key', clientKey);
    script.async = true;
    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    document.body.appendChild(script);

    return () => {
      settled = true;
      clearLoadTimeout();
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
  }, [shouldLoadSnapScript, snapReloadNonce, setPayError]);

  const handleRetryLoadSnapScript = useCallback(() => {
    setPayError(null);
    setIsSnapScriptError(false);
    setSnapReloadNonce((prev) => prev + 1);
  }, [setPayError]);

  const refreshOrderQueries = useCallback(() => {
    if (!isValidOrderUuid) {
      if (shouldResolveShortId) {
        refetchShortOrderId();
      }
      return;
    }
    refetchOrder();
    refetchDelivery();
    refetchPayment();
    queryClient.invalidateQueries({
      queryKey: DELIVERY_PLANNING_KEYS.trackingAll,
    });
  }, [
    isValidOrderUuid,
    shouldResolveShortId,
    refetchShortOrderId,
    refetchOrder,
    refetchDelivery,
    refetchPayment,
    queryClient,
  ]);

  const handleRefreshAll = useCallback(() => {
    setPayError(null);
    setIsSnapScriptError(false);
    refreshOrderQueries();
  }, [refreshOrderQueries, setPayError]);

  const syncPaymentStatusFromBackend = useCallback(
    async (
      targetPayment: PaymentResponse,
      trigger: 'success' | 'pending' | 'error' | 'manual' = 'manual'
    ) => {
      if (!targetPayment.idPayment) return;
      if (isPaymentSettled || isSettledPaymentStatus(targetPayment.status)) {
        setPayError(null);
        refreshOrderQueries();
        return;
      }
      setIsSyncingPayment(true);
      setPayError(null);
      try {
        const res = await api.post<PaymentResponse>(
          `/api/payments/${targetPayment.idPayment}/sync-status`
        );
        const synced = parseValidPayment(res.data);
        if (synced) {
          setCreatedPayment(synced);
        }
        const statusUpper = (synced?.status || '').trim().toUpperCase();
        if (isSettledPaymentStatus(statusUpper)) {
          clearCheckoutDraft({ resetSession: true });
          setPayError(null);
          setPayNotice(
            'Pembayaran berhasil diverifikasi Midtrans! Status pesanan telah diperbarui menjadi Lunas.'
          );
        } else if (statusUpper === 'EXPIRED' || statusUpper === 'KEDALUWARSA') {
          clearCheckoutDraft({ resetSession: true });
          setPayError(
            'Batas waktu pembayaran telah kedaluwarsa. Pesanan dibatalkan secara otomatis.'
          );
        } else if (isFailedOrExpiredPaymentStatus(statusUpper)) {
          clearCheckoutDraft({ resetSession: true });
          setPayError(
            'Pembayaran gagal atau dibatalkan oleh gateway pembayaran.'
          );
        } else if (trigger === 'pending') {
          setPayNotice(
            'Menunggu penyelesaian pembayaran di Midtrans. Klik "Cek Status Pembayaran" setelah Anda menyelesaikan transaksi.'
          );
        } else if (trigger === 'success') {
          setPayNotice(
            'Transaksi sedang diverifikasi Midtrans. Silakan klik "Cek Status Pembayaran" beberapa detik lagi bila status belum berubah.'
          );
        } else if (trigger === 'error') {
          setPayError('Pembayaran gagal atau dibatalkan. Silakan coba lagi.');
        } else {
          setPayNotice(
            'Status transaksi masih Menunggu Pembayaran di Midtrans. Selesaikan pembayaran terlebih dahulu lalu cek kembali.'
          );
        }
        refreshOrderQueries();
      } catch (err) {
        setPayError(
          getErrorMessage(
            err,
            'Gagal memverifikasi status pembayaran ke server. Silakan coba lagi beberapa saat.'
          )
        );
      } finally {
        setIsSyncingPayment(false);
      }
    },
    [isPaymentSettled, refreshOrderQueries, setPayError, setPayNotice]
  );

  const launchMidtransSnapDirect = useCallback(
    async (targetPayment: PaymentResponse) => {
      if (
        isPaymentSettled ||
        isSettledPaymentStatus(targetPayment.status) ||
        isFailedOrExpiredPaymentStatus(targetPayment.status)
      ) {
        setPayError(null);
        return;
      }
      if (!targetPayment.idPayment) {
        setPayError('Data pembayaran belum lengkap. Silakan muat ulang halaman.');
        return;
      }
      if (isSnapScriptError) {
        handleRetryLoadSnapScript();
        return;
      }

      setPayError(null);
      setPayNotice(null);
      setIsOpeningMidtrans(true);

      try {
        const res = await api.post<SnapTokenResponse>(
          `/api/payments/${targetPayment.idPayment}/snap-token`
        );
        const data = res.data;

        if (!data?.token) {
          throw new Error('Gagal memulai sesi pembayaran online.');
        }

        if (data.midtransOrderId) {
          setCreatedPayment({
            ...targetPayment,
            midtransOrderId: data.midtransOrderId,
          });
        }

        if (!window.snap) {
          if (data.redirectUrl) {
            window.open(data.redirectUrl, '_blank', 'noopener,noreferrer');
            setPayNotice(
              'Halaman pembayaran Midtrans dibuka di tab baru. Setelah selesai, klik "Cek Status Pembayaran".'
            );
            return;
          }
          throw new Error(
            'Layanan pembayaran sedang disiapkan, silakan klik kembali tombol Bayar beberapa detik lagi.'
          );
        }

        const updatedPaymentRef: PaymentResponse = {
          ...targetPayment,
          midtransOrderId: data.midtransOrderId || targetPayment.midtransOrderId,
        };

        window.snap.pay(data.token, {
          onSuccess: async () => {
            clearCheckoutDraft({ resetSession: true });
            await syncPaymentStatusFromBackend(updatedPaymentRef, 'success');
          },
          onPending: async () => {
            clearCheckoutDraft({ resetSession: true });
            await syncPaymentStatusFromBackend(updatedPaymentRef, 'pending');
          },
          onError: async () => {
            clearCheckoutDraft({ resetSession: true });
            await syncPaymentStatusFromBackend(updatedPaymentRef, 'error');
          },
          onClose: () => {
            // Popup ditutup oleh user — pastikan draft checkout sebelumnya tidak tersisa
            clearCheckoutDraft({ resetSession: true });
          },
        });
      } catch (err) {
        const errMessage = getErrorMessage(
          err,
          'Gagal membuka jendela pembayaran online. Silakan coba lagi.'
        );
        if (/\b(lunas|paid|settlement|completed)\b/i.test(errMessage)) {
          setPayError(null);
          const refreshed = await refetchPayment();
          refetchOrder();
          refetchDelivery();
          queryClient.invalidateQueries({
            queryKey: DELIVERY_PLANNING_KEYS.trackingAll,
          });
          if (isSettledPaymentStatus(refreshed.data?.status)) {
            setPayNotice(
              'Pembayaran pesanan ini sudah Lunas dan terverifikasi.'
            );
          }
          return;
        }
        setPayError(errMessage);
      } finally {
        setIsOpeningMidtrans(false);
      }
    },
    [
      isPaymentSettled,
      isSnapScriptError,
      handleRetryLoadSnapScript,
      syncPaymentStatusFromBackend,
      refetchPayment,
      refetchOrder,
      refetchDelivery,
      queryClient,
      setPayError,
      setPayNotice,
    ]
  );

  // Bersihkan query ?pay=1 dari URL jika status pembayaran sudah final (mis. LUNAS)
  useEffect(() => {
    if (
      shouldAutoLaunchPay &&
      isValidOrderUuid &&
      !isLoadingOrder &&
      !isLoadingPayment &&
      isPaymentFinal
    ) {
<<<<<<< HEAD
      lastAutoLaunchedOrderIdRef.current = idOrder;
      router.replace(`/orders/${idOrder}`, { scroll: false });
=======
      hasAutoLaunchedRef.current = true;
      const timer = window.setTimeout(() => {
        void launchMidtransSnapDirect(payment);
      }, 0);
      return () => window.clearTimeout(timer);
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
    }
    return undefined;
  }, [
    shouldAutoLaunchPay,
    isValidOrderUuid,
    isLoadingOrder,
    isLoadingPayment,
    isPaymentFinal,
    idOrder,
    router,
  ]);

  // Hanya buka popup pembayaran otomatis jika diarahkan dari checkout (?pay=1)
  // dan data terbaru dari server mengonfirmasi pembayaran belum final (PENDING).
  useEffect(() => {
    if (
      shouldAutoLaunchPay &&
      isValidOrderUuid &&
      isSnapReady &&
      !isLoadingOrder &&
      !isFetchingOrder &&
      !isLoadingPayment &&
      !isFetchingPayment &&
      paymentData &&
      !isSettledPaymentStatus(paymentData.status) &&
      !isFailedOrExpiredPaymentStatus(paymentData.status) &&
      !isPaymentFinal &&
      lastAutoLaunchedOrderIdRef.current !== idOrder
    ) {
      lastAutoLaunchedOrderIdRef.current = idOrder;
      launchMidtransSnapDirect(paymentData);
    }
  }, [
    shouldAutoLaunchPay,
    isValidOrderUuid,
    isSnapReady,
    isLoadingOrder,
    isFetchingOrder,
    isLoadingPayment,
    isFetchingPayment,
    paymentData,
    isPaymentFinal,
    idOrder,
    launchMidtransSnapDirect,
  ]);

  const handleCreateAndOpenMidtrans = async (
    metodePay: 'QRIS' | 'TRANSFER'
  ) => {
    if (!idOrder || isPaymentSettled) {
      setPayError(null);
      return;
    }
    setPayError(null);
    setIsCreatingPay(true);
    try {
      const res = await api.post('/api/payments', {
        idOrder,
        metodePay,
      });
      const created = parseValidPayment(res.data);
      if (created) {
        setCreatedPayment(created);
        await refetchPayment();
        if (!isSettledPaymentStatus(created.status)) {
          await launchMidtransSnapDirect(created);
        }
      }
    } catch (error) {
      setPayError(
        getErrorMessage(error, 'Gagal memulai pembayaran. Silakan coba lagi.')
      );
    } finally {
      setIsCreatingPay(false);
    }
  };

  const handleDownloadNota = async () => {
    if (!idOrder || !isValidOrderUuid) return;
    setNotaError(null);
    setIsDownloadingNota(true);

    try {
      const response = await api.get(`/api/orders/${idOrder}/nota`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `nota-${idOrder}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => {
        window.URL.revokeObjectURL(downloadUrl);
      }, 1000);
    } catch (error) {
      let message = getErrorMessage(
        error,
        'Gagal mengunduh Nota PDF. Pastikan pesanan valid.'
      );
      if (
        axios.isAxiosError(error) &&
        error.response?.data instanceof Blob
      ) {
        try {
          const text = await error.response.data.text();
          const parsed = JSON.parse(text) as { message?: string };
          if (parsed?.message) {
            message = parsed.message;
          }
        } catch {
          // Abaikan jika body blob bukan JSON
        }
      }
      setNotaError(message);
    } finally {
      setIsDownloadingNota(false);
    }
  };

  const isLoading =
    isResolvingShortId ||
    (isValidOrderUuid &&
      (isLoadingDelivery || isLoadingPayment || (isLoadingOrder && !cachedOrder)));
  const isOrderNotFound =
    !isResolvingShortId &&
    (!isValidOrderUuid ||
      (!isLoading &&
        !activeOrder &&
        !delivery &&
        !payment &&
        Boolean(orderResult?.notFound)));
  const currentStatus = delivery?.statusDelivery || '';

  const subtotalBarang = activeOrder?.items?.length
    ? activeOrder.items.reduce((sum, item) => sum + item.subtotalItem, 0)
    : 0;

  const totalHargaNormalBarang = activeOrder?.items?.length
    ? activeOrder.items.reduce((sum, item) => {
        const hargaNormal =
          typeof item.hargaAsli === 'number' && item.hargaAsli > 0
            ? item.hargaAsli
            : item.hargaSatuanSnapshot;
        return sum + hargaNormal * item.quantity;
      }, 0)
    : 0;

  const totalHematBarang = Math.max(0, totalHargaNormalBarang - subtotalBarang);

  const isOngkirPendingAdmin =
    delivery?.pelaksana === 'PIHAK_KETIGA' &&
    delivery?.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN';

  const ongkirPengiriman =
    delivery && !isOngkirPendingAdmin ? delivery.ongkir : 0;

  const totalTagihanAkhir = subtotalBarang + ongkirPengiriman;

  const formattedEstimasi = delivery?.estimasiTiba
    ? formatEstimasiTiba(
        delivery.estimasiTiba,
        delivery.metodeDeliv === 'SAMEDAY' ? true : undefined,
        todayYmd
      )
    : null;

  const isDeliveryCancelled = currentStatus === 'DIBATALKAN';
  const normalizedOrderStatus = (activeOrder?.status || '').toUpperCase();
  const isDeliveredOrCompleted =
    currentStatus === 'TERKIRIM' || normalizedOrderStatus === 'SELESAI';

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main">
        <ShopHeader />

        <div className="max-w-5xl mx-auto pt-4 sm:pt-5">
          {/* Breadcrumb / Back link */}
          <div className="mb-3">
            <Link
              href="/orders"
              className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Riwayat Pesanan</span>
            </Link>
          </div>

          {/* Page Heading + Single Primary Action (Unduh Nota PDF) */}
          <PageHeading
            title={`Pesanan #${idOrder.slice(0, 8).toUpperCase()}`}
            description={
              activeOrder?.createdAt
                ? `Dibuat pada ${formatTanggalWaktuWib(activeOrder.createdAt)}`
                : 'Pantau status pengiriman, pembayaran, dan rincian pesanan Anda.'
            }
            className="mb-6"
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                >
                  <RefreshCw className="w-4 h-4 text-[var(--ff-primary)]" />
                  <span>Muat ulang</span>
                </button>

<<<<<<< HEAD
          {/* Page Title */}
          <div className="mb-6">
            <p className="ff-eyebrow text-[#4737FF]">
              {BRAND_NAME} • Detail &amp; Pelacakan Pesanan
            </p>
            <h1
              title={decodedIdOrder || idOrder}
              className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1 tabular-nums"
            >
              Pesanan #{displayShortOrderId}
            </h1>
          </div>
=======
                {!isOrderNotFound && (
                  <button
                    type="button"
                    onClick={handleDownloadNota}
                    disabled={isDownloadingNota}
                    className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-60 text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {isDownloadingNota
                        ? 'Mengunduh PDF...'
                        : 'Unduh Nota PDF'}
                    </span>
                  </button>
                )}
              </div>
            }
          />
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374

          {notaError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-[12px] border border-[var(--ff-danger)]/30 bg-[#FEF2F2] p-4 text-sm text-[var(--ff-danger-text)] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notaError}</span>
            </div>
          )}

          {isLoading && (
            <div className="space-y-6">
              <div className="ff-card bg-white p-6 space-y-4">
                <div className="h-5 w-44 rounded ff-shimmer" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="h-14 rounded-[10px] ff-shimmer" />
                  <div className="h-14 rounded-[10px] ff-shimmer" />
                  <div className="h-14 rounded-[10px] ff-shimmer" />
                  <div className="h-14 rounded-[10px] ff-shimmer" />
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="ff-card bg-white p-6 h-60 ff-shimmer" />
                <div className="ff-card bg-white p-6 h-60 ff-shimmer" />
              </div>
            </div>
          )}

          {!isLoading && (isErrorDelivery || isErrorPayment) && (
<<<<<<< HEAD
            <div className="ff-card bg-white p-8 border border-[#E5484D]/30 text-center max-w-lg mx-auto my-8">
              <AlertCircle className="w-10 h-10 text-[#B91C1C] mx-auto mb-3" />
              <h2 className="font-heading text-base font-bold text-[#171725] mb-1">
                Gagal Memuat Data Pesanan
              </h2>
              <p className="text-sm text-[#4B5068] mb-5">
                {getErrorMessage(
                  errorDelivery || errorPayment,
                  'Terjadi kesalahan saat menghubungi server.'
                )}
              </p>
              <button
                type="button"
                onClick={handleRefreshAll}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Coba Muat Ulang</span>
              </button>
            </div>
          )}

          {!isLoading && !isErrorDelivery && !isErrorPayment && isOrderNotFound && (
            <div
              role="status"
              className="ff-card bg-white p-8 border border-[#E6E8F0] text-center max-w-lg mx-auto my-8 space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-[#C2410C] flex items-center justify-center mx-auto">
                <Package className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-extrabold text-[#171725]">
                  Pesanan Tidak Ditemukan
                </h2>
                <p className="text-sm text-[#4B5068] leading-relaxed">
                  Nomor pesanan{' '}
                  <strong className="font-mono text-[#171725] tabular-nums">
                    #{displayShortOrderId}
                  </strong>{' '}
                  tidak ditemukan atau tidak terdaftar pada akun Anda. Periksa
                  kembali nomor pesanan lalu coba lagi.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/orders"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Kembali ke Riwayat Pesanan</span>
                </Link>
=======
            <EmptyState
              tone="danger"
              icon={<AlertCircle className="w-6 h-6" />}
              title="Gagal memuat data pesanan"
              description={getErrorMessage(
                errorDelivery || errorPayment,
                'Terjadi kesalahan saat menghubungi server.'
              )}
              className="my-8"
              actions={
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba muat ulang</span>
                </button>
              }
            />
          )}

          {!isLoading && !isErrorDelivery && !isErrorPayment && isOrderNotFound && (
            <EmptyState
              tone="warning"
              icon={<Package className="w-6 h-6" />}
              title="Pesanan tidak ditemukan"
              description={`Nomor pesanan #${idOrder.slice(0, 8).toUpperCase()} tidak ditemukan atau tidak terdaftar pada akun Anda. Periksa kembali nomor pesanan lalu coba lagi.`}
              className="my-8"
              actions={
                <>
                  <Link
                    href="/orders"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali ke riwayat pesanan</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleRefreshAll}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-[var(--ff-border)] bg-white hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 text-[var(--ff-primary)]" />
                    <span>Coba muat ulang</span>
                  </button>
                </>
              }
            />
          )}

          {!isLoading &&
            !isErrorDelivery &&
            !isErrorPayment &&
            !isOrderNotFound && (
            <div className="space-y-6">
              {/* Kartu Pelacakan Pengiriman Terpadu */}
              <DeliveryTrackingCard
                idDelivery={delivery?.idDelivery}
                delivery={delivery}
                orderStatus={activeOrder?.status}
                onRefresh={handleRefreshAll}
              />

              {/* Grid 2 Kolom: Detail Pengiriman & Pembayaran Online */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Kartu Detail Pengiriman */}
                <section className="ff-card bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ff-border)]">
                    <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[var(--ff-primary)]" />
                      <span>Detail pengiriman</span>
                    </h2>
                    <div className="flex items-center gap-2">
                      {delivery && !isDeliveredOrCompleted && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] text-xs font-semibold">
                          {getMetodeDelivInfo(delivery.metodeDeliv).label}
                        </span>
                      )}
                      {delivery?.statusDelivery && (
                        <StatusPill
                          status={delivery.statusDelivery}
                          domain="delivery"
                        />
                      )}
                    </div>
                  </div>

                  {!delivery ? (
                    <div className="rounded-[10px] bg-[var(--ff-bg)] p-5 text-center text-sm text-[var(--ff-text-muted)]">
                      Belum ada pengiriman untuk pesanan ini.
                    </div>
                  ) : (
                    <div className="space-y-3 text-sm">
                      <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                        <span className="text-[var(--ff-text-muted)] block text-xs mb-0.5">
                          Alamat tujuan
                        </span>
                        <p className="font-semibold text-[var(--ff-text-primary)]">
                          {delivery.alamatTujuan}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Jarak pengiriman
                          </span>
                          <span className="font-bold text-[var(--ff-text-primary)] text-sm tabular-nums block mt-0.5">
                            {delivery.jarak} km
                          </span>
                          <span className="block text-xs text-[var(--ff-text-muted)] mt-0.5">
                            {delivery.sumberJarak
                              ? getSumberRuteInfo(delivery.sumberJarak).label
                              : '-'}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Layanan &amp; ongkir
                          </span>
                          {isOngkirPendingAdmin ? (
                            <span className="font-semibold text-[var(--ff-accent-text)] block mt-0.5">
                              Menunggu konfirmasi admin
                            </span>
                          ) : (
                            <span className="font-bold text-[var(--ff-text-primary)] text-sm block mt-0.5 tabular-nums">
                              {delivery.ongkir === 0
                                ? 'Gratis'
                                : formatRupiah(delivery.ongkir)}
                            </span>
                          )}
                          <span className="block text-xs text-[var(--ff-text-muted)] mt-0.5">
                            {getPelaksanaInfo(delivery.pelaksana).label}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          !isDeliveredOrCompleted ? 'sm:grid-cols-2' : ''
                        } gap-3`}
                      >
                        <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                          <span className="text-[var(--ff-text-muted)] block text-xs mb-1">
                            Nama pengantar / kurir
                          </span>
                          <span className="font-semibold text-[var(--ff-text-primary)] flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-[var(--ff-primary)] shrink-0" />
                            <span>
                              {delivery.namaPengantar || 'Belum ditugaskan'}
                            </span>
                          </span>
                        </div>

                        {!isDeliveredOrCompleted && (
                          <div className="p-3.5 rounded-[10px] bg-[var(--ff-pill-indigo)] border border-[var(--ff-primary-border)]">
                            <span className="text-[var(--ff-primary)] font-semibold block text-xs mb-1">
                              Estimasi tiba (WIB)
                            </span>
                            <span className="font-bold text-sm sm:text-base text-[var(--ff-text-primary)] block leading-tight tabular-nums">
                              {formattedEstimasi || 'Menunggu jadwal'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* Kartu Pembayaran Online */}
                <section className="ff-card bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ff-border)]">
                    <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)] flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[var(--ff-primary)]" />
                      <span>Pembayaran online</span>
                    </h2>
<<<<<<< HEAD
                    {(payment || isPaymentSettled) && (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          isPaymentSettled
                            ? 'bg-[#ECFDF5] text-[#0F5132]'
                            : isPaymentFailedOrExpired
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-orange-50 text-[#C2410C]'
                        }`}
                      >
                        {isPaymentSettled
                          ? 'Lunas'
                          : getPaymentStatusLabel(payment?.status)}
                      </span>
                    )}
                  </div>

                  {payError && !isPaymentSettled && (
                    <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-[#E5484D]/30 p-3 text-sm text-[#B91C1C] font-medium">
=======
                    {payment && (
                      <StatusPill status={payment.status} domain="payment" />
                    )}
                  </div>

                  {payError && (
                    <div className="flex items-start gap-2 rounded-[10px] bg-[#FEF2F2] border border-[var(--ff-danger)]/30 p-3 text-sm text-[var(--ff-danger-text)] font-medium">
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{payError}</span>
                    </div>
                  )}

<<<<<<< HEAD
                  {isPaymentSettled ? (
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#ECFDF5] border border-[#159A68]/30 p-3.5 text-sm text-[#0F5132]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#159A68]" />
                      <div>
                        <p className="font-bold">Pembayaran Lunas</p>
                        <p className="text-xs text-[#0F5132]/90 mt-0.5">
                          {payNotice ||
                            'Pembayaran untuk pesanan ini telah diterima dan terverifikasi.'}
                        </p>
                      </div>
=======
                  {payNotice && (
                    <div className="flex items-start gap-2 rounded-[10px] bg-[#ECFDF5] border border-[#159A68]/30 p-3 text-sm text-[#0F5132] font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{payNotice}</span>
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                    </div>
                  ) : (
                    payNotice && (
                      <div className="flex items-start gap-2 rounded-xl bg-[#ECFDF5] border border-[#159A68]/30 p-3 text-sm text-[#0F5132] font-semibold">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{payNotice}</span>
                      </div>
                    )
                  )}

                  {!payment ? (
<<<<<<< HEAD
                    isPaymentSettled ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Status Pembayaran
                          </span>
                          <span className="font-extrabold text-[#0F5132] block mt-0.5">
                            Lunas
                          </span>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Total Tagihan
                          </span>
                          <span className="font-extrabold text-[#4737FF] text-base block mt-0.5 tabular-nums">
                            {formatRupiah(
                              activeOrder?.totalTagihan || totalTagihanAkhir
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                    <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-5 text-center space-y-3">
=======
                    <div className="rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)] p-5 text-center space-y-3">
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                      {isOngkirPendingAdmin ? (
                        <p className="text-sm text-[var(--ff-accent-text)] font-semibold">
                          Ongkir sedang menunggu konfirmasi admin. Pembayaran
                          online akan aktif setelah admin menetapkan ongkir.
                        </p>
                      ) : isDeliveryCancelled ? (
                        <p className="text-sm text-[var(--ff-text-muted)]">
                          Pengiriman dibatalkan. Pembayaran tidak dapat diproses.
                        </p>
                      ) : (
                        <>
                          <p className="text-sm text-[var(--ff-text-secondary)]">
                            Pilih metode pembayaran untuk melanjutkan:
                          </p>
                          <div className="flex flex-wrap justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedPayMethod('QRIS')}
                              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                                selectedPayMethod === 'QRIS'
                                  ? 'bg-[var(--ff-primary)] text-white'
                                  : 'bg-white border border-[var(--ff-border)] text-[var(--ff-text-primary)] hover:border-[var(--ff-primary)]'
                              }`}
                            >
                              QRIS
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedPayMethod('TRANSFER')}
                              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                                selectedPayMethod === 'TRANSFER'
                                  ? 'bg-[var(--ff-primary)] text-white'
                                  : 'bg-white border border-[var(--ff-border)] text-[var(--ff-text-primary)] hover:border-[var(--ff-primary)]'
                              }`}
                            >
                              Transfer Virtual Account
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={isCreatingPay || isOpeningMidtrans}
                            onClick={() =>
                              handleCreateAndOpenMidtrans(selectedPayMethod)
                            }
                            className="w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-50 text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                          >
                            {isCreatingPay || isOpeningMidtrans ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Menyiapkan pembayaran...</span>
                              </>
                            ) : (
                              <>
                                <QrCode className="w-4 h-4" />
                                <span>
                                  Bayar sekarang (
                                  {getPaymentMethodLabel(selectedPayMethod)})
                                </span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                    )
                  ) : (
                    <div className="space-y-3 text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Metode pembayaran
                          </span>
                          <span className="font-bold text-[var(--ff-text-primary)] block mt-0.5">
                            {getPaymentMethodLabel(payment.metodePay)}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Total tagihan
                          </span>
                          <span className="font-bold text-[var(--ff-primary)] text-base block mt-0.5 tabular-nums">
                            {formatRupiah(payment.jumlah)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)]">
                        <span className="text-[var(--ff-text-muted)] block text-xs">
                          Kode referensi pembayaran
                        </span>
                        <span className="font-mono font-semibold text-[var(--ff-text-primary)] text-xs sm:text-sm break-all block mt-0.5">
                          {payment.gatewayRef}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Waktu pembayaran
                          </span>
                          <span className="font-semibold text-[var(--ff-text-primary)] tabular-nums">
                            {payment.paidAt
<<<<<<< HEAD
                              ? formatWaktuSingkat(payment.paidAt)
                              : isPaymentSettled
                                ? 'Sudah Dibayar'
                                : 'Menunggu Pembayaran'}
=======
                              ? formatTanggalWaktuWib(payment.paidAt)
                              : 'Menunggu pembayaran'}
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--ff-text-muted)] block text-xs">
                            Batas waktu pembayaran
                          </span>
                          <span className="font-semibold text-[var(--ff-text-primary)] tabular-nums">
                            {payment.expiredAt
                              ? formatTanggalWaktuWib(payment.expiredAt)
                              : '-'}
                          </span>
                        </div>
                      </div>

                      {!isPaymentFinal && (
                        <div className="pt-3 border-t border-[var(--ff-border)] space-y-2.5">
                          {isSnapScriptError ? (
                            <button
                              type="button"
                              onClick={handleRetryLoadSnapScript}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white font-semibold py-3 px-4 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                            >
                              <RefreshCw className="w-4 h-4" />
                              <span>Muat ulang skrip pembayaran</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                isOpeningMidtrans ||
                                isSyncingPayment ||
                                !isSnapReady
                              }
                              onClick={() => launchMidtransSnapDirect(payment)}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-60 text-white font-semibold py-3 px-4 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                            >
                              {isOpeningMidtrans ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Membuka jendela pembayaran...</span>
                                </>
                              ) : !isSnapReady ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Menyiapkan Midtrans Snap...</span>
                                </>
                              ) : (
                                <>
                                  <QrCode className="w-4 h-4" />
                                  <span>
                                    {payment.metodePay === 'TRANSFER'
                                      ? 'Bayar via Virtual Account'
                                      : 'Tampilkan QRIS & Bayar'}
                                  </span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isSyncingPayment || isOpeningMidtrans}
                            onClick={() =>
                              syncPaymentStatusFromBackend(payment, 'manual')
                            }
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] disabled:opacity-60 text-[var(--ff-text-primary)] font-semibold py-2.5 px-4 text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                          >
                            <RefreshCw
                              className={`w-4 h-4 text-[var(--ff-primary)] ${
                                isSyncingPayment ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {isSyncingPayment
                                ? 'Memverifikasi ke Midtrans...'
                                : 'Cek status pembayaran'}
                            </span>
                          </button>

                          {ENABLE_DEMO_TOOLS && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ff-text-muted)] px-1">
                              <a
                                href="https://simulator.sandbox.midtrans.com"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[var(--ff-primary)] hover:underline"
                              >
                                <span>Simulator Midtrans Sandbox</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>

                              <span className="text-xs text-[var(--ff-text-muted)]">
                                Setelah bayar di simulator, klik Cek status pembayaran.
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* Tabel Rincian Item & Total Keseluruhan */}
              <section className="ff-card bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--ff-border)]">
                  <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)] flex items-center gap-2">
                    <Package className="w-4 h-4 text-[var(--ff-primary)]" />
                    <span>Rincian item &amp; total keseluruhan</span>
                  </h2>
                </div>

                {activeOrder && activeOrder.items?.length > 0 ? (
                  <div className="space-y-4">
                    <div className="overflow-x-auto -mx-2 px-2">
                      <table className="w-full min-w-[600px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--ff-border)] text-[var(--ff-text-secondary)] text-[13px]">
                            <th className="pb-2.5 pr-3 font-semibold">
                              Nama produk
                            </th>
                            <th className="pb-2.5 px-3 font-semibold">
                              Kode batch
                            </th>
                            <th className="pb-2.5 px-3 font-semibold">
                              Harga satuan
                            </th>
                            <th className="pb-2.5 px-3 font-semibold">Jumlah</th>
                            <th className="pb-2.5 pl-3 font-semibold text-right">
                              Subtotal
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--ff-border)]">
                          {activeOrder.items.map((item) => {
                            const hasDisc =
                              typeof item.hargaAsli === 'number' &&
                              item.hargaAsli > item.hargaSatuanSnapshot;

                            return (
                              <tr key={item.idOrderItem}>
                                <td className="py-3.5 pr-3">
                                  <span className="font-semibold text-[var(--ff-text-primary)] block">
                                    {item.namaProduk}
                                  </span>
                                  {hasDisc && item.keteranganPromo && (
                                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[var(--ff-accent-soft)] text-[var(--ff-accent-text)] text-xs font-semibold">
                                      {item.keteranganPromo}
                                    </span>
                                  )}
                                </td>
                                <td
                                  title={item.idProdBatch || undefined}
                                  className="py-3.5 px-3 font-mono text-xs text-[var(--ff-text-muted)] tabular-nums whitespace-nowrap"
                                >
                                  {item.idProdBatch &&
                                  item.idProdBatch.length > 14
                                    ? `#${item.idProdBatch.slice(0, 8).toUpperCase()}`
                                    : item.idProdBatch || '-'}
                                </td>
                                <td className="py-3.5 px-3 tabular-nums">
                                  {hasDisc ? (
                                    <div className="flex flex-col">
                                      <span className="text-xs text-[var(--ff-text-muted)] line-through">
                                        {formatRupiah(item.hargaAsli!)}
                                      </span>
                                      <span className="font-bold text-[var(--ff-accent-text)]">
                                        {formatRupiah(item.hargaSatuanSnapshot)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-[var(--ff-text-secondary)] font-medium">
                                      {formatRupiah(item.hargaSatuanSnapshot)}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 font-semibold text-[var(--ff-text-primary)] tabular-nums">
                                  {item.quantity}
                                </td>
                                <td className="py-3.5 pl-3 text-right tabular-nums">
                                  {hasDisc && (
                                    <span className="block text-xs text-[var(--ff-text-muted)] line-through">
                                      {formatRupiah(
                                        item.hargaAsli! * item.quantity
                                      )}
                                    </span>
                                  )}
                                  <span
                                    className={`font-bold ${
                                      hasDisc
                                        ? 'text-[var(--ff-accent-text)]'
                                        : 'text-[var(--ff-text-primary)]'
                                    }`}
                                  >
                                    {formatRupiah(item.subtotalItem)}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="pt-3 border-t border-[var(--ff-border)] space-y-2 text-sm tabular-nums">
                      {totalHematBarang > 0 && (
                        <>
                          <div className="flex justify-between text-[var(--ff-text-muted)]">
                            <span>Total harga normal</span>
                            <span className="line-through">
                              {formatRupiah(totalHargaNormalBarang)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#0F5132] font-semibold">
                            <span>Total hemat (promo &amp; grosir)</span>
                            <span>- {formatRupiah(totalHematBarang)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between text-[var(--ff-text-secondary)]">
                        <span>Subtotal barang</span>
                        <span className="font-semibold text-[var(--ff-text-primary)]">
                          {formatRupiah(subtotalBarang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[var(--ff-text-secondary)]">
                        <span>Ongkir</span>
                        <span className="font-semibold text-[#0F5132]">
                          {!delivery
                            ? 'Belum ada pengiriman'
                            : isOngkirPendingAdmin
                              ? 'Menunggu konfirmasi admin'
                              : delivery.ongkir === 0
                                ? 'Gratis'
                                : formatRupiah(delivery.ongkir)}
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-between items-center gap-2 text-base font-bold text-[var(--ff-text-primary)] pt-2.5 border-t border-[var(--ff-border)]">
                        <span>Total keseluruhan</span>
                        <span className="text-[var(--ff-primary)] text-lg">
                          {isOngkirPendingAdmin
                            ? `${formatRupiah(subtotalBarang)} + Menunggu konfirmasi admin`
                            : formatRupiah(
                                payment?.jumlah || totalTagihanAkhir
                              )}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-[10px] bg-[var(--ff-pill-indigo)] border border-[var(--ff-primary-border)] p-4 text-sm text-[var(--ff-text-primary)]">
                    <Info className="w-4 h-4 text-[var(--ff-primary)] shrink-0 mt-0.5" />
                    <span>
                      Klik tombol <strong>Unduh Nota PDF</strong> di atas untuk
                      melihat rincian item pesanan resmi.
                    </span>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function OrderStatusDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="lezzat-shell">
          <ShopSidebar />
          <main className="lezzat-main">
            <div className="ff-card bg-white p-8 animate-pulse h-64" />
          </main>
        </div>
      }
    >
      <OrderStatusContent />
    </Suspense>
  );
}