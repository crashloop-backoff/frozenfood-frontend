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
  FileText,
  Package,
  Info,
  QrCode,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/axios';
import {
  readCachedOrderSession,
  saveCachedOrderSession,
} from '@/lib/session';
import {
  BRAND_NAME,
  ENABLE_DEMO_TOOLS,
} from '@/lib/brand';
import {
  getMetodeDelivInfo,
  getPelaksanaInfo,
  getSumberRuteInfo,
} from '@/lib/label-pengiriman';
import {
  formatRupiah,
  formatEstimasiTiba,
  formatWaktuSingkat,
  getErrorMessage,
  isSettledPaymentStatus,
  normalizeOrderQuery,
  UUID_REGEX,
} from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { clearCheckoutDraft } from '@/store/checkout-store';
import {
  DeliveryResponse,
  PaymentResponse,
  OrderResponse,
  SnapTokenResponse,
} from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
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

function getTodayWibYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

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
      lastAutoLaunchedOrderIdRef.current = idOrder;
      router.replace(`/orders/${idOrder}`, { scroll: false });
    }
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

  return (
    <div className="lezzat-shell">
      <ShopSidebar />

      <main className="lezzat-main">
        <div className="max-w-5xl mx-auto">
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <Link
              href="/orders"
              className="min-h-[40px] inline-flex items-center gap-2 text-sm font-bold text-[#4B5068] hover:text-[#4737FF] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Riwayat Pesanan</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRefreshAll}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F1F3F8] text-[#171725] text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#4737FF]" />
                <span>Muat Ulang Status</span>
              </button>

              {!isOrderNotFound && (
                <button
                  type="button"
                  onClick={handleDownloadNota}
                  disabled={isDownloadingNota}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isDownloadingNota ? 'Mengunduh PDF...' : 'Unduh Nota PDF'}
                  </span>
                </button>
              )}
            </div>
          </div>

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

          {notaError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-2xl border border-[#E5484D]/30 bg-red-50 p-4 text-sm text-[#B91C1C] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notaError}</span>
            </div>
          )}

          {isLoading && (
            <div className="space-y-6 animate-pulse">
              <div className="ff-card bg-white p-6 h-44" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="ff-card bg-white p-6 h-64" />
                <div className="ff-card bg-white p-6 h-64" />
              </div>
            </div>
          )}

          {!isLoading && (isErrorDelivery || isErrorPayment) && (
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
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] text-[#171725] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-[#4737FF]" />
                  <span>Coba Muat Ulang</span>
                </button>
              </div>
            </div>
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
                onRefresh={handleRefreshAll}
              />

              {/* Grid 2 Kolom: Detail Pengiriman & Pembayaran Online */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Kartu Detail Pengiriman */}
                <section className="ff-card bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E8F0]">
                    <h2 className="font-heading text-base font-extrabold text-[#171725] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#4737FF]" />
                      <span>Detail Pengiriman</span>
                    </h2>
                    {delivery && (
                      <span className="px-2.5 py-1 rounded-md bg-[#E7EFFF] text-[#4737FF] text-xs font-bold">
                        {getMetodeDelivInfo(delivery.metodeDeliv).label}
                      </span>
                    )}
                  </div>

                  {!delivery ? (
                    <div className="rounded-2xl bg-[#F8FAFF] p-5 text-center text-sm text-[#5F6479]">
                      Belum ada pengiriman untuk pesanan ini.
                    </div>
                  ) : (
                    <div className="space-y-3 text-sm">
                      <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                        <span className="text-[#5F6479] block text-xs mb-0.5">
                          Alamat Tujuan
                        </span>
                        <p className="font-bold text-[#171725]">
                          {delivery.alamatTujuan}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Jarak Pengiriman
                          </span>
                          <span className="font-extrabold text-[#171725] text-sm tabular-nums block mt-0.5">
                            {delivery.jarak} km
                          </span>
                          <span className="block text-xs text-[#5F6479] mt-0.5">
                            {delivery.sumberJarak
                              ? getSumberRuteInfo(delivery.sumberJarak).label
                              : '-'}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Layanan &amp; Ongkir
                          </span>
                          {isOngkirPendingAdmin ? (
                            <span className="font-bold text-[#C2410C] block mt-0.5">
                              Menunggu konfirmasi admin
                            </span>
                          ) : (
                            <span className="font-extrabold text-[#4737FF] text-sm block mt-0.5 tabular-nums">
                              {delivery.ongkir === 0
                                ? 'GRATIS'
                                : formatRupiah(delivery.ongkir)}
                            </span>
                          )}
                          <span className="block text-xs text-[#5F6479] mt-0.5">
                            {getPelaksanaInfo(delivery.pelaksana).label}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs mb-1">
                            Nama Pengantar / Kurir
                          </span>
                          <span className="font-bold text-[#171725] flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
                            <span>
                              {delivery.namaPengantar || 'Belum ditugaskan'}
                            </span>
                          </span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#E7EFFF] border border-[#D1CDFF]">
                          <span className="text-[#4737FF] font-bold block text-xs mb-1">
                            Estimasi Tiba (WIB)
                          </span>
                          <span className="font-extrabold text-sm sm:text-base text-[#171725] block leading-tight tabular-nums">
                            {formattedEstimasi || 'Menunggu jadwal'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Kartu Pembayaran Online */}
                <section className="ff-card bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E8F0]">
                    <h2 className="font-heading text-base font-extrabold text-[#171725] flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#4737FF]" />
                      <span>Pembayaran Online</span>
                    </h2>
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
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{payError}</span>
                    </div>
                  )}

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
                      {isOngkirPendingAdmin ? (
                        <p className="text-sm text-[#C2410C] font-semibold">
                          Ongkir sedang menunggu konfirmasi admin. Pembayaran
                          online akan aktif setelah admin menetapkan ongkir.
                        </p>
                      ) : isDeliveryCancelled ? (
                        <p className="text-sm text-[#5F6479]">
                          Pengiriman dibatalkan. Pembayaran tidak dapat diproses.
                        </p>
                      ) : (
                        <>
                          <p className="text-sm text-[#4B5068]">
                            Pilih metode pembayaran untuk melanjutkan:
                          </p>
                          <div className="flex flex-wrap justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedPayMethod('QRIS')}
                              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                selectedPayMethod === 'QRIS'
                                  ? 'border-[#4737FF] bg-[#4737FF] text-white shadow-xs'
                                  : 'border-[#E6E8F0] bg-white text-[#171725]'
                              }`}
                            >
                              QRIS
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedPayMethod('TRANSFER')}
                              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                selectedPayMethod === 'TRANSFER'
                                  ? 'border-[#4737FF] bg-[#4737FF] text-white shadow-xs'
                                  : 'border-[#E6E8F0] bg-white text-[#171725]'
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
                            className="w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-sm font-bold shadow-md shadow-[#C2410C]/25 transition-all cursor-pointer"
                          >
                            {isCreatingPay || isOpeningMidtrans ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Menyiapkan Pembayaran...</span>
                              </>
                            ) : (
                              <>
                                <QrCode className="w-4 h-4" />
                                <span>
                                  Bayar Sekarang (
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
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Metode Pembayaran
                          </span>
                          <span className="font-extrabold text-[#171725] block mt-0.5">
                            {getPaymentMethodLabel(payment.metodePay)}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                          <span className="text-[#5F6479] block text-xs">
                            Total Tagihan
                          </span>
                          <span className="font-extrabold text-[#4737FF] text-base block mt-0.5 tabular-nums">
                            {formatRupiah(payment.jumlah)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0]">
                        <span className="text-[#5F6479] block text-xs">
                          Kode Referensi Pembayaran
                        </span>
                        <span className="font-mono font-bold text-[#171725] text-xs sm:text-sm break-all block mt-0.5">
                          {payment.gatewayRef}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-[#5F6479] block text-xs">
                            Waktu Pembayaran
                          </span>
                          <span className="font-semibold text-[#171725] tabular-nums">
                            {payment.paidAt
                              ? formatWaktuSingkat(payment.paidAt)
                              : isPaymentSettled
                                ? 'Sudah Dibayar'
                                : 'Menunggu Pembayaran'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#5F6479] block text-xs">
                            Batas Waktu Pembayaran
                          </span>
                          <span className="font-semibold text-[#171725] tabular-nums">
                            {payment.expiredAt
                              ? formatWaktuSingkat(payment.expiredAt)
                              : '-'}
                          </span>
                        </div>
                      </div>

                      {!isPaymentFinal && (
                        <div className="pt-3 border-t border-[#E6E8F0] space-y-2.5">
                          {isSnapScriptError ? (
                            <button
                              type="button"
                              onClick={handleRetryLoadSnapScript}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white font-semibold py-3 px-4 text-sm shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
                            >
                              <RefreshCw className="w-4 h-4" />
                              <span>Muat Ulang Skrip Pembayaran</span>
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
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white font-semibold py-3 px-4 text-sm shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
                            >
                              {isOpeningMidtrans ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Membuka Jendela Pembayaran...</span>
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
                            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] font-bold py-2.5 px-4 text-xs transition-all cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 text-[#4737FF] ${
                                isSyncingPayment ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {isSyncingPayment
                                ? 'Memverifikasi ke Midtrans...'
                                : 'Cek Status Pembayaran'}
                            </span>
                          </button>

                          {ENABLE_DEMO_TOOLS && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6479] px-1">
                              <a
                                href="https://simulator.sandbox.midtrans.com"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline"
                              >
                                <span>Simulator Midtrans Sandbox</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>

                              <span className="text-[11px] text-[#5F6479]">
                                Setelah bayar di simulator, klik Cek Status Pembayaran.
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
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E6E8F0]">
                  <h2 className="font-heading text-base font-extrabold text-[#171725] flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#4737FF]" />
                    <span>Rincian Item &amp; Total Keseluruhan</span>
                  </h2>
                  <button
                    type="button"
                    onClick={handleDownloadNota}
                    disabled={isDownloadingNota}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4737FF] hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Unduh Nota Resmi (PDF)</span>
                  </button>
                </div>

                {activeOrder && activeOrder.items?.length > 0 ? (
                  <div className="space-y-4">
                    <div className="overflow-x-auto -mx-2 px-2">
                      <table className="w-full min-w-[600px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#E6E8F0] text-[#5F6479] uppercase tracking-wider text-xs">
                            <th className="pb-2.5 pr-3 font-bold">
                              Nama Produk
                            </th>
                            <th className="pb-2.5 px-3 font-bold">
                              Kode Batch
                            </th>
                            <th className="pb-2.5 px-3 font-bold">
                              Harga Satuan
                            </th>
                            <th className="pb-2.5 px-3 font-bold">Jumlah</th>
                            <th className="pb-2.5 pl-3 font-bold text-right">
                              Subtotal Barang
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E8F0]">
                          {activeOrder.items.map((item) => {
                            const hasDisc =
                              typeof item.hargaAsli === 'number' &&
                              item.hargaAsli > item.hargaSatuanSnapshot;

                            return (
                              <tr key={item.idOrderItem}>
                                <td className="py-3.5 pr-3">
                                  <span className="font-bold text-[#171725] block">
                                    {item.namaProduk}
                                  </span>
                                  {hasDisc && item.keteranganPromo && (
                                    <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-[#FFEDD5] text-[#C2410C] text-xs font-bold">
                                      {item.keteranganPromo}
                                    </span>
                                  )}
                                </td>
                                <td
                                  title={item.idProdBatch || undefined}
                                  className="py-3.5 px-3 font-mono text-xs text-[#5F6479] tabular-nums whitespace-nowrap"
                                >
                                  {item.idProdBatch &&
                                  item.idProdBatch.length > 14
                                    ? `#${item.idProdBatch.slice(0, 8).toUpperCase()}`
                                    : item.idProdBatch || '-'}
                                </td>
                                <td className="py-3.5 px-3 tabular-nums">
                                  {hasDisc ? (
                                    <div className="flex flex-col">
                                      <span className="text-xs text-[#5F6479] line-through">
                                        {formatRupiah(item.hargaAsli!)}
                                      </span>
                                      <span className="font-extrabold text-[#C2410C]">
                                        {formatRupiah(item.hargaSatuanSnapshot)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-[#4B5068] font-semibold">
                                      {formatRupiah(item.hargaSatuanSnapshot)}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 font-bold text-[#171725] tabular-nums">
                                  {item.quantity}
                                </td>
                                <td className="py-3.5 pl-3 text-right tabular-nums">
                                  {hasDisc && (
                                    <span className="block text-xs text-[#5F6479] line-through">
                                      {formatRupiah(
                                        item.hargaAsli! * item.quantity
                                      )}
                                    </span>
                                  )}
                                  <span
                                    className={`font-extrabold ${
                                      hasDisc
                                        ? 'text-[#C2410C]'
                                        : 'text-[#171725]'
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

                    <div className="pt-3 border-t border-[#E6E8F0] space-y-2 text-sm tabular-nums">
                      {totalHematBarang > 0 && (
                        <>
                          <div className="flex justify-between text-[#5F6479]">
                            <span>Total Harga Normal</span>
                            <span className="line-through">
                              {formatRupiah(totalHargaNormalBarang)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#0F5132] font-bold">
                            <span>Total Hemat (Promo &amp; Grosir)</span>
                            <span>- {formatRupiah(totalHematBarang)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between text-[#4B5068]">
                        <span>Subtotal Barang</span>
                        <span className="font-bold text-[#171725]">
                          {formatRupiah(subtotalBarang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#4B5068]">
                        <span>Ongkir</span>
                        <span className="font-bold text-[#0F5132]">
                          {!delivery
                            ? 'Belum ada pengiriman'
                            : isOngkirPendingAdmin
                              ? 'Menunggu konfirmasi admin'
                              : delivery.ongkir === 0
                                ? 'GRATIS'
                                : formatRupiah(delivery.ongkir)}
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-between items-center gap-2 text-base font-extrabold text-[#171725] pt-2.5 border-t border-[#E6E8F0]">
                        <span>Total Keseluruhan</span>
                        <span className="text-[#4737FF] text-lg">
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
                  <div className="flex items-start gap-2.5 rounded-2xl bg-[#E7EFFF] border border-[#D1CDFF] p-4 text-sm text-[#171725]">
                    <Info className="w-4 h-4 text-[#4737FF] shrink-0 mt-0.5" />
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