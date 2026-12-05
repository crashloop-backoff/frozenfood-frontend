'use client';

import React from 'react';
import axios from 'axios';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  PackageCheck,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { useDeliveryTracking } from '@/hooks/use-delivery-planning';
import {
  getDeliveryStatusInfo,
  getPelaksanaInfo,
} from '@/lib/label-pengiriman';
import type { DeliveryResponse } from '@/types/api';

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

function parseWibParts(raw: string | null | undefined): {
  weekday: string;
  day: number;
  month: string;
  year: number;
  hh: string;
  mm: string;
} | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const hasOffset = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  let wibMs: number;
  if (hasOffset) {
    const ms = Date.parse(trimmed);
    if (!Number.isFinite(ms)) return null;
    wibMs = ms + 7 * 60 * 60 * 1000;
  } else {
    const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
    if (!m) return null;
    wibMs = Date.UTC(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      parseInt(m[4], 10),
      parseInt(m[5], 10)
    );
  }
  const d = new Date(wibMs);
  return {
    weekday: NAMA_HARI[d.getUTCDay()] ?? '',
    day: d.getUTCDate(),
    month: NAMA_BULAN[d.getUTCMonth()] ?? '',
    year: d.getUTCFullYear(),
    hh: String(d.getUTCHours()).padStart(2, '0'),
    mm: String(d.getUTCMinutes()).padStart(2, '0'),
  };
}

/**
 * Format "Hari, tanggal Bulan, jam WIB" (contoh: "Kamis, 26 Nov, 14.30 WIB").
 */
function formatHariJamWib(raw: string | null | undefined): string | null {
  const p = parseWibParts(raw);
  if (!p) return null;
  return `${p.weekday}, ${p.day} ${p.month}, ${p.hh}.${p.mm} WIB`;
}

function formatSlotWib(
  mulaiRaw: string | null | undefined,
  selesaiRaw: string | null | undefined
): string | null {
  const m = parseWibParts(mulaiRaw);
  const s = parseWibParts(selesaiRaw);
  if (!m || !s) return null;
  return `${m.weekday}, ${m.day} ${m.month} ${m.year} • ${m.hh}.${m.mm} - ${s.hh}.${s.mm} WIB`;
}

interface DeliveryTrackingCardProps {
  idDelivery?: string | null;
  delivery?: DeliveryResponse | null;
  onRefresh?: () => void;
}

const UNIFIED_STEPS = [
  {
    key: 'DIJADWALKAN',
    label: 'Dijadwalkan',
  },
  {
    key: 'DISIAPKAN',
    label: 'Disiapkan',
  },
  {
    key: 'DALAM_PERJALANAN',
    label: 'Sedang Diantar',
  },
  {
    key: 'TERKIRIM',
    label: 'Terkirim',
  },
] as const;

function resolveStepIndex(status: string, hasTrip: boolean): number {
  if (status === 'TERKIRIM') return 3;
  if (status === 'DALAM_PERJALANAN') return 2;
  if (status === 'DISIAPKAN') return 1;
  if (status === 'MENUNGGU_PICKUP' || hasTrip) return 0;
  return -1;
}

