'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { FieldErrors, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  RefreshCw,
  RotateCcw,
  Scale,
  ShoppingBag,
  Snowflake,
  Truck,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { getPelaksanaInfo } from '@/lib/label-pengiriman';
import { saveCachedOrderSession } from '@/lib/session';
import {
  evaluateCartItemPricing,
  formatEstimasiTiba,
  getErrorMessage,
  isSettledPaymentStatus,
} from '@/lib/utils';
import { formatDesimal, formatRupiah, getWibYmdFromMs } from '@/lib/format';
import { useAuthStore } from '@/store/auth-store';
import {
  buildCartSignature,
  CartItem,
  getSelectedCartItems,
  useCartStore,
} from '@/store/cart-store';
import {
  CHECKOUT_DRAFT_TTL_MS,
  CheckoutRecoveryDraft,
  clearCheckoutDraft,
  getActiveCheckoutRecoveryDraft,
  isTerminalCheckoutOrderStatus,
  useCheckoutStore,
  validateCheckoutRecoveryDraft,
} from '@/store/checkout-store';
import { useDeliverySlots } from '@/hooks/use-delivery-planning';
import {
  CreateDeliveryRequest,
  CustomerResponse,
  DeliveryEstimateResponse,
  DeliveryResponse,
  DeliverySlot,
  OrderResponse,
  PaymentResponse,
} from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import { PageHeading } from '@/components/shop/page-heading';
import { LencanaSumberRute } from '@/components/admin/lencana-sumber-rute';
import {
  CheckoutStepId,
  CheckoutStepper,
  CheckoutStepperItem,
} from '@/components/checkout/checkout-stepper';
import { CheckoutSummary } from '@/components/checkout/checkout-summary';

const PemilihLokasi = dynamic(
  () =>
    import('@/components/map/pemilih-lokasi').then((mod) => mod.PemilihLokasi),
  {
    ssr: false,
    loading: () => (
      <div className="h-[340px] sm:h-[400px] w-full rounded-[12px] border border-[var(--ff-border)] ff-shimmer flex items-center justify-center text-sm font-semibold text-[var(--ff-text-secondary)]">
        Memuat peta pemilih lokasi...
      </div>
    ),
  }
);

// Contoh lokasi cepat (tetap memakai 4 koordinat referensi untuk kemudahan memilih/uji)
const QUICK_LOCATIONS = [
  {
    label: 'Malioboro, Yogyakarta',
    keterangan: 'Area kota (± 5 km)',
    alamat:
      'Jl. Malioboro No. 52, Suryatmajan, Kec. Danurejan, Kota Yogyakarta',
    lat: -7.7925,
    lng: 110.365,
  },
  {
    label: 'Gamping, Sleman',
    keterangan: 'Sleman barat (± 8 km)',
    alamat: 'Jl. Wates Km 5, Ambarketawang, Kec. Gamping, Kabupaten Sleman',
    lat: -7.7993,
    lng: 110.318,
  },
  {
    label: 'Klaten, Jawa Tengah',
    keterangan: 'Luar radius motor (> 15 km)',
    alamat:
      'Jl. Pemuda No. 140, Tonggalan, Kec. Klaten Tengah, Kabupaten Klaten',
    lat: -7.7058,
    lng: 110.6008,
  },
  {
    label: 'Jakarta Monas',
    keterangan: 'Di luar jangkauan (> 50 km)',
    alamat: 'Jl. Medan Merdeka Barat No. 12, Gambir, Jakarta Pusat',
    lat: -6.1754,
    lng: 106.8272,
  },
];

