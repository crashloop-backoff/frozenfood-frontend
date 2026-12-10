'use client';

import React, {
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  Calendar,
  Clock,
  CreditCard,
  Download,
  Info,
  Loader2,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { getErrorMessage } from '@/lib/utils';
import {
  MAX_REPORT_DAYS,
  PeriodPreset,
  buildDashboardExcelBuffer,
  computeKpiDelta,
  computePresetRange,
  computePreviousPeriod,
  diffDaysInclusive,
  formatMarginPersen,
  formatRentangTanggal,
  formatRupiahExact,
  formatRupiahKpi,
  getTodayWibYmd,
  isValidYmd,
  triggerExcelBlobDownload,
  type ExcelJsModule,
  type KpiDelta,
} from '@/lib/dashboard-report';
import type {
  LaporanPenjualanResponse,
  OmzetHarianResponse,
  ReportResponse,
} from '@/types/api';
import ExpiryAlertPanel from '@/components/admin/expiry-alert-panel';
import { AdminOrderMonitorCard } from '@/components/admin/admin-order-alert';
import { OmzetHarianChart } from '@/components/admin/omzet-harian-chart';
import { ToastStack, useToast } from '@/components/ui/toast-banner';

const PERIOD_CHIPS: { id: PeriodPreset; label: string }[] = [
  { id: 'hari-ini', label: 'Hari ini' },
  { id: '7-hari', label: '7 hari terakhir' },
  { id: 'bulan-ini', label: 'Bulan ini' },
  { id: 'bulan-lalu', label: 'Bulan lalu' },
  { id: 'kustom', label: 'Kustom' },
];

const noopSubscribe = () => () => {};

function useTodayWibYmd(): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => getTodayWibYmd(),
    () => null
  );
}

function isPeriodPreset(val: string | null): val is PeriodPreset {
  return (
    val === 'hari-ini' ||
    val === '7-hari' ||
    val === 'bulan-ini' ||
    val === 'bulan-lalu' ||
    val === 'kustom'
  );
}

function computeClampedTooltipPos(
  buttonEl: HTMLElement | null,
  preferredWidth: number
): {
  top: number;
  left: number;
  width: number;
  placement: 'top' | 'bottom';
} | null {
  if (!buttonEl || typeof window === 'undefined') return null;
  const rect = buttonEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 16;
  const width = Math.min(preferredWidth, Math.max(200, vw - pad * 2));
  const idealLeft = rect.left + rect.width / 2 - width / 2;
  const left = Math.max(pad, Math.min(idealLeft, vw - pad - width));
  const spaceBelow = vh - rect.bottom;
  const shouldFlipTop = spaceBelow < 190 && rect.top > 180;
  return {
    top: shouldFlipTop ? rect.top - 8 : rect.bottom + 8,
    left,
    width,
    placement: shouldFlipTop ? 'top' : 'bottom',
  };
}

function MetricInfoTooltip({
  label,
  title,
  text,
  onHero = false,
  preferredWidth = 256,
  triggerSize = 'sm',
}: {
  label: string;
  title?: string;
  text: string;
  onHero?: boolean;
  preferredWidth?: number;
  triggerSize?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    placement: 'top' | 'bottom';
  } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const suppressNextFocusOpenRef = useRef(false);
  const openedByHoverRef = useRef(false);
  const tooltipId = useId();

  const openWithPos = (viaHover: boolean) => {
    openedByHoverRef.current = viaHover;
    const nextPos = computeClampedTooltipPos(buttonRef.current, preferredWidth);
    setPos(nextPos);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const handleRepositionOrClose = () => {
      openedByHoverRef.current = false;
      setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleRepositionOrClose, true);
    window.addEventListener('resize', handleRepositionOrClose);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleRepositionOrClose, true);
      window.removeEventListener('resize', handleRepositionOrClose);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onPointerDown={() => {
          suppressNextFocusOpenRef.current = true;
        }}
        onClick={() => {
          if (open && openedByHoverRef.current) {
            openedByHoverRef.current = false;
            return;
          }
          if (open) {
            openedByHoverRef.current = false;
            setOpen(false);
          } else {
            openWithPos(false);
          }
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') {
            openWithPos(true);
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && openedByHoverRef.current) {
            openedByHoverRef.current = false;
            setOpen(false);
          }
        }}
        onFocus={() => {
          if (suppressNextFocusOpenRef.current) {
            suppressNextFocusOpenRef.current = false;
            return;
          }
          openWithPos(false);
        }}
        onBlur={() => {
          openedByHoverRef.current = false;
          setOpen(false);
        }}
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        className={`rounded-full inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
          triggerSize === 'md' ? 'w-8 h-8' : 'w-6 h-6'
        } ${
          onHero
            ? 'text-white/90 hover:text-white hover:bg-white/15 focus-visible:outline-white'
            : 'text-[#4B5068] hover:text-[#4737FF] hover:bg-[#E7EFFF] focus-visible:outline-[#4737FF]'
        }`}
      >
        <Info className={triggerSize === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      </button>

      {open && pos && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            width: pos.width,
            transform:
              pos.placement === 'top' ? 'translateY(-100%)' : undefined,
          }}
          className="rounded-xl bg-[#171725] text-white p-3.5 shadow-xl border border-white/10 z-[1100] text-left pointer-events-none"
        >
          {title && <p className="text-xs font-bold text-white mb-1">{title}</p>}
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-normal">
            {text}
          </p>
        </div>
      )}
    </div>
  );
}

