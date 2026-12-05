'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { formatPelaksanaLabel } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { DeliveryListResponse, DeliveryResponse } from '@/types/api';

const DISMISSED_ORDER_STORAGE_KEY = 'froznfood_admin_dismissed_order_id';
const EMPTY_DELIVERIES: DeliveryResponse[] = [];
const dismissedListeners = new Set<() => void>();
let memoryDismissedOrderId: string | null = null;

function subscribeDismissedOrderId(callback: () => void) {
  dismissedListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      dismissedListeners.delete(callback);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === DISMISSED_ORDER_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    dismissedListeners.delete(callback);
    window.removeEventListener('storage', handleStorage);
  };
}

function getDismissedOrderIdSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.sessionStorage.getItem(DISMISSED_ORDER_STORAGE_KEY) ??
      memoryDismissedOrderId
    );
  } catch {
    return memoryDismissedOrderId;
  }
}

function getDismissedOrderIdServerSnapshot(): string | null {
  return null;
}

function persistDismissedOrderId(orderId: string | null) {
  memoryDismissedOrderId = orderId;
  if (typeof window !== 'undefined') {
    try {
      if (orderId) {
        window.sessionStorage.setItem(DISMISSED_ORDER_STORAGE_KEY, orderId);
      } else {
        window.sessionStorage.removeItem(DISMISSED_ORDER_STORAGE_KEY);
      }
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  }
  dismissedListeners.forEach((listener) => listener());
}

function sortDeliveriesNewestFirst(
  list: DeliveryResponse[]
): DeliveryResponse[] {
  return [...list].sort((a, b) => {
    const timeA = a.createdAt ? Date.parse(a.createdAt) : Number.NaN;
    const timeB = b.createdAt ? Date.parse(b.createdAt) : Number.NaN;
    if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    return 0;
  });
}

export interface AdminOrderMonitorContextValue {
  deliveries: DeliveryResponse[];
  waitingConfirmList: DeliveryResponse[];
  waitingPickupList: DeliveryResponse[];
  waitingPickupCount: number;
  latestPickup: DeliveryResponse | null;
  bannerOrder: DeliveryResponse | null;
  bannerOrderKey: string | null;
  dismissedOrderId: string | null;
  showTopBanner: boolean;
  dismissBanner: () => void;
  soundEnabled: boolean;
  audioUnlocked: boolean;
  toggleSound: () => void;
  testAlarmSound: () => void;
  isFetching: boolean;
  refreshDeliveries: () => Promise<void>;
  invalidateDeliveries: () => Promise<void>;
}

const AdminOrderMonitorContext =
  createContext<AdminOrderMonitorContextValue | null>(null);

export function AdminOrderMonitorProvider({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.tipeAkun === 'ADMIN';

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [liveNewOrder, setLiveNewOrder] = useState<DeliveryResponse | null>(
    null
  );

  const dismissedOrderId = useSyncExternalStore(
    subscribeDismissedOrderId,
    getDismissedOrderIdSnapshot,
    getDismissedOrderIdServerSnapshot
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const knownDeliveryIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);

  // Inisialisasi AudioContext (tanpa setState agar aman dipanggil dari mana saja)
  const ensureAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {
        // Abaikan jika browser belum mengizinkan resume audio
      });
    }
    return audioCtxRef.current;
  }, []);

  // Buka kunci AudioContext saat Admin pertama kali berinteraksi dengan halaman
  const initAudioContext = useCallback(() => {
    const ctx = ensureAudioContext();
    if (ctx) {
      setAudioUnlocked(true);
    }
    return ctx;
  }, [ensureAudioContext]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFirstInteraction = () => {
      initAudioContext();
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {
          // Abaikan jika ditolak
        });
      }
    };

    window.addEventListener('click', handleFirstInteraction, { once: true });
    window.addEventListener('keydown', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, [initAudioContext]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {
          // Abaikan error penutupan AudioContext
        });
        audioCtxRef.current = null;
      }
    };
  }, []);

  /**
   * Nada 1: Alarm Prioritas Konfirmasi Ongkir Pihak Ketiga (C6 - E6 - G6)
   */
  const playUrgentConfirmTone = useCallback(() => {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [1046.5, 1318.5, 1567.98, 1318.5, 1567.98];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);

        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.16);
      });
    } catch {
      // Abaikan jika browser belum mengizinkan audio
    }
  }, [ensureAudioContext]);

  const playUrgentConfirmSound = useCallback(() => {
    if (!soundEnabled) return;
    playUrgentConfirmTone();
  }, [soundEnabled, playUrgentConfirmTone]);

  /**
   * Nada 2: Lonceng Pesanan Baru Masuk (2 Nada Halus: E5 -> B5)
   */
  const playNewOrderSound = useCallback(() => {
    if (!soundEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [659.25, 987.77];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.22);

        gain.gain.setValueAtTime(0.001, now + idx * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.25, now + idx * 0.22 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.22);
        osc.stop(now + idx * 0.22 + 0.36);
      });
    } catch {
      // Abaikan jika browser belum mengizinkan audio
    }
  }, [soundEnabled, ensureAudioContext]);

  const testAlarmSound = useCallback(() => {
    initAudioContext();
    playUrgentConfirmTone();
  }, [initAudioContext, playUrgentConfirmTone]);

  const toggleSound = useCallback(() => {
    initAudioContext();
    setSoundEnabled((prev) => !prev);
  }, [initAudioContext]);

  const processIncomingDeliveries = useCallback(
    (list: DeliveryResponse[]) => {
      if (!list || list.length === 0) return;

      if (isInitialLoadRef.current) {
        list.forEach((d) => knownDeliveryIdsRef.current.add(d.idDelivery));
        isInitialLoadRef.current = false;

        if (
          list.some((d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN')
        ) {
          playUrgentConfirmSound();
        }
        return;
      }

      const newlyArrived: DeliveryResponse[] = [];
      list.forEach((d) => {
        if (!knownDeliveryIdsRef.current.has(d.idDelivery)) {
          knownDeliveryIdsRef.current.add(d.idDelivery);
          newlyArrived.push(d);
        }
      });

      if (newlyArrived.length > 0) {
        const sortedNew = sortDeliveriesNewestFirst(newlyArrived);
        const latest = sortedNew[0];
        setLiveNewOrder(latest);

        const hasUrgentConfirm = sortedNew.some(
          (d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN'
        );

        if (hasUrgentConfirm) {
          playUrgentConfirmSound();
        } else {
          playNewOrderSound();
        }

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(
              hasUrgentConfirm
                ? '⚠️ Pesanan Baru Butuh Konfirmasi Ongkir!'
                : `📦 Pesanan Baru Masuk — ${BRAND_NAME}`,
              {
                body: `Order #${latest.idOrder.slice(0, 8)} • ${formatPelaksanaLabel(latest.pelaksana)} (${latest.jarak} km) ke ${latest.alamatTujuan}`,
              }
            );
          } catch {
            // Beberapa browser mobile mewajibkan ServiceWorkerRegistration.showNotification
          }
        }
      }
    },
    [playUrgentConfirmSound, playNewOrderSound]
  );

  const processDeliveriesRef = useRef(processIncomingDeliveries);
  useEffect(() => {
    processDeliveriesRef.current = processIncomingDeliveries;
  }, [processIncomingDeliveries]);

  // Satu-satunya mesin polling 10 detik untuk seluruh workspace admin
  const {
    data: queriedDeliveries,
    isFetching,
    refetch,
  } = useQuery<DeliveryResponse[]>({
    queryKey: ['admin-live-delivery-alerts'],
    queryFn: async () => {
      const res = await api.get<DeliveryListResponse | DeliveryResponse[]>(
        '/api/deliveries',
        {
          params: { page: 0, size: 50 },
        }
      );
      const raw = res.data;
      const list = Array.isArray(raw)
        ? raw
        : raw && Array.isArray(raw.content)
          ? raw.content
          : [];
      processDeliveriesRef.current(list);
      return list;
    },
    enabled: isAdmin,
    refetchInterval: 10000,
  });

  const deliveries = queriedDeliveries ?? EMPTY_DELIVERIES;

  // Pisahkan pengiriman yang butuh konfirmasi ongkir Admin vs menunggu pickup (terbaru di indeks 0)
  const waitingConfirmList = useMemo(
    () =>
      sortDeliveriesNewestFirst(
        deliveries.filter(
          (d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN'
        )
      ),
    [deliveries]
  );

  const waitingPickupList = useMemo(
    () =>
      sortDeliveriesNewestFirst(
        deliveries.filter((d) => d.statusDelivery === 'MENUNGGU_PICKUP')
      ),
    [deliveries]
  );

  const actionablePendingList = useMemo(
    () =>
      sortDeliveriesNewestFirst([...waitingConfirmList, ...waitingPickupList]),
    [waitingConfirmList, waitingPickupList]
  );

  // Pengingat suara berulang setiap 25 detik selama masih ada pengiriman MENUNGGU_KONFIRMASI_ADMIN
  useEffect(() => {
    if (!isAdmin || !soundEnabled || waitingConfirmList.length === 0) return;

    const reminderTimer = setInterval(() => {
      playUrgentConfirmSound();
    }, 25000);

    return () => clearInterval(reminderTimer);
  }, [isAdmin, soundEnabled, waitingConfirmList.length, playUrgentConfirmSound]);

  const waitingPickupCount = waitingPickupList.length;
  const latestPickup = waitingPickupList[0] ?? null;

  // Kandidat banner atas: pesanan baru/menunggu pickup terbaru yang masih aktif
  const activeLiveOrder = useMemo(() => {
    if (!liveNewOrder) return null;
    return (
      actionablePendingList.find(
        (d) => d.idDelivery === liveNewOrder.idDelivery
      ) ?? null
    );
  }, [liveNewOrder, actionablePendingList]);

  const bannerOrder = activeLiveOrder ?? actionablePendingList[0] ?? null;
  const bannerOrderKey = bannerOrder
    ? bannerOrder.idOrder || bannerOrder.idDelivery
    : null;
  const showTopBanner = Boolean(
    bannerOrder && bannerOrderKey && dismissedOrderId !== bannerOrderKey
  );

  const dismissBanner = useCallback(() => {
    if (!bannerOrderKey) return;
    persistDismissedOrderId(bannerOrderKey);
  }, [bannerOrderKey]);

  const invalidateDeliveries = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-deliveries'] });
  }, [queryClient]);

  const refreshDeliveries = useCallback(async () => {
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: ['admin-deliveries'] }),
    ]);
  }, [refetch, queryClient]);

  const contextValue = useMemo<AdminOrderMonitorContextValue>(
    () => ({
      deliveries,
      waitingConfirmList,
      waitingPickupList,
      waitingPickupCount,
      latestPickup,
      bannerOrder,
      bannerOrderKey,
      dismissedOrderId,
      showTopBanner,
      dismissBanner,
      soundEnabled,
      audioUnlocked,
      toggleSound,
      testAlarmSound,
      isFetching,
      refreshDeliveries,
      invalidateDeliveries,
    }),
    [
      deliveries,
      waitingConfirmList,
      waitingPickupList,
      waitingPickupCount,
      latestPickup,
      bannerOrder,
      bannerOrderKey,
      dismissedOrderId,
      showTopBanner,
      dismissBanner,
      soundEnabled,
      audioUnlocked,
      toggleSound,
      testAlarmSound,
      isFetching,
      refreshDeliveries,
      invalidateDeliveries,
    ]
  );

  return (
    <AdminOrderMonitorContext.Provider value={contextValue}>
      {children}
    </AdminOrderMonitorContext.Provider>
  );
}

export function useAdminOrderMonitor(): AdminOrderMonitorContextValue {
  const ctx = useContext(AdminOrderMonitorContext);
  if (!ctx) {
    throw new Error(
      'useAdminOrderMonitor harus dipanggil di dalam AdminOrderMonitorProvider.'
    );
  }
  return ctx;
}
