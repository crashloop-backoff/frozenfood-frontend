'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Flame,
  CheckCircle2,
  RefreshCw,
  CalendarClock,
  Package,
  ArrowRight,
  BellRing,
  X,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { formatRupiah, getErrorMessage } from '@/lib/utils';
import { formatTanggalPendekTahun } from '@/lib/dashboard-report';

export interface ExpiryAlertItem {
  idAlert: string;
  idProdBatch: string;
  idProduk: string;
  namaProduk: string;
  tanggalExp: string;
  stokOnline: number;
  hargaEceran: number;
  hargaOverride: number | null;
  diskon: number | null;
  pesan: string;
  isResolved: boolean;
  createdAt: string;
}

interface ExpiryAlertPanelProps {
  /**
   * 'card': tampilan kartu penuh mandiri.
   * 'embedded': tampilan ringkas di dalam panel "Perlu tindakan" (3 teratas,
   * tanpa scroll di dalam scroll, plus tombol "Lihat semua (N)" membuka panel samping).
   */
  mode?: 'card' | 'embedded';
  previewLimit?: number;
  /**
   * Jika diberikan (misalnya di tab Peringatan Kedaluwarsa pada /admin/products),
   * tombol "Atur Harga / Diskon Batch" akan langsung membuka drawer edit batch.
   */
  onEditBatch?: (alert: ExpiryAlertItem) => void;
  /**
   * Callback opsional saat peringatan berhasil ditandai selesai (mis. untuk menampilkan toast).
   */
  onResolved?: (alert: ExpiryAlertItem) => void;
}

function deduplicateExpiryAlerts(
  alerts: ExpiryAlertItem[],
  resolvedByBatchMap: Record<string, ExpiryAlertItem> = {}
): ExpiryAlertItem[] {
  const byAlertId = new Map<string, ExpiryAlertItem>();
  const byBatchId = new Map<string, ExpiryAlertItem>();

  const combined = [...alerts, ...Object.values(resolvedByBatchMap)];

  for (const item of combined) {
    if (!item) continue;
    const alertKey = String(item.idAlert || item.idProdBatch || '').trim();
    if (!alertKey) continue;

    const batchKey = String(item.idProdBatch || item.idAlert || '').trim();
    const isKnownResolved = Boolean(
      item.isResolved ||
        (batchKey && resolvedByBatchMap[batchKey]?.isResolved) ||
        (alertKey && resolvedByBatchMap[alertKey]?.isResolved)
    );

    const normalized: ExpiryAlertItem = {
      ...item,
      isResolved: isKnownResolved,
    };

    const existingByAlert = byAlertId.get(alertKey);
    if (!existingByAlert) {
      byAlertId.set(alertKey, normalized);
    } else if (!existingByAlert.isResolved && normalized.isResolved) {
      byAlertId.set(alertKey, normalized);
    }
  }

  for (const item of byAlertId.values()) {
    const batchKey = String(item.idProdBatch || item.idAlert || '').trim();
    if (!batchKey) continue;

    const existingByBatch = byBatchId.get(batchKey);
    if (!existingByBatch) {
      byBatchId.set(batchKey, item);
    } else if (!existingByBatch.isResolved && item.isResolved) {
      byBatchId.set(batchKey, item);
    } else if (existingByBatch.isResolved === item.isResolved) {
      const existingTime = Date.parse(existingByBatch.createdAt || '') || 0;
      const currentTime = Date.parse(item.createdAt || '') || 0;
      if (currentTime > existingTime) {
        byBatchId.set(batchKey, item);
      }
    }
  }

  return Array.from(byBatchId.values());
}

function getEffectivePrice(alert: ExpiryAlertItem): number {
  if (alert.hargaOverride !== null && alert.hargaOverride > 0) {
    return alert.hargaOverride;
  }
  if (alert.diskon !== null && alert.diskon > 0) {
    return Math.round((alert.hargaEceran * (100 - alert.diskon)) / 100);
  }
  return alert.hargaEceran;
}