const NAMA_HARI = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];
const NAMA_BULAN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const checkoutSchema = z.object({
  alamatTujuan: z
    .string()
    .trim()
    .min(5, 'Isi alamat lengkap tujuan minimal 5 karakter agar kurir mudah menemukan lokasi.'),
  latitudeTujuan: z.coerce
    .number({ invalid_type_error: 'Titik lokasi pada peta belum valid.' })
    .min(-90, 'Koordinat lintang tidak valid.')
    .max(90, 'Koordinat lintang tidak valid.'),
  longitudeTujuan: z.coerce
    .number({ invalid_type_error: 'Titik lokasi pada peta belum valid.' })
    .min(-180, 'Koordinat bujur tidak valid.')
    .max(180, 'Koordinat bujur tidak valid.'),
  catatan: z.string().optional(),
  metodePay: z.enum(['QRIS', 'TRANSFER'], {
    required_error: 'Pilih salah satu metode pembayaran.',
  }),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

function getWibYmdOffset(offsetDays = 0): string {
  return getWibYmdFromMs(Date.now(), offsetDays);
}

function formatYmdLabel(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  const d = new Date(
    Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
  );
  const hari = NAMA_HARI[d.getUTCDay()] ?? '';
  const bulan = NAMA_BULAN[d.getUTCMonth()] ?? m[2];
  return `${hari}, ${d.getUTCDate()} ${bulan}`;
}

function extractJamMenitWib(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/[T\s](\d{2}):(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}.${isoMatch[2]}`;
  const timeMatch = trimmed.match(/^(\d{2}):(\d{2})/);
  if (timeMatch) return `${timeMatch[1]}.${timeMatch[2]}`;
  return null;
}

function formatJarakKm(km: number): string {
  return formatDesimal(km, { minDecimals: 1, maxDecimals: 1 });
}

function isOutOfRangeMessage(message: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('melebihi jangkauan') ||
    lower.includes('melebihi radius') ||
    lower.includes('di luar jangkauan') ||
    lower.includes('jangkauan pengiriman')
  );
}

function extractFirstPayment(raw: unknown): PaymentResponse | null {
  if (!raw) return null;
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object') return null;

  const obj = item as Partial<PaymentResponse>;
  if (!obj.idPayment && !obj.gatewayRef) return null;

  return obj as PaymentResponse;
}

function getMetodePayLabel(metode: 'QRIS' | 'TRANSFER'): string {
  return metode === 'QRIS' ? 'QRIS' : 'Transfer Bank';
}

interface SlotDateGroupProps {
  title: string;
  subtitle: string;
  ymd: string;
  slots: DeliverySlot[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  selectedSlot: DeliverySlot | null;
  disabledAll: boolean;
  onSelect: (slot: DeliverySlot, ymd: string) => void;
}

function SlotDateGroup({
  title,
  subtitle,
  ymd,
  slots,
  isLoading,
  isError,
  error,
  onRetry,
  selectedSlot,
  disabledAll,
  onSelect,
}: SlotDateGroupProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <p className="text-sm font-extrabold text-[#171725]">{title}</p>
        <span className="text-xs font-medium text-[#5F6479]">{subtitle}</span>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[72px] rounded-xl bg-white border border-[#E6E8F0]"
            />
          ))}
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#E5484D]/35 bg-[#FEF2F2] p-3.5 text-sm text-[#B91C1C] flex items-center justify-between gap-3"
        >
          <span>
            {getErrorMessage(error, 'Gagal memuat jadwal pengiriman.')}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-3 rounded-lg font-bold underline shrink-0 cursor-pointer"
          >
            Coba lagi
          </button>
        </div>
      ) : slots.length === 0 ? (
        <p className="rounded-xl bg-white border border-[#E6E8F0] p-3.5 text-sm text-[#4B5068]">
          Tidak ada jadwal tersedia pada tanggal ini.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {slots.map((slot) => {
            const isDisabled =
              disabledAll || !slot.tersedia || slot.sisaKuota <= 0;
            const isSelected =
              selectedSlot?.slotMulai === slot.slotMulai &&
              selectedSlot?.slotSelesai === slot.slotSelesai;
            const alasanNonaktif =
              slot.alasanTidakTersedia ||
              (slot.sisaKuota <= 0 ? 'Kuota slot penuh' : 'Slot tidak tersedia');

            return (
              <button
                key={`${slot.slotMulai}-${slot.slotSelesai}`}
                type="button"
                disabled={isDisabled}
                aria-pressed={isSelected}
                onClick={() => onSelect(slot, ymd)}
                className={`min-h-[68px] p-3.5 rounded-[12px] border text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                  isSelected
                    ? 'border-2 border-[var(--ff-primary)] bg-[var(--ff-pill-indigo)] cursor-pointer'
                    : isDisabled
                      ? 'border-[var(--ff-border)] bg-[var(--ff-surface-muted)] opacity-75 cursor-not-allowed'
                      : 'border-[var(--ff-border)] bg-white hover:border-[var(--ff-primary)] cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#171725] tabular-nums">
                    {slot.label}
                  </span>
                  {!isDisabled ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] text-xs font-bold shrink-0">
                      Sisa {slot.sisaKuota}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-[#E6E8F0] text-[#4B5068] text-xs font-bold shrink-0">
                      {slot.sisaKuota <= 0 ? 'Penuh' : 'Tidak tersedia'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4B5068] mt-1 leading-snug">
                  {isDisabled
                    ? alasanNonaktif
                    : `Tersedia (${slot.sisaKuota} dari ${slot.kapasitas} kuota)`}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const emptySubscribe = () => () => {};

const subscribeCartHydration = (callback: () => void) =>
  useCartStore.persist.onFinishHydration(callback);
const getCartHydratedSnapshot = () => useCartStore.persist.hasHydrated();

const subscribeAuthHydration = (callback: () => void) =>
  useAuthStore.persist.onFinishHydration(callback);
const getAuthHydratedSnapshot = () => useAuthStore.persist.hasHydrated();

type CheckoutOrderVerificationResult =
  | { outcome: 'purge' }
  | {
      outcome: 'recoverable';
      latestOrder: OrderResponse | null;
      latestDelivery: DeliveryResponse | null;
    };

async function verifyCheckoutOrderStatus(
  pendingOrderId: string,
  expectedUserId: string,
  signal?: AbortSignal
): Promise<CheckoutOrderVerificationResult> {
  let latestOrder: OrderResponse | null = null;

  try {
    const orderRes = await api.get<OrderResponse>(
      `/api/orders/${pendingOrderId}`,
      { signal }
    );
    latestOrder = orderRes.data ?? null;
  } catch (err) {
    if (
      signal?.aborted ||
      (axios.isAxiosError(err) && err.code === 'ERR_CANCELED')
    ) {
      throw err;
    }
    if (
      axios.isAxiosError(err) &&
      (err.response?.status === 400 ||
        err.response?.status === 403 ||
        err.response?.status === 404)
    ) {
      return { outcome: 'purge' };
    }
    return {
      outcome: 'recoverable',
      latestOrder: null,
      latestDelivery: null,
    };
  }

  if (!latestOrder || !latestOrder.idOrder) {
    return { outcome: 'purge' };
  }

  if (latestOrder.idUser && latestOrder.idUser !== expectedUserId) {
    return { outcome: 'purge' };
  }

  if (isTerminalCheckoutOrderStatus(latestOrder.status)) {
    return { outcome: 'purge' };
  }

  let latestDelivery: DeliveryResponse | null = null;
  try {
    const deliveryRes = await api.get<DeliveryResponse>(
      `/api/deliveries/order/${pendingOrderId}`,
      { signal }
    );
    if (deliveryRes.data && deliveryRes.data.idDelivery) {
      latestDelivery = deliveryRes.data;
    }
  } catch (err) {
    if (
      signal?.aborted ||
      (axios.isAxiosError(err) && err.code === 'ERR_CANCELED')
    ) {
      throw err;
    }
    if (!axios.isAxiosError(err) || err.response?.status !== 404) {
      return {
        outcome: 'recoverable',
        latestOrder,
        latestDelivery: null,
      };
    }
  }

  if (!latestDelivery) {
    return {
      outcome: 'recoverable',
      latestOrder,
      latestDelivery: null,
    };
  }

  const deliveryStatusUpper = (latestDelivery.statusDelivery || '')
    .trim()
    .toUpperCase();
  const isThirdPartyComplete =
    latestDelivery.pelaksana === 'PIHAK_KETIGA' ||
    deliveryStatusUpper === 'MENUNGGU_KONFIRMASI_ADMIN';
  const isDeliveryTerminal =
    deliveryStatusUpper === 'TERKIRIM' ||
    isTerminalCheckoutOrderStatus(deliveryStatusUpper);

  if (isThirdPartyComplete || isDeliveryTerminal) {
    return { outcome: 'purge' };
  }

  try {
    const paymentRes = await api.get<PaymentResponse[]>(
      `/api/payments/order/${pendingOrderId}`,
      { signal }
    );
    const existingPayment = extractFirstPayment(paymentRes.data);
    if (existingPayment) {
      return { outcome: 'purge' };
    }
  } catch (err) {
    if (
      signal?.aborted ||
      (axios.isAxiosError(err) && err.code === 'ERR_CANCELED')
    ) {
      throw err;
    }
    if (!axios.isAxiosError(err) || err.response?.status !== 404) {
      return {
        outcome: 'recoverable',
        latestOrder,
        latestDelivery,
      };
    }
  }

  return {
    outcome: 'recoverable',
    latestOrder,
    latestDelivery,
  };
}

export default function CheckoutPage() {
  const { bfcacheId } = useRouter();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const sessionVersion = useCheckoutStore((state) => state.sessionVersion);
  const userId = useAuthStore((state) => state.user?.idUser ?? 'guest');
  const effectiveUserId = mounted ? userId : 'ssr';

  return (
    <CheckoutPageContent
      key={`${effectiveUserId}:${sessionVersion}:${bfcacheId}`}
    />
  );
}

function CheckoutPageContent() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const cartHydrated = useSyncExternalStore(
    subscribeCartHydration,
    getCartHydratedSnapshot,
    () => false
  );
  const authHydrated = useSyncExternalStore(
    subscribeAuthHydration,
    getAuthHydratedSnapshot,
    () => false
  );
  const storesReady = mounted && cartHydrated && authHydrated;

  const isAdminAccount = storesReady && user?.tipeAkun === 'ADMIN';
  const items = useCartStore((state) => state.items);
  const removeItems = useCartStore((state) => state.removeItems);

  // Single Source of Truth: hanya item keranjang yang tercentang (selected === true) & tersedia stoknya
  const checkedItems = useMemo(
    () => (storesReady ? getSelectedCartItems(items) : []),
    [storesReady, items]
  );
  const activeCartSignature = useMemo(
    () => buildCartSignature(checkedItems),
    [checkedItems]
  );

  const [submittedItemsSnapshot, setSubmittedItemsSnapshot] = useState<
    CartItem[] | null
  >(null);
  const submittedProductIdsRef = useRef<string[]>([]);

  // Langkah aktif pada alur 4 bagian (selalu mulai segar dari Langkah 1)
  const [activeStep, setActiveStep] = useState<CheckoutStepId>(1);
  const [step2Confirmed, setStep2Confirmed] = useState(false);
  const [step3Confirmed, setStep3Confirmed] = useState(false);

  // Status lokasi & estimasi (hasil langsung dari backend, tanpa hitung ulang di UI)
  const [hasSelectedPoint, setHasSelectedPoint] = useState(false);
  const [estimate, setEstimate] = useState<DeliveryEstimateResponse | null>(
    null
  );
  const [isEstimating, setIsEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [locationValidationError, setLocationValidationError] = useState<
    string | null
  >(null);
  const [slotValidationError, setSlotValidationError] = useState<string | null>(
    null
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const [pendingOrder, setPendingOrder] = useState<OrderResponse | null>(null);
  const [pendingDraftMeta, setPendingDraftMeta] = useState<{
    cartSignature: string;
    userId: string;
    createdAt: number;
  } | null>(null);
  const [isCompletingOrder, setIsCompletingOrder] = useState(false);
  const [isVerifyingRecovery, setIsVerifyingRecovery] = useState(false);

  // Pilihan jadwal pengiriman (dikelompokkan per tanggal: Hari ini, Besok, dan tanggal opsional)
  const [slotMode, setSlotMode] = useState<'SECEPATNYA' | 'SLOT'>('SECEPATNYA');
  const [todayYmd, setTodayYmd] = useState<string>('');
  const [tomorrowYmd, setTomorrowYmd] = useState<string>('');
  const [customSlotDate, setCustomSlotDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<DeliverySlot | null>(null);
  const [selectedSlotDate, setSelectedSlotDate] = useState<string>('');

  // Status reverse geocoding otomatis dari titik peta
  const [geocodeStatus, setGeocodeStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('idle');
  const [resolvedLocationRingkas, setResolvedLocationRingkas] = useState<
    string | null
  >(null);

  // Counter & controller untuk mencegah race condition respons estimasi, reverse geocoding, & lifecycle
  const estimateReqIdRef = useRef(0);
  const estimateAbortRef = useRef<AbortController | null>(null);
  const geocodeReqIdRef = useRef(0);
  const geocodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const geocodeAbortRef = useRef<AbortController | null>(null);
  const userEditedAfterPinRef = useRef(false);
  const profilePrefilledRef = useRef(false);
  const completedOrderSessionRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOrderRef = useRef<OrderResponse | null>(null);
  const verifiedOrderIdRef = useRef<string | null>(null);

  const isPihakKetiga =
    estimate?.pelaksana === 'PIHAK_KETIGA' ||
    estimate?.perluKonfirmasiAdmin === true;

  const slotsQueryEnabled =
    Boolean(user) &&
    slotMode === 'SLOT' &&
    Boolean(estimate) &&
    !isPihakKetiga;

  const todaySlotsQuery = useDeliverySlots(
    todayYmd || undefined,
    slotsQueryEnabled && Boolean(todayYmd)
  );
  const tomorrowSlotsQuery = useDeliverySlots(
    tomorrowYmd || undefined,
    slotsQueryEnabled && Boolean(tomorrowYmd)
  );
  const customSlotsQuery = useDeliverySlots(
    customSlotDate || undefined,
    slotsQueryEnabled &&
      Boolean(customSlotDate) &&
      customSlotDate !== todayYmd &&
      customSlotDate !== tomorrowYmd
  );

  // Prefill opsional nilai awal alamat dari profil pelanggan tanpa mengunci/menyelesaikan langkah 1-3
  const { data: customerProfile } = useQuery<CustomerResponse | null>({
    queryKey: ['customer-me', user?.idUser],
    queryFn: async () => {
      try {
        const res = await api.get<CustomerResponse>('/api/customers/me');
        return res.data;
      } catch {
        return null;
      }
    },
    enabled: Boolean(storesReady && user && user.tipeAkun !== 'ADMIN'),
    staleTime: 60 * 1000,
    retry: false,
  });

  const summaryItems =
    (isCompletingOrder || Boolean(pendingOrder)) && submittedItemsSnapshot
      ? submittedItemsSnapshot
      : checkedItems;

  // Perhitungan harga hanya untuk item yang tercentang memakai fungsi pricing yang sudah ada
  const { subtotal, originalSubtotal, totalSaved } = useMemo(() => {
    return summaryItems.reduce(
      (acc, item) => {
        const safeQty = Number.isNaN(item.qty) || item.qty < 1 ? 1 : item.qty;
        const pricing = evaluateCartItemPricing(
          item.product,
          safeQty,
          user?.tipeAkun
        );
        acc.subtotal += pricing.finalSubtotal;
        acc.originalSubtotal += pricing.originalSubtotal;
        acc.totalSaved += pricing.savedAmount;
        return acc;
      },
      { subtotal: 0, originalSubtotal: 0, totalSaved: 0 }
    );
  }, [summaryItems, user?.tipeAkun]);

  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      alamatTujuan: '',
      latitudeTujuan: QUICK_LOCATIONS[0].lat,
      longitudeTujuan: QUICK_LOCATIONS[0].lng,
      catatan: '',
      metodePay: 'QRIS',
    },
  });

  const watchedAlamat = useWatch({ control, name: 'alamatTujuan' });
  const watchedCatatan = useWatch({ control, name: 'catatan' });
  const selectedMetodePay = useWatch({ control, name: 'metodePay' });
  const watchedLat = Number(useWatch({ control, name: 'latitudeTujuan' }));
  const watchedLng = Number(useWatch({ control, name: 'longitudeTujuan' }));

  const alamatTrimmed = (watchedAlamat ?? '').trim();
  const isOutOfRange = isOutOfRangeMessage(estimateError);

  useEffect(() => {
    pendingOrderRef.current = pendingOrder;
  }, [pendingOrder]);

  const applyRecoveryDraftToLocalState = useCallback(
    (draft: CheckoutRecoveryDraft) => {
      pendingOrderRef.current = draft.pendingOrder;
      verifiedOrderIdRef.current = draft.pendingOrderId;
      submittedProductIdsRef.current = draft.snapshotItems.map(
        (item) => item.product.idProduk
      );
      setPendingOrder(draft.pendingOrder);
      setPendingDraftMeta({
        cartSignature: draft.cartSignature,
        userId: draft.userId,
        createdAt: draft.createdAt,
      });
      setSubmittedItemsSnapshot(draft.snapshotItems);
      setHasSelectedPoint(draft.draftDelivery.hasSelectedPoint);
      setEstimate(draft.draftDelivery.estimate);
      setEstimateError(null);
      setLocationValidationError(null);
      setSlotValidationError(null);
      setResolvedLocationRingkas(draft.draftDelivery.resolvedLocationRingkas);
      setSlotMode(draft.draftDelivery.slotMode);
      setSelectedSlot(draft.draftDelivery.selectedSlot);
      setSelectedSlotDate(draft.draftDelivery.selectedSlotDate);
      if (draft.draftDelivery.slotMode === 'SLOT') {
        setTodayYmd(getWibYmdOffset(0));
        setTomorrowYmd(getWibYmdOffset(1));
      }
      setValue('alamatTujuan', draft.draftDelivery.alamatTujuan, {
        shouldDirty: false,
        shouldValidate: false,
      });
      setValue('latitudeTujuan', draft.draftDelivery.latitudeTujuan, {
        shouldDirty: false,
        shouldValidate: false,
      });
      setValue('longitudeTujuan', draft.draftDelivery.longitudeTujuan, {
        shouldDirty: false,
        shouldValidate: false,
      });
      setValue('catatan', draft.draftDelivery.catatan, {
        shouldDirty: false,
        shouldValidate: false,
      });
      setValue('metodePay', draft.draftPayment.metodePay, {
        shouldDirty: false,
        shouldValidate: false,
      });
      setStep2Confirmed(true);
      setStep3Confirmed(true);
      setActiveStep(4);
      setSubmitError(draft.errorBanner);
    },
    [setValue]
  );

  // Bersihkan timer redirect & pastikan sesi selesai direset ketika <Activity> menyembunyikan halaman
  useLayoutEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      if (completedOrderSessionRef.current) {
        completedOrderSessionRef.current = false;
        clearCheckoutDraft({ resetSession: true });
      }
    };
  }, []);

  // Selalu reset penanda verifikasi saat halaman disembunyikan <Activity>
  // agar kunjungan kembali (mis. Browser Back) selalu memverifikasi ulang status order ke server
  useEffect(() => {
    return () => {
      verifiedOrderIdRef.current = null;
    };
  }, []);

  // Validasi draft recovery saat mount / tampil kembali (cartSignature, userId, TTL 15 menit, & status order backend)
  useEffect(() => {
    if (!storesReady || completedOrderSessionRef.current) return;

    if (isAdminAccount) {
      clearCheckoutDraft();
      return;
    }

    const candidateDraft = getActiveCheckoutRecoveryDraft();
    if (!candidateDraft) {
      if (pendingOrderRef.current) {
        clearCheckoutDraft({ resetSession: true });
      }
      return;
    }

    const validation = validateCheckoutRecoveryDraft(candidateDraft, {
      userId: user?.idUser,
      selectedItems: checkedItems,
    });

    if (!validation.valid) {
      clearCheckoutDraft({ resetSession: Boolean(pendingOrderRef.current) });
      return;
    }

    // Jika order baru saja dibuat di sesi live ini & belum berpindah halaman, hindari verifikasi berulang
    if (verifiedOrderIdRef.current === validation.draft.pendingOrderId) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    void (async () => {
      await Promise.resolve();
      if (!active || controller.signal.aborted) return;
      setIsVerifyingRecovery(true);
      try {
        const verification = await verifyCheckoutOrderStatus(
          validation.draft.pendingOrderId,
          validation.draft.userId,
          controller.signal
        );

        if (!active || controller.signal.aborted) return;

        if (verification.outcome === 'purge') {
          clearCheckoutDraft({
            resetSession: Boolean(pendingOrderRef.current),
          });
          return;
        }

        const syncedDraft: CheckoutRecoveryDraft = {
          ...validation.draft,
          pendingOrder: verification.latestOrder ?? validation.draft.pendingOrder,
          draftDelivery: {
            ...validation.draft.draftDelivery,
            delivery:
              verification.latestDelivery ??
              validation.draft.draftDelivery.delivery,
          },
        };

        useCheckoutStore.getState().saveRecoveryDraft(syncedDraft);
        applyRecoveryDraftToLocalState(syncedDraft);
      } catch {
        // Abaikan pembatalan abort
      } finally {
        if (active && !controller.signal.aborted) {
          setIsVerifyingRecovery(false);
        }
      }
    })();

    return () => {
      active = false;
      verifiedOrderIdRef.current = null;
      controller.abort();
    };
  }, [
    storesReady,
    isAdminAccount,
    user?.idUser,
    activeCartSignature,
    checkedItems,
    applyRecoveryDraftToLocalState,
  ]);

  // Isi nilai awal alamat dari profil user agar tidak perlu mengetik ulang,
  // tanpa mengubah status langkah 1-3 menjadi selesai/terkunci
  useEffect(() => {
    if (
      !storesReady ||
      isVerifyingRecovery ||
      pendingOrder ||
      profilePrefilledRef.current
    ) {
      return;
    }

    const profileAlamat = (customerProfile?.alamat ?? '').trim();
    if (profileAlamat.length < 5 || profileAlamat === '-') return;

    const currentAlamat = (getValues('alamatTujuan') ?? '').trim();
    if (currentAlamat.length === 0 && !userEditedAfterPinRef.current) {
      profilePrefilledRef.current = true;
      setValue('alamatTujuan', profileAlamat, {
        shouldDirty: false,
        shouldValidate: false,
      });
    }
  }, [
    storesReady,
    isVerifyingRecovery,
    pendingOrder,
    customerProfile?.alamat,
    getValues,
    setValue,
  ]);

  const handleEditCart = useCallback(() => {
    clearCheckoutDraft({ resetSession: true });
  }, []);

  const handleStartFreshCheckout = useCallback(() => {
    clearCheckoutDraft({ resetSession: true });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const runEstimate = async (lat: number, lng: number) => {
    setEstimateError(null);
    setLocationValidationError(null);
    setSubmitError(null);
    setInfoNotice(null);

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setEstimate(null);
      setEstimateError('Titik koordinat lokasi belum valid. Silakan pilih titik pada peta.');
      return;
    }

    if (checkedItems.length === 0) {
      setEstimate(null);
      setEstimateError('Belum ada produk yang dipilih untuk checkout.');
      return;
    }

    if (estimateAbortRef.current) {
      estimateAbortRef.current.abort();
      estimateAbortRef.current = null;
    }
    const controller = new AbortController();
    estimateAbortRef.current = controller;

    const reqId = ++estimateReqIdRef.current;
    setIsEstimating(true);
    try {
      const payload = {
        latitudeTujuan: lat,
        longitudeTujuan: lng,
        items: checkedItems.map((item) => ({
          idProduk: item.product.idProduk,
          quantity: Number.isNaN(item.qty) || item.qty < 1 ? 1 : item.qty,
        })),
      };

      const response = await api.post<DeliveryEstimateResponse>(
        '/api/deliveries/estimate',
        payload,
        { signal: controller.signal }
      );
      if (reqId !== estimateReqIdRef.current) return;

      setEstimate(response.data);
      if (
        response.data.pelaksana === 'PIHAK_KETIGA' ||
        response.data.perluKonfirmasiAdmin
      ) {
        setSlotMode('SECEPATNYA');
        setSelectedSlot(null);
        setSelectedSlotDate('');
        setSlotValidationError(null);
      }
    } catch (error) {
      if (
        reqId !== estimateReqIdRef.current ||
        controller.signal.aborted ||
        (axios.isAxiosError(error) && error.code === 'ERR_CANCELED')
      ) {
        return;
      }
      setEstimate(null);
      setEstimateError(
        getErrorMessage(error, 'Gagal menghitung estimasi pengiriman.')
      );
    } finally {
      if (estimateAbortRef.current === controller) {
        estimateAbortRef.current = null;
      }
      if (reqId === estimateReqIdRef.current) {
        setIsEstimating(false);
      }
    }
  };

  const cancelReverseGeocode = useCallback(() => {
    if (geocodeTimerRef.current !== null) {
      clearTimeout(geocodeTimerRef.current);
      geocodeTimerRef.current = null;
    }
    if (geocodeAbortRef.current) {
      geocodeAbortRef.current.abort();
      geocodeAbortRef.current = null;
    }
    geocodeReqIdRef.current += 1;
  }, []);

  useEffect(() => {
    return () => {
      cancelReverseGeocode();
      if (estimateAbortRef.current) {
        estimateAbortRef.current.abort();
        estimateAbortRef.current = null;
      }
    };
  }, [cancelReverseGeocode]);

  const scheduleReverseGeocode = useCallback(
    (lat: number, lng: number) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      cancelReverseGeocode();
      userEditedAfterPinRef.current = false;
      const reqId = ++geocodeReqIdRef.current;
      setGeocodeStatus('loading');
      setResolvedLocationRingkas(null);

      geocodeTimerRef.current = setTimeout(async () => {
        geocodeTimerRef.current = null;
        const controller = new AbortController();
        geocodeAbortRef.current = controller;

        try {
          const res = await fetch(
            `/api/reverse-geocode?lat=${encodeURIComponent(lat.toString())}&lng=${encodeURIComponent(lng.toString())}`,
            { signal: controller.signal }
          );

          if (reqId !== geocodeReqIdRef.current) return;

          if (!res.ok) {
            setGeocodeStatus('error');
            setResolvedLocationRingkas(null);
            return;
          }

          const data = (await res.json()) as {
            alamat?: string;
            ringkas?: string;
          };

          if (reqId !== geocodeReqIdRef.current) return;

          const alamatHasil =
            typeof data?.alamat === 'string' ? data.alamat.trim() : '';
          const ringkasHasil =
            typeof data?.ringkas === 'string' ? data.ringkas.trim() : '';

          if (!alamatHasil) {
            setGeocodeStatus('error');
            setResolvedLocationRingkas(null);
            return;
          }

          setResolvedLocationRingkas(ringkasHasil || alamatHasil);

          // Hanya isi textarea bila pengguna belum mulai mengetik manual setelah memindahkan pin
          if (!userEditedAfterPinRef.current) {
            setValue('alamatTujuan', alamatHasil, {
              shouldValidate: true,
              shouldDirty: true,
            });
          }
          setGeocodeStatus('success');
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
          if (reqId !== geocodeReqIdRef.current) return;
          setGeocodeStatus('error');
          setResolvedLocationRingkas(null);
        } finally {
          if (geocodeAbortRef.current === controller) {
            geocodeAbortRef.current = null;
          }
        }
      }, 400);
    },
    [cancelReverseGeocode, setValue]
  );

  const handleSelectQuickLocation = (
    preset: (typeof QUICK_LOCATIONS)[number]
  ) => {
    if (pendingOrder) return;
    cancelReverseGeocode();
    userEditedAfterPinRef.current = false;
    setHasSelectedPoint(true);
    setSelectedSlot(null);
    setSelectedSlotDate('');
    setStep2Confirmed(false);
    setValue('alamatTujuan', preset.alamat, { shouldValidate: true });
    setValue('latitudeTujuan', preset.lat, { shouldValidate: true });
    setValue('longitudeTujuan', preset.lng, { shouldValidate: true });
    setResolvedLocationRingkas(preset.label);
    setGeocodeStatus('success');
    void runEstimate(preset.lat, preset.lng);
  };

  const handleMapLocationChange = (lat: number, lng: number) => {
    if (pendingOrder) return;
    setHasSelectedPoint(true);
    setSelectedSlot(null);
    setSelectedSlotDate('');
    setStep2Confirmed(false);
    setValue('latitudeTujuan', lat, { shouldValidate: true });
    setValue('longitudeTujuan', lng, { shouldValidate: true });
    scheduleReverseGeocode(lat, lng);
    void runEstimate(lat, lng);
  };

  const handleConfirmCurrentPin = () => {
    if (pendingOrder) return;
    const lat = Number(getValues('latitudeTujuan'));
    const lng = Number(getValues('longitudeTujuan'));
    setHasSelectedPoint(true);
    // Jangan menimpa alamat manual yang sudah diketik pelanggan saat menekan "Gunakan titik peta ini"
    if (!getValues('alamatTujuan')?.trim()) {
      scheduleReverseGeocode(lat, lng);
    }
    void runEstimate(lat, lng);
  };

  const handleManualAlamatChange = () => {
    userEditedAfterPinRef.current = true;
    if (geocodeStatus === 'loading') {
      cancelReverseGeocode();
      setGeocodeStatus('idle');
    } else if (geocodeStatus === 'error') {
      setGeocodeStatus('idle');
    }
  };

  const alamatRegister = register('alamatTujuan');

  const handleChooseSlotMode = (mode: 'SECEPATNYA' | 'SLOT') => {
    if (pendingOrder) return;
    setSlotMode(mode);
    setSlotValidationError(null);
    setSubmitError(null);
    if (mode === 'SECEPATNYA') {
      setSelectedSlot(null);
      setSelectedSlotDate('');
    } else {
      if (!todayYmd) {
        setTodayYmd(getWibYmdOffset(0));
      }
      if (!tomorrowYmd) {
        setTomorrowYmd(getWibYmdOffset(1));
      }
    }
  };

  const handleSelectSlot = (slot: DeliverySlot, ymd: string) => {
    if (pendingOrder) return;
    setSelectedSlot(slot);
    setSelectedSlotDate(ymd);
    setSlotValidationError(null);
    setSubmitError(null);
  };

  const scrollToElementById = (
    id: string,
    block: ScrollLogicalPosition = 'center',
    focus = false
  ) => {
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block });
      if (focus) {
        window.setTimeout(() => {
          el.focus({ preventScroll: true });
        }, 250);
      }
    }, 60);
  };

  const scrollToStep = (step: CheckoutStepId) => {
    scrollToElementById(`checkout-step-${step}`, 'start');
  };

  const handleAdvanceFromStep1 = async () => {
    const alamatOk = await trigger('alamatTujuan');
    if (!alamatOk) {
      scrollToElementById('alamatTujuan', 'center', true);
      return;
    }
    if (!hasSelectedPoint || !estimate) {
      setLocationValidationError(
        isOutOfRange
          ? 'Lokasi saat ini berada di luar jangkauan pengiriman. Geser pin ke lokasi yang lebih dekat.'
          : 'Pilih titik pengiriman pada peta atau klik "Gunakan lokasi saya" terlebih dahulu.'
      );
      scrollToElementById('checkout-location-box');
      return;
    }
    setLocationValidationError(null);
    setActiveStep(2);
    scrollToStep(2);
  };

  const handleAdvanceFromStep2 = () => {
    if (!estimate) {
      setActiveStep(1);
      scrollToStep(1);
      return;
    }
    if (!isPihakKetiga && slotMode === 'SLOT' && !selectedSlot) {
      setSlotValidationError(
        'Pilih salah satu jadwal pengiriman di bawah, atau pilih opsi "Secepatnya".'
      );
      scrollToElementById('checkout-slot-section');
      return;
    }
    setSlotValidationError(null);
    setStep2Confirmed(true);
    setActiveStep(3);
    scrollToStep(3);
  };

  const handleAdvanceFromStep3 = () => {
    setStep3Confirmed(true);
    setActiveStep(4);
    scrollToStep(4);
  };

  const ensureDeliveryCreated = async (
    idOrder: string,
    values: CheckoutFormValues
  ): Promise<DeliveryResponse> => {
    try {
      const existing = await api.get<DeliveryResponse>(
        `/api/deliveries/order/${idOrder}`
      );
      if (existing.data && existing.data.idDelivery) {
        return existing.data;
      }
    } catch (err) {
      if (!axios.isAxiosError(err) || err.response?.status !== 404) {
        throw err;
      }
    }

    try {
      const deliveryPayload: CreateDeliveryRequest = {
        idOrder,
        alamatTujuan: values.alamatTujuan,
        latitudeTujuan: Number(values.latitudeTujuan),
        longitudeTujuan: Number(values.longitudeTujuan),
      };
      if (!isPihakKetiga && slotMode === 'SLOT' && selectedSlot) {
        deliveryPayload.slotMulai = selectedSlot.slotMulai;
        deliveryPayload.slotSelesai = selectedSlot.slotSelesai;
      }
      const created = await api.post<DeliveryResponse>(
        '/api/deliveries',
        deliveryPayload
      );
      return created.data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const existing = await api.get<DeliveryResponse>(
          `/api/deliveries/order/${idOrder}`
        );
        return existing.data;
      }
      throw err;
    }
  };

  const ensurePaymentCreated = async (
    idOrder: string,
    metodePay: string
  ): Promise<PaymentResponse> => {
    try {
      const existingRes = await api.get<PaymentResponse[]>(
        `/api/payments/order/${idOrder}`
      );
      const existingPayment = extractFirstPayment(existingRes.data);
      if (existingPayment) {
        return existingPayment;
      }
    } catch (err) {
      if (!axios.isAxiosError(err) || err.response?.status !== 404) {
        throw err;
      }
    }

    try {
      const created = await api.post<PaymentResponse>('/api/payments', {
        idOrder,
        metodePay,
      });
      return created.data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const existingRes = await api.get<PaymentResponse[]>(
          `/api/payments/order/${idOrder}`
        );
        const existingPayment = extractFirstPayment(existingRes.data);
        if (existingPayment) {
          return existingPayment;
        }
      }
      throw err;
    }
  };

  const onInvalid = (fieldErrors: FieldErrors<CheckoutFormValues>) => {
    setSubmitError(null);
    if (
      fieldErrors.alamatTujuan ||
      fieldErrors.latitudeTujuan ||
      fieldErrors.longitudeTujuan
    ) {
      setActiveStep(1);
      if (fieldErrors.alamatTujuan) {
        scrollToElementById('alamatTujuan', 'center', true);
      } else {
        scrollToElementById('checkout-location-box');
      }
      return;
    }
    if (fieldErrors.metodePay) {
      setActiveStep(3);
      scrollToStep(3);
    }
  };

  const onSubmit = async (values: CheckoutFormValues) => {
    setSubmitError(null);
    setInfoNotice(null);

    if (!user) {
      router.push('/login');
      return;
    }

    if (user.tipeAkun === 'ADMIN') {
      setSubmitError(
        'Akun ADMIN tidak dapat melakukan checkout pesanan. Gunakan akun pelanggan B2C atau B2B.'
      );
      return;
    }

    if (!user.idUser) {
      setSubmitError(
        'Data sesi login Anda belum lengkap. Silakan keluar akun lalu masuk kembali.'
      );
      return;
    }

    if (!hasSelectedPoint || !estimate || isOutOfRange) {
      setActiveStep(1);
      setLocationValidationError(
        isOutOfRange
          ? 'Lokasi berada di luar jangkauan pengiriman. Silakan pilih titik pengiriman yang lebih dekat.'
          : 'Pilih titik pengiriman pada peta atau klik "Gunakan lokasi saya" terlebih dahulu.'
      );
      scrollToElementById('checkout-location-box');
      return;
    }

    if (!isPihakKetiga && slotMode === 'SLOT' && !selectedSlot) {
      setActiveStep(2);
      setSlotValidationError(
        'Pilih salah satu jadwal pengiriman yang tersedia, atau pilih opsi "Secepatnya".'
      );
      scrollToElementById('checkout-slot-section');
      return;
    }

    let activeOrder = pendingOrder;
    const currentCheckedItems = checkedItems;
    const currentSignature = activeCartSignature;

    if (activeOrder) {
      const now = Date.now();
      const meta = pendingDraftMeta;
      const isRetryStillValid =
        Boolean(meta) &&
        meta!.userId === user.idUser &&
        Boolean(currentSignature) &&
        meta!.cartSignature === currentSignature &&
        now - meta!.createdAt >= -60_000 &&
        now - meta!.createdAt <= CHECKOUT_DRAFT_TTL_MS;

      if (!isRetryStillValid) {
        clearCheckoutDraft({ resetSession: true });
        return;
      }
    }

    try {
      if (activeOrder) {
        try {
          const orderCheck = await api.get<OrderResponse>(
            `/api/orders/${activeOrder.idOrder}`
          );
          const latestStatus = orderCheck.data?.status;
          if (isSettledPaymentStatus(latestStatus)) {
            const paidProductIds =
              submittedProductIdsRef.current.length > 0
                ? submittedProductIdsRef.current
                : currentCheckedItems.map((i) => i.product.idProduk);
            completedOrderSessionRef.current = true;
            setIsCompletingOrder(true);
            setPendingOrder(null);
            setPendingDraftMeta(null);
            setSubmittedItemsSnapshot(currentCheckedItems);
            clearCheckoutDraft();
            removeItems(paidProductIds);
            router.push(`/orders/${activeOrder.idOrder}`);
            return;
          }
          if (isTerminalCheckoutOrderStatus(latestStatus)) {
            clearCheckoutDraft({ resetSession: true });
            return;
          }
        } catch (checkErr) {
          if (
            axios.isAxiosError(checkErr) &&
            (checkErr.response?.status === 400 ||
              checkErr.response?.status === 403 ||
              checkErr.response?.status === 404)
          ) {
            clearCheckoutDraft({ resetSession: true });
            return;
          }
        }
      }

      if (!activeOrder) {
        if (currentCheckedItems.length === 0) {
          setSubmitError(
            'Belum ada produk yang dipilih untuk checkout. Silakan pilih produk di halaman keranjang terlebih dahulu.'
          );
          return;
        }

        submittedProductIdsRef.current = currentCheckedItems.map(
          (i) => i.product.idProduk
        );

        const mappedItems = currentCheckedItems.map((i) => ({
          idProduk: i.product.idProduk,
          quantity: Number.isNaN(i.qty) || i.qty < 1 ? 1 : i.qty,
        }));

        const orderRes =
          user.tipeAkun === 'B2B'
            ? await api.post<OrderResponse>('/api/orders/checkout', {
                items: mappedItems,
                catatan: values.catatan || undefined,
              })
            : await api.post<OrderResponse>('/api/orders/retail', {
                idUser: user.idUser,
                items: mappedItems,
                catatan: values.catatan || undefined,
              });

        activeOrder = orderRes.data;
        const createdAt = Date.now();
        const recoveryDraft: CheckoutRecoveryDraft = {
          pendingOrderId: activeOrder.idOrder,
          pendingOrder: activeOrder,
          snapshotItems: currentCheckedItems,
          lockedOrder: true,
          checkoutStep: 4,
          errorBanner: null,
          draftDelivery: {
            alamatTujuan: values.alamatTujuan,
            latitudeTujuan: Number(values.latitudeTujuan),
            longitudeTujuan: Number(values.longitudeTujuan),
            catatan: values.catatan ?? '',
            hasSelectedPoint,
            resolvedLocationRingkas,
            estimate,
            slotMode,
            selectedSlot,
            selectedSlotDate,
            delivery: null,
          },
          draftPayment: {
            metodePay: values.metodePay,
            payment: null,
          },
          cartSignature: currentSignature,
          userId: user.idUser,
          createdAt,
        };

        verifiedOrderIdRef.current = activeOrder.idOrder;
        pendingOrderRef.current = activeOrder;
        useCheckoutStore.getState().saveRecoveryDraft(recoveryDraft);
        setPendingOrder(activeOrder);
        setPendingDraftMeta({
          cartSignature: currentSignature,
          userId: user.idUser,
          createdAt,
        });
        setSubmittedItemsSnapshot(currentCheckedItems);

        saveCachedOrderSession(activeOrder.idOrder, user.idUser, {
          order: activeOrder,
        });
      }

      const deliveryData = await ensureDeliveryCreated(
        activeOrder.idOrder,
        values
      );

      const syncedOngkir =
        typeof deliveryData.ongkir === 'number' && !Number.isNaN(deliveryData.ongkir)
          ? deliveryData.ongkir
          : 0;
      const subtotalItemsOrder = activeOrder.items?.length
        ? activeOrder.items.reduce((sum, it) => sum + it.subtotalItem, 0)
        : activeOrder.totalTagihan;
      const syncedOrder: OrderResponse = {
        ...activeOrder,
        ongkir: syncedOngkir,
        totalTagihan: subtotalItemsOrder + syncedOngkir,
      };
      activeOrder = syncedOrder;
      pendingOrderRef.current = syncedOrder;
      setPendingOrder(syncedOrder);
      useCheckoutStore
        .getState()
        .updateRecoveryDelivery(deliveryData, syncedOrder);

      const checkedProductIds =
        submittedProductIdsRef.current.length > 0
          ? submittedProductIdsRef.current
          : currentCheckedItems.map((i) => i.product.idProduk);

      const isThirdPartyPending =
        deliveryData.pelaksana === 'PIHAK_KETIGA' ||
        deliveryData.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN';

      if (isThirdPartyPending) {
        saveCachedOrderSession(activeOrder.idOrder, user.idUser, {
          order: activeOrder,
          delivery: deliveryData,
          payment: null,
        });

        completedOrderSessionRef.current = true;
        pendingOrderRef.current = null;
        setIsCompletingOrder(true);
        setPendingOrder(null);
        setPendingDraftMeta(null);
        setSubmittedItemsSnapshot(currentCheckedItems);
        setInfoNotice(
          'Menunggu konfirmasi ongkir dari admin. Anda dapat membayar setelah dikonfirmasi'
        );
        clearCheckoutDraft();
        removeItems(checkedProductIds);
        const targetOrderId = activeOrder.idOrder;
        redirectTimerRef.current = setTimeout(() => {
          redirectTimerRef.current = null;
          router.push(`/orders/${targetOrderId}`);
        }, 1200);
        return;
      }

      const paymentData = await ensurePaymentCreated(
        activeOrder.idOrder,
        values.metodePay
      );

      saveCachedOrderSession(activeOrder.idOrder, user.idUser, {
        order: activeOrder,
        delivery: deliveryData,
        payment: paymentData,
      });

      completedOrderSessionRef.current = true;
      pendingOrderRef.current = null;
      setIsCompletingOrder(true);
      setPendingOrder(null);
      setPendingDraftMeta(null);
      setSubmittedItemsSnapshot(currentCheckedItems);
      clearCheckoutDraft();
      removeItems(checkedProductIds);
      router.push(`/orders/${activeOrder.idOrder}?pay=1`);
    } catch (error) {
      const errorMessage = getErrorMessage(
        error,
        'Terjadi kendala saat menyelesaikan pengiriman/pembayaran. Tekan tombol "Coba Lagi Lanjutkan Proses" di bawah.'
      );
      setSubmitError(errorMessage);
      useCheckoutStore.getState().updateRecoveryError(errorMessage);
    }
  };

  // Perhitungan total & ongkir tetap memakai hasil backend yang sudah dihitung
  const finalOngkirNumber =
    estimate && !isPihakKetiga ? estimate.ongkir : 0;
  const pratinjauTotalKeseluruhan = subtotal + finalOngkirNumber;

  const step1Valid =
    alamatTrimmed.length >= 5 &&
    hasSelectedPoint &&
    Boolean(estimate) &&
    !isEstimating &&
    !estimateError;
  const step2Valid =
    step1Valid &&
    (isPihakKetiga || slotMode === 'SECEPATNYA' || Boolean(selectedSlot));

  const step1Collapsed = step1Valid && activeStep !== 1;
  const step2Collapsed = step2Valid && step2Confirmed && activeStep !== 2;
  const step3Collapsed = step2Valid && step3Confirmed && activeStep !== 3;

  const stepperItems: CheckoutStepperItem[] = [
    {
      id: 1,
      label: 'Alamat & Lokasi',
      done: step1Valid,
      accessible: true,
    },
    {
      id: 2,
      label: 'Pengiriman',
      done: step2Valid && step2Confirmed,
      accessible: step1Valid,
    },
    {
      id: 3,
      label: 'Pembayaran',
      done: step2Valid && step3Confirmed,
      accessible: step2Valid,
    },
    {
      id: 4,
      label: 'Ringkasan',
      done: false,
      accessible: step2Valid,
    },
  ];

  const missingReason = useMemo(() => {
    if (isEstimating) return 'Sedang menghitung ongkir dan perkiraan tiba...';
    if (isOutOfRange)
      return 'Lokasi berada di luar jangkauan — pilih titik pengiriman yang lebih dekat dulu';
    if (!hasSelectedPoint || !estimate) return 'Pilih titik pengiriman dulu';
    if (alamatTrimmed.length < 5)
      return 'Lengkapi alamat tujuan minimal 5 karakter dulu';
    if (!isPihakKetiga && slotMode === 'SLOT' && !selectedSlot)
      return 'Pilih salah satu jadwal pengiriman dulu, atau pilih Secepatnya';
    return null;
  }, [
    isEstimating,
    isOutOfRange,
    hasSelectedPoint,
    estimate,
    alamatTrimmed.length,
    isPihakKetiga,
    slotMode,
    selectedSlot,
  ]);

  const jamPerkiraanSecepatnya = extractJamMenitWib(estimate?.estimasiTiba);
  const labelSecepatnya = jamPerkiraanSecepatnya
    ? `Secepatnya (perkiraan tiba ${jamPerkiraanSecepatnya})`
    : 'Secepatnya';

  const alasanModeText = useMemo(() => {
    if (!estimate) return null;
    if (estimate.alasanMode && estimate.alasanMode.trim().length > 0) {
      return estimate.alasanMode.trim();
    }
    if (estimate.alasan && estimate.alasan.length > 0) {
      return estimate.alasan[0];
    }
    return null;
  }, [estimate]);

  const ringkasanAlamat =
    resolvedLocationRingkas && resolvedLocationRingkas.length > 0
      ? resolvedLocationRingkas
      : geocodeStatus === 'error'
        ? 'Titik baru terpilih di peta'
        : alamatTrimmed.length > 0
          ? alamatTrimmed
          : 'Titik terpilih di peta (lengkapi alamat di atas)';
  const pelaksanaLabel = estimate
    ? getPelaksanaInfo(estimate.pelaksana).label
    : '';
  const ringkasanPengiriman = !estimate
    ? 'Belum ditentukan'
    : isPihakKetiga
      ? `Dikirim ${pelaksanaLabel.toLowerCase()} • Ongkir dikonfirmasi admin`
      : slotMode === 'SLOT' && selectedSlot
        ? `Dikirim ${pelaksanaLabel.toLowerCase()} • Jadwal ${formatYmdLabel(selectedSlotDate)}, ${selectedSlot.label}`
        : `Dikirim ${pelaksanaLabel.toLowerCase()} • ${labelSecepatnya}`;
  const ringkasanPembayaran = isPihakKetiga
    ? 'Bayar setelah ongkir dikonfirmasi admin'
    : getMetodePayLabel(selectedMetodePay);

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main pb-36 xl:pb-20">
        <ShopHeader />

        <div className="pt-4 sm:pt-5 mb-3">
          <Link
            href="/cart"
