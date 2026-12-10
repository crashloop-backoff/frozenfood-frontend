'use client';

import React, { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Truck,
  RefreshCw,
  AlertCircle,
  User,
  Clock,
  ExternalLink,
  X,
  Search,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Navigation,
  ClipboardCheck,
  MapPin,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import {
  formatRupiah,
  formatEstimasiTiba,
  formatDeliveryStatusLabel,
  formatPelaksanaLabel,
  formatMetodeDelivLabel,
  formatSumberJarakLabel,
  getErrorMessage,
} from '@/lib/utils';
import {
  getDeliveryNextActionLabel,
  getDeliveryStatusInfo,
  getMetodeDelivInfo,
  getPelaksanaInfo,
} from '@/lib/label-pengiriman';
import { DELIVERY_PLANNING_KEYS, useTrips } from '@/hooks/use-delivery-planning';
import { DeliveryListResponse, DeliveryResponse } from '@/types/api';
import { useRegisterAdminQuickConfirm } from '@/components/admin/admin-workspace-shell';
import { AdminOrderMonitorCard } from '@/components/admin/admin-order-alert';
import {
  DeliveryEmergencyMenu,
  EmergencyTargetStatus,
} from '@/components/admin/delivery-emergency-menu';
import { LencanaSumberRute } from '@/components/admin/lencana-sumber-rute';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TablePagination } from '@/components/ui/table-pagination';
import { ToastStack, useToast } from '@/components/ui/toast-banner';

const SIAP_DIRANCANG_STATUS_KEY = 'SIAP_DIRANCANG';

const STATUS_TABS = [
  { key: '', label: 'Semua Status' },
  {
    key: SIAP_DIRANCANG_STATUS_KEY,
    label: 'Siap dirancang (Menunggu diambil & Disiapkan)',
  },
  {
    key: 'MENUNGGU_KONFIRMASI_ADMIN',
    label: getDeliveryStatusInfo('MENUNGGU_KONFIRMASI_ADMIN').label,
  },
  {
    key: 'MENUNGGU_PICKUP',
    label: getDeliveryStatusInfo('MENUNGGU_PICKUP').label,
  },
  { key: 'DISIAPKAN', label: getDeliveryStatusInfo('DISIAPKAN').label },
  {
    key: 'DALAM_PERJALANAN',
    label: getDeliveryStatusInfo('DALAM_PERJALANAN').label,
  },
  { key: 'TERKIRIM', label: getDeliveryStatusInfo('TERKIRIM').label },
  { key: 'GAGAL_KIRIM', label: getDeliveryStatusInfo('GAGAL_KIRIM').label },
  { key: 'DIBATALKAN', label: getDeliveryStatusInfo('DIBATALKAN').label },
];

const PELAKSANA_FILTERS = [
  { key: 'ALL', label: 'Semua Pelaksana' },
  { key: 'MOTOR_TOKO', label: getPelaksanaInfo('MOTOR_TOKO').label },
  { key: 'PIHAK_KETIGA', label: getPelaksanaInfo('PIHAK_KETIGA').label },
] as const;

type ConfirmableStatus =
  | 'DALAM_PERJALANAN'
  | 'TERKIRIM'
  | 'GAGAL_KIRIM'
  | 'DIBATALKAN';

type StandardConfirmableStatus = 'TERKIRIM' | 'GAGAL_KIRIM' | 'DIBATALKAN';

function isStandardConfirmableStatus(
  st: string
): st is StandardConfirmableStatus {
  return st === 'TERKIRIM' || st === 'GAGAL_KIRIM' || st === 'DIBATALKAN';
}

function isStoreCourier(pelaksana: string | null | undefined): boolean {
  return (pelaksana || '').trim().toUpperCase() === 'MOTOR_TOKO';
}

function getAllowedNextStatuses(currentStatus: string): string[] {
  switch (currentStatus) {
    case 'MENUNGGU_KONFIRMASI_ADMIN':
      return ['DIBATALKAN'];
    case 'MENUNGGU_PICKUP':
      return ['DISIAPKAN', 'DIBATALKAN'];
    case 'DISIAPKAN':
      return ['DALAM_PERJALANAN', 'DIBATALKAN'];
    case 'DALAM_PERJALANAN':
      return ['TERKIRIM', 'GAGAL_KIRIM'];
    case 'TERKIRIM':
    case 'GAGAL_KIRIM':
    case 'DIBATALKAN':
    default:
      return [];
  }
}

function getStatusActionLabel(nextStatus: string): string {
  switch (nextStatus) {
    case 'DISIAPKAN':
      return 'Siapkan';
    case 'DALAM_PERJALANAN':
      return 'Kirim';
    case 'TERKIRIM':
      return 'Terkirim';
    case 'GAGAL_KIRIM':
      return 'Gagal';
    case 'DIBATALKAN':
      return 'Batal';
    default:
      return formatDeliveryStatusLabel(nextStatus);
  }
}

function getPelaksanaBadgeClass(pelaksana: string): string {
  if ((pelaksana || '').toUpperCase() === 'PIHAK_KETIGA') {
    return 'bg-[#FFF7ED] text-[#D94800] border-[#F75C03]/30';
  }
  return 'bg-[#E7EFFF] text-[#4737FF] border-[#4737FF]/25';
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'MENUNGGU_KONFIRMASI_ADMIN':
      return 'bg-[#D97706]/15 text-[#D97706] border-[#D97706]/30';
    case 'MENUNGGU_PICKUP':
      return 'bg-[#2563EB]/15 text-[#2563EB] border-[#2563EB]/30';
    case 'DISIAPKAN':
      return 'bg-[#4737FF]/15 text-[#4737FF] border-[#4737FF]/30';
    case 'DALAM_PERJALANAN':
      return 'bg-[#F75C03]/15 text-[#F75C03] border-[#F75C03]/30';
    case 'TERKIRIM':
      return 'bg-[#159A68] text-white border-[#159A68]';
    case 'GAGAL_KIRIM':
    case 'DIBATALKAN':
      return 'bg-[#E5484D]/15 text-[#E5484D] border-[#E5484D]/30';
    default:
      return 'bg-[#F1F3F8] text-[#5E5E6A] border-[#E6E8F0]';
  }
}

function getTodayWibYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isIsoOnWibDate(
  raw: string | null | undefined,
  targetYmd: string
): boolean {
  if (!raw || !targetYmd) return false;
  const trimmed = raw.trim();
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (!Number.isFinite(ms)) return false;
    const wib = new Date(ms + 7 * 60 * 60 * 1000);
    const yyyy = wib.getUTCFullYear();
    const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(wib.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}` === targetYmd;
  }
  return trimmed.slice(0, 10) === targetYmd;
}

function isEstimateOverdue(
  rawEstimasi: string | null | undefined,
  statusDelivery: string,
  nowWallClockIso: string,
  todayYmd: string
): boolean {
  if (!rawEstimasi || !nowWallClockIso) return false;

  if (
    statusDelivery === 'TERKIRIM' ||
    statusDelivery === 'DIBATALKAN' ||
    statusDelivery === 'GAGAL_KIRIM'
  ) {
    return false;
  }

  const trimmed = rawEstimasi.trim();

  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/
  );
  if (isoMatch) {
    const [, yyyy, mm, dd, hh, min] = isoMatch;
    const estimateKey = `${yyyy}-${mm}-${dd}T${hh}:${min}`;
    return estimateKey < nowWallClockIso;
  }

  const timeMatch = trimmed.match(/^(\d{2}):(\d{2})/);
  if (timeMatch && todayYmd) {
    const [, hh, min] = timeMatch;
    const estimateKey = `${todayYmd}T${hh}:${min}`;
    return estimateKey < nowWallClockIso;
  }

  return false;
}

/**
 * Mengambil seluruh daftar pengiriman melalui endpoint GET /api/deliveries.
 * Mendukung respons array langsung maupun objek halaman (mengambil semua halaman
 * agar pencarian & filter bekerja pada seluruh dataset, tidak hanya 10 baris aktif).
 */
async function fetchAllDeliveries(): Promise<DeliveryResponse[]> {
  const firstRes = await api.get<DeliveryListResponse | DeliveryResponse[]>(
    '/api/deliveries',
    { params: { page: 0, size: 100 } }
  );
  const firstData = firstRes.data;

  if (Array.isArray(firstData)) {
    return firstData;
  }

  const collected: DeliveryResponse[] = Array.isArray(firstData?.content)
    ? [...firstData.content]
    : [];
  const totalPages = Math.min(firstData?.totalPages ?? 1, 20);

  for (let p = 1; p < totalPages; p += 1) {
    const nextRes = await api.get<DeliveryListResponse | DeliveryResponse[]>(
      '/api/deliveries',
      { params: { page: p, size: 100 } }
    );
    const nextData = nextRes.data;
    if (Array.isArray(nextData)) {
      collected.push(...nextData);
    } else if (Array.isArray(nextData?.content)) {
      collected.push(...nextData.content);
    }
  }

  return collected;
}

function getConfirmDialogCopy(
  delivery: DeliveryResponse,
  nextStatus: ConfirmableStatus,
  isEmergency = false
): {
  title: string;
  description: string;
  note?: string;
  confirmLabel: string;
  tone: 'success' | 'danger';
  pendingLabel: string;
} {
  const shortId = delivery.idOrder.slice(0, 8);
  const shortOrder = `#${shortId}`;

  if (isEmergency) {
    const targetStatusLabel = formatDeliveryStatusLabel(nextStatus);
    const emergencyNote =
      nextStatus === 'DALAM_PERJALANAN'
        ? 'Status pengiriman akan diubah secara manual menjadi "Dalam Perjalanan" tanpa verifikasi keberangkatan dari Mode Kurir (HP).'
        : nextStatus === 'TERKIRIM'
          ? 'Tindakan ini bersifat permanen dan status pesanan ikut diperbarui menjadi Selesai. Pastikan paket benar-benar sudah diterima pelanggan.'
          : 'Pengiriman akan ditandai "Gagal Kirim" secara manual. Pastikan kendala di lapangan telah terkonfirmasi dengan kurir.';

    const emergencyConfirmLabel =
      nextStatus === 'DALAM_PERJALANAN'
        ? 'Ya, Kirim Manual'
        : nextStatus === 'TERKIRIM'
          ? 'Ya, Tandai Terkirim'
          : 'Ya, Tandai Gagal';

    return {
      title: 'Konfirmasi Perubahan Status Darurat',
      description: `Pesanan #${shortId} ditangani oleh Motor Toko dan seharusnya diverifikasi melalui Mode Kurir (HP). Gunakan aksi darurat ini hanya jika HP kurir bermasalah atau lupa melakukan konfirmasi. Lanjutkan ubah status ke "${targetStatusLabel}"?`,
      note: emergencyNote,
      confirmLabel: emergencyConfirmLabel,
      tone: 'danger',
      pendingLabel: 'Menyimpan...',
    };
  }

  if (nextStatus === 'TERKIRIM') {
    return {
      title: `Tandai pesanan ${shortOrder} terkirim?`,
      description: `Pengiriman ke "${delivery.alamatTujuan}" akan ditandai Terkirim dan status pesanan ikut diperbarui menjadi Selesai.`,
      note: 'Tindakan ini bersifat permanen. Pastikan paket benar-benar sudah diterima pelanggan.',
      confirmLabel: 'Ya, Tandai Terkirim',
      tone: 'success',
      pendingLabel: 'Menyimpan...',
    };
  }
  if (nextStatus === 'GAGAL_KIRIM') {
    return {
      title: `Tandai pesanan ${shortOrder} gagal kirim?`,
      description: `Pengiriman ke "${delivery.alamatTujuan}" akan ditandai Gagal kirim.`,
      note: 'Anda masih dapat mengantar ulang atau membatalkan pengiriman ini di tahap berikutnya.',
      confirmLabel: 'Ya, Tandai Gagal',
      tone: 'danger',
      pendingLabel: 'Menyimpan...',
    };
  }
  return {
    title: `Batalkan pengiriman pesanan ${shortOrder}?`,
    description: `Pengiriman ke "${delivery.alamatTujuan}" akan ditandai Dibatalkan dan tindakan ini tidak dapat diurungkan.`,
    note: 'Stok dan status pembayaran pesanan tidak otomatis dikembalikan saat pengiriman dibatalkan.',
    confirmLabel: 'Ya, Batalkan',
    tone: 'danger',
    pendingLabel: 'Membatalkan...',
  };
}

const VALID_STATUS_KEYS = new Set(STATUS_TABS.map((t) => t.key));
const VALID_PELAKSANA_KEYS = new Set<string>(
  PELAKSANA_FILTERS.map((p) => p.key)
);

function parseStatusParam(raw: string | null): string {
  const normalized = (raw || '').trim().toUpperCase();
  return VALID_STATUS_KEYS.has(normalized) ? normalized : '';
}

function parsePelaksanaParam(raw: string | null): string {
  const normalized = (raw || '').trim().toUpperCase();
  return VALID_PELAKSANA_KEYS.has(normalized) ? normalized : 'ALL';
}

function AdminDeliveriesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const selectedStatus = parseStatusParam(searchParams.get('status'));
  const pelaksanaFilter = parsePelaksanaParam(searchParams.get('pelaksana'));

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [size] = useState<number>(10);

  const updateUrlFilters = (nextStatus: string, nextPelaksana: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextStatus) {
      params.set('status', nextStatus);
    } else {
      params.delete('status');
    }
    if (nextPelaksana && nextPelaksana !== 'ALL') {
      params.set('pelaksana', nextPelaksana);
    } else {
      params.delete('pelaksana');
    }
    setPage(0);
    setOpenEmergencyMenuId(null);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const [todayYmd, setTodayYmd] = useState<string>('');
  const [nowWallClockIso, setNowWallClockIso] = useState<string>('');
  const [busyDeliveryId, setBusyDeliveryId] = useState<string | null>(null);
  const [openEmergencyMenuId, setOpenEmergencyMenuId] = useState<string | null>(
    null
  );

  const [confirmTarget, setConfirmTarget] = useState<DeliveryResponse | null>(
    null
  );
  const [confirmOngkir, setConfirmOngkir] = useState<string>('');
  const [confirmPengantar, setConfirmPengantar] = useState<string>('');
  const [formValidationError, setFormValidationError] = useState<string | null>(
    null
  );

  const [pengantarTarget, setPengantarTarget] =
    useState<DeliveryResponse | null>(null);
  const [pengantarNama, setPengantarNama] = useState<string>('');

  const [pendingStatusAction, setPendingStatusAction] = useState<{
    delivery: DeliveryResponse;
    nextStatus: ConfirmableStatus;
    isEmergency?: boolean;
  } | null>(null);

  const tableSectionRef = useRef<HTMLElement | null>(null);
  const inlineFormRef = useRef<HTMLElement | null>(null);
  const { toasts, pushToast, dismissToast } = useToast();

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      setTodayYmd(getTodayWibYmd());
      setNowWallClockIso(`${yyyy}-${mm}-${dd}T${hh}:${min}`);
    };

    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);

  // Scroll otomatis ke inline form saat salah satu form terbuka
  useEffect(() => {
    if (confirmTarget || pengantarTarget) {
      requestAnimationFrame(() => {
        inlineFormRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    }
  }, [confirmTarget, pengantarTarget]);

  // Satu query terpadu untuk seluruh pengiriman (dipakai papan alur + filter/pencarian penuh)
  const {
    data: allDeliveries = [],
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery<DeliveryResponse[]>({
    queryKey: ['admin-deliveries'],
    queryFn: fetchAllDeliveries,
  });

  // Data perjalanan untuk papan alur 5 langkah
  const {
    data: allTrips = [],
    isLoading: isLoadingFlowTrips,
    refetch: refetchTrips,
  } = useTrips('ALL');

  const idsInTrips = useMemo(() => {
    const set = new Set<string>();
    for (const trip of allTrips) {
      if (
        trip.status === 'RENCANA' ||
        trip.status === 'DISETUJUI' ||
        trip.status === 'BERJALAN' ||
        trip.status === 'SELESAI'
      ) {
        for (const s of trip.stops) set.add(s.idDelivery);
      }
    }
    return set;
  }, [allTrips]);

  const flowCounts = useMemo(() => {
    let menungguPersetujuan = 0;
    let siapBerangkat = 0;
    let sedangMengantar = 0;
    let selesaiHariIni = 0;

    for (const trip of allTrips) {
      if (trip.status === 'RENCANA') {
        menungguPersetujuan += 1;
      } else if (trip.status === 'DISETUJUI') {
        siapBerangkat += 1;
      } else if (trip.status === 'BERJALAN') {
        sedangMengantar += 1;
      } else if (trip.status === 'SELESAI') {
        if (
          todayYmd &&
          isIsoOnWibDate(trip.selesaiAktual ?? trip.dibuatPada, todayYmd)
        ) {
          selesaiHariIni += 1;
        }
      }
    }

    let siapDirancang = 0;
    let perluKonfirmasiAdmin = 0;
    for (const d of allDeliveries) {
      if (d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN') {
        perluKonfirmasiAdmin += 1;
      }
      if (
        d.pelaksana === 'MOTOR_TOKO' &&
        (d.statusDelivery === 'MENUNGGU_PICKUP' ||
          d.statusDelivery === 'DISIAPKAN') &&
        !idsInTrips.has(d.idDelivery)
      ) {
        siapDirancang += 1;
      }
    }

    return {
      siapDirancang,
      menungguPersetujuan,
      siapBerangkat,
      sedangMengantar,
      selesaiHariIni,
      perluKonfirmasiAdmin,
    };
  }, [allDeliveries, allTrips, idsInTrips, todayYmd]);

  const isLoadingFlow = isLoading || isLoadingFlowTrips;

  // Filter & pencarian penuh lintas seluruh dataset (otomatis hapus awalan '#')
  const filteredDeliveries = useMemo(() => {
    const rawTrimmed = searchQuery.trim();
    const q = rawTrimmed.replace(/^#+/, '').toLowerCase();

    return allDeliveries.filter((d) => {
      if (selectedStatus === SIAP_DIRANCANG_STATUS_KEY) {
        const isEligibleStatus =
          d.pelaksana === 'MOTOR_TOKO' &&
          (d.statusDelivery === 'MENUNGGU_PICKUP' ||
            d.statusDelivery === 'DISIAPKAN');
        if (!isEligibleStatus || idsInTrips.has(d.idDelivery)) {
          return false;
        }
      } else if (selectedStatus && d.statusDelivery !== selectedStatus) {
        return false;
      }

      if (
        pelaksanaFilter !== 'ALL' &&
        (d.pelaksana || '').toUpperCase() !== pelaksanaFilter
      ) {
        return false;
      }

      if (!q) return true;

      const idOrder = String(d.idOrder || '').toLowerCase();
      const idDelivery = String(d.idDelivery || '').toLowerCase();
      const alamat = String(d.alamatTujuan || '').toLowerCase();
      const pengantar = String(
        d.namaPengantar?.trim()
          ? d.namaPengantar
          : d.pelaksana === 'MOTOR_TOKO'
            ? 'Karyawan toko'
            : ''
      ).toLowerCase();
      const pelaksanaRaw = String(d.pelaksana || '').toLowerCase();
      const pelaksanaLabel = formatPelaksanaLabel(d.pelaksana).toLowerCase();
      const pelaksanaInfoLabel = getPelaksanaInfo(d.pelaksana).label.toLowerCase();
      const metodeRaw = String(d.metodeDeliv || '').toLowerCase();
      const metodeLabel = formatMetodeDelivLabel(d.metodeDeliv).toLowerCase();
      const metodeInfoLabel = getMetodeDelivInfo(d.metodeDeliv).label.toLowerCase();
      const statusRaw = String(d.statusDelivery || '').toLowerCase();
      const statusLabel = formatDeliveryStatusLabel(
        d.statusDelivery
      ).toLowerCase();
      const statusInfoLabel = getDeliveryStatusInfo(
        d.statusDelivery
      ).label.toLowerCase();
      const sumberRaw = String(d.sumberJarak || '').toLowerCase();
      const sumberLabel = formatSumberJarakLabel(d.sumberJarak).toLowerCase();

      return (
        idOrder.includes(q) ||
        idDelivery.includes(q) ||
        alamat.includes(q) ||
        pengantar.includes(q) ||
        pelaksanaRaw.includes(q) ||
        pelaksanaLabel.includes(q) ||
        pelaksanaInfoLabel.includes(q) ||
        metodeRaw.includes(q) ||
        metodeLabel.includes(q) ||
        metodeInfoLabel.includes(q) ||
        statusRaw.includes(q) ||
        statusLabel.includes(q) ||
        statusInfoLabel.includes(q) ||
        sumberRaw.includes(q) ||
        sumberLabel.includes(q)
      );
    });
  }, [allDeliveries, selectedStatus, pelaksanaFilter, searchQuery, idsInTrips]);

  const totalElements = filteredDeliveries.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / size));
  const safePage = Math.min(page, Math.max(0, totalPages - 1));
  const deliveries = useMemo(() => {
    const start = safePage * size;
    return filteredDeliveries.slice(start, start + size);
  }, [filteredDeliveries, safePage, size]);

  const refreshAll = async () => {
    await Promise.all([
      refetch(),
      refetchTrips(),
      queryClient.invalidateQueries({
        queryKey: DELIVERY_PLANNING_KEYS.tripsAll,
      }),
      queryClient.invalidateQueries({
        queryKey: DELIVERY_PLANNING_KEYS.metrikAll,
      }),
    ]);
  };

  const focusFilteredTable = (statusKey: string, pelaksanaKey: string) => {
    setSearchQuery('');
    updateUrlFilters(statusKey, pelaksanaKey);
    tableSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const executeUpdateStatus = async (
    delivery: DeliveryResponse,
    nextStatus: string
  ) => {
    setBusyDeliveryId(delivery.idDelivery);

    try {
      await api.patch(`/api/deliveries/${delivery.idDelivery}/status`, null, {
        params: { statusDelivery: nextStatus },
      });
      pushToast(
        'success',
        `Status pesanan #${delivery.idOrder.slice(0, 8)} diubah menjadi "${formatDeliveryStatusLabel(nextStatus)}".`,
        'Status diperbarui'
      );
      setPendingStatusAction(null);
      await refreshAll();
    } catch (err) {
      pushToast(
        'error',
        getErrorMessage(err, 'Gagal mengubah status pengiriman.'),
        'Gagal memperbarui status'
      );
    } finally {
      setBusyDeliveryId(null);
    }
  };

  const handleStatusButtonClick = (
    delivery: DeliveryResponse,
    nextStatus: string
  ) => {
    if (isStandardConfirmableStatus(nextStatus)) {
      setPendingStatusAction({ delivery, nextStatus, isEmergency: false });
      return;
    }
    executeUpdateStatus(delivery, nextStatus);
  };

  const handleEmergencyStatusSelect = (
    delivery: DeliveryResponse,
    nextStatus: EmergencyTargetStatus
  ) => {
    setPendingStatusAction({ delivery, nextStatus, isEmergency: true });
    setOpenEmergencyMenuId(null);
  };

  // Pastikan hanya 1 inline form terbuka pada satu waktu
  const openConfirmModal = (delivery: DeliveryResponse) => {
    setOpenEmergencyMenuId(null);
    setPengantarTarget(null);
    setFormValidationError(null);
    setConfirmTarget(delivery);
    setConfirmOngkir(String(delivery.ongkir ?? 0));
    setConfirmPengantar(delivery.namaPengantar || '');
  };

  useRegisterAdminQuickConfirm(openConfirmModal);

  const handleSubmitConfirmAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    setFormValidationError(null);

    if (confirmOngkir.trim() === '') {
      setFormValidationError('Ongkir wajib diisi dan tidak boleh kosong.');
      return;
    }

    const parsedOngkir = Number(confirmOngkir);
    if (Number.isNaN(parsedOngkir) || parsedOngkir < 0) {
      setFormValidationError(
        'Ongkir tidak boleh bernilai negatif (minimal Rp 0).'
      );
      return;
    }

    if (!confirmPengantar.trim()) {
      setFormValidationError('Nama pengantar wajib diisi untuk konfirmasi.');
      return;
    }

    setBusyDeliveryId(confirmTarget.idDelivery);

    try {
      await api.patch(
        `/api/deliveries/${confirmTarget.idDelivery}/konfirmasi-admin`,
        {
          ongkir: parsedOngkir,
          namaPengantar: confirmPengantar.trim(),
        }
      );
      pushToast(
        'success',
        `Pesanan #${confirmTarget.idOrder.slice(0, 8)} dikonfirmasi (${formatRupiah(parsedOngkir)} • ${confirmPengantar.trim()}).`,
        'Ongkir dikonfirmasi'
      );
      setConfirmTarget(null);
      await refreshAll();
    } catch (err) {
      pushToast(
        'error',
        getErrorMessage(err, 'Gagal melakukan konfirmasi ongkir.'),
        'Gagal konfirmasi'
      );
    } finally {
      setBusyDeliveryId(null);
    }
  };

  const openPengantarModal = (delivery: DeliveryResponse) => {
    setOpenEmergencyMenuId(null);
    setConfirmTarget(null);
    setFormValidationError(null);
    setPengantarTarget(delivery);
    setPengantarNama(delivery.namaPengantar || '');
  };

  const handleSubmitPengantar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pengantarTarget) return;
    setFormValidationError(null);

    if (!pengantarNama.trim()) {
      setFormValidationError('Nama pengantar tidak boleh kosong.');
      return;
    }

    setBusyDeliveryId(pengantarTarget.idDelivery);

    try {
      await api.patch(
        `/api/deliveries/${pengantarTarget.idDelivery}/pengantar`,
        {
          namaPengantar: pengantarNama.trim(),
        }
      );
      pushToast(
        'success',
        `Pengantar untuk pesanan #${pengantarTarget.idOrder.slice(0, 8)} diubah menjadi ${pengantarNama.trim()}.`,
        'Pengantar diperbarui'
      );
      setPengantarTarget(null);
      await refreshAll();
    } catch (err) {
      pushToast(
        'error',
        getErrorMessage(err, 'Gagal memperbarui nama pengantar.'),
        'Gagal menyimpan'
      );
    } finally {
      setBusyDeliveryId(null);
    }
  };

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    pelaksanaFilter !== 'ALL' ||
    Boolean(selectedStatus);

  // Strip langkah berikutnya yang ringkas (tidak mengulang banner konfirmasi ongkir dari AdminOrderAlert)
  const nextStepStrip = useMemo(() => {
    if (flowCounts.menungguPersetujuan > 0) {
      return {
        tone: 'indigo' as const,
        teks: `${flowCounts.menungguPersetujuan} rencana perjalanan menunggu persetujuan.`,
        ctaLabel: 'Tinjau & Setujui',
        ctaHref: '/admin/deliveries/rencana?tab=RENCANA',
      };
    }
    if (flowCounts.sedangMengantar > 0) {
      return {
        tone: 'orange' as const,
        teks: `${flowCounts.sedangMengantar} perjalanan sedang mengantar di lapangan.`,
        ctaLabel: 'Buka Mode Kurir (HP)',
        ctaHref: '/admin/deliveries/kurir',
      };
    }
    if (flowCounts.siapBerangkat > 0) {
      return {
        tone: 'indigo' as const,
        teks: `${flowCounts.siapBerangkat} perjalanan sudah disetujui dan siap berangkat.`,
        ctaLabel: 'Mulai di Mode Kurir',
        ctaHref: '/admin/deliveries/kurir',
      };
    }
    if (flowCounts.siapDirancang > 0) {
      return {
        tone: 'indigo' as const,
        teks: `${flowCounts.siapDirancang} pesanan kurir toko siap digabungkan ke rute otomatis.`,
        ctaLabel: 'Buat Rencana Otomatis',
        ctaHref: '/admin/deliveries/rencana',
      };
    }
    if (flowCounts.perluKonfirmasiAdmin > 0) {
      return {
        tone: 'amber' as const,
        teks: `${flowCounts.perluKonfirmasiAdmin} pesanan pihak ketiga perlu diisi ongkir pada tabel di bawah.`,
        ctaLabel: 'Filter Perlu Konfirmasi',
        ctaFilter: {
          status: 'MENUNGGU_KONFIRMASI_ADMIN',
          pelaksana: 'PIHAK_KETIGA',
        },
      };
    }
    return {
      tone: 'emerald' as const,
      teks:
        flowCounts.selesaiHariIni > 0
          ? `Semua pengiriman terjadwal aman terkendali (${flowCounts.selesaiHariIni} perjalanan selesai hari ini).`
          : 'Semua pengiriman terjadwal saat ini aman terkendali.',
      ctaLabel: 'Lihat Metrik',
      ctaHref: '/admin/deliveries/metrik',
    };
  }, [flowCounts]);

  const flowBoardSteps: Array<{
    step: number;
    label: string;
    satuan: string;
    count: number;
    hint: string;
    accent: string;
    href?: string;
    filter?: { status: string; pelaksana: string };
  }> = [
    {
      step: 1,
      label: 'Siap dirancang',
      satuan: 'pesanan',
      count: flowCounts.siapDirancang,
      hint: 'Filter menunggu diambil & disiapkan',
      accent: 'text-[#1E40AF] bg-[#DBEAFE] border-[#2563EB]/30',
      filter: { status: SIAP_DIRANCANG_STATUS_KEY, pelaksana: 'MOTOR_TOKO' },
    },
    {
      step: 2,
      label: 'Menunggu persetujuan',
      satuan: 'perjalanan',
      count: flowCounts.menungguPersetujuan,
      hint: 'Tinjau rencana otomatis',
      accent: 'text-[#C2410C] bg-orange-50 border-orange-200',
      href: '/admin/deliveries/rencana?tab=RENCANA',
    },
    {
      step: 3,
      label: 'Siap berangkat',
      satuan: 'perjalanan',
      count: flowCounts.siapBerangkat,
      hint: 'Lihat perjalanan disetujui',
      accent: 'text-[#3529BF] bg-[#E7EFFF] border-[#4737FF]/25',
      href: '/admin/deliveries/rencana?tab=DISETUJUI',
    },
    {
      step: 4,
      label: 'Sedang mengantar',
      satuan: 'perjalanan',
      count: flowCounts.sedangMengantar,
      hint: 'Buka Mode Kurir (HP)',
      accent: 'text-[#C2410C] bg-[#FFEDD5] border-[#F75C03]/30',
      href: '/admin/deliveries/kurir',
    },
    {
      step: 5,
      label: 'Selesai hari ini',
      satuan: 'perjalanan',
      count: flowCounts.selesaiHariIni,
      hint: 'Buka tab Riwayat',
      accent: 'text-[#0F5132] bg-[#ECFDF5] border-[#159A68]/30',
      href: '/admin/deliveries/rencana?tab=RIWAYAT',
    },
  ];

  const activeStatusLabel =
    selectedStatus === SIAP_DIRANCANG_STATUS_KEY
      ? 'Siap dirancang (Menunggu diambil & Disiapkan)'
      : selectedStatus
        ? getDeliveryStatusInfo(selectedStatus).label
        : '';

  const confirmDialogData = pendingStatusAction
    ? getConfirmDialogCopy(
        pendingStatusAction.delivery,
        pendingStatusAction.nextStatus,
        Boolean(pendingStatusAction.isEmergency)
      )
    : null;

  const resetAllFilters = () => {
    setSearchQuery('');
    updateUrlFilters('', 'ALL');
  };

  return (
    <>
      {/* Header Pusat Pengiriman */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            PUSAT PENGIRIMAN • {BRAND_NAME.toUpperCase()}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Semua Pengiriman
          </h1>
          <p className="text-sm text-[#4B5068] mt-1">
            Pantau alur pengiriman dari pesanan masuk hingga selesai diantar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/admin/deliveries/rencana"
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>Rencana Otomatis</span>
          </Link>

          <button
            type="button"
            onClick={() => refreshAll()}
            disabled={isFetching}
            title={isFetching ? 'Sedang memuat ulang data pengiriman' : undefined}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-2xs"
          >
            <RefreshCw
              className={`w-4 h-4 text-[#4737FF] ${isFetching ? 'animate-spin' : ''}`}
            />
            <span>{isFetching ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>
        </div>
      </div>

      {/* Kartu Status Pantauan Pesanan Masuk Real-Time */}
      <AdminOrderMonitorCard showDeliveriesLink={false} className="mb-6" />

      {/* Ringkasan Alur 5 Langkah + Strip Langkah Berikutnya (dipadatkan jadi 1 blok rapi) */}
      <section
        aria-label="Alur pengiriman hari ini"
        className="ff-card bg-white p-4 sm:p-5 mb-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            Alur Pengiriman Hari Ini
          </h2>
          <span className="text-xs text-[#4B5068]">
            Pilih tahap untuk membuka atau menyaring daftar
          </span>
        </div>

        {isLoadingFlow ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 animate-pulse">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0]"
              />
            ))}
          </div>
        ) : (
          <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {flowBoardSteps.map((item) => {
              const isSelectedCard =
                item.filter !== undefined &&
                selectedStatus === item.filter.status &&
                pelaksanaFilter === item.filter.pelaksana;

              const cardInner = (
                <div
                  className={`h-full rounded-xl border p-3 transition-all flex flex-col justify-between gap-1.5 ${
                    isSelectedCard
                      ? 'border-[#4737FF] bg-[#E7EFFF]/45 shadow-2xs'
                      : 'border-[#E6E8F0] bg-[#F8FAFF]/60 hover:border-[#4737FF] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[#4B5068] leading-snug">
                      {item.step}. {item.label}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#5F6479] shrink-0" />
                  </div>
                  <div className="flex items-baseline gap-1.5 tabular-nums">
                    <span
                      className={`inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-lg border text-base font-heading font-extrabold ${item.accent}`}
                    >
                      {item.count}
                    </span>
                    <span className="text-xs font-medium text-[#4B5068]">
                      {item.satuan}
                    </span>
                  </div>
                </div>
              );

              return (
                <li
                  key={item.step}
                  className={item.step === 5 ? 'col-span-2 sm:col-span-1' : ''}
                >
                  {item.href ? (
                    <Link href={item.href} className="block h-full">
                      {cardInner}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.filter) {
                          focusFilteredTable(
                            item.filter.status,
                            item.filter.pelaksana
                          );
                        }
                      }}
                      className="block w-full h-full text-left cursor-pointer"
                    >
                      {cardInner}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {/* Strip Langkah Berikutnya 1 Baris */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            nextStepStrip.tone === 'amber'
              ? 'bg-orange-50/80 border-orange-200'
              : nextStepStrip.tone === 'orange'
                ? 'bg-[#FFF7ED] border-[#F75C03]/35'
                : nextStepStrip.tone === 'emerald'
                  ? 'bg-[#ECFDF5] border-[#159A68]/30'
                  : 'bg-[#E7EFFF]/60 border-[#4737FF]/25'
          }`}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#171725] min-w-0">
            {nextStepStrip.tone === 'emerald' ? (
              <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
            ) : nextStepStrip.tone === 'orange' ? (
              <Navigation className="w-4 h-4 text-[#C2410C] shrink-0" />
            ) : (
              <ClipboardCheck className="w-4 h-4 text-[#4737FF] shrink-0" />
            )}
            <span className="font-semibold">{nextStepStrip.teks}</span>
          </div>

          {nextStepStrip.ctaHref ? (
            <Link
              href={nextStepStrip.ctaHref}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#4737FF] text-xs font-extrabold transition-colors shrink-0 self-start sm:self-auto"
            >
              <span>{nextStepStrip.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (nextStepStrip.ctaFilter) {
                  focusFilteredTable(
                    nextStepStrip.ctaFilter.status,
                    nextStepStrip.ctaFilter.pelaksana
                  );
                }
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <span>{nextStepStrip.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* Pencarian & Filter Status / Pelaksana */}
      <section className="ff-card p-4 sm:p-5 bg-white mb-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
                setOpenEmergencyMenuId(null);
              }}
              aria-label="Cari pesanan pengiriman"
              placeholder="Cari nomor pesanan (#da64d7bd), alamat, nama pengantar, atau status..."
              className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-10 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(0);
                  setOpenEmergencyMenuId(null);
                }}
                aria-label="Bersihkan pencarian"
                className="w-7 h-7 rounded-full hover:bg-slate-200/70 text-[#4B5068] hover:text-[#171725] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter pelaksana pengiriman"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PELAKSANA_FILTERS.map((pf) => {
              const isActive = pelaksanaFilter === pf.key;
              return (
                <button
                  key={pf.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    updateUrlFilters(selectedStatus, pf.key);
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-[#171725] border-[#171725] text-white'
                      : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF] hover:text-[#171725]'
                  }`}
                >
                  {pf.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E6E8F0]">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const isActive = selectedStatus === tab.key;
              return (
                <button
                  key={tab.key || 'ALL'}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    updateUrlFilters(tab.key, pelaksanaFilter);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs shadow-[#4737FF]/25'
                      : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF] hover:text-[#171725]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-bold text-[#4737FF] hover:underline cursor-pointer"
            >
              Reset Semua Filter
            </button>
          )}
        </div>
      </section>

      {/* Inline Form Tunggal (Konfirmasi Ongkir ATAU Ubah Pengantar) — auto scrollIntoView */}
      {confirmTarget && (
        <section
          ref={inlineFormRef}
          aria-label="Form konfirmasi ongkir kurir pihak ketiga"
          className="mb-5 ff-card p-5 sm:p-6 border-2 border-[#C2410C] bg-white"
        >
          <div className="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-[#E6E8F0]">
            <div>
              <h2 className="font-heading text-base font-extrabold text-[#171725]">
                Konfirmasi Ongkir Pihak Ketiga (Pesanan #
                {confirmTarget.idOrder.slice(0, 8)})
              </h2>
              <p className="text-sm text-[#4B5068] mt-0.5 tabular-nums">
                Alamat: {confirmTarget.alamatTujuan} ({confirmTarget.jarak} km)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              aria-label="Tutup form konfirmasi"
              className="w-9 h-9 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formValidationError && (
            <p
              role="alert"
              className="mb-3 text-sm font-semibold text-[#B91C1C]"
            >
              {formValidationError}
            </p>
          )}

          <form
            onSubmit={handleSubmitConfirmAdmin}
            noValidate
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label
                htmlFor="confirm-ongkir-input"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Ongkir Final (Rp, minimal 0)
              </label>
              <input
                id="confirm-ongkir-input"
                type="number"
                step="any"
                min={0}
                value={confirmOngkir}
                onChange={(e) => setConfirmOngkir(e.target.value)}
                className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:border-[#4737FF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-pengantar-input"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Nama Pengantar / Ekspedisi
              </label>
              <input
                id="confirm-pengantar-input"
                type="text"
                placeholder="Contoh: Lalamove - Budi (AB 1234 XY)"
                value={confirmPengantar}
                onChange={(e) => setConfirmPengantar(e.target.value)}
                className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busyDeliveryId === confirmTarget.idDelivery}
                className="min-h-[42px] flex-1 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-sm font-bold cursor-pointer disabled:cursor-not-allowed"
              >
                {busyDeliveryId === confirmTarget.idDelivery
                  ? 'Menyimpan...'
                  : 'Simpan & Konfirmasi'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] text-[#171725] text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        </section>
      )}

      {!confirmTarget && pengantarTarget && (
        <section
          ref={inlineFormRef}
          aria-label="Form ubah nama pengantar"
          className="mb-5 ff-card p-5 sm:p-6 border-2 border-[#4737FF] bg-white"
        >
          <div className="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-[#E6E8F0]">
            <div>
              <h2 className="font-heading text-base font-extrabold text-[#171725]">
                Ubah Nama Pengantar (Pesanan #
                {pengantarTarget.idOrder.slice(0, 8)})
              </h2>
              <p className="text-sm text-[#4B5068] mt-0.5">
                Status saat ini:{' '}
                <strong>
                  {getDeliveryStatusInfo(pengantarTarget.statusDelivery).label}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPengantarTarget(null)}
              aria-label="Tutup form pengantar"
              className="w-9 h-9 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formValidationError && (
            <p
              role="alert"
              className="mb-3 text-sm font-semibold text-[#B91C1C]"
            >
              {formValidationError}
            </p>
          )}

          <form
            onSubmit={handleSubmitPengantar}
            noValidate
            className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label
                htmlFor="pengantar-nama-input"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Nama Pengantar / Kurir Toko
              </label>
              <input
                id="pengantar-nama-input"
                type="text"
                placeholder="Masukkan nama kurir pengantar..."
                value={pengantarNama}
                onChange={(e) => setPengantarNama(e.target.value)}
                className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busyDeliveryId === pengantarTarget.idDelivery}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                {busyDeliveryId === pengantarTarget.idDelivery
                  ? 'Menyimpan...'
                  : 'Simpan Pengantar'}
              </button>
              <button
                type="button"
                onClick={() => setPengantarTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F1F3F8] hover:bg-[#E6E8F0] text-[#171725] text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Daftar Pengiriman */}
      <section ref={tableSectionRef} className="ff-card p-4 sm:p-6 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#E6E8F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                Daftar Pengiriman Pesanan
              </h2>
              <p className="text-xs sm:text-sm text-[#4B5068] tabular-nums">
                Menampilkan <strong>{deliveries.length}</strong> dari total{' '}
                <strong>{totalElements}</strong> pengiriman
                {searchQuery.trim()
                  ? ` untuk pencarian "${searchQuery.trim()}"`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="space-y-3 animate-pulse py-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 rounded-2xl bg-[#F1F3F8]" />
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border border-red-200 p-8 text-center my-4 space-y-3"
          >
            <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-bold text-[#171725]">
                Gagal Memuat Daftar Pengiriman
              </p>
              <p className="text-sm text-[#B91C1C]">
                {getErrorMessage(
                  error,
                  'Tidak dapat mengambil data pengiriman.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refreshAll()}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}

        {!isLoading && !isError && deliveries.length === 0 && (
          <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 sm:p-10 text-center my-2 space-y-3">
            <Truck className="w-10 h-10 text-[#4737FF] mx-auto" />
            <h3 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
              Tidak ada data pengiriman yang cocok
            </h3>
            <p className="text-sm text-[#4B5068] max-w-md mx-auto">
              {searchQuery.trim()
                ? `Tidak ditemukan pengiriman dengan kata kunci "${searchQuery.trim()}". Coba reset filter untuk melihat seluruh pengiriman.`
                : activeStatusLabel
                  ? `Belum ada pengiriman untuk filter "${activeStatusLabel}". Anda dapat mereset filter atau membuka Rencana Otomatis.`
                  : 'Belum ada pengiriman tercatat. Pesanan yang sudah dibayar akan otomatis tampil di sini.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-sm font-bold text-[#171725] cursor-pointer"
                >
                  Tampilkan Semua Pengiriman
                </button>
              )}
              <Link
                href="/admin/deliveries/rencana"
                className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
              >
                Buka Rencana Otomatis
              </Link>
            </div>
          </div>
        )}

        {!isLoading && !isError && deliveries.length > 0 && (
          <>
            {/* Mobile Card-List (< md) */}
            <div className="space-y-3 md:hidden">
              {deliveries.map((d) => {
                const isBusy = busyDeliveryId === d.idDelivery;
                const isTerminal =
                  d.statusDelivery === 'TERKIRIM' ||
                  d.statusDelivery === 'GAGAL_KIRIM' ||
                  d.statusDelivery === 'DIBATALKAN';
                const isWaitingConfirm =
                  d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN';
                const storeCourier = isStoreCourier(d.pelaksana);
                const isLockedStoreCourier =
                  storeCourier &&
                  (d.statusDelivery === 'DISIAPKAN' ||
                    d.statusDelivery === 'DALAM_PERJALANAN');
                const lockedLabel =
                  d.statusDelivery === 'DISIAPKAN'
                    ? 'Menunggu Kurir'
                    : 'Diproses Kurir';
                const lockedTitle =
                  d.statusDelivery === 'DISIAPKAN'
                    ? 'Kurir memulai pengiriman melalui Mode Kurir (HP)'
                    : 'Kurir memverifikasi pengiriman melalui Mode Kurir (HP)';
                const allowedNext = getAllowedNextStatuses(d.statusDelivery);
                const statusInfo = getDeliveryStatusInfo(d.statusDelivery);
                const pelaksanaInfo = getPelaksanaInfo(d.pelaksana);
                const metodeInfo = getMetodeDelivInfo(d.metodeDeliv);
                const overdue = isEstimateOverdue(
                  d.estimasiTiba,
                  d.statusDelivery,
                  nowWallClockIso,
                  todayYmd
                );
                const emptyPengantarText =
                  d.pelaksana === 'MOTOR_TOKO'
                    ? 'Karyawan toko'
                    : 'Belum ditentukan';

                return (
                  <article
                    key={d.idDelivery}
                    className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF]/60 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/orders/${d.idOrder}`}
                          className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-[#4737FF] hover:underline tabular-nums"
                        >
                          <span>Pesanan #{d.idOrder.slice(0, 8)}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <p className="text-xs text-[#5F6479] mt-0.5">
                          {metodeInfo.label}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg border font-bold text-xs ${pelaksanaInfo.badgeClass}`}
                      >
                        {pelaksanaInfo.label}
                      </span>
                      {d.sumberJarak && (
                        <LencanaSumberRute sumber={d.sumberJarak} />
                      )}
                    </div>

                    <p className="text-sm text-[#171725] font-medium leading-snug flex items-start gap-1.5">
                      <MapPin className="w-4 h-4 text-[#5F6479] shrink-0 mt-0.5" />
                      <span>{d.alamatTujuan}</span>
                    </p>

                    <div className="grid grid-cols-2 gap-2.5 text-xs bg-white rounded-xl border border-[#E6E8F0] p-3 tabular-nums">
                      <div>
                        <span className="text-[#5F6479] block">Jarak</span>
                        <span className="font-bold text-[#171725]">
                          {d.jarak} km
                        </span>
                      </div>
                      <div>
                        <span className="text-[#5F6479] block">Ongkir</span>
                        {isWaitingConfirm && d.pelaksana === 'PIHAK_KETIGA' ? (
                          <span className="text-[#C2410C] font-bold">
                            Belum ditetapkan
                          </span>
                        ) : (
                          <span className="font-extrabold text-[#4737FF]">
                            {formatRupiah(d.ongkir)}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-[#5F6479] block">Pengantar</span>
                        <span className="font-semibold text-[#171725] block">
                          {d.namaPengantar?.trim() || emptyPengantarText}
                        </span>
                        {!isTerminal && !isWaitingConfirm && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openPengantarModal(d)}
                            className="text-xs font-bold text-[#4737FF] hover:underline mt-0.5 cursor-pointer disabled:opacity-50"
                          >
                            Ubah pengantar
                          </button>
                        )}
                      </div>
                      <div>
                        <span className="text-[#5F6479] block">
                          Perkiraan Tiba
                        </span>
                        {d.estimasiTiba ? (
                          <div className="space-y-1">
                            <span className="font-semibold text-[#171725] block">
                              {formatEstimasiTiba(
                                d.estimasiTiba,
                                d.metodeDeliv === 'SAMEDAY' ? true : undefined,
                                todayYmd
                              )}
                            </span>
                            {overdue && (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] border border-[#E5484D]/40 text-xs font-bold">
                                Terlambat
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#5F6479]">-</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E6E8F0] flex flex-wrap items-center justify-end gap-2">
                      {isTerminal ? (
                        <span className="text-xs text-[#5F6479] italic">
                          Status akhir
                        </span>
                      ) : isLockedStoreCourier ? (
                        <>
                          <span className="inline-flex" title={lockedTitle}>
                            <button
                              type="button"
                              disabled
                              title={lockedTitle}
                              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#F1F3F8] border border-[#E6E8F0] text-[#5F6479] text-xs font-semibold cursor-not-allowed select-none whitespace-nowrap"
                            >
                              {lockedLabel}
                            </button>
                          </span>
                          <DeliveryEmergencyMenu
                            delivery={d}
                            open={
                              openEmergencyMenuId === `mobile:${d.idDelivery}`
                            }
                            onOpenChange={(isOpen) => {
                              const menuKey = `mobile:${d.idDelivery}`;
                              setOpenEmergencyMenuId((prev) =>
                                isOpen
                                  ? menuKey
                                  : prev === menuKey
                                    ? null
                                    : prev
                              );
                            }}
                            disabled={isBusy}
                            buttonSizeClass="h-9 w-9"
                            onSelectEmergencyStatus={
                              handleEmergencyStatusSelect
                            }
                          />
                        </>
                      ) : (
                        <>
                          {isWaitingConfirm && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openConfirmModal(d)}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                            >
                              Konfirmasi Ongkir
                            </button>
                          )}

                          {allowedNext.map((nextSt) => {
                            const isDangerAction =
                              nextSt === 'DIBATALKAN' ||
                              nextSt === 'GAGAL_KIRIM';
                            const isSuccessAction = nextSt === 'TERKIRIM';
                            return (
                              <button
                                key={nextSt}
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleStatusButtonClick(d, nextSt)
                                }
                                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                  isDangerAction
                                    ? 'bg-red-50 border border-red-200 text-[#B91C1C] hover:bg-red-100'
                                    : isSuccessAction
                                      ? 'bg-[#0F5132] hover:bg-[#0B3D26] text-white'
                                      : 'bg-[#F75C03] hover:bg-[#D94800] text-white'
                                }`}
                              >
                                {getDeliveryNextActionLabel(nextSt)}
                              </button>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table (>= md) dengan lebar kolom terkunci & pembatasan aksi per pelaksana */}
            <div className="hidden md:block overflow-x-auto">
              <table
                className="w-full min-w-[1120px] table-fixed text-left text-xs border-collapse"
                style={{ tableLayout: 'fixed' }}
              >
                <colgroup>
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '10.5%' }} />
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '10.5%' }} />
                  <col style={{ width: '11.5%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '16%' }} />
                </colgroup>
                <thead>
                  <tr className="border-b border-[#E6E8F0] text-[#77788A] uppercase tracking-wider text-[11px]">
                    <th className="py-3.5 px-2.5 font-bold whitespace-nowrap">
                      Order
                    </th>
                    <th className="py-3.5 px-2.5 font-bold">Alamat</th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Jarak
                    </th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Pelaksana
                    </th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Ongkir
                    </th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Pengantar
                    </th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Status
                    </th>
                    <th className="py-3.5 px-2 font-bold whitespace-nowrap">
                      Estimasi Tiba
                    </th>
                    <th className="py-3.5 px-2.5 font-bold text-right whitespace-nowrap">
                      Aksi Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E8F0] align-top">
                  {deliveries.map((d) => {
                    const isBusy = busyDeliveryId === d.idDelivery;
                    const isTerminal =
                      d.statusDelivery === 'TERKIRIM' ||
                      d.statusDelivery === 'GAGAL_KIRIM' ||
                      d.statusDelivery === 'DIBATALKAN';
                    const isWaitingConfirm =
                      d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN';
                    const storeCourier = isStoreCourier(d.pelaksana);
                    const isLockedStoreCourier =
                      storeCourier &&
                      (d.statusDelivery === 'DISIAPKAN' ||
                        d.statusDelivery === 'DALAM_PERJALANAN');
                    const lockedLabel =
                      d.statusDelivery === 'DISIAPKAN'
                        ? 'Menunggu Kurir'
                        : 'Diproses Kurir';
                    const lockedTitle =
                      d.statusDelivery === 'DISIAPKAN'
                        ? 'Kurir memulai pengiriman melalui Mode Kurir (HP)'
                        : 'Kurir memverifikasi pengiriman melalui Mode Kurir (HP)';
                    const allowedNext = getAllowedNextStatuses(
                      d.statusDelivery
                    );

                    const overdue = isEstimateOverdue(
                      d.estimasiTiba,
                      d.statusDelivery,
                      nowWallClockIso,
                      todayYmd
                    );

                    const emptyPengantarText =
                      d.pelaksana === 'MOTOR_TOKO'
                        ? 'Karyawan toko'
                        : 'Belum ditentukan';
                    const pengantarDisplay = d.namaPengantar?.trim()
                      ? d.namaPengantar
                      : emptyPengantarText;

                    return (
                      <tr
                        key={d.idDelivery}
                        className="hover:bg-[#F8FAFF] transition-colors"
                      >
                        <td className="py-3.5 px-2.5 whitespace-nowrap">
                          <Link
                            href={`/orders/${d.idOrder}`}
                            className="inline-flex items-center gap-1 font-mono font-bold text-[#4737FF] hover:underline tabular-nums"
                            title={d.idOrder}
                          >
                            <span>#{d.idOrder.slice(0, 8)}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </Link>
                          <span className="block text-[10px] text-[#77788A] mt-0.5 truncate">
                            {formatMetodeDelivLabel(d.metodeDeliv)}
                          </span>
                        </td>

                        <td className="py-3.5 px-2.5">
                          <p
                            className="text-[#171725] font-medium line-clamp-2 break-words"
                            title={d.alamatTujuan}
                          >
                            {d.alamatTujuan}
                          </p>
                        </td>

                        <td className="py-3.5 px-2 space-y-1">
                          <span className="font-bold text-[#171725] block tabular-nums whitespace-nowrap">
                            {d.jarak} km
                          </span>
                          {d.sumberJarak && (
                            <LencanaSumberRute
                              sumber={d.sumberJarak}
                              className="max-w-full"
                            />
                          )}
                        </td>

                        <td className="py-3.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center w-full max-w-[96px] h-7 px-2 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${getPelaksanaBadgeClass(
                              d.pelaksana
                            )}`}
                          >
                            {formatPelaksanaLabel(d.pelaksana)}
                          </span>
                        </td>

                        <td className="py-3.5 px-2 tabular-nums">
                          {isWaitingConfirm &&
                          d.pelaksana === 'PIHAK_KETIGA' ? (
                            <span className="text-[#C2410C] font-bold block leading-snug">
                              Menunggu konfirmasi
                            </span>
                          ) : (
                            <span className="font-extrabold text-[#4737FF] whitespace-nowrap">
                              {formatRupiah(d.ongkir)}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-2">
                          <span
                            className="font-medium text-[#171725] flex items-center gap-1 min-w-0"
                            title={pengantarDisplay}
                          >
                            <User className="w-3 h-3 text-[#77788A] shrink-0" />
                            <span className="truncate">{pengantarDisplay}</span>
                          </span>
                          {!isTerminal && !isWaitingConfirm && (
                            <button
                              type="button"
                              disabled={isBusy}
                              title={
                                isBusy
                                  ? 'Sedang memproses perubahan pesanan ini'
                                  : undefined
                              }
                              onClick={() => openPengantarModal(d)}
                              className="text-[11px] font-bold text-[#4737FF] hover:underline mt-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Ubah pengantar
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center w-full max-w-[124px] h-7 px-2 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${getStatusBadgeClass(
                              d.statusDelivery
                            )}`}
                          >
                            {formatDeliveryStatusLabel(d.statusDelivery)}
                          </span>
                        </td>

                        <td className="py-3.5 px-2">
                          {d.estimasiTiba ? (
                            <div className="flex flex-col items-start gap-1 tabular-nums">
                              <span className="font-bold text-[#171725] inline-flex items-start gap-1 leading-snug">
                                <Clock className="w-3 h-3 text-[#4737FF] shrink-0 mt-0.5" />
                                <span>
                                  {formatEstimasiTiba(
                                    d.estimasiTiba,
                                    d.metodeDeliv === 'SAMEDAY'
                                      ? true
                                      : undefined,
                                    todayYmd
                                  )}
                                </span>
                              </span>
                              {overdue && (
                                <span className="px-2 py-0.5 rounded-md bg-[#E5484D] text-white text-[10px] font-bold whitespace-nowrap">
                                  Terlambat
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#77788A]">-</span>
                          )}
                        </td>

                        <td className="py-3.5 px-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {isTerminal ? (
                              <span className="h-8 inline-flex items-center justify-end text-xs italic text-slate-400">
                                Status akhir
                              </span>
                            ) : isLockedStoreCourier ? (
                              <>
                                <span
                                  className="inline-flex"
                                  title={lockedTitle}
                                >
                                  <button
                                    type="button"
                                    disabled
                                    title={lockedTitle}
                                    className="rounded-lg h-8 w-[114px] px-2.5 text-xs font-semibold inline-flex items-center justify-center bg-[#F1F3F8] text-[#5F6479] border border-[#E6E8F0] cursor-not-allowed select-none whitespace-nowrap"
                                  >
                                    {lockedLabel}
                                  </button>
                                </span>
                                <DeliveryEmergencyMenu
                                  delivery={d}
                                  open={
                                    openEmergencyMenuId ===
                                    `desktop:${d.idDelivery}`
                                  }
                                  onOpenChange={(isOpen) => {
                                    const menuKey = `desktop:${d.idDelivery}`;
                                    setOpenEmergencyMenuId((prev) =>
                                      isOpen
                                        ? menuKey
                                        : prev === menuKey
                                          ? null
                                          : prev
                                    );
                                  }}
                                  disabled={isBusy}
                                  buttonSizeClass="h-8 w-8"
                                  onSelectEmergencyStatus={
                                    handleEmergencyStatusSelect
                                  }
                                />
                              </>
                            ) : (
                              <>
                                {isWaitingConfirm && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openConfirmModal(d)}
                                    className="rounded-lg h-8 px-2.5 text-xs font-semibold inline-flex items-center justify-center transition-colors w-[84px] bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
                                  >
                                    Konfirmasi
                                  </button>
                                )}

                                {allowedNext.map((nextSt) => {
                                  const isCancelOrFail =
                                    nextSt === 'DIBATALKAN' ||
                                    nextSt === 'GAGAL_KIRIM';
                                  const isComplete = nextSt === 'TERKIRIM';
                                  return (
                                    <button
                                      key={nextSt}
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleStatusButtonClick(d, nextSt)
                                      }
                                      className={`rounded-lg h-8 px-2.5 text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                                        isCancelOrFail
                                          ? 'w-[60px] bg-[#E5484D]/10 hover:bg-[#E5484D]/20 text-[#E5484D] border border-[#E5484D]/30'
                                          : isComplete
                                            ? 'w-[84px] bg-[#159A68] hover:bg-[#118056] text-white'
                                            : 'w-[84px] bg-[#4737FF] hover:bg-[#3529BF] text-white'
                                      }`}
                                    >
                                      {getStatusActionLabel(nextSt)}
                                    </button>
                                  );
                                })}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={safePage + 1}
              totalItems={totalElements}
              pageSize={size}
              itemLabel="pengiriman"
              onPageChange={(nextPage) => {
                setOpenEmergencyMenuId(null);
                setPage(nextPage - 1);
              }}
            />
          </>
        )}
      </section>

      {/* Dialog Konfirmasi Aksi Status Terminal / Kritis (Terkirim, Gagal Kirim, Batalkan) */}
      <ConfirmDialog
        open={Boolean(pendingStatusAction && confirmDialogData)}
        title={confirmDialogData?.title ?? 'Konfirmasi perubahan status?'}
        description={confirmDialogData?.description ?? ''}
        note={confirmDialogData?.note}
        confirmLabel={confirmDialogData?.confirmLabel ?? 'Ya, Lanjutkan'}
        cancelLabel="Kembali"
        tone={confirmDialogData?.tone ?? 'danger'}
        isPending={
          Boolean(pendingStatusAction) &&
          busyDeliveryId === pendingStatusAction?.delivery.idDelivery
        }
        pendingLabel={confirmDialogData?.pendingLabel ?? 'Menyimpan...'}
        onConfirm={() => {
          if (pendingStatusAction) {
            executeUpdateStatus(
              pendingStatusAction.delivery,
              pendingStatusAction.nextStatus
            );
          }
        }}
        onCancel={() => {
          if (!busyDeliveryId) setPendingStatusAction(null);
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function AdminDeliveriesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-9 w-56 rounded-xl bg-[#E6E8F0]" />
          <div className="h-32 w-full rounded-2xl bg-white border border-[#E6E8F0]" />
          <div className="h-64 w-full rounded-2xl bg-white border border-[#E6E8F0]" />
        </div>
      }
    >
      <AdminDeliveriesContent />
    </Suspense>
  );
}
