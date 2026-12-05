'use client';

import React, {
  Suspense,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  Navigation,
  RefreshCw,
  Scale,
  Snowflake,
  Sparkles,
  Truck,
} from 'lucide-react';
import { LencanaSumberRute } from '@/components/admin/lencana-sumber-rute';
import { PetaRute } from '@/components/map/peta-rute';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ToastStack, useToast } from '@/components/ui/toast-banner';
import {
  useBatalkanTrip,
  useRencanaOtomatis,
  useSetujuiSemua,
  useSetujuiTrip,
  useSimulasiRantaiDingin,
  useTrips,
} from '@/hooks/use-delivery-planning';
import {
  INFO_TIDAK_TERJADWAL,
  getKodeTidakDigabungInfo,
  getTripStatusInfo,
} from '@/lib/label-pengiriman';
import {
  formatJamRelatifWib,
  formatWaktuSingkat,
  getErrorMessage,
} from '@/lib/utils';
import type {
  GarisRute,
  KoordinatTitik,
  RencanaOtomatisResponse,
  RingkasanRencana,
  SimulasiRantaiDinginItem,
  StopKurir,
  StopTrip,
  TripPengiriman,
} from '@/types/api';

// Koordinat toko/gudang Lezzat Frozen Food (sesuai lezzat.delivery.store di backend)
const TOKO_COORDS: KoordinatTitik = {
  latitude: -7.756318,
  longitude: 110.371033,
};

const CARA_KERJA_STORAGE_KEY = 'lezzat_admin_rencana_cara_kerja_open';
const CARA_KERJA_EVENT = 'lezzat-rencana-cara-kerja-change';
let caraKerjaMemoryFallback: boolean | null = null;

function subscribeCaraKerja(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(CARA_KERJA_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(CARA_KERJA_EVENT, callback);
  };
}