export default function ExpiryAlertPanel({
  mode = 'card',
  previewLimit = 3,
  onEditBatch,
  onResolved,
}: ExpiryAlertPanelProps) {
  const queryClient = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resolvedAlertsMap, setResolvedAlertsMap] = useState<
    Record<string, ExpiryAlertItem>
  >({});
  const [sessionResolvedBatchKeys, setSessionResolvedBatchKeys] = useState<
    Record<string, boolean>
  >({});

  const {
    data: rawAlerts = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<ExpiryAlertItem[]>({
    queryKey: ['admin-expiry-alerts', showResolved],
    queryFn: async () => {
      const res = await api.get<ExpiryAlertItem[]>('/api/inventory/alerts', {
        params: { unresolvedOnly: !showResolved },
      });
      const list = Array.isArray(res.data) ? res.data : [];
      return deduplicateExpiryAlerts(list);
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen]);

  const alerts = useMemo(() => {
    const deduplicated = deduplicateExpiryAlerts(rawAlerts, resolvedAlertsMap);
    const filtered = showResolved
      ? deduplicated
      : deduplicated.filter((item) => {
          if (!item.isResolved) return true;
          const batchKey = String(
            item.idProdBatch || item.idAlert || ''
          ).trim();
          return Boolean(
            (batchKey && sessionResolvedBatchKeys[batchKey]) ||
              (item.idAlert && sessionResolvedBatchKeys[item.idAlert])
          );
        });

    // Prioritaskan belum selesai, lalu Clearance H-7 lebih dulu agar 3 teratas paling mendesak
    return [...filtered].sort((a, b) => {
      if (a.isResolved !== b.isResolved) return a.isResolved ? 1 : -1;
      const aClearance = (a.pesan || '').toUpperCase().startsWith('CLEARANCE');
      const bClearance = (b.pesan || '').toUpperCase().startsWith('CLEARANCE');
      if (aClearance !== bClearance) return aClearance ? -1 : 1;
      return (a.tanggalExp || '').localeCompare(b.tanggalExp || '');
    });
  }, [rawAlerts, resolvedAlertsMap, showResolved, sessionResolvedBatchKeys]);

  const handleToggleShowResolved = (checked: boolean) => {
    setResolvedAlertsMap((prev) => {
      const next = { ...prev };
      rawAlerts.forEach((item) => {
        if (item.isResolved) {
          const batchKey = String(
            item.idProdBatch || item.idAlert || ''
          ).trim();
          if (batchKey) {
            next[batchKey] = { ...item, isResolved: true };
          }
        }
      });
      return next;
    });

    if (!checked) {
      setSessionResolvedBatchKeys({});
    }
    setShowResolved(checked);
  };

  const resolveMutation = useMutation({
    mutationFn: async (alertItem: ExpiryAlertItem) => {
      await api.patch(`/api/inventory/alerts/${alertItem.idAlert}/resolve`);

      const duplicateUnresolved = rawAlerts.filter(
        (a) =>
          a.idProdBatch === alertItem.idProdBatch &&
          a.idAlert !== alertItem.idAlert &&
          !a.isResolved
      );
      if (duplicateUnresolved.length > 0) {
        await Promise.all(
          duplicateUnresolved.map((dup) =>
            api
              .patch(`/api/inventory/alerts/${dup.idAlert}/resolve`)
              .catch(() => null)
          )
        );
      }

      return alertItem;
    },
    onSuccess: (alertItem) => {
      setActionError(null);
      const resolvedItem: ExpiryAlertItem = {
        ...alertItem,
        isResolved: true,
      };
      const batchKey = String(
        alertItem.idProdBatch || alertItem.idAlert || ''
      ).trim();

      setResolvedAlertsMap((prev) => ({
        ...prev,
        ...(batchKey ? { [batchKey]: resolvedItem } : {}),
      }));

      setSessionResolvedBatchKeys((prev) => ({
        ...prev,
        ...(batchKey ? { [batchKey]: true } : {}),
        ...(alertItem.idAlert ? { [alertItem.idAlert]: true } : {}),
      }));

      queryClient.setQueriesData<ExpiryAlertItem[]>(
        { queryKey: ['admin-expiry-alerts'] },
        (oldData) => {
          if (!Array.isArray(oldData)) return oldData;
          const updated = oldData.map((item) =>
            item.idAlert === alertItem.idAlert ||
            item.idProdBatch === alertItem.idProdBatch
              ? { ...item, isResolved: true }
              : item
          );
          return deduplicateExpiryAlerts(
            updated,
            batchKey ? { [batchKey]: resolvedItem } : {}
          );
        }
      );

      queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] });
      onResolved?.(alertItem);
    },
    onError: (err) => {
      setActionError(
        getErrorMessage(err, 'Gagal menandai peringatan sebagai selesai.')
      );
    },
  });

  const unresolvedCount = alerts.filter((a) => !a.isResolved).length;
  const previewAlerts = alerts.slice(0, previewLimit);

  const renderAlertCard = (alert: ExpiryAlertItem, compactLayout: boolean) => {
    const isClearance = (alert.pesan || '')
      .toUpperCase()
      .startsWith('CLEARANCE');
    const effectivePrice = getEffectivePrice(alert);
    const uniqueAlertKey = `${alert.idProdBatch}-${alert.idAlert}`;

    return (
      <div
        key={uniqueAlertKey}
        className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
          compactLayout
            ? 'space-y-3'
            : 'flex flex-col sm:flex-row sm:items-center justify-between gap-3'
        } ${
          alert.isResolved
            ? 'bg-slate-50 border-[#E6E8F0] opacity-75'
            : isClearance
              ? 'bg-[#FFF7ED] border-[#FED7AA]'
              : 'bg-orange-50/80 border-orange-200'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              alert.isResolved
                ? 'bg-slate-200 text-[#4B5068]'
                : isClearance
                  ? 'bg-[#C2410C] text-white'
                  : 'bg-orange-50 text-[#C2410C] border border-orange-200'
            }`}
          >
            {isClearance ? (
              <Flame className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
          </div>

          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                  isClearance
                    ? 'bg-[#C2410C] text-white'
                    : 'bg-orange-50 text-[#C2410C] border border-orange-200'
                }`}
              >
                {isClearance ? 'Cuci Gudang H-7 (-50%)' : 'Promo H-30 (-20%)'}
              </span>

              <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6E8F0] font-mono text-xs font-semibold text-[#171725] tabular-nums">
                {alert.idProdBatch}
              </span>
            </div>

            <p className="text-sm font-bold text-[#171725] leading-snug break-words">
              {alert.namaProduk || alert.pesan}
            </p>

            {alert.pesan && alert.namaProduk && (
              <p className="text-xs text-[#4B5068] leading-relaxed break-words">
                {alert.pesan}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5068] tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium">
                <CalendarClock className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>Exp: {formatTanggalPendekTahun(alert.tanggalExp)}</span>
              </span>

              <span className="inline-flex items-center gap-1 font-medium">
                <Package className="w-3.5 h-3.5 text-[#4737FF]" />
                <span>Stok: {alert.stokOnline} unit</span>
              </span>

              {alert.diskon !== null && alert.diskon > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FFEDD5] text-[#C2410C] font-bold">
                  Diskon {alert.diskon}%
                </span>
              )}

              {effectivePrice < alert.hargaEceran && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#0F5132] font-semibold">
                  Harga Promo {formatRupiah(effectivePrice)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center gap-2 shrink-0 ${
            compactLayout ? 'pt-1' : 'self-end sm:self-center'
          }`}
        >
          {onEditBatch ? (
            <button
              type="button"
              onClick={() => onEditBatch(alert)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#E7EFFF] border border-[#4737FF]/35 text-[#4737FF] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>Atur Harga / Diskon</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Link
              href="/admin/products?tab=batch"
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-[#E6E8F0] text-[#171725] text-xs font-bold transition-colors"
            >
              <span>Kelola Batch</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}

          {!alert.isResolved ? (
            <button
              type="button"
              disabled={resolveMutation.isPending}
              onClick={() => resolveMutation.mutate(alert)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Tandai Selesai</span>
            </button>
          ) : (
            <span className="px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] text-[#0F5132] text-xs font-bold">
              Selesai ditangani
            </span>
          )}
        </div>
      </div>
    );
  };

  if (mode === 'embedded') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#171725]">
              Peringatan Kedaluwarsa
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                unresolvedCount > 0
                  ? 'bg-[#FFEDD5] text-[#C2410C]'
                  : 'bg-[#ECFDF5] text-[#0F5132]'
              }`}
            >
              {unresolvedCount} aktif
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="text-xs font-bold text-[#4737FF] hover:text-[#3529BF] hover:underline inline-flex items-center gap-1 cursor-pointer tabular-nums"
          >
            <span>Lihat semua ({alerts.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-[#B91C1C] font-medium"
          >
            {actionError}
          </div>
        )}

        {isLoading && (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-24 rounded-xl bg-slate-100" />
            <div className="h-24 rounded-xl bg-slate-100" />
          </div>
        )}

        {!isLoading && isError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-[#B91C1C] flex items-center justify-between gap-3"
          >
            <span>
              {getErrorMessage(
                error,
                'Gagal memuat daftar peringatan kedaluwarsa.'
              )}
            </span>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-xl bg-white text-[#B91C1C] text-xs font-bold border border-red-200 cursor-pointer shrink-0"
            >
              Coba lagi
            </button>
          </div>
        )}

        {!isLoading && !isError && previewAlerts.length === 0 && (
          <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#0F5132] shrink-0" />
            <p className="text-sm text-[#4B5068]">
              Tidak ada peringatan batch kedaluwarsa aktif saat ini.
            </p>
          </div>
        )}

        {!isLoading && !isError && previewAlerts.length > 0 && (
          <div className="space-y-2.5">
            {previewAlerts.map((alert) => renderAlertCard(alert, true))}
          </div>
        )}

        {/* Panel Samping Daftar Lengkap FEFO (dapat di-scroll secara mandiri) */}
        {drawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fefo-drawer-title"
            className="fixed inset-0 z-50 flex justify-end bg-[#101018]/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          >
            <div
              className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-[#E6E8F0]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 p-4 sm:p-5 border-b border-[#E6E8F0] flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      unresolvedCount > 0
                        ? 'bg-[#FFEDD5] text-[#C2410C]'
                        : 'bg-[#ECFDF5] text-[#0F5132]'
                    }`}
                  >
                    <BellRing className="w-5 h-5" />
                  </div>
                  <div>
                    <h2
                      id="fefo-drawer-title"
                      className="font-heading text-base sm:text-lg font-extrabold text-[#171725] tabular-nums"
                    >
                      Semua Peringatan Kedaluwarsa ({alerts.length})
                    </h2>
                    <p className="text-sm text-[#4B5068] mt-0.5">
                      Pemindaian otomatis batch H-30 (diskon 20%) dan H-7 (cuci
                      gudang 50%).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup daftar peringatan kedaluwarsa"
                  className="w-10 h-10 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="shrink-0 px-4 sm:px-5 py-3 bg-[#F8FAFF] border-b border-[#E6E8F0] flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-[#171725] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showResolved}
                    onChange={(e) =>
                      handleToggleShowResolved(e.target.checked)
                    }
                    className="w-4 h-4 rounded accent-[#4737FF]"
                  />
                  <span>Tampilkan yang selesai</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/admin/products?tab=kedaluwarsa"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
                  >
                    <span>Buka di Produk</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F1F3F8] border border-[#E6E8F0] text-xs font-bold text-[#171725] cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#4737FF] ${
                        isFetching ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Segarkan</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
                {actionError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-[#B91C1C] font-medium"
                  >
                    {actionError}
                  </div>
                )}

                {isLoading && (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-24 rounded-xl bg-slate-100" />
                    <div className="h-24 rounded-xl bg-slate-100" />
                    <div className="h-24 rounded-xl bg-slate-100" />
                  </div>
                )}

                {!isLoading && !isError && alerts.length === 0 && (
                  <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center space-y-1.5">
                    <CheckCircle2 className="w-8 h-8 text-[#0F5132] mx-auto" />
                    <p className="text-sm font-bold text-[#171725]">
                      Tidak ada peringatan kedaluwarsa
                    </p>
                    <p className="text-sm text-[#4B5068]">
                      Seluruh batch gudang berada dalam masa simpan aman atau
                      sudah ditangani.
                    </p>
                  </div>
                )}

                {!isLoading &&
                  !isError &&
                  alerts.map((alert) => renderAlertCard(alert, false))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E6E8F0]">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              unresolvedCount > 0
                ? 'bg-[#FFEDD5] text-[#C2410C]'
                : 'bg-[#ECFDF5] text-[#0F5132]'
            }`}
          >
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-extrabold text-[#171725]">
                Peringatan Kedaluwarsa &amp; Promo Otomatis
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                  unresolvedCount > 0
                    ? 'bg-[#C2410C] text-white'
                    : 'bg-[#ECFDF5] text-[#0F5132]'
                }`}
              >
                {unresolvedCount} aktif
              </span>
            </div>
            <p className="text-sm text-[#4B5068] mt-0.5">
              Otomatis memindai batch H-30 (diskon 20%) &amp; H-7 (cuci gudang
              50%).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-[#E6E8F0] text-xs font-semibold text-[#171725] cursor-pointer">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => handleToggleShowResolved(e.target.checked)}
              className="w-4 h-4 rounded accent-[#4737FF]"
            />
            <span>Tampilkan yang selesai</span>
          </label>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E6E8F0] text-xs font-semibold text-[#171725] cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#4737FF] ${
                isFetching ? 'animate-spin' : ''
              }`}
            />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-[#B91C1C] font-medium"
        >
          {actionError}
        </div>
      )}

      {isLoading && (
        <div className="space-y-2.5 animate-pulse">
          <div className="h-16 rounded-xl bg-slate-100" />
          <div className="h-16 rounded-xl bg-slate-100" />
        </div>
      )}

      {!isLoading && isError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-[#B91C1C] flex flex-wrap items-center justify-between gap-3"
        >
          <span>
            {getErrorMessage(
              error,
              'Gagal memuat daftar peringatan kedaluwarsa.'
            )}
          </span>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white text-[#B91C1C] text-xs font-bold border border-red-200 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!isLoading && !isError && alerts.length === 0 && (
        <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-6 text-center space-y-1">
          <CheckCircle2 className="w-7 h-7 text-[#0F5132] mx-auto mb-1" />
          <p className="text-sm font-bold text-[#171725]">
            Tidak ada peringatan kedaluwarsa aktif
          </p>
          <p className="text-sm text-[#4B5068]">
            Seluruh batch gudang berada dalam masa simpan aman atau sudah
            ditangani.
          </p>
        </div>
      )}

      {!isLoading && !isError && alerts.length > 0 && (
        <div className="space-y-2.5">
          {alerts.map((alert) => renderAlertCard(alert, false))}
        </div>
      )}
    </section>
  );
}
