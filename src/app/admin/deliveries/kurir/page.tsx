'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  Scale,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { LencanaSumberRute } from '@/components/admin/lencana-sumber-rute';
import { PetaRute } from '@/components/map/peta-rute';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ToastStack, useToast } from '@/components/ui/toast-banner';
import {
  DELIVERY_PLANNING_KEYS,
  useMulaiTrip,
  useSelesaikanDelivery,
  useTrips,
} from '@/hooks/use-delivery-planning';
import {
  getDeliveryStatusInfo,
  getTripStatusInfo,
} from '@/lib/label-pengiriman';
import { BRAND_NAME } from '@/lib/brand';
import { formatJamRelatifWib, getErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import type {
  GarisRute,
  KoordinatTitik,
  StopKurir,
  StopTrip,
  TripPengiriman,
} from '@/types/api';

// Koordinat toko/gudang Lezzat Frozen Food (sesuai lezzat.delivery.store di backend)
const TOKO_COORDS: KoordinatTitik = {
  latitude: -7.756318,
  longitude: 110.371033,
};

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

function formatJamWib(
  raw: string | null | undefined,
  referensiRaw?: string | null
): string {
  return formatJamRelatifWib(toWibIsoNaive(raw), toWibIsoNaive(referensiRaw));
}

function formatAngka(val: number | null | undefined, digits = 1): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '0';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function isStopSelesai(stop: StopTrip): boolean {
  return (
    stop.statusDelivery === 'TERKIRIM' ||
    stop.statusDelivery === 'DIBATALKAN' ||
    Boolean(stop.aktualTiba)
  );
}

function isStopGagal(stop: StopTrip): boolean {
  return stop.statusDelivery === 'GAGAL_KIRIM';
}

function formatKodePesanan(stop: StopTrip): string {
  const ref = stop.idOrder || stop.idDelivery;
  return `Pesanan #${ref.slice(0, 8)}`;
}

function hasValidCoords(stop: StopTrip): boolean {
  return (
    typeof stop.latitudeTujuan === 'number' &&
    typeof stop.longitudeTujuan === 'number' &&
    Number.isFinite(stop.latitudeTujuan) &&
    Number.isFinite(stop.longitudeTujuan)
  );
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
  if (!trip.garisRuteJson) return null;
  try {
    const parsed = JSON.parse(trip.garisRuteJson) as Partial<GarisRute>;
    if (
      parsed?.type === 'LineString' &&
      Array.isArray(parsed.coordinates) &&
      parsed.coordinates.length >= 2
    ) {
      return { type: 'LineString', coordinates: parsed.coordinates };
    }
    return null;
  } catch {
    return null;
  }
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

function toStopKurirList(
  trip: TripPengiriman,
  refTime: string | null
): StopKurir[] {
  return trip.stops.filter(hasValidCoords).map((s, idx) => {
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
        refTime,
        waktuTiba,
        s.menitEstimasiRuas ?? 0
      ),
      estimasiTiba: toWibIsoNaive(waktuTiba) ?? '',
    };
  });
}

function buildStopNavUrl(stop: StopTrip): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${stop.latitudeTujuan},${stop.longitudeTujuan}`;
}

function buildFullRouteGoogleMapsUrl(
  toko: KoordinatTitik,
  stops: StopTrip[]
): string {
  const origin = `${toko.latitude},${toko.longitude}`;
  const destination = `${toko.latitude},${toko.longitude}`;
  const waypoints = stops
    .filter(hasValidCoords)
    .slice(0, 9)
    .map((s) => `${s.latitudeTujuan},${s.longitudeTujuan}`)
    .join('|');

  if (!waypoints) {
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&waypoints=${waypoints}&travelmode=driving`;
}

