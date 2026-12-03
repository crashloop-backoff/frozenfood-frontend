'use client';

import React, { Suspense, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BellRing,
  Volume2,
  VolumeX,
  Truck,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  formatMetodeDelivLabel,
  formatPelaksanaLabel,
  formatRupiah,
} from '@/lib/utils';
import { DeliveryResponse } from '@/types/api';
import { useAdminQuickConfirm } from '@/components/admin/admin-workspace-shell';
import { useAdminOrderAlertContext } from '@/components/admin/admin-order-alert-context';
import { useAdminOrderMonitor } from '@/components/admin/admin-order-monitor-provider';

export interface AdminNewOrderBannerProps {
  onQuickConfirm?: (delivery: DeliveryResponse) => void;
}

function AdminNewOrderBannerInner({
  onQuickConfirm,
}: AdminNewOrderBannerProps) {
  const pathname = usePathname();
  const router = useRouter();
  const quickConfirmContext = useAdminQuickConfirm();
  const { quickConfirmHandler } = useAdminOrderAlertContext();
  const {
    bannerOrder,
    showTopBanner,
    dismissBanner,
    refreshDeliveries,
    invalidateDeliveries,
  } = useAdminOrderMonitor();

  const isOnDeliveriesPage =
    pathname === '/admin/deliveries' || pathname === '/admin/deliveries/';

  const handleQuickConfirm = useCallback(
    (delivery: DeliveryResponse) => {
      dismissBanner();
      if (onQuickConfirm) {
        onQuickConfirm(delivery);
        return;
      }
      if (quickConfirmContext?.invoke(delivery)) {
        return;
      }
      if (quickConfirmHandler) {
        quickConfirmHandler(delivery);
        return;
      }
      void invalidateDeliveries();
      router.push('/admin/deliveries');
    },
    [
      dismissBanner,
      onQuickConfirm,
      quickConfirmContext,
      quickConfirmHandler,
      invalidateDeliveries,
      router,
    ]
  );

  const handleOpenDeliveries = useCallback(() => {
    dismissBanner();
    if (isOnDeliveriesPage) {
      void refreshDeliveries();
    } else {
      void invalidateDeliveries();
      router.push('/admin/deliveries');
    }
  }, [
    dismissBanner,
    isOnDeliveriesPage,
    refreshDeliveries,
    invalidateDeliveries,
    router,
  ]);

  if (!showTopBanner || !bannerOrder) {
    return null;
  }

  return (
    <div className="mb-6 bg-[#0F172A] border border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm text-white flex flex-col md:flex-row md:items-center justify-between gap-3.5">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        <div className="bg-orange-500 text-white w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs">
          <Sparkles className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-orange-500 text-white whitespace-nowrap">
              PESANAN BARU MASUK!
            </span>
            <span className="text-amber-400 font-mono text-sm font-semibold tracking-tight">
              Order #{bannerOrder.idOrder.slice(0, 8)}
            </span>
          </div>

          <p className="text-[13px] leading-relaxed mt-1">
            <span className="text-slate-400">Tujuan: </span>
            <span className="text-white font-medium">
              {bannerOrder.alamatTujuan}
            </span>{' '}
            <span className="text-slate-300 tabular-nums whitespace-nowrap">
              ({bannerOrder.jarak} km &bull;{' '}
              {formatPelaksanaLabel(bannerOrder.pelaksana)})
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {bannerOrder.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN' &&
        (isOnDeliveriesPage ||
          Boolean(onQuickConfirm) ||
          Boolean(quickConfirmHandler)) ? (
          <button
            type="button"
            onClick={() => handleQuickConfirm(bannerOrder)}
            className="bg-orange-500 hover:bg-orange-600 text-white h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
          >
            Isi Ongkir Sekarang
          </button>
        ) : (
          <button
            type="button"
            onClick={handleOpenDeliveries}
            className="bg-indigo-600 hover:bg-indigo-500 text-white h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
          >
            Buka Pengiriman
          </button>
        )}

        <button
          type="button"
          onClick={dismissBanner}
          className="bg-slate-800 hover:bg-slate-700 text-slate-200 h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}

export function AdminNewOrderBanner(props: AdminNewOrderBannerProps) {
  return (
    <Suspense fallback={null}>
      <AdminNewOrderBannerInner {...props} />
    </Suspense>
  );
}

export interface AdminOrderMonitorCardProps {
  /**
   * Tampilkan tautan "Lihat Semua Pengiriman →" di pojok kanan bawah kartu.
   */
  showDeliveriesLink?: boolean;
  /**
   * Opsional jika komponen dipakai di luar AdminWorkspaceShell.
   */
  onQuickConfirm?: (delivery: DeliveryResponse) => void;
  className?: string;
}

function AdminOrderMonitorCardInner({
  showDeliveriesLink = true,
  onQuickConfirm,
  className = 'mb-6',
}: AdminOrderMonitorCardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const quickConfirmContext = useAdminQuickConfirm();
  const { quickConfirmHandler } = useAdminOrderAlertContext();
  const {
    waitingConfirmList,
    waitingPickupList,
    latestPickup,
    soundEnabled,
    audioUnlocked,
    toggleSound,
    testAlarmSound,
  } = useAdminOrderMonitor();

  const isOnDeliveriesPage =
    pathname === '/admin/deliveries' || pathname === '/admin/deliveries/';

  const handleQuickConfirm = useCallback(
    (delivery: DeliveryResponse) => {
      if (onQuickConfirm) {
        onQuickConfirm(delivery);
        return;
      }
      if (quickConfirmContext?.invoke(delivery)) {
        return;
      }
      if (quickConfirmHandler) {
        quickConfirmHandler(delivery);
        return;
      }
      router.push('/admin/deliveries');
    },
    [onQuickConfirm, quickConfirmContext, quickConfirmHandler, router]
  );

  const hasUrgentConfirm = waitingConfirmList.length > 0;
  const hasWaitingPickup = waitingPickupList.length > 0;

  return (
    <section
      className={`rounded-2xl px-5 py-4 border transition-all ${
        hasUrgentConfirm
          ? 'bg-orange-50/80 border-orange-200 shadow-xs'
          : 'bg-indigo-50/70 border-indigo-200/80'
      } ${className}`.trim()}
    >
      {/* Bagian Atas */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
              hasUrgentConfirm
                ? 'bg-orange-500 text-white'
                : 'bg-indigo-600 text-white'
            }`}
          >
            {hasUrgentConfirm ? (
              <AlertTriangle className="w-5 h-5" />
            ) : hasWaitingPickup ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-[15px] font-bold tracking-tight text-slate-900 leading-snug">
                {hasUrgentConfirm
                  ? `${waitingConfirmList.length} Pesanan Pihak Ketiga Menunggu Konfirmasi Ongkir`
                  : hasWaitingPickup
                    ? `${waitingPickupList.length} Pesanan Siap Pickup Kurir`
                    : 'Pantauan Pesanan Masuk Real-Time'}
              </h2>

              {hasUrgentConfirm && (
                <span className="inline-flex items-center text-[11px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full bg-orange-500 text-white whitespace-nowrap">
                  Wajib Isi Ongkir
                </span>
              )}

              {hasWaitingPickup && (
                <span className="inline-flex items-center text-[11px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full bg-indigo-600 text-white whitespace-nowrap">
                  {waitingPickupList.length} Menunggu Pickup
                </span>
              )}

              {!hasUrgentConfirm && !hasWaitingPickup && (
                <span className="inline-flex items-center text-[11px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full bg-indigo-600 text-white whitespace-nowrap">
                  Pantauan Aktif
                </span>
              )}
            </div>

            <p className="text-[13px] text-slate-500 leading-relaxed mt-0.5">
              {hasUrgentConfirm
                ? 'Pelanggan tidak dapat melanjutkan pembayaran online sebelum Admin menetapkan biaya ongkir & nama ekspedisi.'
                : 'Sistem memantau pesanan baru otomatis setiap 10 detik lengkap dengan notifikasi suara.'}
            </p>
          </div>
        </div>

        {/* Kontrol Suara Alarm & Tes Bunyi */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={testAlarmSound}
            className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <BellRing className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>Tes Suara Alarm</span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            title={
              soundEnabled
                ? audioUnlocked
                  ? 'Suara alarm aktif (klik untuk membisukan)'
                  : 'Suara alarm aktif (klik di halaman untuk membuka audio browser)'
                : 'Suara alarm dibisukan (klik untuk mengaktifkan)'
            }
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs ${
              soundEnabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
            }`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>Suara Aktif</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
                <span>Suara Mati</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Daftar Pesanan yang Membutuhkan Konfirmasi Ongkir Segera */}
      {hasUrgentConfirm && (
        <div className="pt-3 mt-3 border-t border-orange-200/80 space-y-2.5">
          {waitingConfirmList.map((item) => {
            const pelaksanaLabel = formatPelaksanaLabel(item.pelaksana);
            const metodeLabel = formatMetodeDelivLabel(item.metodeDeliv);
            const deliveryTag =
              pelaksanaLabel.toLowerCase() === metodeLabel.toLowerCase()
                ? pelaksanaLabel
                : `${pelaksanaLabel} • ${metodeLabel}`;

            return (
              <div
                key={item.idDelivery}
                className="p-3.5 rounded-xl bg-white border border-orange-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[13px] font-semibold text-slate-900">
                      Order{' '}
                      <span className="font-mono tracking-tight text-indigo-600">
                        #{item.idOrder.slice(0, 8)}
                      </span>
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200/80 text-[11px] font-semibold">
                      {deliveryTag}
                    </span>
                    <span className="text-slate-500 tabular-nums font-medium">
                      Jarak{' '}
                      <span className="font-semibold text-slate-800">
                        {item.jarak} km
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-600 leading-relaxed line-clamp-1">
                    <span className="text-slate-500">Alamat Tujuan: </span>
                    <span className="font-medium text-slate-800">
                      {item.alamatTujuan}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOnDeliveriesPage ||
                  Boolean(onQuickConfirm) ||
                  Boolean(quickConfirmHandler) ? (
                    <button
                      type="button"
                      onClick={() => handleQuickConfirm(item)}
                      className="h-9 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                    >
                      <Truck className="w-3.5 h-3.5 shrink-0" />
                      <span>Isi Ongkir & Konfirmasi</span>
                    </button>
                  ) : (
                    <Link
                      href="/admin/deliveries"
                      className="h-9 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
                    >
                      <span>Konfirmasi Pengiriman</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Garis Pemisah */}
      <div
        className={`border-t my-3 ${
          hasUrgentConfirm ? 'border-orange-200/80' : 'border-indigo-200/70'
        }`}
      />

      {/* Bagian Bawah */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2 text-[13px] text-slate-600 leading-relaxed min-w-0">
          <Clock className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5 sm:mt-0" />
          {latestPickup ? (
            <span>
              Terdapat{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {waitingPickupList.length}
              </span>{' '}
              pesanan berstatus Menunggu Pickup (Terbaru:{' '}
              <span className="font-mono font-semibold text-slate-900 tracking-tight">
                #{latestPickup.idOrder.slice(0, 8)}
              </span>
              <span className="mx-1.5 text-slate-400" aria-hidden="true">
                &bull;
              </span>
              Ongkir{' '}
              <span className="tabular-nums font-medium text-slate-700">
                {formatRupiah(latestPickup.ongkir)}
              </span>
              )
            </span>
          ) : (
            <span>
              Belum ada pesanan berstatus Menunggu Pickup saat ini.
            </span>
          )}
        </div>

        {showDeliveriesLink && (
          <Link
            href="/admin/deliveries"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:text-indigo-700 transition-colors whitespace-nowrap"
          >
            <span>Lihat Semua Pengiriman</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </Link>
        )}
      </div>
    </section>
  );
}

export function AdminOrderMonitorCard(props: AdminOrderMonitorCardProps) {
  const { className = 'mb-6' } = props;
  return (
    <Suspense
      fallback={
        <div
          className={`rounded-2xl bg-indigo-50/70 border border-indigo-200/80 px-5 py-4 h-[116px] animate-pulse ${className}`.trim()}
        />
      }
    >
      <AdminOrderMonitorCardInner {...props} />
    </Suspense>
  );
}

export default AdminOrderMonitorCard;