function getCaraKerjaSnapshot(): boolean {
  try {
    const saved = window.localStorage.getItem(CARA_KERJA_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
  return caraKerjaMemoryFallback ?? false;
}

function getCaraKerjaServerSnapshot(): boolean {
  return false;
}

type FilterTabKey =
  | 'AKTIF'
  | 'RENCANA'
  | 'DISETUJUI'
  | 'BERJALAN'
  | 'RIWAYAT'
  | 'SIMULASI';

const VALID_TABS: FilterTabKey[] = [
  'AKTIF',
  'RENCANA',
  'DISETUJUI',
  'BERJALAN',
  'RIWAYAT',
  'SIMULASI',
];

const FILTER_TAB_OPTIONS: { value: FilterTabKey; label: string }[] = [
  { value: 'AKTIF', label: 'Aktif' },
  { value: 'RENCANA', label: getTripStatusInfo('RENCANA').label },
  { value: 'DISETUJUI', label: getTripStatusInfo('DISETUJUI').label },
  { value: 'BERJALAN', label: getTripStatusInfo('BERJALAN').label },
  { value: 'RIWAYAT', label: 'Riwayat' },
  { value: 'SIMULASI', label: 'Simulasi Rantai Dingin' },
];

function isTripAktif(trip: TripPengiriman): boolean {
  return (
    trip.status === 'RENCANA' ||
    trip.status === 'DISETUJUI' ||
    trip.status === 'BERJALAN'
  );
}

function isTripRiwayat(trip: TripPengiriman): boolean {
  return trip.status === 'SELESAI' || trip.status === 'DIBATALKAN';
}

function getTripSortTimestamp(trip: TripPengiriman): number {
  const raw =
    trip.selesaiAktual ??
    trip.berangkatAktual ??
    trip.dibuatPada ??
    trip.berangkatPerkiraan;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function getTripDepartureTimestamp(trip: TripPengiriman): number {
  const raw =
    trip.berangkatAktual ?? trip.berangkatPerkiraan ?? trip.dibuatPada;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function toWibIsoNaive(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) {
      const wib = new Date(ms + 7 * 60 * 60 * 1000);
      const yyyy = wib.getUTCFullYear();
      const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(wib.getUTCDate()).padStart(2, '0');
      const hh = String(wib.getUTCHours()).padStart(2, '0');
      const mi = String(wib.getUTCMinutes()).padStart(2, '0');
      const ss = String(wib.getUTCSeconds()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}`;
    }
  }
  return trimmed;
}

function formatJamTripWib(
  raw: string | null | undefined,
  referensiRaw?: string | null
): string {
  return formatJamRelatifWib(toWibIsoNaive(raw), toWibIsoNaive(referensiRaw));
}

function formatJamSingkatTanpaWib(raw: string | null | undefined): string {
  const formatted = formatJamTripWib(raw);
  return formatted.replace(/\s*WIB$/, '');
}

function formatTanggalSingkatWib(raw: string | null | undefined): string | null {
  const naive = toWibIsoNaive(raw);
  if (!naive) return null;
  const formatted = formatWaktuSingkat(naive);
  const commaIdx = formatted.indexOf(',');
  return commaIdx > 0 ? formatted.slice(0, commaIdx) : formatted;
}

function formatJamDiperbaruiWib(timestampMs: number): string | null {
  if (!timestampMs || !Number.isFinite(timestampMs)) return null;
  const wib = new Date(timestampMs + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mi = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}.${mi}`;
}

function formatAngka(val: number | null | undefined, digits = 2): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '0';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function parseGarisRute(json: string | null | undefined): GarisRute | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<GarisRute>;
    if (parsed?.type === 'LineString' && Array.isArray(parsed.coordinates)) {
      return { type: 'LineString', coordinates: parsed.coordinates };
    }
    return null;
  } catch {
    return null;
  }
}

function resolveGarisRute(trip: TripPengiriman): GarisRute | null {
  if (
    trip.garisRute &&
    trip.garisRute.type === 'LineString' &&
    Array.isArray(trip.garisRute.coordinates) &&
    trip.garisRute.coordinates.length >= 2
  ) {
    return trip.garisRute;
  }
  return parseGarisRute(trip.garisRuteJson);
}

function hitungMenitSelisih(
  awalIso: string | null,
  akhirIso: string | null,
  fallbackMenit: number
): number {
  if (!awalIso || !akhirIso) return fallbackMenit;
  const t1 = Date.parse(awalIso);
  const t2 = Date.parse(akhirIso);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return fallbackMenit;
  return Math.max(0, Math.round((t2 - t1) / 60000));
}

function toStopKurirList(trip: TripPengiriman): StopKurir[] {
  const refBerangkat = trip.berangkatAktual ?? trip.berangkatPerkiraan;
  const validStops = trip.stops.filter(
    (s) =>
      typeof s.latitudeTujuan === 'number' &&
      typeof s.longitudeTujuan === 'number' &&
      Number.isFinite(s.latitudeTujuan) &&
      Number.isFinite(s.longitudeTujuan)
  );
  return validStops.map((s, idx) => {
    const waktuTiba = s.aktualTiba ?? s.estimasiTiba;
    return {
      urutan: s.urutanStop ?? idx + 1,
      idDelivery: s.idDelivery,
      idOrder: s.idOrder ?? s.idDelivery,
      alamatTujuan: s.alamatTujuan,
      latitude: s.latitudeTujuan as number,
      longitude: s.longitudeTujuan as number,
      jarakDariSebelumnyaKm: s.jarakRuasKm ?? 0,
      menitDariBerangkat: hitungMenitSelisih(
        refBerangkat,
        waktuTiba,
        s.menitEstimasiRuas ?? 0
      ),
      estimasiTiba: toWibIsoNaive(waktuTiba) ?? '',
    };
  });
}

function buildGoogleMapsUrl(toko: KoordinatTitik, stops: StopTrip[]): string {
  const origin = `${toko.latitude},${toko.longitude}`;
  const destination = `${toko.latitude},${toko.longitude}`;
  const waypoints = stops
    .filter(
      (s) =>
        typeof s.latitudeTujuan === 'number' &&
        typeof s.longitudeTujuan === 'number' &&
        Number.isFinite(s.latitudeTujuan) &&
        Number.isFinite(s.longitudeTujuan)
    )
    .slice(0, 9)
    .map((s) => `${s.latitudeTujuan},${s.longitudeTujuan}`)
    .join('|');

  if (!waypoints) {
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&waypoints=${waypoints}&travelmode=driving`;
}

function hitungRingkasanDariTrips(
  trips: TripPengiriman[]
): RingkasanRencana | null {
  if (trips.length === 0) return null;
  let jumlahPengiriman = 0;
  let kmOptimasi = 0;
  let kmBaselineIndividual = 0;
  let kmBaselineUrutanMasuk = 0;

  for (const t of trips) {
    jumlahPengiriman += t.stops.length;
    kmOptimasi += t.totalJarakKm ?? 0;
    kmBaselineIndividual += t.kmBaselineIndividual ?? 0;
    kmBaselineUrutanMasuk += t.kmBaselineUrutanMasuk ?? 0;
  }

  const persenHemat =
    kmBaselineIndividual > 0
      ? Number(
          (
            ((kmBaselineIndividual - kmOptimasi) / kmBaselineIndividual) *
            100
          ).toFixed(2)
        )
      : 0;

  return {
    jumlahTrip: trips.length,
    jumlahPengiriman,
    kmOptimasi: Number(kmOptimasi.toFixed(2)),
    kmBaselineIndividual: Number(kmBaselineIndividual.toFixed(2)),
    kmBaselineUrutanMasuk: Number(kmBaselineUrutanMasuk.toFixed(2)),
    persenHemat,
  };
}

function isTripAmanProdukBeku(trip: TripPengiriman): boolean {
  return !(trip.peringatan ?? []).some((p) =>
    p.toLowerCase().includes('melampaui batas rantai dingin')
  );
}

function AdminRencanaOtomatisContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParamRaw = (searchParams.get('tab') ?? '').toUpperCase();
  const statusTab: FilterTabKey = VALID_TABS.includes(
    tabParamRaw as FilterTabKey
  )
    ? (tabParamRaw as FilterTabKey)
    : 'AKTIF';

  const setStatusTab = (nextTab: FilterTabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === 'AKTIF') {
      params.delete('tab');
    } else {
      params.set('tab', nextTab);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Panel "Cara kerja": default terbuka pada kunjungan pertama, preferensi disimpan di localStorage
  const caraKerjaOpen = useSyncExternalStore(
    subscribeCaraKerja,
    getCaraKerjaSnapshot,
    getCaraKerjaServerSnapshot
  );
  const [perbandinganOpen, setPerbandinganOpen] = useState<boolean>(false);
  const [expandedTripIds, setExpandedTripIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedAlasanIds, setExpandedAlasanIds] = useState<
    Record<string, boolean>
  >({});
  const [lastAutoBatch, setLastAutoBatch] =
    useState<RencanaOtomatisResponse | null>(null);
  const [extraWarnings, setExtraWarnings] = useState<string[]>([]);
  const [pendingTripId, setPendingTripId] = useState<string | null>(null);
  const [confirmCancelTrip, setConfirmCancelTrip] =
    useState<TripPengiriman | null>(null);
  const [confirmApproveAllOpen, setConfirmApproveAllOpen] =
    useState<boolean>(false);

  const [batasSimulasiInput, setBatasSimulasiInput] =
    useState<string>('60, 90, 120');
  const [simulasiResults, setSimulasiResults] = useState<
    SimulasiRantaiDinginItem[] | null
  >(null);
  const [simulasiError, setSimulasiError] = useState<string | null>(null);

  const { toasts, pushToast, dismissToast } = useToast();

  const toggleCaraKerja = () => {
    const next = !caraKerjaOpen;
    caraKerjaMemoryFallback = next;
    try {
      window.localStorage.setItem(CARA_KERJA_STORAGE_KEY, String(next));
    } catch {
      // Abaikan bila localStorage diblokir
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CARA_KERJA_EVENT));
    }
  };

  const {
    data: allTrips = [],
    dataUpdatedAt,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useTrips('ALL', undefined, {
    refetchInterval: (data) =>
      data?.some((t) => t.status === 'BERJALAN' || t.status === 'DISETUJUI')
        ? 30_000
        : false,
    refetchIntervalInBackground: false,
  });

  const rencanaMutation = useRencanaOtomatis();
  const simulasiMutation = useSimulasiRantaiDingin();
  const setujuiMutation = useSetujuiTrip();
  const setujuiSemuaMutation = useSetujuiSemua();
  const batalkanMutation = useBatalkanTrip();

  const activeTrips = useMemo(
    () => allTrips.filter(isTripAktif),
    [allTrips]
  );

  const historyTrips = useMemo(
    () =>
      allTrips
        .filter(isTripRiwayat)
        .sort((a, b) => getTripSortTimestamp(b) - getTripSortTimestamp(a)),
    [allTrips]
  );

  // Hitung nomor gelombang per kurir bila kurir yang sama memiliki > 1 perjalanan aktif berurutan
  const gelombangByTripId = useMemo(() => {
    const map = new Map<string, { nomor: number; total: number }>();
    const perKurir = new Map<number, TripPengiriman[]>();
    for (const trip of activeTrips) {
      const arr = perKurir.get(trip.nomorKurir) ?? [];
      arr.push(trip);
      perKurir.set(trip.nomorKurir, arr);
    }
    perKurir.forEach((list) => {
      const sorted = [...list].sort(
        (a, b) => getTripDepartureTimestamp(a) - getTripDepartureTimestamp(b)
      );
      sorted.forEach((trip, idx) => {
        map.set(trip.idTrip, { nomor: idx + 1, total: sorted.length });
      });
    });
    return map;
  }, [activeTrips]);

  const tabCounts = useMemo<Partial<Record<FilterTabKey, number>>>(
    () => ({
      AKTIF: activeTrips.length,
      RENCANA: activeTrips.filter((t) => t.status === 'RENCANA').length,
      DISETUJUI: activeTrips.filter((t) => t.status === 'DISETUJUI').length,
      BERJALAN: activeTrips.filter((t) => t.status === 'BERJALAN').length,
      RIWAYAT: historyTrips.length,
    }),
    [activeTrips, historyTrips]
  );

  const visibleTrips = useMemo(() => {
    switch (statusTab) {
      case 'AKTIF':
        return activeTrips;
      case 'RIWAYAT':
        return historyTrips;
      case 'SIMULASI':
        return [];
      case 'RENCANA':
      case 'DISETUJUI':
      case 'BERJALAN':
        return activeTrips.filter((t) => t.status === statusTab);
    }
  }, [statusTab, activeTrips, historyTrips]);

  const displayedActiveTrips = useMemo(
    () => visibleTrips.filter(isTripAktif),
    [visibleTrips]
  );

  const rencanaTripsInView = useMemo(
    () => visibleTrips.filter((t) => t.status === 'RENCANA'),
    [visibleTrips]
  );

  const activeSummary: RingkasanRencana | null = useMemo(
    () => hitungRingkasanDariTrips(displayedActiveTrips),
    [displayedActiveTrips]
  );

  const hasSelesaiHistory = useMemo(
    () => historyTrips.some((t) => t.status === 'SELESAI'),
    [historyTrips]
  );

  const semuaTripTerjadwalSelesai =
    !isLoading &&
    !isError &&
    !rencanaMutation.isPending &&
    activeTrips.length === 0 &&
    hasSelesaiHistory;

  const autoRefreshAktif = useMemo(
    () =>
      allTrips.some(
        (t) => t.status === 'BERJALAN' || t.status === 'DISETUJUI'
      ),
    [allTrips]
  );

  const jamDiperbarui = useMemo(
    () => formatJamDiperbaruiWib(dataUpdatedAt),
    [dataUpdatedAt]
  );

  const allWarnings = useMemo(() => {
    const set = new Set<string>();
    if (lastAutoBatch) {
      for (const w of lastAutoBatch.peringatan) set.add(w);
    }
    for (const t of displayedActiveTrips) {
      for (const w of t.peringatan ?? []) set.add(w);
    }
    for (const w of extraWarnings) set.add(w);
    return Array.from(set);
  }, [lastAutoBatch, displayedActiveTrips, extraWarnings]);

  const tidakTerjadwalCount = lastAutoBatch?.tidakTerjadwal.length ?? 0;
  const perluPerhatianCount = allWarnings.length + tidakTerjadwalCount;

  const tripKurirById = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of allTrips) {
      map.set(t.idTrip, t.nomorKurir);
    }
    return map;
  }, [allTrips]);

  const toggleTripCard = (idTrip: string) => {
    setExpandedTripIds((prev) => ({
      ...prev,
      [idTrip]: !prev[idTrip],
    }));
  };

  const toggleAlasanPanel = (idTrip: string) => {
    setExpandedAlasanIds((prev) => ({
      ...prev,
      [idTrip]: !prev[idTrip],
    }));
  };

  const handleBuatRencana = () => {
    setExtraWarnings([]);
    rencanaMutation.mutate(undefined, {
      onSuccess: (data) => {
        setLastAutoBatch(data);
        if (
          data.trips.length > 0 &&
          statusTab !== 'AKTIF' &&
          statusTab !== 'RENCANA'
        ) {
          setStatusTab('AKTIF');
        }
        if (data.ringkasan.jumlahTrip > 0) {
          pushToast(
            'success',
            `Berhasil menyusun ${data.ringkasan.jumlahTrip} perjalanan untuk ${data.ringkasan.jumlahPengiriman} pesanan.`,
            'Rencana otomatis siap ditinjau'
          );
        } else if (data.tidakTerjadwal.length > 0) {
          pushToast(
            'info',
            `Belum ada perjalanan terbentuk; ${data.tidakTerjadwal.length} pesanan masuk daftar tidak terjadwal.`,
            'Perlu peninjauan'
          );
        } else {
          pushToast(
            'info',
            'Tidak ada pesanan kurir toko yang siap dirancang saat ini.'
          );
        }
      },
      onError: (err) => {
        const status =
          typeof err === 'object' &&
          err !== null &&
          'response' in err &&
          typeof (err as { response?: { status?: number } }).response?.status ===
            'number'
            ? (err as { response?: { status?: number } }).response?.status
            : undefined;
        const fallback =
          status === 409
            ? 'Ada rencana atau perjalanan yang sedang diproses admin lain. Coba lagi sebentar lagi.'
            : status === 400
              ? 'Permintaan rencana otomatis tidak valid. Periksa data pengiriman.'
              : 'Gagal menyusun rencana otomatis. Silakan coba lagi.';
        pushToast('error', getErrorMessage(err, fallback), 'Gagal menyusun rencana');
      },
    });
  };

  const handleSetujuiTrip = (trip: TripPengiriman) => {
    setPendingTripId(trip.idTrip);
    setujuiMutation.mutate(trip.idTrip, {
      onSuccess: () => {
        pushToast(
          'success',
          `Perjalanan Kurir ${trip.nomorKurir} disetujui dan siap berangkat di Mode Kurir (HP).`,
          'Perjalanan disetujui'
        );
        setPendingTripId(null);
      },
      onError: (err) => {
        pushToast(
          'error',
          getErrorMessage(
            err,
            `Gagal menyetujui perjalanan Kurir ${trip.nomorKurir}.`
          ),
          'Gagal menyetujui'
        );
        setPendingTripId(null);
      },
    });
  };

  const handleConfirmBatalkanTrip = () => {
    if (!confirmCancelTrip) return;
    const target = confirmCancelTrip;
    setPendingTripId(target.idTrip);
    batalkanMutation.mutate(target.idTrip, {
      onSuccess: () => {
        pushToast(
          'success',
          `Perjalanan Kurir ${target.nomorKurir} dibatalkan dan semua pesanan dilepaskan kembali ke daftar siap dirancang.`,
          'Perjalanan dibatalkan'
        );
        setPendingTripId(null);
        setConfirmCancelTrip(null);
      },
      onError: (err) => {
        pushToast(
          'error',
          getErrorMessage(
            err,
            `Gagal membatalkan perjalanan Kurir ${target.nomorKurir}.`
          ),
          'Gagal membatalkan'
        );
        setPendingTripId(null);
        setConfirmCancelTrip(null);
      },
    });
  };

  const handleConfirmSetujuiSemua = () => {
    setExtraWarnings([]);
    setujuiSemuaMutation.mutate(undefined, {
      onSuccess: (res) => {
        if (res.peringatan.length > 0) {
          setExtraWarnings(res.peringatan);
        }
        setConfirmApproveAllOpen(false);
        if (res.jumlahDisetujui > 0) {
          pushToast(
            'success',
            `${res.jumlahDisetujui} rencana perjalanan disetujui sekaligus dan kini siap berangkat.`,
            'Semua rencana disetujui'
          );
        } else {
          pushToast(
            'info',
            'Tidak ada rencana valid yang dapat disetujui.'
          );
        }
      },
      onError: (err) => {
        setConfirmApproveAllOpen(false);
        pushToast(
          'error',
          getErrorMessage(err, 'Gagal menyetujui seluruh rencana perjalanan.'),
          'Gagal menyetujui semua'
        );
      },
    });
  };

  const persenHematUrutanMasuk = useMemo(() => {
    if (!activeSummary || activeSummary.kmBaselineUrutanMasuk <= 0) return null;
    return Number(
      (
        ((activeSummary.kmBaselineUrutanMasuk - activeSummary.kmOptimasi) /
          activeSummary.kmBaselineUrutanMasuk) *
        100
      ).toFixed(2)
    );
  }, [activeSummary]);

  const bestSimulasiTotalKm = useMemo(() => {
    if (!simulasiResults || simulasiResults.length === 0) return null;
    const kandidat = simulasiResults.filter((r) => r.jumlahTrip > 0);
    if (kandidat.length === 0) return null;
    const minTidakTerjadwal = Math.min(
      ...kandidat.map((r) => r.jumlahTidakTerjadwal)
    );
    const layak = kandidat.filter(
      (r) => r.jumlahTidakTerjadwal === minTidakTerjadwal
    );
    return Math.min(...layak.map((r) => r.totalKm));
  }, [simulasiResults]);

  const bestSimulasiMinTidakTerjadwal = useMemo(() => {
    if (!simulasiResults || simulasiResults.length === 0) return null;
    const kandidat = simulasiResults.filter((r) => r.jumlahTrip > 0);
    if (kandidat.length === 0) return null;
    return Math.min(...kandidat.map((r) => r.jumlahTidakTerjadwal));
  }, [simulasiResults]);

  const handleJalankanSimulasi = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSimulasiError(null);

    const bagian = batasSimulasiInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (bagian.length === 0 || bagian.length > 5) {
      setSimulasiError(
        'Masukkan 1 sampai 5 nilai batas menit (dipisahkan koma).'
      );
      return;
    }

    const parsed: number[] = [];
    for (const token of bagian) {
      if (!/^\d+$/.test(token)) {
        setSimulasiError(
          `Nilai "${token}" tidak valid; gunakan angka bulat menit.`
        );
        return;
      }
      const val = Number(token);
      if (val < 30 || val > 240) {
        setSimulasiError(
          'Setiap batas menit harus berada pada rentang 30 sampai 240 menit.'
        );
        return;
      }
      parsed.push(val);
    }

    const normalizedParam = parsed.join(',');
    simulasiMutation.mutate(normalizedParam, {
      onSuccess: (rows) => {
        setSimulasiResults(rows);
        pushToast(
          'success',
          `Simulasi selesai untuk ${rows.length} skenario batas rantai dingin (tidak mengubah data).`
        );
      },
      onError: (err) => {
        const msg = getErrorMessage(
          err,
          'Gagal menjalankan simulasi batas rantai dingin.'
        );
        setSimulasiError(msg);
        pushToast('error', msg, 'Simulasi gagal');
      },
    });
  };

  const renderTripDetailBody = (trip: TripPengiriman) => {
    const stopKurir = toStopKurirList(trip);
    const garisRute = resolveGarisRute(trip);
    const refBerangkat = trip.berangkatAktual ?? trip.berangkatPerkiraan;
    const sumberRuteAman: 'RUTE_ASLI' | 'PERKIRAAN' =
      trip.sumberRute === 'RUTE_ASLI' ? 'RUTE_ASLI' : 'PERKIRAAN';
    const mapsUrl = buildGoogleMapsUrl(TOKO_COORDS, trip.stops);
    const mapKey = `${trip.idTrip}-${trip.stops
      .map((s) => s.idDelivery)
      .join(',')}-${sumberRuteAman}-${garisRute ? garisRute.coordinates.length : 0}`;

    return (
      <div className="space-y-5">
        {/* Baris Info Tambahan & Tautan Google Maps untuk Kurir */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-[#4B5068] space-y-0.5">
            <p className="tabular-nums">
              {trip.berangkatAktual ? 'Berangkat aktual:' : 'Perkiraan berangkat:'}{' '}
              <strong className="text-[#171725]">
                {formatJamTripWib(refBerangkat)}
              </strong>{' '}
              • {trip.selesaiAktual ? 'Selesai aktual:' : 'Perkiraan pulang:'}{' '}
              <strong className="text-[#171725]">
                {formatJamTripWib(
                  trip.selesaiAktual ?? trip.pulangPerkiraan,
                  refBerangkat
                )}
              </strong>
            </p>
            {trip.disetujuiOleh && (
              <p className="text-xs text-[#0F5132] font-semibold">
                Disetujui oleh {trip.disetujuiOleh}
                {trip.disetujuiPada
                  ? ` pada ${formatJamTripWib(
                      trip.disetujuiPada,
                      trip.berangkatPerkiraan
                    )}`
                  : ''}
              </p>
            )}
          </div>

          {stopKurir.length > 0 && (
            <div className="space-y-1 shrink-0 self-start sm:self-auto">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#F75C03]/40 hover:bg-[#FFF7ED] text-[#C2410C] text-xs font-bold transition-colors"
              >
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span>Buka rute di Google Maps (untuk kurir)</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
              {stopKurir.length > 9 && (
                <p className="text-xs text-[#5F6479]">
                  Google Maps memuat 9 titik pertama dari {stopKurir.length}{' '}
                  titik.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Ringkasan Angka Trip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
            <span className="text-xs font-semibold text-[#4B5068] block mb-0.5">
              Total Jarak (PP)
            </span>
            <span className="font-heading text-base sm:text-lg font-extrabold text-[#171725] tabular-nums">
              {formatAngka(trip.totalJarakKm)} km
            </span>
          </div>

          <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
            <span className="text-xs font-semibold text-[#4B5068] block mb-0.5">
              Total Durasi
            </span>
            <span className="font-heading text-base sm:text-lg font-extrabold text-[#171725] tabular-nums">
              {trip.totalMenit ?? 0} menit
            </span>
          </div>

          <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
            <span className="text-xs font-semibold text-[#4B5068] block mb-0.5">
              Muatan Motor
            </span>
            <span className="font-heading text-base sm:text-lg font-extrabold text-[#171725] inline-flex items-center gap-1 tabular-nums">
              <Scale className="w-4 h-4 text-[#4737FF] shrink-0" />
              <span>
                {formatAngka(trip.bebanKg, 1)} kg /{' '}
                {formatAngka(trip.bebanLiter, 1)} L
              </span>
            </span>
          </div>

          <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
            <span className="text-xs font-semibold text-[#4B5068] block mb-0.5">
              Jumlah Pesanan
            </span>
            <span className="font-heading text-base sm:text-lg font-extrabold text-[#4737FF] inline-flex items-center gap-1 tabular-nums">
              <Snowflake className="w-4 h-4 shrink-0" />
              <span>{trip.stops.length} titik</span>
            </span>
          </div>
        </div>

        {/* Peta Rute (mempertahankan garis jalan OSRM, Tampilan awal / Fokus ke toko, klik untuk zoom) */}
        {stopKurir.length > 0 && (
          <PetaRute
            key={mapKey}
            toko={TOKO_COORDS}
            stops={stopKurir}
            garisRute={garisRute}
            sumberRute={sumberRuteAman}
            tampilkanGarisPerkiraan
            className="h-[340px] sm:h-[400px] w-full"
          />
        )}

        {/* Daftar Stop Berurutan */}
        <div className="space-y-2.5">
          <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            Urutan Pengantaran ({trip.stops.length} pesanan)
          </h3>

          {trip.stops.length === 0 ? (
            <p className="text-sm text-[#4B5068] bg-[#F8FAFF] border border-[#E6E8F0] rounded-xl p-3.5">
              Tidak ada pesanan aktif pada perjalanan ini.
            </p>
          ) : (
            <ol className="space-y-2.5">
              {trip.stops.map((stop, idx) => {
                const hasSlot = Boolean(stop.slotMulai || stop.slotSelesai);
                return (
                  <li
                    key={stop.idDelivery}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF] p-3.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[#C2410C] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {stop.urutanStop ?? idx + 1}
                      </span>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {stop.idOrder ? (
                            <Link
                              href={`/orders/${stop.idOrder}`}
                              className="font-mono text-sm font-extrabold text-[#4737FF] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Pesanan #{stop.idOrder.slice(0, 8)}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          ) : (
                            <span className="font-mono text-sm font-bold text-[#4737FF]">
                              Pengiriman #{stop.idDelivery.slice(0, 8)}
                            </span>
                          )}

                          {hasSlot && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E7EFFF] text-[#3529BF] text-xs font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Slot{' '}
                                {formatJamTripWib(
                                  stop.slotMulai,
                                  trip.berangkatPerkiraan
                                )}
                                {' - '}
                                {formatJamTripWib(
                                  stop.slotSelesai,
                                  stop.slotMulai ?? trip.berangkatPerkiraan
                                )}
                              </span>
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-medium text-[#171725] leading-snug break-words">
                          {stop.alamatTujuan}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col sm:items-end gap-x-4 gap-y-0.5 pl-10 sm:pl-0 text-sm shrink-0 tabular-nums">
                      <span className="font-semibold text-[#171725]">
                        {formatAngka(stop.jarakRuasKm)} km
                        {stop.menitEstimasiRuas !== null
                          ? ` (${stop.menitEstimasiRuas} mnt)`
                          : ''}
                      </span>
                      {stop.aktualTiba ? (
                        <span className="text-[#0F5132] font-extrabold">
                          Tiba aktual:{' '}
                          {formatJamTripWib(stop.aktualTiba, refBerangkat)}
                        </span>
                      ) : (
                        <span className="text-[#4737FF] font-extrabold">
                          Perkiraan tiba:{' '}
                          {formatJamTripWib(stop.estimasiTiba, refBerangkat)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
        {/* Header & Tombol Aksi Utama */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
              PENJADWALAN KURIR TOKO
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
              Rencana Otomatis Pengiriman
            </h1>
            <p className="text-sm text-[#4B5068] mt-1.5 max-w-2xl leading-relaxed">
              Gabungkan pesanan kurir motor toko yang searah secara otomatis agar
              lebih hemat jarak dan produk beku tetap aman sampai tujuan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => refetch()}
                disabled={isFetching}
                title={isFetching ? 'Sedang memperbarui daftar perjalanan' : undefined}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F1F3F8] disabled:opacity-60 text-[#171725] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-2xs"
              >
                <RefreshCw
                  className={`w-4 h-4 text-[#4737FF] ${isFetching ? 'animate-spin' : ''}`}
                />
                <span>{isFetching ? 'Memuat...' : 'Muat Ulang'}</span>
              </button>

              {jamDiperbarui && (
                <span
                  className="text-xs font-medium text-[#5F6479] tabular-nums whitespace-nowrap"
                  title={
                    autoRefreshAktif
                      ? 'Menyegarkan otomatis setiap 30 detik selama ada perjalanan siap berangkat atau sedang mengantar dan tab aktif'
                      : 'Waktu pembaruan terakhir'
                  }
                >
                  Diperbarui {jamDiperbarui}
                </span>
              )}
            </div>

            {rencanaTripsInView.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmApproveAllOpen(true)}
                disabled={
                  setujuiSemuaMutation.isPending || rencanaMutation.isPending
                }
                title={
                  setujuiSemuaMutation.isPending
                    ? 'Sedang menyetujui rencana perjalanan'
                    : rencanaMutation.isPending
                      ? 'Tunggu proses penyusunan rencana selesai'
                      : undefined
                }
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCheck className="w-4 h-4" />
                <span>
                  {setujuiSemuaMutation.isPending
                    ? 'Menyetujui...'
                    : `Setujui Semua (${rencanaTripsInView.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleBuatRencana}
              disabled={rencanaMutation.isPending}
              title={
                rencanaMutation.isPending
                  ? 'Sedang menyusun rencana perjalanan otomatis'
                  : undefined
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles
                className={`w-4 h-4 ${rencanaMutation.isPending ? 'animate-pulse' : ''}`}
              />
              <span>
                {rencanaMutation.isPending
                  ? 'Menyusun Rencana...'
                  : 'Buat Rencana Otomatis'}
              </span>
            </button>
          </div>
        </div>

        {/* Panel Cara Kerja (Lipat, Default Terbuka pada Kunjungan Pertama) */}
        <section
          aria-label="Cara kerja rencana otomatis"
          className="ff-card bg-white mb-6 overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={caraKerjaOpen}
            aria-controls="panel-cara-kerja-rencana"
            onClick={toggleCaraKerja}
            className="w-full px-4 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFF] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </span>
              <span>
                <span className="font-heading text-base font-extrabold text-[#171725] block">
                  Cara kerja Rencana Otomatis
                </span>
                <span className="text-xs text-[#4B5068]">
                  Panduan singkat 4 langkah dan 3 aturan utama penggabungan rute
                </span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4737FF] shrink-0">
              <span>{caraKerjaOpen ? 'Sembunyikan' : 'Tampilkan'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  caraKerjaOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          {caraKerjaOpen && (
            <div
              id="panel-cara-kerja-rencana"
              className="px-4 sm:px-6 pb-5 pt-4 border-t border-[#E6E8F0] space-y-4"
            >
              <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    no: 1,
                    judul: 'Susun rencana',
                    isi: 'Sistem mengelompokkan pesanan kurir toko yang searah ke rute paling ringkas.',
                  },
                  {
                    no: 2,
                    judul: 'Tinjau & setujui',
                    isi: 'Periksa urutan pengantaran, perkiraan tiba, dan peta, lalu tekan Setujui.',
                  },
                  {
                    no: 3,
                    judul: 'Kurir berangkat',
                    isi: 'Perjalanan yang disetujui otomatis tampil di Mode Kurir (HP) untuk dijalankan.',
                  },
                  {
                    no: 4,
                    judul: 'Pantau selesai',
                    isi: 'Halaman ini memperbarui progres otomatis saat kurir menyelesaikan pengantaran.',
                  },
                ].map((langkah) => (
                  <li
                    key={langkah.no}
                    className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-3.5 space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#4737FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                        {langkah.no}
                      </span>
                      <span className="font-heading text-sm font-extrabold text-[#171725]">
                        {langkah.judul}
                      </span>
                    </div>
                    <p className="text-sm text-[#4B5068] leading-snug">
                      {langkah.isi}
                    </p>
                  </li>
                ))}
              </ol>

              <div className="rounded-2xl bg-[#E7EFFF]/55 border border-[#D1CDFF] p-4 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#3529BF]">
                  Tiga aturan utama yang selalu dijaga sistem
                </p>
                <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm text-[#171725]">
                  <li>
                    <strong>Kapasitas motor:</strong> berat dan volume muatan
                    setiap perjalanan selalu dijaga dalam batas angkut motor
                    toko.
                  </li>
                  <li>
                    <strong>Keamanan produk beku:</strong> lama produk berada di
                    luar freezer dibatasi agar mutu makanan beku tetap aman.
                  </li>
                  <li>
                    <strong>Slot waktu pelanggan:</strong> keberangkatan diatur
                    agar kurir tidak datang sebelum waktu mulai maupun melewati
                    batas akhir slot.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* Pesan Status Bila Semua Perjalanan Terjadwal Sudah Selesai */}
        {semuaTripTerjadwalSelesai && (
          <div
            role="status"
            className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#159A68]/30 bg-[#ECFDF5] p-4 text-sm text-[#0F5132]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#159A68]" />
              <div>
                <p className="font-extrabold">
                  Semua pengiriman terjadwal telah selesai
                </p>
                <p className="text-sm text-[#0F5132]/90 mt-0.5">
                  Ringkasan hasil perjalanan yang sudah selesai dapat dilihat di
                  tab Riwayat atau halaman Metrik Pengiriman.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {statusTab !== 'RIWAYAT' && (
                <button
                  type="button"
                  onClick={() => setStatusTab('RIWAYAT')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#159A68]/30 text-xs font-bold text-[#0F5132] hover:bg-[#159A68]/10 transition-colors cursor-pointer"
                >
                  <History className="w-4 h-4" />
                  <span>Lihat Riwayat</span>
                </button>
              )}
              <Link
                href="/admin/deliveries/metrik"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-bold hover:bg-[#0B3D26] transition-colors"
              >
                <span>Buka Metrik</span>
              </Link>
            </div>
          </div>
        )}

        {/* 3 Kartu Ringkasan Rencana Aktif + Accordion Perbandingan Lengkap (hanya tampil pada tab aktif) */}
        {!isError && statusTab !== 'RIWAYAT' && statusTab !== 'SIMULASI' && (
          <section aria-label="Ringkasan Rencana Aktif" className="mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E7EFFF] text-[#3529BF] text-xs font-extrabold uppercase tracking-wide">
                  Rencana aktif
                </span>
                <span className="text-xs text-[#4B5068]">
                  {activeSummary
                    ? `Menghitung ${activeSummary.jumlahTrip} perjalanan aktif yang ditampilkan`
                    : 'Hanya menghitung perjalanan aktif yang sedang ditampilkan'}
                </span>
              </div>
              <Link
                href="/admin/deliveries/metrik"
                className="text-xs font-bold text-[#4737FF] hover:underline"
              >
                Metrik perjalanan selesai →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Kartu 1: Pengiriman diatur */}
              <div className="ff-card bg-white p-4 sm:p-5">
                <p className="text-xs font-semibold text-[#4B5068]">
                  Pengiriman diatur
                </p>
                <p className="font-heading text-2xl font-extrabold text-[#171725] mt-1 tabular-nums">
                  {activeSummary
                    ? `${activeSummary.jumlahPengiriman} pesanan`
                    : '-'}
                </p>
                <p className="text-sm text-[#4B5068] mt-1 tabular-nums">
                  {activeSummary
                    ? `Dalam ${activeSummary.jumlahTrip} perjalanan aktif`
                    : 'Belum ada perjalanan aktif ditampilkan'}
                </p>
              </div>

              {/* Kartu 2: Hemat jarak dibanding kirim satu-satu (tanpa duplikasi persen) */}
              <div className="ff-card bg-white p-4 sm:p-5 border-[#159A68]/30 bg-gradient-to-br from-white to-[#ECFDF5]/60">
                <p className="text-xs font-semibold text-[#0F5132]">
                  Hemat jarak dibanding kirim satu per satu
                </p>
                <p className="font-heading text-2xl font-extrabold text-[#0F5132] mt-1 tabular-nums">
                  {activeSummary
                    ? `${formatAngka(activeSummary.persenHemat)}%`
                    : '-'}
                </p>
                <p className="text-sm text-[#0F5132] mt-1 tabular-nums">
                  {activeSummary ? (
                    <>
                      Hemat{' '}
                      <strong>
                        {formatAngka(
                          Math.max(
                            0,
                            activeSummary.kmBaselineIndividual -
                              activeSummary.kmOptimasi
                          )
                        )}{' '}
                        km
                      </strong>{' '}
                      ({formatAngka(activeSummary.kmOptimasi)} km total)
                    </>
                  ) : (
                    'Ringkasan perjalanan selesai ada di Metrik'
                  )}
                </p>
              </div>

              {/* Kartu 3: Perlu perhatian */}
              <div
                className={`ff-card p-4 sm:p-5 ${
                  perluPerhatianCount > 0
                    ? 'bg-orange-50/80 border-orange-200'
                    : 'bg-white'
                }`}
              >
                <p
                  className={`text-xs font-semibold ${
                    perluPerhatianCount > 0
                      ? 'text-[#C2410C]'
                      : 'text-[#4B5068]'
                  }`}
                >
                  Perlu perhatian
                </p>
                <p
                  className={`font-heading text-2xl font-extrabold mt-1 tabular-nums ${
                    perluPerhatianCount > 0
                      ? 'text-[#C2410C]'
                      : activeSummary
                        ? 'text-[#0F5132]'
                        : 'text-[#171725]'
                  }`}
                >
                  {activeSummary || perluPerhatianCount > 0
                    ? `${perluPerhatianCount} catatan`
                    : '-'}
                </p>
                <p className="text-sm text-[#4B5068] mt-1 tabular-nums">
                  {perluPerhatianCount > 0
                    ? `${allWarnings.length} peringatan • ${tidakTerjadwalCount} tidak terjadwal`
                    : activeSummary
                      ? 'Semua rute & kendala aman'
                      : 'Tidak ada peringatan aktif'}
                </p>
              </div>
            </div>

            {/* Accordion: Lihat perbandingan lengkap */}
            <div className="rounded-2xl bg-white border border-[#E6E8F0] overflow-hidden">
              <button
                type="button"
                aria-expanded={perbandinganOpen}
                aria-controls="panel-perbandingan-lengkap"
                onClick={() => setPerbandinganOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F8FAFF] transition-colors cursor-pointer"
              >
                <span className="text-sm font-bold text-[#4737FF]">
                  Lihat perbandingan lengkap
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#4737FF] transition-transform duration-150 ${
                    perbandinganOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {perbandinganOpen && (
                <div
                  id="panel-perbandingan-lengkap"
                  className="px-4 pb-4 pt-3 border-t border-[#E6E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm"
                >
                  <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3.5 space-y-1">
                    <p className="text-xs font-bold text-[#4B5068]">
                      Dibanding kirim satu per satu (tanpa penggabungan)
                    </p>
                    {activeSummary ? (
                      <>
                        <p className="font-heading text-lg font-extrabold text-[#171725] tabular-nums">
                          {formatAngka(activeSummary.kmOptimasi)} km{' '}
                          <span className="text-xs font-medium text-[#5F6479]">
                            vs
                          </span>{' '}
                          <span className="line-through text-[#5F6479]">
                            {formatAngka(activeSummary.kmBaselineIndividual)} km
                          </span>
                        </p>
                        <p className="text-xs font-semibold text-[#0F5132] tabular-nums">
                          Hemat {formatAngka(activeSummary.persenHemat)}% (
                          {formatAngka(
                            Math.max(
                              0,
                              activeSummary.kmBaselineIndividual -
                                activeSummary.kmOptimasi
                            )
                          )}{' '}
                          km)
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-[#5F6479]">
                        Belum ada perjalanan aktif untuk dibandingkan.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3.5 space-y-1">
                    <p className="text-xs font-bold text-[#4B5068]">
                      Dibanding urutan pesanan masuk
                    </p>
                    {activeSummary ? (
                      <>
                        <p className="font-heading text-lg font-extrabold text-[#171725] tabular-nums">
                          {formatAngka(activeSummary.kmOptimasi)} km{' '}
                          <span className="text-xs font-medium text-[#5F6479]">
                            vs
                          </span>{' '}
                          <span className="text-[#4B5068]">
                            {formatAngka(activeSummary.kmBaselineUrutanMasuk)} km
                          </span>
                        </p>
                        <p className="text-xs font-semibold text-[#4B5068] tabular-nums">
                          {persenHematUrutanMasuk !== null
                            ? `Hemat ${formatAngka(persenHematUrutanMasuk)}% dibanding urutan pesanan masuk`
                            : 'Belum ada pembanding urutan masuk'}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-[#5F6479]">
                        Belum ada perjalanan aktif untuk dibandingkan.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Alert Kuning Peringatan[] */}
        {allWarnings.length > 0 && (
          <div
            role="status"
            className="mb-6 rounded-2xl border border-orange-200 bg-orange-50/80 p-4 sm:p-5 space-y-2"
          >
            <p className="text-sm font-extrabold text-[#9A3412] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#F75C03]" />
              <span>Catatan &amp; Peringatan ({allWarnings.length})</span>
            </p>
            <ul className="list-disc list-inside text-sm text-[#9A3412] space-y-1">
              {allWarnings.map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Tab Filter Status Perjalanan */}
        <div
          role="tablist"
          aria-label="Filter status perjalanan"
          className="flex flex-wrap items-center gap-2 mb-5"
        >
          {FILTER_TAB_OPTIONS.map((opt) => {
            const active = statusTab === opt.value;
            const count = tabCounts[opt.value];
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusTab(opt.value)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#4737FF] text-white border-[#4737FF] shadow-2xs'
                    : 'bg-white text-[#4B5068] border-[#E6E8F0] hover:bg-[#F8FAFF]'
                }`}
              >
                <span>{opt.label}</span>
                {typeof count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#F1F3F8] text-[#4B5068]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Loading Skeleton */}
        {(isLoading || rencanaMutation.isPending) && statusTab !== 'SIMULASI' && (
          <div className="space-y-4 animate-pulse mb-6">
            {[1, 2].map((n) => (
              <div key={n} className="ff-card bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="h-6 w-2/3 rounded-xl bg-[#F1F3F8]" />
                  <div className="h-9 w-28 rounded-xl bg-[#F1F3F8]" />
                </div>
                <div className="h-4 w-1/2 rounded-lg bg-[#F1F3F8]" />
              </div>
            ))}
          </div>
        )}

        {/* Error Fetch Daftar Trip */}
        {!isLoading && isError && (
          <div
            role="alert"
            className="ff-card bg-white border-[#E5484D]/30 p-6 text-center mb-6"
          >
            <AlertCircle className="w-8 h-8 text-[#E5484D] mx-auto mb-2" />
            <p className="text-base font-bold text-[#171725] mb-1">
              Gagal Memuat Daftar Perjalanan
            </p>
            <p className="text-sm text-[#B91C1C] mb-4">
              {getErrorMessage(error, 'Tidak dapat menghubungi server.')}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Empty State (Selalu Menyebut Langkah Berikutnya) */}
        {!isLoading &&
          !isError &&
          !rencanaMutation.isPending &&
          statusTab !== 'SIMULASI' &&
          visibleTrips.length === 0 && (
            <section className="ff-card bg-white p-8 sm:p-10 text-center mb-6">
              {statusTab === 'RIWAYAT' ? (
                <>
                  <History className="w-11 h-11 text-[#ACA5FF] mx-auto mb-3" />
                  <h2 className="font-heading text-lg font-extrabold text-[#171725]">
                    Belum ada riwayat perjalanan
                  </h2>
                  <p className="text-sm text-[#4B5068] mt-1.5 max-w-md mx-auto leading-relaxed">
                    Perjalanan yang sudah selesai atau dibatalkan akan tercatat
                    di sini. Langkah berikutnya: buka tab Aktif atau susun
                    rencana otomatis untuk pesanan baru.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStatusTab('AKTIF')}
                      className="px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                    >
                      Buka Tab Aktif
                    </button>
                    <Link
                      href="/admin/deliveries"
                      className="px-4 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-sm font-bold text-[#171725]"
                    >
                      Lihat Semua Pengiriman
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <Truck className="w-11 h-11 text-[#ACA5FF] mx-auto mb-3" />
                  <h2 className="font-heading text-lg font-extrabold text-[#171725]">
                    {statusTab === 'AKTIF'
                      ? 'Tidak ada perjalanan aktif'
                      : `Belum ada perjalanan "${getTripStatusInfo(statusTab).label}"`}
                  </h2>
                  <p className="text-sm text-[#4B5068] mt-1.5 max-w-lg mx-auto leading-relaxed">
                    {statusTab === 'AKTIF' && hasSelesaiHistory
                      ? 'Semua pengiriman terjadwal telah selesai. Langkah berikutnya: tekan Buat Rencana Otomatis bila ada pesanan baru, atau buka Riwayat untuk meninjau perjalanan sebelumnya.'
                      : statusTab === 'BERJALAN'
                        ? 'Belum ada kurir yang sedang mengantar. Langkah berikutnya: buka Mode Kurir (HP) untuk memulai perjalanan yang sudah Siap berangkat.'
                        : statusTab === 'DISETUJUI'
                          ? 'Belum ada perjalanan yang siap berangkat. Langkah berikutnya: tinjau tab Menunggu persetujuan dan tekan Setujui.'
                          : 'Langkah berikutnya: tekan Buat Rencana Otomatis untuk mengelompokkan pesanan kurir toko yang siap kirim.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {statusTab === 'BERJALAN' ? (
                      <Link
                        href="/admin/deliveries/kurir"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
                      >
                        <Navigation className="w-4 h-4" />
                        <span>Buka Mode Kurir (HP)</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={handleBuatRencana}
                        disabled={rencanaMutation.isPending}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Buat Rencana Otomatis</span>
                      </button>
                    )}

                    {statusTab !== 'AKTIF' && activeTrips.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStatusTab('AKTIF')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] text-[#171725] text-sm font-bold transition-colors cursor-pointer"
                      >
                        <span>Lihat Perjalanan Aktif ({activeTrips.length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setStatusTab('RIWAYAT')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold text-[#4737FF] hover:bg-[#E7EFFF]/60 underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      <History className="w-4 h-4" />
                      <span>
                        Lihat Riwayat
                        {historyTrips.length > 0
                          ? ` (${historyTrips.length})`
                          : ''}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

        {/* Daftar Kartu Perjalanan Aktif (Ringkas + Detail Terbuka Saat Diklik) */}
        {!isLoading &&
          !isError &&
          !rencanaMutation.isPending &&
          statusTab !== 'RIWAYAT' &&
          statusTab !== 'SIMULASI' &&
          visibleTrips.length > 0 && (
            <div className="space-y-4 mb-8">
              {visibleTrips.map((trip) => {
                const statusInfo = getTripStatusInfo(trip.status);
                const refBerangkat =
                  trip.berangkatAktual ?? trip.berangkatPerkiraan;
                const jamBerangkat = formatJamSingkatTanpaWib(refBerangkat);
                const gelombangInfo = gelombangByTripId.get(trip.idTrip);
                const multiGelombang =
                  gelombangInfo !== undefined && gelombangInfo.total > 1;
                const amanBeku = isTripAmanProdukBeku(trip);
                const isExpanded = Boolean(expandedTripIds[trip.idTrip]);
                const detailPanelId = `detail-trip-${trip.idTrip}`;

                const isTripBusy =
                  pendingTripId === trip.idTrip &&
                  (setujuiMutation.isPending || batalkanMutation.isPending);
                const canApprove = trip.status === 'RENCANA';
                const canCancel =
                  trip.status === 'RENCANA' || trip.status === 'DISETUJUI';
                const alasanTidakDigabung = trip.alasanTidakDigabung ?? [];
                const isAlasanOpen = Boolean(expandedAlasanIds[trip.idTrip]);
                const alasanPanelId = `alasan-tidak-digabung-${trip.idTrip}`;

                return (
                  <section
                    key={trip.idTrip}
                    className="ff-card bg-white"
                  >
                    {/* Baris Ringkas Kartu Trip */}
                    <div className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Satu baris judul ringkas */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                          <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                            Kurir {trip.nomorKurir}
                            {multiGelombang
                              ? `, gelombang ${gelombangInfo.nomor}`
                              : ''}
                          </h2>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>

                          {multiGelombang && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E7EFFF] text-[#3529BF] border border-[#D1CDFF] tabular-nums">
                              Gelombang {gelombangInfo.nomor}/
                              {gelombangInfo.total}
                            </span>
                          )}

                          {trip.sumberRute && (
                            <LencanaSumberRute sumber={trip.sumberRute} />
                          )}

                          {alasanTidakDigabung.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={isAlasanOpen}
                              aria-controls={alasanPanelId}
                              onClick={() => toggleAlasanPanel(trip.idTrip)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border border-orange-200 bg-orange-50 text-[#C2410C] hover:bg-orange-100 transition-colors cursor-pointer"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Mengapa tidak digabung?</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                  isAlasanOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          )}
                        </div>

                        {/* Ringkasan satu baris: X pesanan • berangkat HH.mm • Y km • Aman untuk produk beku */}
                        <p className="text-sm text-[#4B5068] flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                          <strong className="text-[#171725]">
                            {trip.stops.length} pesanan
                          </strong>
                          <span aria-hidden="true">•</span>
                          <span>
                            berangkat{' '}
                            <strong className="text-[#171725]">
                              {jamBerangkat}
                            </strong>
                          </span>
                          <span aria-hidden="true">•</span>
                          <strong className="text-[#171725]">
                            {formatAngka(trip.totalJarakKm)} km
                          </strong>
                          <span aria-hidden="true">•</span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              amanBeku ? 'text-[#0F5132]' : 'text-[#B91C1C]'
                            }`}
                          >
                            <Snowflake className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {amanBeku
                                ? 'Aman untuk produk beku'
                                : 'Perlu cek durasi produk beku'}
                            </span>
                          </span>
                        </p>
                      </div>

                      {/* Hierarki Tombol Aksi */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canApprove && (
                          <button
                            type="button"
                            onClick={() => handleSetujuiTrip(trip)}
                            disabled={isTripBusy}
                            title={
                              isTripBusy
                                ? 'Sedang memproses perjalanan ini'
                                : undefined
                            }
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 text-white text-sm font-extrabold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Check className="w-4 h-4" />
                            <span>
                              {isTripBusy ? 'Memproses...' : 'Setujui'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={detailPanelId}
                          onClick={() => toggleTripCard(trip.idTrip)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] hover:border-[#4737FF] text-[#4737FF] text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span>
                            {isExpanded ? 'Tutup detail' : 'Lihat peta & detail'}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelTrip(trip)}
                            disabled={isTripBusy}
                            title={
                              isTripBusy
                                ? 'Sedang memproses perjalanan ini'
                                : undefined
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[#B91C1C] hover:bg-[#E5484D]/10 disabled:opacity-50 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            <span>Batalkan</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Panel Alasan Tidak Digabung */}
                    {alasanTidakDigabung.length > 0 && isAlasanOpen && (
                      <div
                        id={alasanPanelId}
                        role="region"
                        aria-label="Alasan trip tidak digabung"
                        className="mx-4 sm:mx-5 mb-4 rounded-2xl border border-orange-200 bg-orange-50/80 p-4 space-y-2.5"
                      >
                        <p className="text-xs font-extrabold text-[#9A3412] flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-[#F75C03]" />
                          <span>
                            Alasan perjalanan ini tidak digabung dengan
                            perjalanan berdekatan ({alasanTidakDigabung.length})
                          </span>
                        </p>
                        <ul className="space-y-2">
                          {alasanTidakDigabung.map((item, idx) => {
                            const partnerId =
                              item.idTripA === trip.idTrip
                                ? item.idTripB
                                : item.idTripA;
                            const partnerKurir = tripKurirById.get(partnerId);
                            const kodeInfo = getKodeTidakDigabungInfo(item.kode);
                            return (
                              <li
                                key={`${item.idTripA}-${item.idTripB}-${item.kode}-${idx}`}
                                className="rounded-xl bg-white/90 border border-orange-200 px-3.5 py-2.5 text-sm text-[#171725] space-y-1"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold border ${kodeInfo.badgeClass}`}
                                  >
                                    {kodeInfo.label}
                                  </span>
                                  {partnerKurir !== undefined && (
                                    <span className="text-xs font-bold text-[#4B5068]">
                                      vs Kurir {partnerKurir}
                                    </span>
                                  )}
                                </div>
                                <p className="leading-snug font-medium">
                                  {item.pesan}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {/* Detail Trip (Peta & Daftar Stop Terbuka Saat Diklik) */}
                    {isExpanded && (
                      <div
                        id={detailPanelId}
                        className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6 border-t border-[#E6E8F0]"
                      >
                        {renderTripDetailBody(trip)}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

        {/* Daftar Kartu Riwayat Ringkas (Accordion, Terbaru Dulu, Peta Dimuat Saat Dibuka) */}
        {!isLoading &&
          !isError &&
          !rencanaMutation.isPending &&
          statusTab === 'RIWAYAT' &&
          visibleTrips.length > 0 && (
            <div className="space-y-3 mb-8">
              {visibleTrips.map((trip) => {
                const statusInfo = getTripStatusInfo(trip.status);
                const isExpanded = Boolean(expandedTripIds[trip.idTrip]);
                const panelId = `riwayat-panel-${trip.idTrip}`;
                const refBerangkat =
                  trip.berangkatAktual ?? trip.berangkatPerkiraan;
                const tanggalTrip = formatTanggalSingkatWib(
                  trip.selesaiAktual ??
                    trip.berangkatAktual ??
                    trip.dibuatPada ??
                    trip.berangkatPerkiraan
                );

                return (
                  <section
                    key={trip.idTrip}
                    className="ff-card bg-white"
                  >
                    <div className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                            Kurir {trip.nomorKurir}
                          </h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>
                          {trip.sumberRute && (
                            <LencanaSumberRute sumber={trip.sumberRute} />
                          )}
                          {tanggalTrip && (
                            <span className="text-xs font-medium text-[#5F6479]">
                              {tanggalTrip}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4B5068] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
                            Berangkat aktual:{' '}
                            <strong className="text-[#171725]">
                              {trip.berangkatAktual
                                ? formatJamTripWib(trip.berangkatAktual)
                                : '-'}
                            </strong>
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>
                            Selesai aktual:{' '}
                            <strong className="text-[#171725]">
                              {trip.selesaiAktual
                                ? formatJamTripWib(
                                    trip.selesaiAktual,
                                    refBerangkat
                                  )
                                : '-'}
                            </strong>
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>
                            <strong className="text-[#171725]">
                              {trip.stops.length}
                            </strong>{' '}
                            pesanan
                          </span>
                          <span aria-hidden="true">•</span>
                          <span>
                            <strong className="text-[#171725]">
                              {formatAngka(trip.totalJarakKm)} km
                            </strong>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={() => toggleTripCard(trip.idTrip)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] hover:border-[#4737FF] text-xs font-bold text-[#4737FF] transition-colors cursor-pointer shrink-0 self-end lg:self-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
                      >
                        <span>
                          {isExpanded ? 'Tutup detail' : 'Lihat peta & detail'}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        id={panelId}
                        className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6 border-t border-[#E6E8F0]"
                      >
                        {renderTripDetailBody(trip)}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

        {/* Bagian Tidak Terjadwal */}
        {lastAutoBatch && lastAutoBatch.tidakTerjadwal.length > 0 && (
          <section className="ff-card bg-white p-4 sm:p-6 space-y-4 mb-6">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E6E8F0]">
              <div className="w-9 h-9 rounded-xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                  Pengiriman Tidak Terjadwal ({lastAutoBatch.tidakTerjadwal.length})
                </h2>
                <p className="text-sm text-[#4B5068]">
                  Pesanan berikut belum dimasukkan ke rencana perjalanan otomatis
                  karena kendala operasional.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <div className="inline-block min-w-full align-middle px-4 sm:px-0">
                <table className="min-w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E6E8F0] text-xs font-bold uppercase text-[#5F6479]">
                      <th className="py-2.5 pr-4">Pengiriman</th>
                      <th className="py-2.5 pr-4">Alasan</th>
                      <th className="py-2.5">Saran Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E8F0] text-sm">
                    {lastAutoBatch.tidakTerjadwal.map((item) => {
                      const info = INFO_TIDAK_TERJADWAL[item.alasan] ?? {
                        judul: 'Kendala penjadwalan',
                        penjelasan:
                          item.keterangan ||
                          'Pengiriman tidak memenuhi syarat penjadwalan.',
                        saran:
                          'Periksa detail pengiriman di halaman Semua Pengiriman.',
                      };
                      return (
                        <tr key={item.idDelivery} className="align-top">
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <p className="font-mono font-bold text-[#4737FF]">
                              #{item.idDelivery.slice(0, 8)}
                            </p>
                            {item.idOrder && (
                              <Link
                                href={`/orders/${item.idOrder}`}
                                className="text-xs text-[#4B5068] hover:text-[#4737FF] hover:underline"
                              >
                                Pesanan #{item.idOrder.slice(0, 8)}
                              </Link>
                            )}
                          </td>
                          <td className="py-3 pr-4 space-y-1">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E5484D]/10 text-[#B91C1C] text-xs font-bold">
                              {info.judul}
                            </span>
                            <p className="text-sm text-[#171725]">
                              {info.penjelasan}
                            </p>
                            {item.keterangan && (
                              <p className="text-xs text-[#5F6479]">
                                {item.keterangan}
                              </p>
                            )}
                          </td>
                          <td className="py-3 text-sm text-[#4B5068]">
                            {info.saran}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* Tab Simulasi Sensitivitas Batas Rantai Dingin */}
        {statusTab === 'SIMULASI' && (
          <section
            aria-label="Simulasi batas rantai dingin"
            className="ff-card bg-white p-4 sm:p-6 space-y-4 mb-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E6E8F0]">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                  <Snowflake className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                    Simulasi batas rantai dingin
                  </h2>
                  <p className="text-sm text-[#4B5068]">
                    Bandingkan jumlah perjalanan, total jarak, dan paparan
                    maksimum tanpa mengubah jadwal pengiriman aktif.
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleJalankanSimulasi}
              className="flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="simulasi-batas-menit"
                  className="block text-xs font-bold text-[#171725] mb-1.5"
                >
                  Daftar batas menit (maks. 5 nilai, rentang 30–240)
                </label>
                <input
                  id="simulasi-batas-menit"
                  type="text"
                  value={batasSimulasiInput}
                  onChange={(e) => setBatasSimulasiInput(e.target.value)}
                  placeholder="60, 90, 120"
                  className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#171725] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4737FF]/30 focus:border-[#4737FF]"
                />
              </div>

              <button
                type="submit"
                disabled={simulasiMutation.isPending}
                title={
                  simulasiMutation.isPending
                    ? 'Sedang menghitung hasil simulasi'
                    : undefined
                }
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                <Sparkles
                  className={`w-4 h-4 ${simulasiMutation.isPending ? 'animate-pulse' : ''}`}
                />
                <span>
                  {simulasiMutation.isPending
                    ? 'Menjalankan...'
                    : 'Jalankan simulasi'}
                </span>
              </button>
            </form>

            {simulasiError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" />
                <span>{simulasiError}</span>
              </div>
            )}

            {simulasiResults && (
              <div className="overflow-x-auto -mx-4 sm:mx-0">
                <div className="inline-block min-w-full align-middle px-4 sm:px-0">
                  {simulasiResults.every(
                    (r) => r.jumlahTrip === 0 && r.jumlahTidakTerjadwal === 0
                  ) ? (
                    <p className="text-sm text-[#4B5068] bg-[#F8FAFF] border border-[#E6E8F0] rounded-xl p-3.5">
                      Tidak ada kandidat pengiriman kurir toko yang tersedia
                      untuk disimulasikan.
                    </p>
                  ) : (
                    <table className="min-w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E6E8F0] text-xs font-bold uppercase text-[#4B5068]">
                          <th className="py-2.5 pr-4">Batas (menit)</th>
                          <th className="py-2.5 pr-4">Jumlah Perjalanan</th>
                          <th className="py-2.5 pr-4">Total Jarak</th>
                          <th className="py-2.5 pr-4">Paparan Maks (menit)</th>
                          <th className="py-2.5">Tidak Terjadwal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E8F0] text-sm tabular-nums">
                        {simulasiResults.map((row) => {
                          const isTerendah =
                            bestSimulasiTotalKm !== null &&
                            row.jumlahTrip > 0 &&
                            row.jumlahTidakTerjadwal ===
                              bestSimulasiMinTidakTerjadwal &&
                            Math.abs(row.totalKm - bestSimulasiTotalKm) < 1e-6;
                          return (
                            <tr
                              key={row.batasMenit}
                              className={
                                isTerendah
                                  ? 'bg-[#ECFDF5] font-semibold text-[#0F5132]'
                                  : 'text-[#171725]'
                              }
                            >
                              <td className="py-2.5 pr-4 whitespace-nowrap font-bold">
                                <span>{row.batasMenit} menit</span>
                                {isTerendah && (
                                  <span className="ml-2 inline-block px-2 py-0.5 rounded-full bg-white border border-[#159A68]/30 text-[#0F5132] text-xs font-extrabold">
                                    Total km terendah
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 pr-4">
                                {row.jumlahTrip} perjalanan
                              </td>
                              <td className="py-2.5 pr-4 font-bold">
                                {formatAngka(row.totalKm)} km
                              </td>
                              <td className="py-2.5 pr-4">
                                {row.paparanMaksMenit} menit
                              </td>
                              <td className="py-2.5">
                                {row.jumlahTidakTerjadwal}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            <p className="text-sm text-[#4B5068] bg-orange-50/80 border border-orange-200 rounded-xl px-4 py-3 leading-relaxed">
              <strong>Catatan paparan:</strong> Batas rantai dingin yang lebih
              longgar dapat menurunkan jumlah perjalanan dan total jarak, tetapi
              menaikkan waktu paparan paket di luar freezer. Pastikan kemasan
              (mis. cooler box dengan ice pack) mendukung durasi paparan
              tersebut.
            </p>
          </section>
        )}

        {/* Dialog Konfirmasi Batalkan Satu Trip */}
        <ConfirmDialog
          open={Boolean(confirmCancelTrip)}
          title={
            confirmCancelTrip
              ? `Batalkan perjalanan Kurir ${confirmCancelTrip.nomorKurir}?`
              : 'Batalkan perjalanan?'
          }
          description={
            confirmCancelTrip
              ? `Seluruh ${confirmCancelTrip.stops.length} pesanan pada perjalanan ini akan dilepaskan kembali ke daftar siap dirancang.`
              : ''
          }
          note="Anda dapat menyusun ulang rencana otomatis kapan saja setelah pembatalan."
          confirmLabel="Ya, batalkan perjalanan"
          cancelLabel="Kembali"
          tone="danger"
          isPending={batalkanMutation.isPending}
          pendingLabel="Membatalkan..."
          onConfirm={handleConfirmBatalkanTrip}
          onCancel={() => setConfirmCancelTrip(null)}
        />

        {/* Dialog Konfirmasi Setujui Semua */}
        <ConfirmDialog
          open={confirmApproveAllOpen}
          title={`Setujui semua ${rencanaTripsInView.length} rencana perjalanan?`}
          description="Semua rencana yang valid akan berubah menjadi Siap berangkat dan langsung tampil di Mode Kurir (HP)."
          note="Pastikan urutan pengantaran dan perkiraan waktu tiba sudah sesuai sebelum disetujui."
          confirmLabel={`Ya, setujui (${rencanaTripsInView.length})`}
          cancelLabel="Tinjau lagi"
          tone="success"
          isPending={setujuiSemuaMutation.isPending}
          pendingLabel="Menyetujui..."
          onConfirm={handleConfirmSetujuiSemua}
          onCancel={() => setConfirmApproveAllOpen(false)}
        />

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function AdminRencanaOtomatisPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-64 rounded-xl bg-[#F1F3F8]" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
          </div>
          <div className="h-24 rounded-2xl bg-white border border-[#E6E8F0]" />
        </div>
      }
    >
      <AdminRencanaOtomatisContent />
    </Suspense>
  );
}