export default function AdminHalamanKurirPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [scopeTanggal, setScopeTanggal] = useState<'TODAY_WIB' | 'ALL'>(
    'TODAY_WIB'
  );
  const [confirmStartTrip, setConfirmStartTrip] =
    useState<TripPengiriman | null>(null);
  const [confirmCompleteTarget, setConfirmCompleteTarget] = useState<{
    trip: TripPengiriman;
    stop: StopTrip;
    isOutOfOrder: boolean;
  } | null>(null);
  const [confirmFailTarget, setConfirmFailTarget] = useState<{
    trip: TripPengiriman;
    stop: StopTrip;
  } | null>(null);
  const [pendingTripId, setPendingTripId] = useState<string | null>(null);
  const [pendingDeliveryId, setPendingDeliveryId] = useState<string | null>(
    null
  );
  const [isMarkingFailed, setIsMarkingFailed] = useState<boolean>(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const { toasts, pushToast, dismissToast } = useToast();

  const isNonAdminUser = Boolean(user && user.tipeAkun !== 'ADMIN');

  const {
    data: allTrips = [],
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useTrips('ALL', scopeTanggal === 'TODAY_WIB' ? 'TODAY_WIB' : undefined, {
    refetchInterval: 60_000,
    enabled: !isNonAdminUser,
  });

  const mulaiMutation = useMulaiTrip();
  const selesaiMutation = useSelesaikanDelivery();

  const activeTrips = useMemo(() => {
    const filtered = allTrips.filter(
      (t) => t.status === 'BERJALAN' || t.status === 'DISETUJUI'
    );
    return filtered.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'BERJALAN' ? -1 : 1;
      }
      return a.nomorKurir - b.nomorKurir;
    });
  }, [allTrips]);

  const gelombangByTripId = useMemo(() => {
    const map = new Map<string, { nomor: number; total: number }>();
    const perKurir = new Map<number, TripPengiriman[]>();
    for (const trip of activeTrips) {
      const list = perKurir.get(trip.nomorKurir) ?? [];
      list.push(trip);
      perKurir.set(trip.nomorKurir, list);
    }
    perKurir.forEach((list) => {
      const sorted = [...list].sort((a, b) => {
        const ta = Date.parse(a.berangkatAktual ?? a.berangkatPerkiraan ?? '');
        const tb = Date.parse(b.berangkatAktual ?? b.berangkatPerkiraan ?? '');
        const na = Number.isFinite(ta) ? ta : Number.MAX_SAFE_INTEGER;
        const nb = Number.isFinite(tb) ? tb : Number.MAX_SAFE_INTEGER;
        if (na !== nb) return na - nb;
        return a.idTrip.localeCompare(b.idTrip);
      });
      sorted.forEach((t, idx) => {
        map.set(t.idTrip, { nomor: idx + 1, total: sorted.length });
      });
    });
    return map;
  }, [activeTrips]);

  const handleConfirmMulaiTrip = () => {
    if (!confirmStartTrip || mulaiMutation.isPending) return;
    const target = confirmStartTrip;
    setWarnings([]);
    setPendingTripId(target.idTrip);

    mulaiMutation.mutate(target.idTrip, {
      onSuccess: (res) => {
        setConfirmStartTrip(null);
        setPendingTripId(null);
        pushToast(
          'success',
          `Perjalanan Kurir ${res.nomorKurir} dimulai. Perkiraan tiba pelanggan telah diperbarui.`
        );
        if (res.peringatan && res.peringatan.length > 0) {
          setWarnings(res.peringatan);
        }
      },
      onError: (err) => {
        setConfirmStartTrip(null);
        setPendingTripId(null);
        pushToast(
          'error',
          getErrorMessage(
            err,
            `Gagal memulai perjalanan Kurir ${target.nomorKurir}. Silakan coba lagi.`
          ),
          'Gagal memulai perjalanan'
        );
      },
    });
  };

  const handleConfirmTandaiSelesai = () => {
    if (!confirmCompleteTarget || selesaiMutation.isPending) return;
    const { trip, stop } = confirmCompleteTarget;
    setWarnings([]);
    setPendingDeliveryId(stop.idDelivery);

    selesaiMutation.mutate(stop.idDelivery, {
      onSuccess: (res) => {
        setConfirmCompleteTarget(null);
        setPendingDeliveryId(null);
        if (res.statusTrip === 'SELESAI') {
          pushToast(
            'success',
            `Titik #${stop.urutanStop ?? ''} (${formatKodePesanan(stop)}) selesai. Seluruh pengantaran Kurir ${trip.nomorKurir} telah selesai!`
          );
        } else {
          pushToast(
            'success',
            `Titik #${stop.urutanStop ?? ''} (${formatKodePesanan(stop)}) ditandai selesai. Perkiraan tiba titik berikutnya diperbarui.`
          );
        }
        if (res.peringatan && res.peringatan.length > 0) {
          setWarnings(res.peringatan);
        }
      },
      onError: (err) => {
        setConfirmCompleteTarget(null);
        setPendingDeliveryId(null);
        pushToast(
          'error',
          getErrorMessage(
            err,
            'Gagal menandai pengiriman selesai. Silakan coba lagi.'
          ),
          'Gagal menyimpan progres'
        );
      },
    });
  };

  const handleConfirmGagalKirim = async () => {
    if (!confirmFailTarget || isMarkingFailed) return;
    const { stop } = confirmFailTarget;
    setIsMarkingFailed(true);
    setPendingDeliveryId(stop.idDelivery);

    try {
      await api.patch(`/api/deliveries/${stop.idDelivery}/status`, null, {
        params: { statusDelivery: 'GAGAL_KIRIM' },
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: DELIVERY_PLANNING_KEYS.tripsAll,
        }),
        queryClient.invalidateQueries({ queryKey: ['admin-deliveries'] }),
      ]);
      setConfirmFailTarget(null);
      pushToast(
        'info',
        `Titik #${stop.urutanStop ?? ''} (${formatKodePesanan(stop)}) ditandai Gagal kirim.`,
        'Kendala tercatat'
      );
    } catch (err) {
      setConfirmFailTarget(null);
      pushToast(
        'error',
        getErrorMessage(
          err,
          'Gagal mencatat kendala pengiriman. Silakan coba lagi.'
        ),
        'Gagal mengubah status'
      );
    } finally {
      setIsMarkingFailed(false);
      setPendingDeliveryId(null);
    }
  };

  const isBusyAny = selesaiMutation.isPending || isMarkingFailed;

  return (
    <>
      {/* Header Mobile-First */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            OPERASIONAL LAPANGAN • KURIR TOKO (MOTOR)
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Mode Kurir (HP)
          </h1>
          <p className="text-sm text-[#4B5068] mt-1 leading-relaxed">
            Mulai perjalanan yang siap berangkat, cocokkan nomor pesanan di tiap
            titik, buka navigasi, dan tandai pengantaran selesai.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching || isNonAdminUser}
          title={
            isFetching
              ? 'Sedang memuat ulang perjalanan kurir'
              : isNonAdminUser
                ? 'Hanya tersedia untuk akun admin'
                : undefined
          }
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed self-start sm:self-auto shadow-2xs"
        >
          <RefreshCw
            className={`w-4 h-4 text-[#4737FF] ${isFetching ? 'animate-spin' : ''}`}
          />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Guard non-admin di sisi UI */}
      {isNonAdminUser ? (
        <section
          role="alert"
          className="ff-card bg-white border-red-200 p-6 text-center space-y-3"
        >
          <ShieldAlert className="w-10 h-10 text-[#B91C1C] mx-auto" />
          <h2 className="font-heading text-base font-extrabold text-[#171725]">
            Akses Khusus Admin / Operasional Kurir
          </h2>
          <p className="text-sm text-[#4B5068] max-w-md mx-auto">
            Halaman ini hanya dapat diakses oleh akun administrator {BRAND_NAME}
            .
          </p>
          <Link
            href="/"
            className="min-h-[42px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25"
          >
            Kembali ke Beranda
          </Link>
        </section>
      ) : (
        <>
          {/* Switch Hari Ini vs Semua Aktif */}
          <div
            role="group"
            aria-label="Filter tanggal perjalanan kurir"
            className="flex flex-wrap items-center gap-2 mb-5"
          >
            <button
              type="button"
              aria-pressed={scopeTanggal === 'TODAY_WIB'}
              onClick={() => setScopeTanggal('TODAY_WIB')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                scopeTanggal === 'TODAY_WIB'
                  ? 'bg-[#4737FF] text-white border-[#4737FF]'
                  : 'bg-white text-[#4B5068] border-[#E6E8F0] hover:bg-[#F8FAFF]'
              }`}
            >
              Perjalanan Hari Ini
            </button>
            <button
              type="button"
              aria-pressed={scopeTanggal === 'ALL'}
              onClick={() => setScopeTanggal('ALL')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                scopeTanggal === 'ALL'
                  ? 'bg-[#4737FF] text-white border-[#4737FF]'
                  : 'bg-white text-[#4B5068] border-[#E6E8F0] hover:bg-[#F8FAFF]'
              }`}
            >
              Semua Aktif (Termasuk Terjadwal)
            </button>
          </div>

          {/* Alert Kuning Peringatan[] */}
          {warnings.length > 0 && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-orange-200 bg-orange-50/80 p-4 space-y-2"
            >
              <p className="text-sm font-extrabold text-[#9A3412] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#F75C03]" />
                <span>Peringatan Pengantaran ({warnings.length})</span>
              </p>
              <ul className="list-disc list-inside text-sm text-[#9A3412] space-y-1">
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Loading */}
          {isLoading && (
            <div className="space-y-4 animate-pulse">
              {[1, 2].map((n) => (
                <div key={n} className="ff-card bg-white p-5 space-y-3">
                  <div className="h-6 w-36 rounded-lg bg-[#F1F3F8]" />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="h-14 rounded-xl bg-[#F1F3F8]" />
                    <div className="h-14 rounded-xl bg-[#F1F3F8]" />
                  </div>
                  <div className="h-12 rounded-xl bg-[#F1F3F8]" />
                </div>
              ))}
            </div>
          )}

          {/* Error Fetch */}
          {!isLoading && isError && (
            <section
              role="alert"
              className="ff-card bg-white border-red-200 p-6 text-center space-y-3"
            >
              <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
              <p className="text-sm font-bold text-[#171725]">
                Gagal Memuat Daftar Perjalanan Kurir
              </p>
              <p className="text-sm text-[#B91C1C]">
                {getErrorMessage(
                  error,
                  'Tidak dapat mengambil daftar perjalanan kurir.'
                )}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
            </section>
          )}

          {/* Empty State */}
          {!isLoading && !isError && activeTrips.length === 0 && (
            <section className="ff-card bg-white p-7 sm:p-10 text-center space-y-3">
              <Truck className="w-11 h-11 text-[#4737FF] mx-auto" />
              <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                {scopeTanggal === 'TODAY_WIB'
                  ? `Belum ada perjalanan "${getTripStatusInfo('DISETUJUI').label}" atau "${getTripStatusInfo('BERJALAN').label}" hari ini`
                  : 'Belum ada perjalanan aktif saat ini'}
              </h2>
              <p className="text-sm text-[#4B5068] max-w-md mx-auto leading-relaxed">
                {scopeTanggal === 'TODAY_WIB'
                  ? 'Setujui rencana perjalanan di Rencana Otomatis, atau cek perjalanan yang dijadwalkan untuk tanggal berikutnya.'
                  : 'Buat dan setujui rencana perjalanan di halaman Rencana Otomatis agar tampil di Mode Kurir (HP).'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {scopeTanggal === 'TODAY_WIB' && (
                  <button
                    type="button"
                    onClick={() => setScopeTanggal('ALL')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#4737FF] text-[#4737FF] text-sm font-bold cursor-pointer"
                  >
                    Lihat Semua Aktif
                  </button>
                )}
                <Link
                  href="/admin/deliveries/rencana"
                  className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
                >
                  Buka Rencana Otomatis
                </Link>
              </div>
            </section>
          )}

          {/* Daftar Kartu Perjalanan */}
          {!isLoading && !isError && activeTrips.length > 0 && (
            <div className="space-y-5">
              {activeTrips.map((trip) => {
                const statusInfo = getTripStatusInfo(trip.status);
                const gelombangInfo = gelombangByTripId.get(trip.idTrip);
                const multiGelombang =
                  gelombangInfo !== undefined && gelombangInfo.total > 1;
                const isRunning = trip.status === 'BERJALAN';
                const isApproved = trip.status === 'DISETUJUI';
                const refTime = isRunning
                  ? (trip.berangkatAktual ?? trip.berangkatPerkiraan)
                  : trip.berangkatPerkiraan;
                const completedCount = trip.stops.filter(isStopSelesai).length;
                // Titik aktif = titik pertama yang belum selesai DAN belum ditandai gagal kirim
                const activeStopId = isRunning
                  ? (trip.stops.find(
                      (s) => !isStopSelesai(s) && !isStopGagal(s)
                    )?.idDelivery ?? null)
                  : null;
                const validCoordsStops = trip.stops.filter(hasValidCoords);
                const fullRouteUrl = buildFullRouteGoogleMapsUrl(
                  TOKO_COORDS,
                  trip.stops
                );
                const hasAnyCoords = validCoordsStops.length > 0;
                const isMapsTruncated = validCoordsStops.length > 9;
                const stopKurir = toStopKurirList(trip, refTime);
                const garisRute = resolveGarisRute(trip);
                const sumberRuteAman: 'RUTE_ASLI' | 'PERKIRAAN' =
                  trip.sumberRute === 'RUTE_ASLI' ? 'RUTE_ASLI' : 'PERKIRAAN';
                const mapKey = `${trip.idTrip}-${trip.stops
                  .map((s) => s.idDelivery)
                  .join(
                    ','
                  )}-${sumberRuteAman}-${garisRute ? garisRute.coordinates.length : 0}`;
                const isStartingThis =
                  pendingTripId === trip.idTrip && mulaiMutation.isPending;

                return (
                  <section
                    key={trip.idTrip}
                    className={`ff-card bg-white p-4 sm:p-5 space-y-4 ${
                      isRunning
                        ? 'border-[#F75C03]/45 shadow-sm'
                        : 'border-[#4737FF]/35'
                    }`}
                  >
                    {/* Header Kartu Perjalanan */}
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E6E8F0]">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading text-lg font-extrabold text-[#171725]">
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
                        </div>
                        <p className="text-sm text-[#4B5068] flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#4737FF] shrink-0" />
                          <span>
                            {isRunning ? 'Berangkat aktual:' : 'Berangkat:'}{' '}
                            <strong className="text-[#171725] tabular-nums">
                              {formatJamWib(refTime)}
                            </strong>
                          </span>
                        </p>
                      </div>

                      {hasAnyCoords && (
                        <div className="space-y-1">
                          <a
                            href={fullRouteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] hover:border-[#4737FF] text-[#4737FF] text-xs font-bold transition-colors"
                          >
                            <Navigation className="w-3.5 h-3.5 shrink-0" />
                            <span>Buka rute di Google Maps</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                          {isMapsTruncated && (
                            <p className="text-xs text-[#5F6479]">
                              Google Maps memuat 9 titik pertama dari{' '}
                              {validCoordsStops.length} titik.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Ringkasan Cepat */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
                        <span className="text-xs text-[#4B5068] block">
                          Jumlah Titik
                        </span>
                        <span className="font-heading text-sm sm:text-base font-extrabold text-[#171725] tabular-nums">
                          {isRunning
                            ? `${completedCount} / ${trip.stops.length} selesai`
                            : `${trip.stops.length} titik`}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
                        <span className="text-xs text-[#4B5068] block">
                          Beban Muatan
                        </span>
                        <span className="font-heading text-sm sm:text-base font-extrabold text-[#171725] inline-flex items-center gap-1 tabular-nums">
                          <Scale className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
                          <span>
                            {formatAngka(trip.bebanKg)} kg /{' '}
                            {formatAngka(trip.bebanLiter)} L
                          </span>
                        </span>
                      </div>

                      <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3">
                        <span className="text-xs text-[#4B5068] block">
                          Perkiraan Pulang
                        </span>
                        <span className="font-heading text-sm sm:text-base font-extrabold text-[#171725] tabular-nums">
                          {formatJamWib(trip.pulangPerkiraan, refTime)}
                        </span>
                      </div>
                    </div>

                    {/* Peta Rute Perjalanan Kurir */}
                    {stopKurir.length > 0 && (
                      <PetaRute
                        key={mapKey}
                        toko={TOKO_COORDS}
                        stops={stopKurir}
                        garisRute={garisRute}
                        sumberRute={sumberRuteAman}
                        tampilkanGarisPerkiraan
                        className="h-[260px] sm:h-[340px] w-full"
                      />
                    )}

                    {/* Aksi Utama untuk Perjalanan Siap Berangkat */}
                    {isApproved && (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => setConfirmStartTrip(trip)}
                          disabled={isStartingThis || mulaiMutation.isPending}
                          title={
                            isStartingThis || mulaiMutation.isPending
                              ? 'Sedang memproses mulai perjalanan'
                              : undefined
                          }
                          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>
                            {isStartingThis
                              ? 'Memulai Perjalanan...'
                              : 'Mulai Perjalanan'}
                          </span>
                        </button>

                        {/* Pratinjau Singkat Titik + Nomor Pesanan */}
                        {trip.stops.length > 0 && (
                          <ol className="space-y-2 pt-1">
                            {trip.stops.map((stop, idx) => {
                              const hasSlot = Boolean(
                                stop.slotMulai || stop.slotSelesai
                              );
                              return (
                                <li
                                  key={stop.idDelivery}
                                  className="rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] p-3 flex items-start gap-2.5"
                                >
                                  <span className="w-6 h-6 rounded-full bg-[#4737FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                    {stop.urutanStop ?? idx + 1}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono text-xs font-extrabold text-[#3529BF] bg-white border border-[#D1CDFF] px-2 py-0.5 rounded-md tabular-nums">
                                        {formatKodePesanan(stop)}
                                      </span>
                                      {hasSlot && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7EFFF] text-[#3529BF] text-xs font-bold tabular-nums">
                                          <Clock className="w-3 h-3 shrink-0" />
                                          <span>
                                            Slot{' '}
                                            {formatJamWib(
                                              stop.slotMulai,
                                              refTime
                                            )}{' '}
                                            -{' '}
                                            {formatJamWib(
                                              stop.slotSelesai,
                                              stop.slotMulai ?? refTime
                                            )}
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-sm font-semibold text-[#171725] break-words">
                                      {stop.alamatTujuan}
                                    </p>
                                    <p className="text-xs text-[#4B5068] tabular-nums">
                                      Perkiraan tiba:{' '}
                                      <strong className="text-[#4737FF]">
                                        {formatJamWib(
                                          stop.estimasiTiba,
                                          refTime
                                        )}
                                      </strong>
                                    </p>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        )}
                      </div>
                    )}

                    {/* Daftar Titik Interaktif untuk Perjalanan BERJALAN */}
                    {isRunning && (
                      <ol className="space-y-3">
                        {trip.stops.map((stop, idx) => {
                          const selesai = isStopSelesai(stop);
                          const gagal = isStopGagal(stop);
                          const isActive = stop.idDelivery === activeStopId;
                          const isUpcoming = !selesai && !gagal && !isActive;
                          const hasSlot = Boolean(
                            stop.slotMulai || stop.slotSelesai
                          );
                          const isBusyThis =
                            pendingDeliveryId === stop.idDelivery && isBusyAny;

                          return (
                            <li
                              key={stop.idDelivery}
                              className={`rounded-2xl p-3.5 sm:p-4 space-y-3 transition-all ${
                                isActive
                                  ? 'border-2 border-[#4737FF] bg-[#E7EFFF]/55 shadow-sm'
                                  : gagal
                                    ? 'border border-[#E5484D]/45 bg-[#FEF2F2]/70'
                                    : selesai
                                      ? 'border border-[#159A68]/30 bg-[#ECFDF5]/60 opacity-85'
                                      : 'border border-dashed border-[#CBD5E1] bg-[#F8FAFF]'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                                    selesai
                                      ? 'bg-[#0F5132] text-white'
                                      : gagal
                                        ? 'bg-[#B91C1C] text-white'
                                        : isActive
                                          ? 'bg-[#4737FF] text-white'
                                          : 'bg-[#E6E8F0] text-[#4B5068]'
                                  }`}
                                >
                                  {selesai ? (
                                    <CheckCircle2 className="w-4 h-4" />
                                  ) : gagal ? (
                                    <XCircle className="w-4 h-4" />
                                  ) : (
                                    (stop.urutanStop ?? idx + 1)
                                  )}
                                </span>

                                <div className="min-w-0 flex-1 space-y-1.5">
                                  {/* Nomor Pesanan + Status Titik */}
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-xs font-extrabold text-[#171725] bg-white border border-[#CBD5E1] px-2 py-0.5 rounded-md tabular-nums">
                                      {formatKodePesanan(stop)}
                                    </span>

                                    {isActive && (
                                      <span className="px-2.5 py-0.5 rounded-full bg-[#4737FF] text-white text-xs font-extrabold uppercase">
                                        Titik Aktif
                                      </span>
                                    )}
                                    {isUpcoming && (
                                      <span className="px-2.5 py-0.5 rounded-full bg-[#F1F3F8] border border-[#CBD5E1] text-[#4B5068] text-xs font-bold">
                                        Berikutnya
                                      </span>
                                    )}
                                    {selesai && (
                                      <span
                                        className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${getDeliveryStatusInfo('TERKIRIM').badgeClass}`}
                                      >
                                        {getDeliveryStatusInfo('TERKIRIM').label}
                                      </span>
                                    )}
                                    {gagal && (
                                      <span
                                        className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${getDeliveryStatusInfo('GAGAL_KIRIM').badgeClass}`}
                                      >
                                        {
                                          getDeliveryStatusInfo('GAGAL_KIRIM')
                                            .label
                                        }
                                      </span>
                                    )}
                                    {hasSlot && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#4737FF]/30 text-[#3529BF] text-xs font-bold tabular-nums">
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span>
                                          Slot{' '}
                                          {formatJamWib(
                                            stop.slotMulai,
                                            refTime
                                          )}{' '}
                                          -{' '}
                                          {formatJamWib(
                                            stop.slotSelesai,
                                            stop.slotMulai ?? refTime
                                          )}
                                        </span>
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-sm font-bold text-[#171725] leading-snug break-words flex items-start gap-1.5">
                                    <MapPin className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
                                    <span>{stop.alamatTujuan}</span>
                                  </p>

                                  <p className="text-xs text-[#4B5068] tabular-nums">
                                    {selesai && stop.aktualTiba ? (
                                      <span className="text-[#0F5132] font-bold">
                                        Tiba aktual:{' '}
                                        {formatJamWib(stop.aktualTiba, refTime)}
                                      </span>
                                    ) : gagal ? (
                                      <span className="text-[#B91C1C] font-semibold">
                                        Tercatat gagal kirim • jika berhasil
                                        diantar ulang, ketuk Tandai Selesai di
                                        bawah.
                                      </span>
                                    ) : (
                                      <span>
                                        Perkiraan tiba:{' '}
                                        <strong className="text-[#3529BF]">
                                          {formatJamWib(
                                            stop.estimasiTiba,
                                            refTime
                                          )}
                                        </strong>
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>

                              {/* Aksi Titik Aktif: Navigasi + Tandai Selesai + Kendala / Gagal Kirim */}
                              {isActive && (
                                <div className="space-y-2 pt-1">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {hasValidCoords(stop) && (
                                      <a
                                        href={buildStopNavUrl(stop)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#4737FF]/40 hover:bg-[#E7EFFF] text-[#4737FF] text-sm font-extrabold transition-colors"
                                      >
                                        <Navigation className="w-4 h-4 shrink-0" />
                                        <span>Navigasi</span>
                                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                      </a>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmCompleteTarget({
                                          trip,
                                          stop,
                                          isOutOfOrder: false,
                                        })
                                      }
                                      disabled={isBusyAny || isBusyThis}
                                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                                      <span>
                                        {isBusyThis && selesaiMutation.isPending
                                          ? 'Menyimpan...'
                                          : 'Tandai Selesai'}
                                      </span>
                                    </button>
                                  </div>

                                  {stop.statusDelivery ===
                                    'DALAM_PERJALANAN' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmFailTarget({ trip, stop })
                                      }
                                      disabled={isBusyAny || isBusyThis}
                                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-[#B91C1C] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        {isBusyThis && isMarkingFailed
                                          ? 'Mencatat kendala...'
                                          : 'Kendala / Gagal Kirim'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Aksi Titik Berikutnya (Belum Aktif): cegah salah ketuk selesai */}
                              {isUpcoming && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E8F0]">
                                  <span className="text-xs text-[#5F6479] font-medium">
                                    Selesaikan titik aktif terlebih dahulu
                                  </span>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {hasValidCoords(stop) && (
                                      <a
                                        href={buildStopNavUrl(stop)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#4B5068] hover:text-[#4737FF] text-xs font-bold transition-colors"
                                      >
                                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                                        <span>Lihat Peta</span>
                                      </a>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmCompleteTarget({
                                          trip,
                                          stop,
                                          isOutOfOrder: true,
                                        })
                                      }
                                      disabled={isBusyAny || isBusyThis}
                                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#4737FF] text-[#4B5068] hover:text-[#171725] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <span>Selesaikan lebih awal</span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Aksi Titik Gagal Kirim: bisa diantar ulang bila pelanggan merespons */}
                              {gagal && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {hasValidCoords(stop) && (
                                    <a
                                      href={buildStopNavUrl(stop)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#4737FF] text-xs font-bold"
                                    >
                                      <Navigation className="w-3.5 h-3.5" />
                                      <span>Navigasi</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmCompleteTarget({
                                        trip,
                                        stop,
                                        isOutOfOrder: false,
                                      })
                                    }
                                    disabled={isBusyAny || isBusyThis}
                                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Antar Ulang &amp; Tandai Selesai</span>
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Dialog Konfirmasi Mulai Perjalanan */}
      <ConfirmDialog
        open={Boolean(confirmStartTrip)}
        title={
          confirmStartTrip
            ? `Mulai Perjalanan Kurir ${confirmStartTrip.nomorKurir}?`
            : 'Mulai Perjalanan?'
        }
        description={
          confirmStartTrip
            ? `Status perjalanan (${confirmStartTrip.stops.length} titik) akan berubah menjadi "${getTripStatusInfo('BERJALAN').label}" dan perkiraan waktu tiba seluruh pelanggan akan dihitung dari waktu berangkat saat ini.`
            : ''
        }
        confirmLabel="Ya, Mulai Perjalanan"
        cancelLabel="Batal"
        tone="success"
        isPending={mulaiMutation.isPending}
        pendingLabel="Memulai..."
        onConfirm={handleConfirmMulaiTrip}
        onCancel={() => {
          if (!mulaiMutation.isPending) setConfirmStartTrip(null);
        }}
      />

      {/* Dialog Konfirmasi Tandai Selesai (cegah salah sentuh permanen) */}
      <ConfirmDialog
        open={Boolean(confirmCompleteTarget)}
        title={
          confirmCompleteTarget
            ? `Tandai Titik #${confirmCompleteTarget.stop.urutanStop ?? ''} selesai?`
            : 'Tandai pengantaran selesai?'
        }
        description={
          confirmCompleteTarget
            ? `${formatKodePesanan(confirmCompleteTarget.stop)} (${confirmCompleteTarget.stop.alamatTujuan}) akan ditandai Terkirim dan waktu tiba aktual tercatat permanen.`
            : ''
        }
        note={
          confirmCompleteTarget?.isOutOfOrder
            ? 'Perhatian: titik ini bukan titik aktif berikutnya. Pastikan Anda memang menyerahkan paket pesanan ini lebih awal.'
            : 'Pastikan paket sudah diterima pelanggan sesuai nomor pesanan pada label.'
        }
        confirmLabel="Ya, Tandai Selesai"
        cancelLabel="Batal"
        tone="success"
        isPending={selesaiMutation.isPending}
        pendingLabel="Menyimpan..."
        onConfirm={handleConfirmTandaiSelesai}
        onCancel={() => {
          if (!selesaiMutation.isPending) setConfirmCompleteTarget(null);
        }}
      />

      {/* Dialog Konfirmasi Kendala / Gagal Kirim */}
      <ConfirmDialog
        open={Boolean(confirmFailTarget)}
        title={
          confirmFailTarget
            ? `Tandai ${formatKodePesanan(confirmFailTarget.stop)} gagal kirim?`
            : 'Tandai gagal kirim?'
        }
        description={
          confirmFailTarget
            ? `Titik #${confirmFailTarget.stop.urutanStop ?? ''} (${confirmFailTarget.stop.alamatTujuan}) akan berubah status menjadi "${getDeliveryStatusInfo('GAGAL_KIRIM').label}".`
            : ''
        }
        note="Kurir dapat lanjut ke titik berikutnya. Jika pelanggan kemudian dapat dihubungi, Anda tetap bisa menandai pesanan ini selesai atau menindaklanjutinya di halaman Semua Pengiriman."
        confirmLabel="Ya, Tandai Gagal Kirim"
        cancelLabel="Kembali"
        tone="danger"
        isPending={isMarkingFailed}
        pendingLabel="Menyimpan..."
        onConfirm={handleConfirmGagalKirim}
        onCancel={() => {
          if (!isMarkingFailed) setConfirmFailTarget(null);
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