export function DeliveryTrackingCard({
  idDelivery,
  delivery,
  onRefresh,
}: DeliveryTrackingCardProps) {
  const resolvedDeliveryId = idDelivery || delivery?.idDelivery || '';
  const {
    data: tracking,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useDeliveryTracking(resolvedDeliveryId, Boolean(resolvedDeliveryId));

  if (!resolvedDeliveryId && !delivery) {
    return (
      <section
        aria-label="Status Pengiriman"
        className="ff-card bg-white p-5 sm:p-6 space-y-3"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-[#E6E8F0]">
          <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-base font-extrabold text-[#171725]">
              Status Pengiriman
            </h2>
            <p className="text-xs text-[#4B5068]">Belum ada pengiriman</p>
          </div>
        </div>
        <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-5 text-center text-xs text-[#4B5068]">
          Belum ada data pengiriman untuk pesanan ini.
        </div>
      </section>
    );
  }

  if (isLoading && !delivery) {
    return (
      <section className="ff-card bg-white p-5 sm:p-6 animate-pulse space-y-3">
        <div className="h-5 w-44 rounded-lg bg-[#F1F3F8]" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
        </div>
      </section>
    );
  }

  if (isError && !delivery) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const friendlyMessage =
      status === 403
        ? 'Anda tidak memiliki akses untuk melihat pelacakan pengiriman pesanan ini.'
        : status === 404
          ? 'Data pelacakan pengiriman belum tersedia untuk pesanan ini.'
          : 'Informasi pelacakan pengiriman sementara belum dapat dimuat. Silakan coba muat ulang beberapa saat lagi.';

    return (
      <section className="ff-card bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 text-xs sm:text-sm text-[#4B5068]">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[#4737FF] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
                Status Pengiriman
              </h2>
              <p className="mt-1">{friendlyMessage}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={isFetching}
            onClick={() => {
              refetch();
              onRefresh?.();
            }}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer disabled:cursor-not-allowed shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F75C03]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`}
            />
            <span>{isFetching ? 'Memuat...' : 'Coba Lagi'}</span>
          </button>
        </div>
      </section>
    );
  }

  const effectiveStatus = (
    tracking?.statusDelivery ||
    delivery?.statusDelivery ||
    ''
  ).toUpperCase();
  const statusInfo = getDeliveryStatusInfo(effectiveStatus);

  const isCancelledOrFailed =
    effectiveStatus === 'DIBATALKAN' || effectiveStatus === 'GAGAL_KIRIM';
  const isWaitingAdminConfirm =
    effectiveStatus === 'MENUNGGU_KONFIRMASI_ADMIN';
  const isDelivered =
    effectiveStatus === 'TERKIRIM' || Boolean(tracking?.aktualTiba);
  const isInTransit = effectiveStatus === 'DALAM_PERJALANAN' && !isDelivered;
  const hasTrip = Boolean(tracking && tracking.urutanStop !== null);
  const activeStepIndex = resolveStepIndex(effectiveStatus, hasTrip);

  const formattedEta = formatHariJamWib(
    tracking?.estimasiTiba ?? delivery?.estimasiTiba
  );
  const formattedActual = formatHariJamWib(tracking?.aktualTiba);
  const formattedSlot = formatSlotWib(
    tracking?.slotMulai,
    tracking?.slotSelesai
  );
  const effectiveKurir = tracking?.jenisKurir ?? delivery?.pelaksana;
  const isPerkiraan =
    (tracking?.sumberRute || delivery?.sumberJarak || '').toUpperCase() ===
    'PERKIRAAN';
  const stopsBefore =
    typeof tracking?.jumlahStopSebelumnya === 'number' &&
    tracking.jumlahStopSebelumnya > 0 &&
    !isDelivered &&
    !isCancelledOrFailed
      ? tracking.jumlahStopSebelumnya
      : 0;

  return (
    <section
      aria-label="Status Pengiriman"
      className="ff-card bg-white p-5 sm:p-6 space-y-4"
    >
      {/* Header Tunggal */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#E6E8F0]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-extrabold text-[#171725]">
                Status Pengiriman
              </h2>
              {effectiveStatus && (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.badgeClass}`}
                >
                  {statusInfo.label}
                </span>
              )}
            </div>
            <p className="text-xs text-[#4B5068] mt-0.5">
              {isWaitingAdminConfirm
                ? 'Menunggu penetapan ongkir & layanan kurir oleh admin'
                : isDelivered
                  ? 'Pesanan telah tiba di alamat tujuan Anda'
                  : isInTransit
                    ? 'Kurir sedang menuju alamat Anda (diperbarui otomatis tiap 60 detik)'
                    : isCancelledOrFailed
                      ? effectiveStatus === 'GAGAL_KIRIM'
                        ? 'Pengiriman mengalami kendala di perjalanan'
                        : 'Pengiriman pesanan ini telah dibatalkan'
                      : effectiveStatus === 'DISIAPKAN'
                        ? 'Pesanan sedang dikemas dalam cooler box rantai dingin -18°C'
                        : hasTrip
                          ? 'Perjalanan kurir sudah dijadwalkan'
                          : 'Pesanan diterima dan menunggu penjadwalan kurir'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stopsBefore > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFEDD5] text-[#C2410C] border border-[#FDBA74] text-xs font-extrabold tabular-nums">
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{stopsBefore} pengiriman sebelum Anda</span>
            </span>
          )}
        </div>
      </div>

      {/* Peringatan saat detail pelacakan gagal diperbarui namun ringkasan pengiriman tetap tersedia */}
      {isError && delivery && (
        <div
          role="alert"
          className="rounded-xl border border-orange-200 bg-orange-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#9A3412]"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="w-4 h-4 text-[#F75C03] shrink-0 mt-0.5" />
            <p className="font-medium leading-relaxed">
              Detail pelacakan terbaru sementara gagal dimuat dari server. Data
              di bawah menampilkan ringkasan terakhir.
            </p>
          </div>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => {
              refetch();
              onRefresh?.();
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F75C03]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`}
            />
            <span>{isFetching ? 'Memuat...' : 'Coba Lagi'}</span>
          </button>
        </div>
      )}

      {/* Status Khusus: Menunggu Konfirmasi Admin / Batal / Gagal */}
      {isWaitingAdminConfirm ? (
        <div className="rounded-2xl border border-orange-200 bg-orange-50/80 p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-[#F75C03] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm">
            <p className="font-extrabold text-[#9A3412]">
              {statusInfo.label}
            </p>
            <p className="text-xs text-[#9A3412]">
              Admin sedang menghitung biaya ongkir dan menentukan layanan kurir
              untuk lokasi Anda. Setelah dikonfirmasi, Anda dapat melanjutkan
              pembayaran.
            </p>
          </div>
        </div>
      ) : isCancelledOrFailed ? (
        <div className="rounded-2xl border border-[#E5484D]/30 bg-[#E5484D]/10 p-4 flex items-start gap-3 text-xs sm:text-sm text-[#B91C1C]">
          <XCircle className="w-5 h-5 text-[#E5484D] shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">
              {effectiveStatus === 'GAGAL_KIRIM'
                ? 'Pengiriman Gagal Dikirim'
                : 'Pengiriman Dibatalkan'}
            </p>
            <p className="text-xs text-[#171725] mt-0.5">
              Silakan hubungi layanan pelanggan kami melalui halaman Chat jika
              membutuhkan bantuan penjadwalan ulang.
            </p>
          </div>
        </div>
      ) : (
        /* Timeline Terpadu 4 Tahap: Dijadwalkan -> Disiapkan -> Sedang Diantar -> Terkirim */
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {UNIFIED_STEPS.map((step, idx) => {
            const done = activeStepIndex >= idx;
            const current = activeStepIndex === idx;

            let desc = '';
            if (idx === 0) {
              desc = hasTrip
                ? 'Rute kurir siap'
                : done
                  ? 'Menunggu kurir mengambil paket'
                  : 'Menunggu penjadwalan';
            } else if (idx === 1) {
              desc = done
                ? 'Dikemas dalam cooler box -18°C'
                : 'Menunggu pengemasan';
            } else if (idx === 2) {
              desc = isInTransit
                ? stopsBefore > 0
                  ? `${stopsBefore} pengiriman sebelum Anda`
                  : 'Kurir menuju lokasi Anda'
                : done
                  ? 'Selesai diantar'
                  : 'Belum berangkat';
            } else {
              desc = isDelivered ? 'Pesanan diterima' : 'Belum tiba';
            }

            return (
              <li
                key={step.key}
                className={`rounded-2xl p-3.5 border-2 flex items-center gap-3 transition-colors ${
                  current
                    ? 'border-[#4737FF] bg-[#E7EFFF]/60'
                    : done
                      ? 'border-[#159A68]/40 bg-[#159A68]/5'
                      : 'border-[#E6E8F0] bg-[#F8FAFF]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                    current
                      ? 'bg-[#4737FF] text-white'
                      : done
                        ? 'bg-[#0F5132] text-white'
                        : 'bg-[#E6E8F0] text-[#4B5068]'
                  }`}
                >
                  {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-xs sm:text-sm font-extrabold text-[#171725]">
                    {step.label}
                  </p>
                  <p className="text-xs text-[#4B5068]">{desc}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Detail Ringkas: Perkiraan Tiba & Slot Pilihan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#E7EFFF]/70 border border-[#D1CDFF] p-3.5 space-y-1">
          <span className="text-xs font-bold text-[#4737FF] inline-flex items-center gap-1.5">
            {isDelivered ? (
              <PackageCheck className="w-4 h-4" />
            ) : (
              <Clock className="w-4 h-4" />
            )}
            <span>{isDelivered ? 'Waktu Tiba Aktual' : 'Perkiraan Tiba'}</span>
          </span>

          <p className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            {isDelivered && formattedActual
              ? formattedActual
              : formattedEta
                ? `${formattedEta}${isPerkiraan ? ' (perkiraan)' : ''}`
                : 'Menunggu penjadwalan'}
          </p>

          {!isDelivered && formattedEta && isPerkiraan && (
            <p className="text-xs text-[#4B5068]">
              Waktu di atas bersifat perkiraan dan diperbarui mengikuti progres
              pengantaran.
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-3.5 space-y-1">
          <span className="text-xs font-bold text-[#4B5068] inline-flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4 text-[#4737FF]" />
            <span>Slot Waktu Pilihan</span>
          </span>
          <p className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            {formattedSlot ?? 'Secepatnya (tanpa slot khusus)'}
          </p>
          {effectiveKurir && (
            <p className="text-xs text-[#5F6479]">
              Armada:{' '}
              <strong>{getPelaksanaInfo(effectiveKurir).label}</strong>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