function DeltaBadge({
  delta,
  onHero = false,
  tooltipText,
}: {
  delta: KpiDelta;
  onHero?: boolean;
  tooltipText?: string;
}) {
  if (delta.direction === 'none') {
    return (
      <span
        title={tooltipText}
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
          onHero
            ? 'bg-white/15 text-white/95'
            : 'bg-slate-100 text-[#4B5068]'
        }`}
      >
        -
      </span>
    );
  }

  if (delta.direction === 'up') {
    return (
      <span
        title={tooltipText}
        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
          onHero
            ? 'bg-white text-[#0F5132]'
            : 'bg-[#ECFDF5] text-[#0F5132]'
        }`}
      >
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{delta.label}</span>
      </span>
    );
  }

  if (delta.direction === 'down') {
    return (
      <span
        title={tooltipText}
        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
          onHero ? 'bg-white text-[#B91C1C]' : 'bg-red-50 text-[#B91C1C]'
        }`}
      >
        <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{delta.label}</span>
      </span>
    );
  }

  return (
    <span
      title={tooltipText}
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
        onHero ? 'bg-white/20 text-white' : 'bg-slate-100 text-[#4B5068]'
      }`}
    >
      {delta.label}
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-3 sm:space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div className="ff-card bg-white p-4 sm:p-5 h-36" />
          <div className="ff-card bg-white p-4 sm:p-5 h-36" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="ff-card bg-white p-4 sm:p-5 h-28" />
          <div className="ff-card bg-white p-4 sm:p-5 h-28" />
          <div className="ff-card bg-white p-4 sm:p-5 h-28 col-span-2 sm:col-span-1" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="ff-card bg-white p-5 sm:p-6 h-[320px] sm:h-[380px]" />
          <div className="ff-card bg-white p-5 h-28" />
        </div>
        <div className="lg:col-span-4">
          <div className="ff-card bg-white p-5 h-[440px]" />
        </div>
      </div>
    </div>
  );
}

function AdminDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const todayWibYmd = useTodayWibYmd();
  const { toasts, pushToast, dismissToast } = useToast();

  const [customDraft, setCustomDraft] = useState<{
    dari: string;
    sampai: string;
  } | null>(null);
  const [customPanelOpen, setCustomPanelOpen] = useState<boolean>(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState<boolean>(false);
  const [productSort, setProductSort] = useState<'omzet' | 'unit'>('omzet');
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);

  // Turunkan periode aktif dari query string URL + tanggal hari ini WIB (tanpa setState di useEffect)
  const resolvedPeriod = useMemo(() => {
    const rawPreset = searchParams.get('periode');
    const rawDari = searchParams.get('dari');
    const rawSampai = searchParams.get('sampai');

    const hasValidDates =
      isValidYmd(rawDari) &&
      isValidYmd(rawSampai) &&
      rawDari <= rawSampai &&
      diffDaysInclusive(rawDari, rawSampai) <= MAX_REPORT_DAYS;

    if (rawPreset === 'kustom' && hasValidDates) {
      return {
        preset: 'kustom' as PeriodPreset,
        dari: rawDari,
        sampai: rawSampai,
      };
    }

    if (isPeriodPreset(rawPreset) && rawPreset !== 'kustom') {
      if (hasValidDates) {
        return { preset: rawPreset, dari: rawDari, sampai: rawSampai };
      }
      if (todayWibYmd) {
        const range = computePresetRange(rawPreset, todayWibYmd);
        return { preset: rawPreset, ...range };
      }
      return null;
    }

    if (hasValidDates) {
      return {
        preset: 'kustom' as PeriodPreset,
        dari: rawDari,
        sampai: rawSampai,
      };
    }

    if (!todayWibYmd) return null;
    const defaultRange = computePresetRange('bulan-ini', todayWibYmd);
    return { preset: 'bulan-ini' as PeriodPreset, ...defaultRange };
  }, [searchParams, todayWibYmd]);

  const activePreset: PeriodPreset = customPanelOpen
    ? 'kustom'
    : (resolvedPeriod?.preset ?? 'bulan-ini');
  const showCustomInputs = activePreset === 'kustom';

  const currentRange = useMemo(
    () =>
      resolvedPeriod
        ? { dari: resolvedPeriod.dari, sampai: resolvedPeriod.sampai }
        : null,
    [resolvedPeriod]
  );

  const previousRange = useMemo(() => {
    if (!currentRange) return null;
    return computePreviousPeriod(currentRange.dari, currentRange.sampai);
  }, [currentRange]);

  const draftDari = customDraft?.dari ?? currentRange?.dari ?? '';
  const draftSampai = customDraft?.sampai ?? currentRange?.sampai ?? '';

  const updateUrlPeriod = (
    preset: PeriodPreset,
    dari: string,
    sampai: string
  ) => {
    const params = new URLSearchParams();
    params.set('periode', preset);
    params.set('dari', dari);
    params.set('sampai', sampai);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleSelectChip = (preset: PeriodPreset) => {
    setDateError(null);
    if (preset === 'kustom') {
      setCustomDraft(
        currentRange
          ? { dari: currentRange.dari, sampai: currentRange.sampai }
          : null
      );
      setCustomPanelOpen(true);
      return;
    }

    setCustomPanelOpen(false);
    setCustomDraft(null);
    const refToday = todayWibYmd || getTodayWibYmd();
    const nextRange = computePresetRange(preset, refToday);
    updateUrlPeriod(preset, nextRange.dari, nextRange.sampai);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setDateError(null);

    if (!isValidYmd(draftDari) || !isValidYmd(draftSampai)) {
      setDateError('Tanggal awal dan tanggal akhir wajib diisi dengan benar.');
      return;
    }
    if (draftDari > draftSampai) {
      setDateError(
        'Tanggal awal tidak boleh lebih baru daripada tanggal akhir.'
      );
      return;
    }
    const spanDays = diffDaysInclusive(draftDari, draftSampai);
    if (spanDays > MAX_REPORT_DAYS) {
      setDateError(
        `Rentang tanggal maksimal ${MAX_REPORT_DAYS} hari (dipilih ${spanDays} hari).`
      );
      return;
    }

    setCustomPanelOpen(false);
    setCustomDraft(null);
    updateUrlPeriod('kustom', draftDari, draftSampai);
  };

  // 1. Ringkasan Omzet & Laba Kotor Periode Terpilih
  const {
    data: omzetReport,
    isLoading: isLoadingOmzet,
    isFetching: isFetchingOmzet,
    isError: isErrorOmzet,
    error: errorOmzet,
    refetch: refetchOmzet,
  } = useQuery<ReportResponse>({
    queryKey: ['report-omzet', currentRange?.dari, currentRange?.sampai],
    queryFn: async () => {
      const res = await api.get<ReportResponse>('/api/reports/omzet', {
        params: {
          mulai: currentRange?.dari,
          akhir: currentRange?.sampai,
        },
      });
      return res.data;
    },
    enabled: Boolean(currentRange?.dari && currentRange?.sampai),
  });

  // 2. Ringkasan Penjualan & Produk Terlaris Periode Terpilih
  const {
    data: salesReport,
    isLoading: isLoadingSales,
    isFetching: isFetchingSales,
    isError: isErrorSales,
    error: errorSales,
    refetch: refetchSales,
  } = useQuery<LaporanPenjualanResponse>({
    queryKey: ['report-penjualan', currentRange?.dari, currentRange?.sampai],
    queryFn: async () => {
      const res = await api.get<LaporanPenjualanResponse>(
        '/api/reports/penjualan',
        {
          params: {
            mulai: currentRange?.dari,
            akhir: currentRange?.sampai,
          },
        }
      );
      return res.data;
    },
    enabled: Boolean(currentRange?.dari && currentRange?.sampai),
  });

  // 3. Ringkasan Omzet & Laba Kotor Periode Sebelumnya (panjang sama)
  const { data: prevOmzetReport, refetch: refetchPrevOmzet } =
    useQuery<ReportResponse>({
      queryKey: ['report-omzet', previousRange?.dari, previousRange?.sampai],
      queryFn: async () => {
        const res = await api.get<ReportResponse>('/api/reports/omzet', {
          params: {
            mulai: previousRange?.dari,
            akhir: previousRange?.sampai,
          },
        });
        return res.data;
      },
      enabled: Boolean(previousRange?.dari && previousRange?.sampai),
      retry: false,
    });

  // 4. Ringkasan Penjualan Periode Sebelumnya (untuk delta Unit terjual)
  const { data: prevSalesReport, refetch: refetchPrevSales } =
    useQuery<LaporanPenjualanResponse>({
      queryKey: [
        'report-penjualan',
        previousRange?.dari,
        previousRange?.sampai,
      ],
      queryFn: async () => {
        const res = await api.get<LaporanPenjualanResponse>(
          '/api/reports/penjualan',
          {
            params: {
              mulai: previousRange?.dari,
              akhir: previousRange?.sampai,
            },
          }
        );
        return res.data;
      },
      enabled: Boolean(previousRange?.dari && previousRange?.sampai),
      retry: false,
    });

  // 5. Tren Omzet & Laba Kotor Harian Periode Terpilih
  const {
    data: dailyReport,
    isLoading: isLoadingDaily,
    isFetching: isFetchingDaily,
    isError: isErrorDaily,
    error: errorDaily,
    refetch: refetchDaily,
  } = useQuery<OmzetHarianResponse>({
    queryKey: [
      'report-omzet-harian',
      currentRange?.dari,
      currentRange?.sampai,
    ],
    queryFn: async () => {
      const res = await api.get<OmzetHarianResponse>(
        '/api/reports/omzet-harian',
        {
          params: {
            dari: currentRange?.dari,
            sampai: currentRange?.sampai,
          },
        }
      );
      return res.data;
    },
    enabled: Boolean(currentRange?.dari && currentRange?.sampai),
  });

  // 6. Tren Harian Periode Sebelumnya (opsional saat toggle pembanding aktif)
  const {
    data: prevDailyReport,
    isFetching: isFetchingPrevDaily,
    refetch: refetchPrevDaily,
  } = useQuery<OmzetHarianResponse>({
    queryKey: [
      'report-omzet-harian',
      previousRange?.dari,
      previousRange?.sampai,
    ],
    queryFn: async () => {
      const res = await api.get<OmzetHarianResponse>(
        '/api/reports/omzet-harian',
        {
          params: {
            dari: previousRange?.dari,
            sampai: previousRange?.sampai,
          },
        }
      );
      return res.data;
    },
    enabled:
      showComparison && Boolean(previousRange?.dari && previousRange?.sampai),
    retry: false,
  });

  const handleRefreshAll = () => {
    refetchOmzet();
    refetchSales();
    refetchPrevOmzet();
    refetchPrevSales();
    refetchDaily();
    if (showComparison) {
      refetchPrevDaily();
    }
    queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] });
  };

  const isLoadingCore = !currentRange || isLoadingOmzet || isLoadingSales;
  const isErrorCore = isErrorOmzet || isErrorSales;
  const isAnyFetching = isFetchingOmzet || isFetchingSales || isFetchingDaily;

  const isPeriodEmpty =
    !isLoadingCore &&
    !isErrorCore &&
    (omzetReport?.totalOmzet ?? 0) === 0 &&
    (omzetReport?.jumlahTransaksiLunas ?? 0) === 0;

  const periodeLabel = currentRange
    ? formatRentangTanggal(currentRange.dari, currentRange.sampai)
    : '';
  const prevPeriodeLabel = previousRange
    ? formatRentangTanggal(previousRange.dari, previousRange.sampai)
    : '';

  // KPI & Delta
  const omzetKpi = formatRupiahKpi(omzetReport?.totalOmzet ?? 0);
  const labaKotorVal = omzetReport?.labaKotor ?? 0;
  const labaKpi = formatRupiahKpi(labaKotorVal);
  const marginPersenVal = omzetReport?.marginPersen ?? null;
  const jumlahItemTanpaModal = omzetReport?.jumlahItemTanpaModal ?? 0;
  const isModalEstimasi = Boolean(omzetReport?.modalEstimasi);
  const hasModalWarning = isModalEstimasi || jumlahItemTanpaModal > 0;
  const avgKpi = formatRupiahKpi(omzetReport?.rataRataTransaksi ?? 0);

  const deltaOmzet = computeKpiDelta(
    omzetReport?.totalOmzet,
    prevOmzetReport?.totalOmzet
  );
  const deltaLaba = computeKpiDelta(
    omzetReport?.labaKotor,
    prevOmzetReport?.labaKotor
  );
  const deltaTransaksi = computeKpiDelta(
    omzetReport?.jumlahTransaksiLunas,
    prevOmzetReport?.jumlahTransaksiLunas
  );
  const deltaRataRata = computeKpiDelta(
    omzetReport?.rataRataTransaksi,
    prevOmzetReport?.rataRataTransaksi
  );
  const deltaUnit = computeKpiDelta(
    salesReport?.totalUnitTerjual,
    prevSalesReport?.totalUnitTerjual
  );

  // Komposisi B2C vs B2B
  const b2cRevenue = omzetReport?.totalOmzetB2C ?? 0;
  const b2bRevenue = omzetReport?.totalOmzetB2B ?? 0;
  const channelTotal = b2cRevenue + b2bRevenue;
  const hasBothChannels = b2cRevenue > 0 && b2bRevenue > 0;
  const b2cPct =
    channelTotal > 0 ? Math.round((b2cRevenue / channelTotal) * 100) : 0;
  const b2bPct = channelTotal > 0 ? 100 - b2cPct : 0;

  // Pesanan belum lunas (selisih pesanan masuk dengan transaksi lunas)
  const jumlahPesananMasuk = salesReport?.jumlahPesanan ?? 0;
  const jumlahTransaksiLunas = omzetReport?.jumlahTransaksiLunas ?? 0;
  const unpaidOrdersCount = Math.max(
    0,
    jumlahPesananMasuk - jumlahTransaksiLunas
  );

  // Produk terlaris Top 5 dengan urutan Omzet | Unit
  const sortedTopProducts = useMemo(() => {
    const raw = salesReport?.produkTerlaris ?? [];
    const copied = [...raw];
    copied.sort((a, b) => {
      if (productSort === 'omzet') {
        if (b.totalPenjualan !== a.totalPenjualan) {
          return b.totalPenjualan - a.totalPenjualan;
        }
        return b.totalUnitTerjual - a.totalUnitTerjual;
      }
      if (b.totalUnitTerjual !== a.totalUnitTerjual) {
        return b.totalUnitTerjual - a.totalUnitTerjual;
      }
      return b.totalPenjualan - a.totalPenjualan;
    });
    return copied.slice(0, 5);
  }, [salesReport, productSort]);

  const maxProductMetric = useMemo(() => {
    if (sortedTopProducts.length === 0) return 1;
    return Math.max(
      1,
      ...sortedTopProducts.map((p) =>
        productSort === 'omzet' ? p.totalPenjualan : p.totalUnitTerjual
      )
    );
  }, [sortedTopProducts, productSort]);

  const canExportExcel = Boolean(
    !isLoadingCore &&
      !isErrorCore &&
      currentRange &&
      omzetReport &&
      salesReport &&
      !isExportingExcel
  );

  const handleExportExcel = async () => {
    if (!currentRange || !omzetReport || !salesReport || isExportingExcel) {
      return;
    }

    setIsExportingExcel(true);
    try {
      const excelModule = (await import('exceljs')) as ExcelJsModule & {
        default?: ExcelJsModule;
      };
      const ExcelJS = excelModule.default ?? excelModule;

      const buffer = await buildDashboardExcelBuffer(ExcelJS, {
        dari: currentRange.dari,
        sampai: currentRange.sampai,
        omzet: omzetReport,
        sales: salesReport,
        harian: dailyReport?.harian ?? [],
        topProducts: sortedTopProducts,
      });

      triggerExcelBlobDownload(buffer, currentRange.dari, currentRange.sampai);
    } catch (err) {
      pushToast(
        'error',
        getErrorMessage(
          err,
          'Gagal mengekspor laporan ke Excel. Silakan coba lagi.'
        ),
        'Ekspor Excel gagal'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div>
      {/* Header: Judul, Info Cara Perhitungan, Kontrol Ekspor Excel/Muat Ulang */}
      <header className="flex flex-col gap-5 mb-5">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725]">
                Laporan &amp; Omzet
              </h1>

              {/* Info Tooltip "Cara perhitungan" */}
              <MetricInfoTooltip
                label="Cara perhitungan"
                title="Cara perhitungan"
                text="Omzet dihitung dari pesanan berstatus lunas pada periode terpilih (termasuk ongkir bila tercatat pada pembayaran). Laba kotor dihitung dari penjualan barang tanpa ongkir dikurangi harga modal."
                preferredWidth={296}
                triggerSize="md"
              />
            </div>

            {periodeLabel && (
              <p className="text-sm text-[#4B5068] mt-1 font-medium">
                Periode:{' '}
                <strong className="text-[#171725]">{periodeLabel}</strong>
              </p>
            )}
          </div>

          {/* Kontrol Header Kanan */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!canExportExcel}
              aria-busy={isExportingExcel}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-50 text-[#171725] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-2xs"
            >
              {isExportingExcel ? (
                <Loader2 className="w-3.5 h-3.5 text-[#4737FF] animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#4737FF]" />
              )}
              <span>
                {isExportingExcel ? 'Menyiapkan Excel...' : 'Ekspor Excel'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isAnyFetching}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-2xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#4737FF] ${
                  isAnyFetching ? 'animate-spin' : ''
                }`}
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Kartu Status Pantauan Pesanan Masuk Real-Time */}
        <AdminOrderMonitorCard showDeliveriesLink className="mb-0" />

        {/* Pemilih Periode Berbentuk Chip */}
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label="Pilih periode laporan"
            className="flex flex-wrap items-center gap-2"
          >
            {PERIOD_CHIPS.map((chip) => {
              const isSelected = activePreset === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectChip(chip.id)}
                  className={`px-3.5 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs shadow-[#4737FF]/25'
                      : 'bg-white border-[#E6E8F0] text-[#171725] hover:border-[#4737FF]/50 hover:bg-[#F8FAFF]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Dua Input Tanggal Hanya Saat Kustom */}
          {showCustomInputs && (
            <form
              onSubmit={handleApplyCustom}
              className="ff-card bg-white p-4 flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div>
                  <label
                    htmlFor="dashboard-dari"
                    className="block text-xs font-semibold text-[#171725] mb-1.5"
                  >
                    Tanggal mulai
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#5F6479] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="dashboard-dari"
                      type="date"
                      value={draftDari}
                      onChange={(e) =>
                        setCustomDraft({
                          dari: e.target.value,
                          sampai: draftSampai,
                        })
                      }
                      className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-9 pr-3 py-2 text-base sm:text-sm text-[#171725] focus:border-[#4737FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dashboard-sampai"
                    className="block text-xs font-semibold text-[#171725] mb-1.5"
                  >
                    Tanggal akhir
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#5F6479] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="dashboard-sampai"
                      type="date"
                      value={draftSampai}
                      onChange={(e) =>
                        setCustomDraft({
                          dari: draftDari,
                          sampai: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-9 pr-3 py-2 text-base sm:text-sm text-[#171725] focus:border-[#4737FF] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all cursor-pointer shrink-0"
              >
                Terapkan
              </button>
            </form>
          )}

          {dateError && (
            <p role="alert" className="text-sm font-medium text-[#B91C1C]">
              {dateError}
            </p>
          )}
        </div>
      </header>

        {/* 1. KONDISI LOADING (Skeleton) */}
        {isLoadingCore && <DashboardSkeleton />}

        {/* 2. KONDISI ERROR */}
        {!isLoadingCore && isErrorCore && (
          <div
            role="alert"
            className="ff-card p-6 sm:p-8 bg-white border border-[#E5484D]/30 text-center max-w-lg mx-auto my-8 space-y-3"
          >
            <AlertCircle className="w-10 h-10 text-[#E5484D] mx-auto" />
            <h2 className="font-heading text-lg font-bold text-[#171725]">
              Gagal memuat laporan omzet
            </h2>
            <p className="text-sm text-[#4B5068]">
              {getErrorMessage(
                errorOmzet || errorSales,
                'Tidak dapat memuat laporan saat ini. Pastikan koneksi lancar dan sesi admin masih aktif.'
              )}
            </p>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Coba lagi</span>
            </button>
          </div>
        )}

        {/* 3. KONDISI DATA TERSEDIA */}
        {!isLoadingCore && !isErrorCore && omzetReport && salesReport && (
          <div className="space-y-6">
            {/* Banner Kuning Peringatan Modal Belum Lengkap / Estimasi */}
            {!isPeriodEmpty && hasModalWarning && (
              <div
                role="status"
                className="rounded-2xl bg-orange-50/80 border border-orange-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#F75C03] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[#9A3412]">
                      {jumlahItemTanpaModal > 0
                        ? `${jumlahItemTanpaModal} item belum punya harga modal sehingga laba belum akurat`
                        : 'Sebagian transaksi lama menggunakan harga modal produk saat ini sebagai estimasi'}
                    </p>
                    <p className="text-sm text-[#9A3412]">
                      {jumlahItemTanpaModal > 0
                        ? 'Item tanpa modal dikecualikan dari perhitungan laba kotor.'
                        : 'Transaksi baru akan menyimpan salinan harga modal secara otomatis.'}
                      {jumlahItemTanpaModal > 0 && isModalEstimasi
                        ? ' Sebagian item lama lainnya memakai harga modal produk saat ini (estimasi).'
                        : ''}
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/products?tab=katalog&filter=no-modal"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 shrink-0 self-start sm:self-auto transition-all"
                >
                  <span>Atur harga modal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {/* Empty State Periode Tanpa Transaksi */}
            {isPeriodEmpty && (
              <div
                role="status"
                className="rounded-2xl bg-orange-50/80 border border-orange-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-[#F75C03] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#171725]">
                      Belum ada transaksi pada periode ini
                    </p>
                    <p className="text-sm text-[#4B5068] mt-0.5">
                      Coba ubah periode ke rentang lain untuk melihat pergerakan
                      omzet, laba kotor, dan penjualan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activePreset !== 'bulan-ini' && (
                    <button
                      type="button"
                      onClick={() => handleSelectChip('bulan-ini')}
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-xs font-bold text-[#171725] cursor-pointer"
                    >
                      Lihat Bulan ini
                    </button>
                  )}
                  {activePreset !== 'bulan-lalu' && (
                    <button
                      type="button"
                      onClick={() => handleSelectChip('bulan-lalu')}
                      className="px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-xs font-semibold text-white shadow-sm shadow-[#F75C03]/25 cursor-pointer"
                    >
                      Lihat Bulan lalu
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Baris KPI (5 Kartu dalam 2 Baris Rapi: 2 Finansial Utama + 3 Operasional) */}
            <section
              aria-label="Ringkasan metrik utama"
              className="space-y-3 sm:space-y-4"
            >
              {/* Baris 1: Omzet (penjualan) + Laba kotor */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {/* KPI 1: Omzet (penjualan) */}
                <div className="rounded-2xl ff-hero-gradient text-white p-3.5 sm:p-5 shadow-md shadow-[#4737FF]/20 flex flex-col justify-between gap-3 min-w-0">
                  <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-white/95 truncate">
                        Omzet (penjualan)
                      </span>
                      <MetricInfoTooltip
                        label="Penjelasan Omzet (penjualan)"
                        text="Total penjualan dari pesanan lunas, belum dikurangi modal. Termasuk ongkir bila tercatat pada pembayaran."
                        onHero
                      />
                    </div>
                    <div className="w-8 h-8 rounded-xl bg-white/15 hidden sm:flex items-center justify-center shrink-0">
                      <TrendingUp className="w-4 h-4 text-[#FFB36B]" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p
                      title={omzetKpi.isCompacted ? omzetKpi.full : undefined}
                      className={`font-heading text-lg sm:text-2xl lg:text-3xl font-extrabold tabular-nums break-words ${
                        omzetKpi.isCompacted
                          ? 'underline decoration-dotted decoration-white/60 underline-offset-4 cursor-help'
                          : ''
                      }`}
                    >
                      {omzetKpi.display}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                      <DeltaBadge
                        delta={deltaOmzet}
                        onHero
                        tooltipText={
                          prevOmzetReport
                            ? `Periode sebelumnya (${prevPeriodeLabel}): ${formatRupiahExact(prevOmzetReport.totalOmzet)}`
                            : undefined
                        }
                      />
                      <span className="text-xs text-white/80">
                        vs sebelumnya
                      </span>
                      <span className="text-xs text-white/75 hidden sm:inline">
                        • Termasuk ongkir
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPI 2: Laba kotor */}
                <div
                  className={`ff-card p-3.5 sm:p-5 flex flex-col justify-between gap-3 min-w-0 ${
                    labaKotorVal < 0
                      ? 'bg-[#FEF2F2] border-[#FECACA]'
                      : 'bg-white border-[#159A68]/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-[#171725]">
                        Laba kotor
                      </span>
                      <MetricInfoTooltip
                        label="Penjelasan Laba kotor"
                        text="Penjualan dikurangi modal barang yang terjual. Belum termasuk biaya operasional."
                      />
                      {!isPeriodEmpty && hasModalWarning && (
                        <span
                          title={
                            jumlahItemTanpaModal > 0
                              ? `${jumlahItemTanpaModal} item tanpa modal dikecualikan dari laba kotor`
                              : 'Sebagian item memakai harga modal produk saat ini sebagai estimasi'
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-[#C2410C] text-xs font-bold"
                        >
                          <Info className="w-3 h-3" aria-hidden="true" />
                          <span>Estimasi</span>
                        </span>
                      )}
                    </div>
                    <div
                      className={`w-8 h-8 rounded-xl hidden sm:flex items-center justify-center shrink-0 ${
                        labaKotorVal < 0
                          ? 'bg-red-100 text-[#E5484D]'
                          : 'bg-emerald-50 text-[#159A68]'
                      }`}
                    >
                      <Wallet className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <p
                        title={labaKpi.isCompacted ? labaKpi.full : undefined}
                        className={`font-heading text-lg sm:text-2xl lg:text-3xl font-extrabold tabular-nums break-words ${
                          labaKotorVal < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#0F5132]'
                        } ${
                          labaKpi.isCompacted
                            ? 'underline decoration-dotted underline-offset-4 cursor-help'
                            : ''
                        }`}
                      >
                        {labaKpi.display}
                      </p>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums ${
                          marginPersenVal === null
                            ? 'bg-slate-100 text-[#4B5068]'
                            : marginPersenVal < 0
                              ? 'bg-red-100 text-[#B91C1C]'
                              : marginPersenVal < 10
                                ? 'bg-orange-100 text-[#C2410C]'
                                : 'bg-[#ECFDF5] text-[#0F5132]'
                        }`}
                      >
                        Margin {formatMarginPersen(marginPersenVal)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                      <DeltaBadge
                        delta={deltaLaba}
                        tooltipText={
                          prevOmzetReport &&
                          typeof prevOmzetReport.labaKotor === 'number'
                            ? `Periode sebelumnya (${prevPeriodeLabel}): ${formatRupiahExact(prevOmzetReport.labaKotor)}`
                            : undefined
                        }
                      />
                      <span className="text-xs text-[#5F6479]">
                        vs sebelumnya
                      </span>
                      <span className="text-xs text-[#5F6479] hidden sm:inline">
                        • Tanpa ongkir
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Baris 2: Transaksi lunas, Rata-rata per transaksi, Unit terjual */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {/* KPI 3: Transaksi lunas */}
                <div className="ff-card bg-white p-4 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#4B5068]">
                      Transaksi lunas
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-[#E7EFFF] text-[#4737FF] hidden sm:flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="font-heading text-lg sm:text-2xl font-extrabold text-[#171725] tabular-nums">
                      {omzetReport.jumlahTransaksiLunas.toLocaleString('id-ID')}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <DeltaBadge
                        delta={deltaTransaksi}
                        tooltipText={
                          prevOmzetReport
                            ? `Periode sebelumnya (${prevPeriodeLabel}): ${prevOmzetReport.jumlahTransaksiLunas.toLocaleString('id-ID')} transaksi`
                            : undefined
                        }
                      />
                      <span className="text-xs text-[#5F6479]">
                        vs sebelumnya
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPI 4: Rata-rata per transaksi */}
                <div className="ff-card bg-white p-4 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#4B5068]">
                      Rata-rata per transaksi
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-[#E7EFFF] text-[#4737FF] hidden sm:flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p
                      title={avgKpi.isCompacted ? avgKpi.full : undefined}
                      className={`font-heading text-lg sm:text-2xl font-extrabold text-[#171725] tabular-nums break-words ${
                        avgKpi.isCompacted
                          ? 'underline decoration-dotted decoration-[#5F6479] underline-offset-4 cursor-help'
                          : ''
                      }`}
                    >
                      {avgKpi.display}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <DeltaBadge
                        delta={deltaRataRata}
                        tooltipText={
                          prevOmzetReport
                            ? `Periode sebelumnya (${prevPeriodeLabel}): ${formatRupiahExact(prevOmzetReport.rataRataTransaksi)}`
                            : undefined
                        }
                      />
                      <span className="text-xs text-[#5F6479]">
                        vs sebelumnya
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPI 5: Unit terjual */}
                <div className="ff-card bg-white p-4 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0 col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#4B5068]">
                      Unit terjual
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-[#FFEDD5] text-[#F75C03] hidden sm:flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="font-heading text-lg sm:text-2xl font-extrabold text-[#171725] tabular-nums">
                      {salesReport.totalUnitTerjual.toLocaleString('id-ID')}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <DeltaBadge
                        delta={deltaUnit}
                        tooltipText={
                          prevSalesReport
                            ? `Periode sebelumnya (${prevPeriodeLabel}): ${prevSalesReport.totalUnitTerjual.toLocaleString('id-ID')} unit`
                            : undefined
                        }
                      />
                      <span className="text-xs text-[#5F6479]">
                        vs sebelumnya
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Baris Utama: Grafik Tren, Komposisi Kanal & Produk Terlaris (Kiri) + Perlu Tindakan (Kanan) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Kolom Kiri */}
              <div className="lg:col-span-8 space-y-6">
                {/* Grafik Tren Harian (Penjualan | Laba kotor) */}
                <div className="ff-card bg-white p-4 sm:p-6">
                  {isLoadingDaily ? (
                    <div className="space-y-4 animate-pulse">
                      <div className="flex justify-between gap-4">
                        <div className="h-6 w-44 rounded-lg bg-slate-100" />
                        <div className="h-8 w-52 rounded-xl bg-slate-100" />
                      </div>
                      <div className="h-[220px] sm:h-[280px] rounded-xl bg-slate-100" />
                    </div>
                  ) : isErrorDaily ? (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 p-5 text-center space-y-2.5"
                    >
                      <AlertCircle className="w-7 h-7 text-[#E5484D] mx-auto" />
                      <p className="text-sm font-bold text-[#171725]">
                        Gagal memuat grafik omzet harian
                      </p>
                      <p className="text-sm text-[#4B5068]">
                        {getErrorMessage(
                          errorDaily,
                          'Data tren harian tidak dapat diambil saat ini.'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchDaily()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4737FF] text-white text-xs font-bold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Coba lagi</span>
                      </button>
                    </div>
                  ) : (
                    <OmzetHarianChart
                      harian={dailyReport?.harian ?? []}
                      prevHarian={prevDailyReport?.harian}
                      showComparison={showComparison}
                      onToggleComparison={() =>
                        setShowComparison((prev) => !prev)
                      }
                      isLoadingComparison={
                        showComparison && isFetchingPrevDaily
                      }
                      periodeLabel={periodeLabel}
                      prevPeriodeLabel={prevPeriodeLabel}
                    />
                  )}
                </div>

                {/* Komposisi B2C vs B2B */}
                <div className="ff-card bg-white p-4 sm:p-5 space-y-3">
                  <h2 className="font-heading text-base font-extrabold text-[#171725]">
                    Komposisi kanal penjualan
                  </h2>

                  {hasBothChannels ? (
                    <div className="space-y-3">
                      <div
                        className="w-full h-3.5 rounded-full bg-[#F1F3F8] overflow-hidden flex"
                        role="img"
                        aria-label={`Komposisi omzet: ${b2cPct}% pelanggan ritel (B2C) dan ${b2bPct}% mitra grosir (B2B)`}
                      >
                        <div
                          className="h-full bg-[#4737FF] transition-all duration-300"
                          style={{ width: `${b2cPct}%` }}
                        />
                        <div
                          className="h-full bg-[#F75C03] transition-all duration-300"
                          style={{ width: `${b2bPct}%` }}
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-xs bg-[#4737FF] shrink-0" />
                          <span className="text-[#4B5068]">
                            Pelanggan ritel (B2C):
                          </span>
                          <strong className="text-[#171725] tabular-nums">
                            {formatRupiahExact(b2cRevenue)} ({b2cPct}%)
                          </strong>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-xs bg-[#F75C03] shrink-0" />
                          <span className="text-[#4B5068]">
                            Mitra grosir (B2B):
                          </span>
                          <strong className="text-[#171725] tabular-nums">
                            {formatRupiahExact(b2bRevenue)} ({b2bPct}%)
                          </strong>
                        </div>
                      </div>
                    </div>
                  ) : b2cRevenue > 0 ? (
                    <p className="text-sm text-[#171725] font-medium">
                      100% dari pelanggan ritel (B2C)
                      <span className="text-[#4B5068] font-normal">
                        {' '}
                        • {formatRupiahExact(b2cRevenue)}
                      </span>
                    </p>
                  ) : b2bRevenue > 0 ? (
                    <p className="text-sm text-[#171725] font-medium">
                      100% dari mitra grosir (B2B)
                      <span className="text-[#4B5068] font-normal">
                        {' '}
                        • {formatRupiahExact(b2bRevenue)}
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-[#5F6479]">
                      Belum ada transaksi lunas untuk menampilkan komposisi
                      kanal pada periode ini.
                    </p>
                  )}
                </div>

                {/* Produk Terlaris (Top 5) + Kolom Laba & Margin % */}
                <div className="ff-card bg-white p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E8F0]">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                          Produk terlaris
                        </h2>
                        <p className="text-sm text-[#4B5068]">
                          5 produk teratas pada periode {periodeLabel}
                        </p>
                      </div>
                    </div>

                    {/* Toggle Urut: omzet | unit */}
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span className="text-xs font-semibold text-[#4B5068]">
                        Urut:
                      </span>
                      <div
                        role="group"
                        aria-label="Urutkan produk terlaris"
                        className="inline-flex rounded-xl bg-[#F1F3F8] p-1 border border-[#E6E8F0]"
                      >
                        <button
                          type="button"
                          aria-pressed={productSort === 'omzet'}
                          onClick={() => setProductSort('omzet')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            productSort === 'omzet'
                              ? 'bg-white text-[#4737FF] shadow-2xs'
                              : 'text-[#4B5068] hover:text-[#171725]'
                          }`}
                        >
                          Omzet
                        </button>
                        <button
                          type="button"
                          aria-pressed={productSort === 'unit'}
                          onClick={() => setProductSort('unit')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            productSort === 'unit'
                              ? 'bg-white text-[#4737FF] shadow-2xs'
                              : 'text-[#4B5068] hover:text-[#171725]'
                          }`}
                        >
                          Unit
                        </button>
                      </div>
                    </div>
                  </div>

                  {sortedTopProducts.length === 0 ? (
                    <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center space-y-1.5">
                      <Package className="w-8 h-8 text-[#ACA5FF] mx-auto" />
                      <p className="text-sm font-bold text-[#171725]">
                        Belum ada transaksi pada periode ini
                      </p>
                      <p className="text-sm text-[#4B5068]">
                        Coba pilih rentang periode lain untuk melihat produk
                        terlaris.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto -mx-4 sm:mx-0">
                      <div className="inline-block min-w-full align-middle px-4 sm:px-0">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#E6E8F0] text-xs font-bold text-[#4B5068]">
                              <th className="py-2.5 pr-1.5 sm:pr-3 w-8 sm:w-16">
                                <span className="sr-only sm:not-sr-only">
                                  Peringkat
                                </span>
                                <span aria-hidden="true" className="sm:hidden">
                                  No.
                                </span>
                              </th>
                              <th className="py-2.5 px-1.5 sm:px-3">Produk</th>
                              <th className="py-2.5 px-1.5 sm:px-3 text-right whitespace-nowrap hidden sm:table-cell">
                                Unit
                              </th>
                              <th className="py-2.5 px-1.5 sm:px-3 text-right whitespace-nowrap">
                                Omzet
                              </th>
                              <th className="py-2.5 px-1.5 sm:px-3 text-right whitespace-nowrap hidden sm:table-cell">
                                Laba
                              </th>
                              <th className="py-2.5 pl-1.5 sm:pl-3 text-right whitespace-nowrap">
                                Margin %
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E6E8F0] text-sm">
                            {sortedTopProducts.map((item, idx) => {
                              const metricVal =
                                productSort === 'omzet'
                                  ? item.totalPenjualan
                                  : item.totalUnitTerjual;
                              const barWidth = Math.max(
                                6,
                                Math.round(
                                  (metricVal / maxProductMetric) * 100
                                )
                              );
                              const hasLaba =
                                typeof item.labaKotor === 'number' &&
                                Number.isFinite(item.labaKotor);
                              const hasMargin =
                                typeof item.marginPersen === 'number' &&
                                Number.isFinite(item.marginPersen);
                              const isNegativeMargin =
                                hasMargin && (item.marginPersen as number) < 0;
                              const isLowMargin =
                                hasMargin &&
                                !isNegativeMargin &&
                                (item.marginPersen as number) < 10;

                              return (
                                <tr
                                  key={item.idProduk}
                                  className="hover:bg-[#F8FAFF] transition-colors"
                                >
                                  <td className="py-3 pr-2 sm:pr-3 align-top">
                                    <span
                                      className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-xs font-extrabold tabular-nums ${
                                        idx === 0
                                          ? 'bg-[#4737FF] text-white'
                                          : idx === 1
                                            ? 'bg-[#C2410C] text-white'
                                            : idx === 2
                                              ? 'bg-[#E7EFFF] text-[#4737FF]'
                                              : 'bg-[#F1F3F8] text-[#4B5068]'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-3 px-1.5 sm:px-3 sm:min-w-[160px]">
                                    <p className="font-bold text-[#171725] leading-snug break-words">
                                      {item.namaProduk}
                                    </p>
                                    <div className="w-full max-w-xs h-1.5 sm:h-2 rounded-full bg-[#F1F3F8] mt-1.5 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                          idx === 0
                                            ? 'bg-[#4737FF]'
                                            : 'bg-[#F75C03]'
                                        }`}
                                        style={{ width: `${barWidth}%` }}
                                      />
                                    </div>
                                    {/* Tampilkan unit & laba ringkas di bawah nama pada layar < sm agar semua kolom muat 375px tanpa terpotong */}
                                    <p className="text-xs text-[#4B5068] mt-1 sm:hidden tabular-nums">
                                      <span>
                                        {item.totalUnitTerjual.toLocaleString(
                                          'id-ID'
                                        )}{' '}
                                        unit
                                      </span>
                                      <span className="mx-1">•</span>
                                      <span>Laba </span>
                                      <strong
                                        className={
                                          hasLaba &&
                                          (item.labaKotor as number) < 0
                                            ? 'text-[#B91C1C]'
                                            : hasLaba
                                              ? 'text-[#0F5132]'
                                              : 'text-[#4B5068]'
                                        }
                                      >
                                        {hasLaba
                                          ? formatRupiahExact(
                                              item.labaKotor as number
                                            )
                                          : '-'}
                                      </strong>
                                    </p>
                                  </td>
                                  <td className="py-3 px-1.5 sm:px-3 font-semibold text-[#171725] text-right tabular-nums whitespace-nowrap align-top hidden sm:table-cell">
                                    {item.totalUnitTerjual.toLocaleString(
                                      'id-ID'
                                    )}
                                    <span className="hidden md:inline">
                                      {' '}
                                      unit
                                    </span>
                                  </td>
                                  <td className="py-3 px-1.5 sm:px-3 font-bold text-[#171725] text-right tabular-nums whitespace-nowrap align-top">
                                    {formatRupiahExact(item.totalPenjualan)}
                                  </td>
                                  <td
                                    className={`py-3 px-1.5 sm:px-3 font-bold text-right tabular-nums whitespace-nowrap align-top hidden sm:table-cell ${
                                      hasLaba && (item.labaKotor as number) < 0
                                        ? 'text-[#B91C1C]'
                                        : hasLaba
                                          ? 'text-[#0F5132]'
                                          : 'text-[#4B5068]'
                                    }`}
                                  >
                                    {hasLaba
                                      ? formatRupiahExact(
                                          item.labaKotor as number
                                        )
                                      : '-'}
                                  </td>
                                  <td className="py-3 pl-1.5 sm:pl-3 text-right whitespace-nowrap align-top">
                                    {hasMargin ? (
                                      <span
                                        title={
                                          isNegativeMargin
                                            ? 'Peringatan: margin negatif (harga jual di bawah modal)'
                                            : isLowMargin
                                              ? 'Peringatan: margin tipis (< 10%)'
                                              : undefined
                                        }
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                                          isNegativeMargin
                                            ? 'bg-red-50 text-[#B91C1C] border border-red-200'
                                            : isLowMargin
                                              ? 'bg-orange-50 text-[#C2410C] border border-orange-200'
                                              : 'bg-[#ECFDF5] text-[#0F5132]'
                                        }`}
                                      >
                                        {(isNegativeMargin || isLowMargin) && (
                                          <AlertTriangle
                                            className="w-3 h-3 shrink-0"
                                            aria-hidden="true"
                                          />
                                        )}
                                        <span>
                                          {formatMarginPersen(item.marginPersen)}
                                        </span>
                                      </span>
                                    ) : (
                                      <span
                                        title="Belum ada harga modal atau transaksi lunas"
                                        className="text-xs font-semibold text-[#5F6479]"
                                      >
                                        -
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Kolom Kanan: Panel "Perlu tindakan" */}
              <aside
                aria-label="Panel perlu tindakan"
                className="lg:col-span-4 ff-card bg-white p-4 sm:p-5 space-y-5"
              >
                <div>
                  <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                    Perlu tindakan
                  </h2>
                  <p className="text-sm text-[#4B5068] mt-0.5">
                    Hal yang perlu ditindaklanjuti segera.
                  </p>
                </div>

                {/* (b) Jumlah Pesanan Belum Lunas pada Periode */}
                <div
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    unpaidOrdersCount > 0
                      ? 'bg-[#FFF7ED] border-[#FED7AA]'
                      : 'bg-[#F8FAFF] border-[#E6E8F0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          unpaidOrdersCount > 0
                            ? 'bg-[#F75C03] text-white'
                            : 'bg-[#E7EFFF] text-[#4737FF]'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#171725]">
                          Pesanan belum lunas
                        </p>
                        <p className="text-xs text-[#4B5068]">
                          Pada periode terpilih
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-heading text-xl font-extrabold tabular-nums ${
                        unpaidOrdersCount > 0
                          ? 'text-[#C2410C]'
                          : 'text-[#171725]'
                      }`}
                    >
                      {unpaidOrdersCount}
                    </span>
                  </div>

                  <p className="text-xs text-[#4B5068] leading-relaxed">
                    {jumlahPesananMasuk.toLocaleString('id-ID')} pesanan masuk,{' '}
                    {jumlahTransaksiLunas.toLocaleString('id-ID')} sudah lunas.
                  </p>

                  <Link
                    href="/admin/deliveries"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#4737FF] hover:text-[#3529BF] hover:underline"
                  >
                    <span>Pantau pesanan di Pengiriman</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <hr className="border-[#E6E8F0]" />

                {/* (a) Peringatan Kedaluwarsa: 3 teratas tanpa scroll internal + Lihat semua (N) */}
                <ExpiryAlertPanel mode="embedded" previewLimit={3} />
              </aside>
            </section>
          </div>
        )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