<<<<<<< HEAD
            onClick={handleEditCart}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-[#4B5068] hover:text-[#4737FF] transition-colors"
=======
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Keranjang</span>
          </Link>
        </div>

        <PageHeading
          title="Pengiriman & Pembayaran"
          description="Lengkapi 4 langkah singkat di bawah untuk memastikan produk beku tiba aman dan tepat waktu."
          className="mb-5"
        />

<<<<<<< HEAD
        {!storesReady || isVerifyingRecovery ? (
          <div className="ff-card bg-white p-8 max-w-lg mx-auto my-8 space-y-4 animate-pulse">
            <div className="h-12 w-12 rounded-2xl bg-[#E6E8F0] mx-auto" />
            <div className="h-5 w-48 rounded-lg bg-[#E6E8F0] mx-auto" />
            <div className="h-4 w-64 rounded-lg bg-[#F1F3F8] mx-auto" />
=======
        {!mounted ? (
          <div className="ff-card bg-white p-8 max-w-lg mx-auto my-8 space-y-4">
            <div className="h-12 w-12 rounded-[12px] ff-shimmer mx-auto" />
            <div className="h-5 w-48 rounded-lg ff-shimmer mx-auto" />
            <div className="h-4 w-64 rounded-lg ff-shimmer mx-auto" />
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
          </div>
        ) : isAdminAccount ? (
          <div
            role="status"
            className="ff-card bg-white p-8 text-center max-w-lg mx-auto my-8 space-y-4 border border-[#FED7AA]"
          >
            <div className="w-12 h-12 rounded-[12px] bg-[#FFF7ED] border border-[#FED7AA] text-[var(--ff-accent-text)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading text-xl font-bold text-[var(--ff-text-primary)]">
                Akun Admin Tidak Dapat Melakukan Checkout
              </h2>
              <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
                Akun bertipe <strong>ADMIN</strong> hanya digunakan untuk
                mengelola toko, stok, dan pengiriman. Untuk berbelanja sebagai
                pelanggan, silakan keluar terlebih dahulu lalu masuk menggunakan
                akun <strong>B2C</strong> atau <strong>B2B</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/admin/dashboard"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
              >
                <span>Buka Panel Admin</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] border border-[var(--ff-border)] bg-white hover:bg-[var(--ff-bg)] text-[var(--ff-text-primary)] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Katalog</span>
              </Link>
            </div>
          </div>
        ) : checkedItems.length === 0 &&
          !pendingOrder &&
          !infoNotice &&
          !isCompletingOrder ? (
          <div className="ff-card bg-white p-8 text-center max-w-lg mx-auto my-8 space-y-4">
            <div className="w-12 h-12 rounded-[12px] bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading text-xl font-bold text-[var(--ff-text-primary)]">
                {items.length === 0
                  ? 'Keranjang Belanja Kosong'
                  : 'Belum Ada Produk yang Dipilih'}
              </h2>
              <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
                {items.length === 0
                  ? 'Tambahkan produk frozen food pilihan Anda terlebih dahulu di keranjang sebelum melanjutkan ke checkout.'
                  : 'Belum ada produk yang tercentang untuk checkout. Silakan kembali ke keranjang dan pilih minimal 1 produk.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/cart"
<<<<<<< HEAD
                onClick={handleEditCart}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150"
=======
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
>>>>>>> 59fd697dd3b71a0ef5eb02b9dd4624d8bd435374
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Keranjang</span>
              </Link>
              {items.length === 0 && (
                <Link
                  href="/"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[10px] border border-[var(--ff-border)] bg-white hover:bg-[var(--ff-bg)] text-[var(--ff-text-primary)] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                >
                  <span>Lihat Katalog</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              void handleSubmit(onSubmit, onInvalid)(e);
            }}
            className="space-y-6"
            noValidate
          >
            {/* Indikator 4 Langkah */}
            <CheckoutStepper
              activeStep={activeStep}
              steps={stepperItems}
              onSelectStep={(step) => {
                setActiveStep(step);
                scrollToStep(step);
              }}
            />

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
              {/* Kolom Kiri: 4 Bagian Bernomor */}
              <div className="xl:col-span-2 space-y-5 min-w-0">
                {/* ======================================================
                    BAGIAN 1: ALAMAT & LOKASI
                   ====================================================== */}
                <section
                  id="checkout-step-1"
                  aria-label="Langkah 1: Alamat dan Lokasi"
                  className="ff-card bg-white"
                >
                  {step1Collapsed ? (
                    <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-[#159A68] text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#0F5132]">
                            1. Alamat &amp; Lokasi
                          </p>
                          <p className="text-sm font-bold text-[#171725] truncate mt-0.5">
                            {alamatTrimmed}
                            {estimate
                              ? ` • ${formatJarakKm(estimate.jarakKm)} km dari toko`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(pendingOrder)}
                        onClick={() => setActiveStep(1)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E8F0] hover:border-[#4737FF] disabled:opacity-50 text-[#4737FF] text-sm font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Ubah</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-5 sm:p-6 space-y-5">
                      <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E6E8F0]">
                        <div className="flex items-start gap-3">
                          <span className="w-8 h-8 rounded-full bg-[#4737FF] text-white text-sm font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                            1
                          </span>
                          <div>
                            <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                              Alamat &amp; Lokasi Pengiriman
                            </h2>
                            <p className="text-sm text-[#4B5068] mt-0.5">
                              Tandai titik lokasi di peta terlebih dahulu (atau
                              pilih contoh lokasi), lalu periksa dan lengkapi
                              detail alamat rumah Anda (nomor rumah, RT/RW, atau
                              patokan).
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Input Alamat Lengkap */}
                      <div>
                        <label
                          htmlFor="alamatTujuan"
                          className="block text-sm font-bold text-[#171725] mb-1.5"
                        >
                          Alamat lengkap tujuan
                        </label>
                        {geocodeStatus === 'loading' && (
                          <p
                            role="status"
                            aria-live="polite"
                            className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4737FF]"
                          >
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin shrink-0"
                              aria-hidden="true"
                            />
                            <span>Mencari alamat dari titik peta...</span>
                          </p>
                        )}
                        <textarea
                          id="alamatTujuan"
                          rows={2}
                          disabled={Boolean(pendingOrder)}
                          aria-invalid={Boolean(errors.alamatTujuan)}
                          aria-describedby={
                            [
                              errors.alamatTujuan ? 'alamatTujuan-error' : null,
                              geocodeStatus === 'success' ||
                              geocodeStatus === 'error'
                                ? 'alamatTujuan-geocode-hint'
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' ') || undefined
                          }
                          placeholder="Contoh: Jl. Melati No. 12, RT 04/RW 02, pagar warna hitam..."
                          {...alamatRegister}
                          onChange={(e) => {
                            void alamatRegister.onChange(e);
                            handleManualAlamatChange();
                          }}
                          className={`w-full rounded-[10px] border bg-white px-3.5 py-3 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 disabled:bg-[var(--ff-surface-muted)] transition-colors ${
                            errors.alamatTujuan
                              ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                              : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)]'
                          }`}
                        />
                        {geocodeStatus === 'success' && (
                          <p
                            id="alamatTujuan-geocode-hint"
                            className="mt-1.5 flex items-start gap-1.5 text-xs text-[#4B5068] leading-relaxed"
                          >
                            <MapPin
                              className="w-3.5 h-3.5 text-[#159A68] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              Alamat diisi otomatis dari titik peta. Silakan
                              lengkapi nomor rumah, RT/RW, atau patokan jika
                              perlu.
                            </span>
                          </p>
                        )}
                        {geocodeStatus === 'error' && (
                          <p
                            id="alamatTujuan-geocode-hint"
                            role="status"
                            className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#C2410C] leading-relaxed"
                          >
                            <Info
                              className="w-3.5 h-3.5 text-[#F75C03] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              Alamat otomatis belum tersedia, silakan ketik
                              alamat secara manual.
                            </span>
                          </p>
                        )}
                        {errors.alamatTujuan && (
                          <p
                            id="alamatTujuan-error"
                            role="alert"
                            className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[#B91C1C]"
                          >
                            <AlertCircle className="w-4 h-4 shrink-0 text-[#E5484D]" />
                            <span>{errors.alamatTujuan.message}</span>
                          </p>
                        )}
                      </div>

                      {/* Pilihan Alamat Cepat */}
                      <div className="rounded-2xl bg-[#F8FAFF] p-3.5 sm:p-4 border border-[#E6E8F0] space-y-2.5">
                        <p className="text-xs font-bold text-[#4B5068]">
                          Atau pilih contoh lokasi cepat:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {QUICK_LOCATIONS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              disabled={Boolean(pendingOrder)}
                              onClick={() => handleSelectQuickLocation(preset)}
                              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] disabled:opacity-50 text-left transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <span className="block text-sm font-bold text-[#171725] leading-snug">
                                {preset.label}
                              </span>
                              <span className="block text-xs text-[#5F6479] mt-0.5">
                                {preset.keterangan}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Peta Pemilih Lokasi + Tombol Gunakan Lokasi Saya */}
                      <div id="checkout-location-box" className="space-y-3">
                        <PemilihLokasi
                          latitude={
                            Number.isFinite(watchedLat)
                              ? watchedLat
                              : QUICK_LOCATIONS[0].lat
                          }
                          longitude={
                            Number.isFinite(watchedLng)
                              ? watchedLng
                              : QUICK_LOCATIONS[0].lng
                          }
                          onChange={handleMapLocationChange}
                          disabled={Boolean(pendingOrder)}
                        />

                        {(errors.latitudeTujuan || errors.longitudeTujuan) && (
                          <p
                            role="alert"
                            className="flex items-center gap-1.5 text-sm font-medium text-[#B91C1C]"
                          >
                            <AlertCircle className="w-4 h-4 shrink-0 text-[#E5484D]" />
                            <span>
                              {errors.latitudeTujuan?.message ||
                                errors.longitudeTujuan?.message}
                            </span>
                          </p>
                        )}

                        {locationValidationError && (
                          <div
                            role="alert"
                            className="flex items-start gap-2.5 rounded-2xl border border-[#E5484D]/35 bg-[#FEF2F2] p-3.5 text-sm text-[#B91C1C]"
                          >
                            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#E5484D]" />
                            <span className="font-medium">
                              {locationValidationError}
                            </span>
                          </div>
                        )}

                        {/* Area Status / Konfirmasi Titik (min-height tetap agar tidak lompat layout) */}
                        <div className="min-h-[88px]">
                          {isEstimating ? (
                            <div
                              role="status"
                              aria-live="polite"
                              className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF] p-4 space-y-2.5 animate-pulse"
                            >
                              <div className="flex items-center gap-2 text-sm font-semibold text-[#4737FF]">
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                <span>
                                  Menghitung jarak &amp; ongkir dari toko...
                                </span>
                              </div>
                              <div className="h-4 w-3/4 rounded-lg bg-[#E6E8F0]" />
                              <div className="h-4 w-1/2 rounded-lg bg-[#E6E8F0]" />
                            </div>
                          ) : estimate ? (
                            <div
                              role="status"
                              className="rounded-2xl border border-[#159A68]/35 bg-[#ECFDF5] p-4 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0F5132]">
                                  <CheckCircle2 className="w-4 h-4 text-[#159A68]" />
                                  <span>Titik lokasi terkonfirmasi</span>
                                </span>
                                <LencanaSumberRute
                                  sumber={estimate.sumberJarak}
                                />
                              </div>
                              <p className="text-sm font-bold text-[#171725] leading-relaxed break-words">
                                {geocodeStatus === 'loading' ? (
                                  <span className="inline-flex items-center gap-1.5 text-[#4737FF]">
                                    <Loader2
                                      className="w-3.5 h-3.5 animate-spin shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Mencari alamat dari titik peta...
                                    </span>
                                  </span>
                                ) : (
                                  <span>{ringkasanAlamat}</span>
                                )}{' '}
                                •{' '}
                                <span className="text-[#0F5132] tabular-nums">
                                  {formatJarakKm(estimate.jarakKm)} km dari toko
                                </span>
                              </p>
                              {geocodeStatus === 'error' && (
                                <p className="text-xs font-medium text-[#C2410C] leading-relaxed">
                                  {alamatTrimmed.length > 0
                                    ? 'Alamat otomatis untuk titik baru belum tersedia. Pastikan isi kolom "Alamat lengkap tujuan" di atas sudah sesuai dengan titik pin terbaru.'
                                    : 'Alamat otomatis belum tersedia, silakan ketik alamat secara manual di atas.'}
                                </p>
                              )}
                            </div>
                          ) : isOutOfRange ? (
                            <div
                              role="alert"
                              className="rounded-2xl border border-orange-200 bg-[#FFF7ED] p-4 space-y-2.5"
                            >
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <p className="text-sm font-extrabold text-[#9A3412]">
                                    Alamat berada di luar jangkauan pengiriman
                                  </p>
                                  <p className="text-sm text-[#7C2D12] leading-relaxed">
                                    {estimateError}. Untuk menjaga mutu produk
                                    beku agar tidak mencair di perjalanan, kami
                                    hanya dapat mengantar dalam batas jarak
                                    layanan.
                                  </p>
                                </div>
                              </div>
                              <div className="rounded-[12px] bg-white border border-[#FED7AA] p-3 text-sm text-[var(--ff-text-primary)] space-y-1.5">
                                <p className="text-[13px] font-semibold text-[#9A3412]">
                                  Saran untuk Anda
                                </p>
                                <ul className="list-disc list-inside space-y-1 text-sm text-[#4B5068]">
                                  <li>
                                    Pilih atau geser pin ke alamat lain yang
                                    lebih dekat dari toko (Yogyakarta &amp;
                                    sekitarnya).
                                  </li>
                                  <li>
                                    Atau hubungi admin lewat{' '}
                                    <Link
                                      href="/chat"
                                      className="font-bold text-[#4737FF] hover:underline inline-flex items-center gap-1"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>Chat Admin</span>
                                    </Link>{' '}
                                    untuk menanyakan pengambilan langsung di
                                    toko.
                                  </li>
                                </ul>
                              </div>
                            </div>
                          ) : estimateError ? (
                            <div
                              role="alert"
                              className="rounded-2xl border border-[#E5484D]/35 bg-[#FEF2F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#B91C1C]"
                            >
                              <div className="flex items-start gap-2.5">
                                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#E5484D]" />
                                <span className="font-medium">
                                  {estimateError}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={handleConfirmCurrentPin}
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E5484D]/40 text-[#B91C1C] text-sm font-bold shrink-0 cursor-pointer"
                              >
                                Coba lagi
                              </button>
                            </div>
                          ) : (
                            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5 text-sm text-[#4B5068]">
                                <MapPin className="w-5 h-5 text-[#4737FF] shrink-0 mt-0.5" />
                                <span>
                                  Belum ada titik pengiriman dipilih. Klik peta,
                                  tekan <strong>Gunakan lokasi saya</strong>,
                                  atau gunakan posisi pin saat ini.
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(pendingOrder)}
                                onClick={handleConfirmCurrentPin}
                                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#4737FF]/40 hover:bg-[#E7EFFF] text-[#4737FF] text-sm font-bold shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                Gunakan titik peta ini
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E6E8F0]">
                        <p className="text-xs text-[#5F6479] flex items-center gap-1.5">
                          <Snowflake className="w-4 h-4 text-[#4737FF] shrink-0" />
                          <span>
                            Gratis ongkir ≤ 5 km • Jangkauan maksimal 50 km
                          </span>
                        </p>
                        <button
                          type="button"
                          disabled={isEstimating}
                          onClick={handleAdvanceFromStep1}
                          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-60 text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                        >
                          <span>Lanjut ke Pengiriman</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* ======================================================
                    BAGIAN 2: PENGIRIMAN
                   ====================================================== */}
                <section
                  id="checkout-step-2"
                  aria-label="Langkah 2: Pengiriman"
                  className="ff-card bg-white"
                >
                  {step2Collapsed ? (
                    <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-[#159A68] text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#0F5132]">
                            2. Pengiriman
                          </p>
                          <p className="text-sm font-bold text-[#171725] truncate mt-0.5">
                            {ringkasanPengiriman}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(pendingOrder)}
                        onClick={() => setActiveStep(2)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E8F0] hover:border-[#4737FF] disabled:opacity-50 text-[#4737FF] text-sm font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Ubah</span>
                      </button>
                    </div>
                  ) : !estimate ? (
                    <div className="p-5 sm:p-6 flex items-center gap-3 text-[#5F6479]">
                      <span className="w-8 h-8 rounded-full bg-[#E6E8F0] text-[#4B5068] text-sm font-extrabold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div>
                        <h2 className="font-heading text-base font-extrabold text-[#171725]">
                          Pengiriman
                        </h2>
                        <p className="text-sm text-[#4B5068]">
                          Tentukan Alamat &amp; Lokasi pada langkah 1 untuk
                          melihat kurir, ongkir, dan pilihan jadwal.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 sm:p-6 space-y-5">
                      <div className="flex items-start gap-3 pb-3.5 border-b border-[#E6E8F0]">
                        <span className="w-8 h-8 rounded-full bg-[#4737FF] text-white text-sm font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <div>
                          <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                            Pengiriman &amp; Jadwal Antar
                          </h2>
                          <p className="text-sm text-[#4B5068] mt-0.5">
                            Periksa jenis kurir dan pilih waktu pengantaran yang
                            paling sesuai untuk Anda.
                          </p>
                        </div>
                      </div>

                      {/* Informasi Kurir (Bahasa Awam + alasanMode dari backend) */}
                      <div
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isPihakKetiga
                            ? 'bg-[#FFF7ED] border-[#FED7AA]'
                            : 'bg-[#F8FAFF] border-[#D1CDFF]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isPihakKetiga
                                  ? 'bg-[#F75C03] text-white'
                                  : 'bg-[#4737FF] text-white'
                              }`}
                            >
                              <Truck className="w-4 h-4" />
                            </span>
                            <div>
                              <p className="text-sm font-extrabold text-[#171725]">
                                Dikirim {pelaksanaLabel.toLowerCase()}
                              </p>
                              <p className="text-xs text-[#4B5068] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                                <span>
                                  {formatJarakKm(estimate.jarakKm)} km dari toko
                                </span>
                                <span aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-1">
                                  <Scale className="w-3.5 h-3.5 text-[#4737FF]" />
                                  {estimate.beratMuatanKg} kg /{' '}
                                  {estimate.volumeMuatanLiter} L
                                </span>
                              </p>
                            </div>
                          </div>

                          <LencanaSumberRute sumber={estimate.sumberJarak} />
                        </div>

                        {alasanModeText && (
                          <p className="text-sm text-[#4B5068] bg-white/85 rounded-xl border border-black/5 px-3.5 py-2.5 leading-relaxed">
                            {alasanModeText}
                          </p>
                        )}

                        {estimate.peringatan &&
                          estimate.peringatan.length > 0 && (
                            <div className="rounded-xl bg-orange-50/80 border border-orange-200 px-3.5 py-2.5 text-sm text-[#9A3412] space-y-1">
                              {estimate.peringatan.map((warn, idx) => (
                                <p key={idx} className="leading-snug">
                                  • {warn}
                                </p>
                              ))}
                            </div>
                          )}
                      </div>

                      {/* Pilihan Jadwal (Khusus Kurir Toko) vs Penjelasan Kurir Pihak Ketiga */}
                      {isPihakKetiga ? (
                        <div className="rounded-2xl bg-[#FFF7ED] border border-[#F75C03]/35 p-4 flex items-start gap-3 text-sm text-[#7C2D12]">
                          <Info className="w-5 h-5 text-[#F75C03] shrink-0 mt-0.5" />
                          <div className="space-y-1 leading-relaxed">
                            <p className="font-extrabold text-[#9A3412]">
                              Ongkir dikonfirmasi admin sebelum pembayaran
                            </p>
                            <p>
                              Karena pesanan dikirim melalui kurir pihak ketiga,
                              admin akan menetapkan biaya kirim dan nama
                              ekspedisi terlebih dahulu. Anda akan membayar
                              setelah ongkir dikonfirmasi.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div id="checkout-slot-section" className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                              type="button"
                              disabled={Boolean(pendingOrder)}
                              aria-pressed={slotMode === 'SECEPATNYA'}
                              onClick={() => handleChooseSlotMode('SECEPATNYA')}
                              className={`min-h-[84px] p-4 rounded-[12px] border-2 text-left transition-[border-color,background-color] duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                                slotMode === 'SECEPATNYA'
                                  ? 'border-[var(--ff-primary)] bg-[var(--ff-pill-indigo)]'
                                  : 'border-[var(--ff-border)] bg-white hover:border-[var(--ff-primary-border)]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-sm font-extrabold text-[#171725] leading-snug">
                                  {labelSecepatnya}
                                </span>
                                {slotMode === 'SECEPATNYA' && (
                                  <CheckCircle2 className="w-5 h-5 text-[#4737FF] shrink-0" />
                                )}
                              </div>
                              <p className="text-sm text-[#4B5068] mt-1 leading-snug">
                                {formatEstimasiTiba(
                                  estimate.estimasiTiba,
                                  estimate.jadwalHariIni
                                )}{' '}
                                (~{estimate.menitPerjalanan} menit perjalanan)
                              </p>
                            </button>

                            <button
                              type="button"
                              disabled={Boolean(pendingOrder)}
                              aria-pressed={slotMode === 'SLOT'}
                              onClick={() => handleChooseSlotMode('SLOT')}
                              className={`min-h-[84px] p-4 rounded-[12px] border-2 text-left transition-[border-color,background-color] duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                                slotMode === 'SLOT'
                                  ? 'border-[var(--ff-primary)] bg-[var(--ff-pill-indigo)]'
                                  : 'border-[var(--ff-border)] bg-white hover:border-[var(--ff-primary-border)]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-sm font-extrabold text-[#171725] leading-snug">
                                  Pilih jadwal
                                </span>
                                {slotMode === 'SLOT' && (
                                  <CheckCircle2 className="w-5 h-5 text-[#4737FF] shrink-0" />
                                )}
                              </div>
                              <p className="text-sm text-[#4B5068] mt-1 leading-snug">
                                Tentukan tanggal &amp; rentang jam terima
                                pesanan (tidak mengubah ongkir)
                              </p>
                            </button>
                          </div>

                          {slotValidationError && (
                            <div
                              role="alert"
                              className="flex items-start gap-2.5 rounded-2xl border border-[#E5484D]/35 bg-[#FEF2F2] p-3.5 text-sm text-[#B91C1C]"
                            >
                              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#E5484D]" />
                              <span className="font-medium">
                                {slotValidationError}
                              </span>
                            </div>
                          )}

                          {/* Daftar Slot Dikelompokkan per Tanggal */}
                          {slotMode === 'SLOT' && (
                            <div className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF] p-4 space-y-5">
                              {!user ? (
                                <p className="text-sm text-[#4B5068]">
                                  Silakan{' '}
                                  <Link
                                    href="/login"
                                    className="font-bold text-[#4737FF] hover:underline"
                                  >
                                    masuk ke akun Anda
                                  </Link>{' '}
                                  terlebih dahulu untuk melihat jadwal yang
                                  tersedia.
                                </p>
                              ) : (
                                <>
                                  {todayYmd && (
                                    <SlotDateGroup
                                      title={`Hari ini — ${formatYmdLabel(todayYmd)}`}
                                      subtitle={todayYmd}
                                      ymd={todayYmd}
                                      slots={todaySlotsQuery.data ?? []}
                                      isLoading={todaySlotsQuery.isLoading}
                                      isError={todaySlotsQuery.isError}
                                      error={todaySlotsQuery.error}
                                      onRetry={() => todaySlotsQuery.refetch()}
                                      selectedSlot={selectedSlot}
                                      disabledAll={Boolean(pendingOrder)}
                                      onSelect={handleSelectSlot}
                                    />
                                  )}

                                  {tomorrowYmd && (
                                    <div className="pt-4 border-t border-[#E6E8F0]">
                                      <SlotDateGroup
                                        title={`Besok — ${formatYmdLabel(tomorrowYmd)}`}
                                        subtitle={tomorrowYmd}
                                        ymd={tomorrowYmd}
                                        slots={tomorrowSlotsQuery.data ?? []}
                                        isLoading={tomorrowSlotsQuery.isLoading}
                                        isError={tomorrowSlotsQuery.isError}
                                        error={tomorrowSlotsQuery.error}
                                        onRetry={() =>
                                          tomorrowSlotsQuery.refetch()
                                        }
                                        selectedSlot={selectedSlot}
                                        disabledAll={Boolean(pendingOrder)}
                                        onSelect={handleSelectSlot}
                                      />
                                    </div>
                                  )}

                                  {/* Pilih Tanggal Lain (Opsional) */}
                                  <div className="pt-4 border-t border-[#E6E8F0] space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                                      <div className="flex-1 max-w-xs">
                                        <label
                                          htmlFor="checkout-slot-tanggal-lain"
                                          className="block text-xs font-bold text-[#4B5068] mb-1.5"
                                        >
                                          Butuh tanggal lain?
                                        </label>
                                        <div className="relative">
                                          <Calendar className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                          <input
                                            id="checkout-slot-tanggal-lain"
                                            type="date"
                                            min={todayYmd || undefined}
                                            disabled={Boolean(pendingOrder)}
                                            value={customSlotDate}
                                            onChange={(e) => {
                                              setCustomSlotDate(e.target.value);
                                              setSlotValidationError(null);
                                            }}
                                            className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white pl-10 pr-3.5 py-2 text-base sm:text-sm text-[var(--ff-text-primary)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 disabled:bg-[var(--ff-surface-muted)]"
                                          />
                                        </div>
                                      </div>
                                    </div>

                                    {customSlotDate &&
                                      customSlotDate !== todayYmd &&
                                      customSlotDate !== tomorrowYmd && (
                                        <SlotDateGroup
                                          title={formatYmdLabel(customSlotDate)}
                                          subtitle={customSlotDate}
                                          ymd={customSlotDate}
                                          slots={customSlotsQuery.data ?? []}
                                          isLoading={customSlotsQuery.isLoading}
                                          isError={customSlotsQuery.isError}
                                          error={customSlotsQuery.error}
                                          onRetry={() =>
                                            customSlotsQuery.refetch()
                                          }
                                          selectedSlot={selectedSlot}
                                          disabledAll={Boolean(pendingOrder)}
                                          onSelect={handleSelectSlot}
                                        />
                                      )}
                                  </div>

                                  {selectedSlot && (
                                    <div className="rounded-xl bg-[#ECFDF5] border border-[#159A68]/35 px-4 py-3 text-sm font-semibold text-[#0F5132] flex items-center gap-2">
                                      <Clock className="w-4 h-4 text-[#159A68] shrink-0" />
                                      <span>
                                        Jadwal dipilih:{' '}
                                        <strong>
                                          {formatYmdLabel(selectedSlotDate)},{' '}
                                          {selectedSlot.label}
                                        </strong>
                                      </span>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-end pt-2 border-t border-[#E6E8F0]">
                        <button
                          type="button"
                          onClick={handleAdvanceFromStep2}
                          className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                        >
                          <span>Lanjut ke Pembayaran</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* ======================================================
                    BAGIAN 3: PEMBAYARAN
                   ====================================================== */}
                <section
                  id="checkout-step-3"
                  aria-label="Langkah 3: Pembayaran"
                  className="ff-card bg-white overflow-hidden"
                >
                  {step3Collapsed ? (
                    <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-[#159A68] text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#0F5132]">
                            3. Pembayaran
                          </p>
                          <p className="text-sm font-bold text-[#171725] truncate mt-0.5">
                            {ringkasanPembayaran}
                            {watchedCatatan?.trim()
                              ? ` • Catatan: ${watchedCatatan.trim()}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(pendingOrder)}
                        onClick={() => setActiveStep(3)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E8F0] hover:border-[#4737FF] disabled:opacity-50 text-[#4737FF] text-sm font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Ubah</span>
                      </button>
                    </div>
                  ) : !step2Valid ? (
                    <div className="p-5 sm:p-6 flex items-center gap-3 text-[#5F6479]">
                      <span className="w-8 h-8 rounded-full bg-[#E6E8F0] text-[#4B5068] text-sm font-extrabold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div>
                        <h2 className="font-heading text-base font-extrabold text-[#171725]">
                          Pembayaran
                        </h2>
                        <p className="text-sm text-[#4B5068]">
                          Selesaikan langkah Pengiriman untuk memilih metode
                          pembayaran.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 sm:p-6 space-y-5">
                      <div className="flex items-start gap-3 pb-3.5 border-b border-[#E6E8F0]">
                        <span className="w-8 h-8 rounded-full bg-[#4737FF] text-white text-sm font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          3
                        </span>
                        <div>
                          <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                            Metode Pembayaran &amp; Catatan
                          </h2>
                          <p className="text-sm text-[#4B5068] mt-0.5">
                            {isPihakKetiga
                              ? 'Pembayaran dilakukan di halaman detail pesanan setelah admin mengonfirmasi ongkir.'
                              : 'Subtotal produk dan ongkir dibayar sekaligus secara online.'}
                          </p>
                        </div>
                      </div>

                      {!isPihakKetiga ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            disabled={Boolean(pendingOrder)}
                            aria-pressed={selectedMetodePay === 'QRIS'}
                            onClick={() => setValue('metodePay', 'QRIS')}
                            className={`min-h-[76px] p-4 rounded-[12px] border-2 text-left transition-[border-color,background-color] duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                              selectedMetodePay === 'QRIS'
                                ? 'border-[var(--ff-primary)] bg-[var(--ff-pill-indigo)]'
                                : 'border-[var(--ff-border)] hover:border-[var(--ff-primary-border)] bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-[#171725] inline-flex items-center gap-2">
                                <CreditCard className="w-4 h-4 text-[#4737FF]" />
                                <span>QRIS</span>
                              </span>
                              {selectedMetodePay === 'QRIS' && (
                                <CheckCircle2 className="w-5 h-5 text-[#4737FF]" />
                              )}
                            </div>
                            <p className="text-xs text-[#4B5068] mt-1 leading-snug">
                              Scan kode QR dari aplikasi e-wallet atau mobile
                              banking
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(pendingOrder)}
                            aria-pressed={selectedMetodePay === 'TRANSFER'}
                            onClick={() => setValue('metodePay', 'TRANSFER')}
                            className={`min-h-[76px] p-4 rounded-[12px] border-2 text-left transition-[border-color,background-color] duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] ${
                              selectedMetodePay === 'TRANSFER'
                                ? 'border-[var(--ff-primary)] bg-[var(--ff-pill-indigo)]'
                                : 'border-[var(--ff-border)] hover:border-[var(--ff-primary-border)] bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-[#171725] inline-flex items-center gap-2">
                                <CreditCard className="w-4 h-4 text-[#4737FF]" />
                                <span>Transfer Bank</span>
                              </span>
                              {selectedMetodePay === 'TRANSFER' && (
                                <CheckCircle2 className="w-5 h-5 text-[#4737FF]" />
                              )}
                            </div>
                            <p className="text-xs text-[#4B5068] mt-1 leading-snug">
                              Transfer melalui rekening bank atau virtual
                              account
                            </p>
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-4 text-sm text-[#4B5068] leading-relaxed">
                          Anda tidak perlu memilih metode pembayaran sekarang.
                          Begitu admin mengisi ongkir kurir pihak ketiga, tombol
                          bayar akan aktif otomatis di halaman detail pesanan.
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="catatan"
                          className="block text-sm font-bold text-[#171725] mb-1.5"
                        >
                          Catatan untuk toko / kurir (opsional)
                        </label>
                        <input
                          id="catatan"
                          type="text"
                          disabled={Boolean(pendingOrder)}
                          placeholder="Contoh: Tolong titipkan di satpam jika sedang tidak di rumah"
                          {...register('catatan')}
                          className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 disabled:bg-[var(--ff-surface-muted)] transition-colors"
                        />
                      </div>

                      <div className="flex justify-end pt-2 border-t border-[#E6E8F0]">
                        <button
                          type="button"
                          onClick={handleAdvanceFromStep3}
                          className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                        >
                          <span>Tinjau Ringkasan</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* ======================================================
                    BAGIAN 4: RINGKASAN & KONFIRMASI AKHIR
                   ====================================================== */}
                <section
                  id="checkout-step-4"
                  aria-label="Langkah 4: Ringkasan"
                  className="ff-card bg-white p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start gap-3 pb-3 border-b border-[#E6E8F0]">
                    <span
                      className={`w-8 h-8 rounded-full text-sm font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                        activeStep === 4
                          ? 'bg-[#4737FF] text-white'
                          : 'bg-[#E6E8F0] text-[#4B5068]'
                      }`}
                    >
                      4
                    </span>
                    <div>
                      <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725] flex items-center gap-2">
                        <span>Ringkasan &amp; Konfirmasi</span>
                        <ClipboardList className="w-4 h-4 text-[#4737FF]" />
                      </h2>
                      <p className="text-sm text-[#4B5068] mt-0.5">
                        Pastikan detail alamat, jadwal antar, dan pembayaran
                        sudah sesuai sebelum membuat pesanan.
                      </p>
                    </div>
                  </div>

                  <dl className="divide-y divide-[#E6E8F0] text-sm">
                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <dt className="text-[13px] font-semibold text-[var(--ff-text-secondary)]">
                          Alamat &amp; Lokasi
                        </dt>
                        <dd className="font-semibold text-[#171725] mt-0.5 break-words">
                          {step1Valid && estimate
                            ? `${alamatTrimmed} • ${formatJarakKm(estimate.jarakKm)} km dari toko`
                            : 'Belum lengkap'}
                        </dd>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(pendingOrder)}
                        onClick={() => {
                          setActiveStep(1);
                          scrollToStep(1);
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold text-[#4737FF] hover:bg-[#E7EFFF]/60 self-start sm:self-center shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Ubah
                      </button>
                    </div>

                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <dt className="text-[13px] font-semibold text-[var(--ff-text-secondary)]">
                          Pengiriman
                        </dt>
                        <dd className="font-semibold text-[#171725] mt-0.5 break-words">
                          {ringkasanPengiriman}
                        </dd>
                      </div>
                      {step1Valid && (
                        <button
                          type="button"
                          disabled={Boolean(pendingOrder)}
                          onClick={() => {
                            setActiveStep(2);
                            scrollToStep(2);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold text-[#4737FF] hover:bg-[#E7EFFF]/60 self-start sm:self-center shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Ubah
                        </button>
                      )}
                    </div>

                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <dt className="text-[13px] font-semibold text-[var(--ff-text-secondary)]">
                          Pembayaran
                        </dt>
                        <dd className="font-semibold text-[#171725] mt-0.5 break-words">
                          {ringkasanPembayaran}
                          {watchedCatatan?.trim()
                            ? ` • Catatan: ${watchedCatatan.trim()}`
                            : ''}
                        </dd>
                      </div>
                      {step2Valid && (
                        <button
                          type="button"
                          disabled={Boolean(pendingOrder)}
                          onClick={() => {
                            setActiveStep(3);
                            scrollToStep(3);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold text-[#4737FF] hover:bg-[#E7EFFF]/60 self-start sm:self-center shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Ubah
                        </button>
                      )}
                    </div>
                  </dl>

                  {activeStep === 4 && (
                    <div className="pt-2 space-y-2.5 xl:hidden">
                      <div className="flex items-center justify-between text-base font-extrabold text-[#171725]">
                        <span>Total Bayar</span>
                        <span className="text-[#4737FF] tabular-nums">
                          {!estimate
                            ? formatRupiah(subtotal)
                            : isPihakKetiga
                              ? 'Menunggu konfirmasi admin'
                              : formatRupiah(pratinjauTotalKeseluruhan)}
                        </span>
                      </div>

                      {pendingOrder && !infoNotice && (
                        <div className="rounded-2xl bg-orange-50/80 border border-orange-200 p-3.5 text-sm text-[#9A3412] leading-snug">
                          Pesanan{' '}
                          <strong>#{pendingOrder.idOrder.slice(0, 8)}</strong>{' '}
                          sudah tercatat. Tekan tombol di bawah untuk
                          melanjutkan tanpa memotong stok ulang.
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
                          <span className="font-medium leading-snug">
                            {submitError}
                          </span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={
                          isSubmitting || isEstimating || Boolean(infoNotice)
                        }
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:bg-[var(--ff-surface-muted)] disabled:text-[var(--ff-text-muted)] text-white font-semibold py-3 px-5 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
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
                          onClick={handleStartFreshCheckout}
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF] disabled:opacity-50 text-[#171725] font-bold py-2.5 px-4 text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <RotateCcw className="w-4 h-4 text-[#4737FF] shrink-0" />
                          <span>Mulai Checkout Baru</span>
                        </button>
                      )}

                      {missingReason && !pendingOrder && !infoNotice && (
                        <p className="text-xs font-semibold text-[#C2410C]">
                          {missingReason}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* Kolom Kanan (Desktop Sticky) + Bottom Bar Expandable (Mobile) */}
              <CheckoutSummary
                items={summaryItems}
                tipeAkun={user?.tipeAkun}
                subtotal={subtotal}
                originalSubtotal={originalSubtotal}
                totalSaved={totalSaved}
                estimate={estimate}
                isEstimating={isEstimating}
                isPihakKetiga={isPihakKetiga}
                pratinjauTotalKeseluruhan={pratinjauTotalKeseluruhan}
                pendingOrder={pendingOrder}
                infoNotice={infoNotice}
                submitError={submitError}
                isSubmitting={isSubmitting}
                missingReason={missingReason}
                onEditCart={handleEditCart}
                onStartFreshCheckout={handleStartFreshCheckout}
              />
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
