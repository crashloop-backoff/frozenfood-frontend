'use client';

import React from 'react';
import axios from 'axios';
import {
  CalendarClock,
  Check,
  Clock,
  Info,
  PackageCheck,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { useDeliveryTracking } from '@/hooks/use-delivery-planning';
import { getPelaksanaInfo } from '@/lib/label-pengiriman';
import { StatusPill, getUnifiedStatusInfo } from '@/components/shop/status-pill';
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
  orderStatus?: string | null;
  onRefresh?: () => void;
}

const UNIFIED_STEPS = [
  { key: 'DIJADWALKAN', label: 'Dijadwalkan' },
  { key: 'DISIAPKAN', label: 'Disiapkan' },
  { key: 'DALAM_PERJALANAN', label: 'Sedang diantar' },
  { key: 'TERKIRIM', label: 'Terkirim' },
] as const;

function resolveStepIndex(status: string, hasTrip: boolean): number {
  if (status === 'TERKIRIM' || status === 'SELESAI') return 3;
  if (status === 'DALAM_PERJALANAN') return 2;
  if (status === 'DISIAPKAN') return 1;
  if (status === 'MENUNGGU_PICKUP' || hasTrip) return 0;
  return -1;
}

export function DeliveryTrackingCard({
  idDelivery,
  delivery,
  orderStatus,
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
        <div className="flex items-center gap-3 pb-3 border-b border-[var(--ff-border)]">
          <div className="w-10 h-10 rounded-[10px] bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)]">
              Status pengiriman
            </h2>
            <p className="text-xs text-[var(--ff-text-secondary)]">
              Belum ada pengiriman
            </p>
          </div>
        </div>
        <div className="rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)] p-5 text-center text-sm text-[var(--ff-text-secondary)]">
          Belum ada data pengiriman untuk pesanan ini.
        </div>
      </section>
    );
  }

  if (isLoading && !delivery) {
    return (
      <section className="ff-card bg-white p-5 sm:p-6 space-y-4">
        <div className="h-5 w-44 rounded ff-shimmer" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="h-14 rounded-[10px] ff-shimmer" />
          <div className="h-14 rounded-[10px] ff-shimmer" />
          <div className="h-14 rounded-[10px] ff-shimmer" />
          <div className="h-14 rounded-[10px] ff-shimmer" />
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
        <div className="flex flex-wrap items-start justify-between gap-3 text-sm text-[var(--ff-text-secondary)]">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[var(--ff-primary)] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)]">
                Status pengiriman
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
            className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] disabled:opacity-60 text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
          >
            <RefreshCw
              className={`w-4 h-4 text-[var(--ff-primary)] ${isFetching ? 'animate-spin' : ''}`}
            />
            <span>{isFetching ? 'Memuat...' : 'Coba lagi'}</span>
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
  const normalizedOrderStatus = (orderStatus || '').toUpperCase();
  const statusInfo = getUnifiedStatusInfo(effectiveStatus, 'delivery');

  const isCancelledOrFailed =
    effectiveStatus === 'DIBATALKAN' || effectiveStatus === 'GAGAL_KIRIM';
  const isWaitingAdminConfirm =
    effectiveStatus === 'MENUNGGU_KONFIRMASI_ADMIN';
  const isDelivered =
    effectiveStatus === 'TERKIRIM' ||
    normalizedOrderStatus === 'SELESAI' ||
    Boolean(tracking?.aktualTiba);
  const isInTransit = effectiveStatus === 'DALAM_PERJALANAN' && !isDelivered;
  const hasTrip = Boolean(tracking && tracking.urutanStop !== null);
  const activeStepIndex = resolveStepIndex(
    isDelivered ? 'TERKIRIM' : effectiveStatus,
    hasTrip
  );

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
      className="ff-card bg-white p-5 sm:p-6 space-y-5"
    >
      {/* Header Tunggal */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--ff-border)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)]">
                Status pengiriman
              </h2>
              {effectiveStatus && (
                <StatusPill status={effectiveStatus} domain="delivery" />
              )}
            </div>
            <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5">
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

        {stopsBefore > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--ff-accent-soft)] text-[var(--ff-accent-text)] border border-[#FDBA74] text-xs font-semibold tabular-nums">
            <Truck className="w-3.5 h-3.5 shrink-0" />
            <span>{stopsBefore} pengiriman sebelum Anda</span>
          </span>
        )}
      </div>

      {/* Peringatan saat detail pelacakan gagal diperbarui namun ringkasan pengiriman tetap tersedia */}
      {isError && delivery && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#9A3412]"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="w-4 h-4 text-[var(--ff-accent-text)] shrink-0 mt-0.5" />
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
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-white border border-[var(--ff-border)] hover:border-[var(--ff-primary)] disabled:opacity-60 text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[var(--ff-primary)] ${isFetching ? 'animate-spin' : ''}`}
            />
            <span>{isFetching ? 'Memuat...' : 'Coba lagi'}</span>
          </button>
        </div>
      )}

      {/* Status Khusus: Menunggu Konfirmasi Admin / Batal / Gagal */}
      {isWaitingAdminConfirm ? (
        <div className="rounded-[12px] border border-[#FED7AA] bg-[#FFF7ED] p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-[var(--ff-accent-text)] shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-[#9A3412]">{statusInfo.label}</p>
            <p className="text-xs text-[#9A3412] leading-relaxed">
              Admin sedang menghitung biaya ongkir dan menentukan layanan kurir
              untuk lokasi Anda. Setelah dikonfirmasi, Anda dapat melanjutkan
              pembayaran.
            </p>
          </div>
        </div>
      ) : isCancelledOrFailed ? (
        <div className="rounded-[12px] border border-[var(--ff-danger)]/30 bg-[#FEF2F2] p-4 flex items-start gap-3 text-sm text-[var(--ff-danger-text)]">
          <XCircle className="w-5 h-5 text-[var(--ff-danger)] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              {effectiveStatus === 'GAGAL_KIRIM'
                ? 'Pengiriman gagal dikirim'
                : 'Pengiriman dibatalkan'}
            </p>
            <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5">
              Silakan hubungi layanan pelanggan kami melalui halaman Chat jika
              membutuhkan bantuan penjadwalan ulang.
            </p>
          </div>
        </div>
      ) : (
        /* Stepper Tipis: Horizontal di >= sm, Vertikal di mobile */
        <ol
          aria-label="Tahapan pengiriman"
          className="flex flex-col sm:flex-row sm:items-start gap-0 py-1"
        >
          {UNIFIED_STEPS.map((step, idx) => {
            const done = activeStepIndex >= idx;
            const current = activeStepIndex === idx;
            const isLast = idx === UNIFIED_STEPS.length - 1;
            const lineCompleted = activeStepIndex > idx;

            let desc = '';
            let timestamp: string | null = null;
            if (idx === 0) {
              desc = hasTrip
                ? 'Rute kurir siap'
                : done
                  ? 'Menunggu penjemputan'
                  : 'Menunggu penjadwalan';
            } else if (idx === 1) {
              desc = done ? 'Dikemas suhu -18°C' : 'Menunggu pengemasan';
            } else if (idx === 2) {
              desc = isInTransit
                ? stopsBefore > 0
                  ? `${stopsBefore} stop sebelumnya`
                  : 'Menuju lokasi Anda'
                : done
                  ? 'Selesai diantar'
                  : 'Belum berangkat';
            } else {
              desc = isDelivered ? 'Pesanan diterima' : 'Belum tiba';
              if (isDelivered && formattedActual) {
                timestamp = formattedActual;
              }
            }

            return (
              <li
                key={step.key}
                className="relative flex sm:flex-col sm:flex-1 gap-3 sm:gap-2 pb-5 sm:pb-0 last:pb-0"
              >
                {/* Mobile vertical connector */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`sm:hidden absolute left-[13px] top-7 bottom-0 w-0.5 ${
                      lineCompleted
                        ? 'bg-[var(--ff-success)]'
                        : 'bg-[var(--ff-border)]'
                    }`}
                  />
                )}

                {/* Circle + Desktop horizontal connector */}
                <div className="flex sm:w-full items-center shrink-0">
                  <span
                    aria-current={current ? 'step' : undefined}
                    className={`relative z-10 w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${
                      current && !isDelivered
                        ? 'bg-[var(--ff-primary)] text-white ring-4 ring-[var(--ff-pill-indigo)]'
                        : done
                          ? 'bg-[var(--ff-success)] text-white'
                          : 'bg-white border-2 border-[var(--ff-border)] text-[var(--ff-text-muted)]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </span>

                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`hidden sm:block flex-1 h-0.5 mx-2 rounded-full ${
                        lineCompleted
                          ? 'bg-[var(--ff-success)]'
                          : 'bg-[var(--ff-border)]'
                      }`}
                    />
                  )}
                </div>

                {/* Label, description, optional timestamp */}
                <div className="min-w-0 sm:pr-3 pt-0.5 sm:pt-0">
                  <p
                    className={`text-[13px] font-semibold leading-snug ${
                      current || done
                        ? 'text-[var(--ff-text-primary)]'
                        : 'text-[var(--ff-text-muted)]'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5 leading-snug">
                    {desc}
                  </p>
                  {timestamp && (
                    <p className="text-xs font-medium text-[#0F5132] mt-0.5 tabular-nums">
                      {timestamp}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Detail Ringkas: Waktu Tiba Aktual (jika terkirim) / Perkiraan Tiba (jika belum) & Slot */}
      {(!isDelivered || formattedActual || formattedSlot || effectiveKurir) && (
        <div
          className={`grid grid-cols-1 ${
            !isDelivered || formattedActual ? 'sm:grid-cols-2' : ''
          } gap-3`}
        >
          {isDelivered ? (
            formattedActual ? (
              <div className="rounded-[10px] bg-[#ECFDF5] border border-[#159A68]/30 p-3.5 space-y-1">
                <span className="text-xs font-semibold text-[#0F5132] inline-flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4" />
                  <span>Waktu tiba aktual</span>
                </span>
                <p className="font-heading text-sm sm:text-base font-bold text-[var(--ff-text-primary)] tabular-nums">
                  {formattedActual}
                </p>
              </div>
            ) : null
          ) : (
            <div className="rounded-[10px] bg-[var(--ff-pill-indigo)] border border-[var(--ff-primary-border)] p-3.5 space-y-1">
              <span className="text-xs font-semibold text-[var(--ff-primary)] inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                <span>Perkiraan tiba</span>
              </span>
              <p className="font-heading text-sm sm:text-base font-bold text-[var(--ff-text-primary)] tabular-nums">
                {formattedEta
                  ? `${formattedEta}${isPerkiraan ? ' (perkiraan)' : ''}`
                  : 'Menunggu penjadwalan'}
              </p>
              {formattedEta && isPerkiraan && (
                <p className="text-xs text-[var(--ff-text-secondary)]">
                  Diperbarui mengikuti progres pengantaran.
                </p>
              )}
            </div>
          )}

          <div className="rounded-[10px] bg-[var(--ff-bg)] border border-[var(--ff-border)] p-3.5 space-y-1">
            <span className="text-xs font-semibold text-[var(--ff-text-secondary)] inline-flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[var(--ff-primary)]" />
              <span>Slot waktu pilihan</span>
            </span>
            <p className="font-heading text-sm sm:text-base font-bold text-[var(--ff-text-primary)]">
              {formattedSlot ?? 'Secepatnya (tanpa slot khusus)'}
            </p>
            {effectiveKurir && (
              <p className="text-xs text-[var(--ff-text-muted)]">
                Armada:{' '}
                <strong className="text-[var(--ff-text-primary)]">
                  {getPelaksanaInfo(effectiveKurir).label}
                </strong>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
