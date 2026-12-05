'use client';

import React, { useState, useMemo, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Pencil,
  RefreshCw,
  ArrowRight,
  X,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { getErrorMessage } from '@/lib/utils';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';
import { ExpiryAlertResponse } from '@/types/api';

export type ExpiryAlertItem = ExpiryAlertResponse;

function deduplicateSameStatusByBatch(
  items: ExpiryAlertItem[]
): ExpiryAlertItem[] {
  const byAlertId = new Map<string, ExpiryAlertItem>();

  for (const item of items) {
    if (!item) continue;
    const alertKey = String(item.idAlert || item.idProdBatch || '').trim();
    if (!alertKey) continue;

    const existing = byAlertId.get(alertKey);
    if (!existing) {
      byAlertId.set(alertKey, item);
    } else {
      const existingTime = Date.parse(existing.createdAt || '') || 0;
      const currentTime = Date.parse(item.createdAt || '') || 0;
      if (currentTime >= existingTime) {
        byAlertId.set(alertKey, item);
      }
    }
  }

  const byBatchId = new Map<string, ExpiryAlertItem>();

  for (const item of byAlertId.values()) {
    const batchKey = String(item.idProdBatch || item.idAlert || '').trim();
    if (!batchKey) continue;

    const existing = byBatchId.get(batchKey);
    if (!existing) {
      byBatchId.set(batchKey, item);
    } else {
      const existingIsClearance = (existing.pesan || '')
        .toUpperCase()
        .includes('CLEARANCE');
      const currentIsClearance = (item.pesan || '')
        .toUpperCase()
        .includes('CLEARANCE');
      const existingTime = Date.parse(existing.createdAt || '') || 0;
      const currentTime = Date.parse(item.createdAt || '') || 0;

      if (
        currentTime > existingTime ||
        (currentTime === existingTime &&
          currentIsClearance &&
          !existingIsClearance)
      ) {
        byBatchId.set(batchKey, item);
      }
    }
  }

  return Array.from(byBatchId.values());
}

export function splitAndDeduplicateExpiryAlerts(rawAlerts: ExpiryAlertItem[]): {
  activeAlerts: ExpiryAlertItem[];
  resolvedAlerts: ExpiryAlertItem[];
} {
  const safeList = Array.isArray(rawAlerts) ? rawAlerts : [];

  // Pisahkan status unresolved vs resolved TERLEBIH DAHULU (tanpa deduplikasi lintas status)
  const rawUnresolved = safeList.filter((item) => item && !item.isResolved);
  const rawResolved = safeList.filter(
    (item) => item && Boolean(item.isResolved)
  );

  const activeAlerts = deduplicateSameStatusByBatch(rawUnresolved).sort(
    (a, b) => {
      const expA = Date.parse(a.tanggalExp || '') || Number.MAX_SAFE_INTEGER;
      const expB = Date.parse(b.tanggalExp || '') || Number.MAX_SAFE_INTEGER;
      if (expA !== expB) return expA - expB;
      return (
        (Date.parse(b.createdAt || '') || 0) -
        (Date.parse(a.createdAt || '') || 0)
      );
    }
  );

  const resolvedAlerts = deduplicateSameStatusByBatch(rawResolved).sort(
    (a, b) =>
      (Date.parse(b.createdAt || '') || 0) -
      (Date.parse(a.createdAt || '') || 0)
  );

  return { activeAlerts, resolvedAlerts };
}

export function extractCleanProductName(alert: ExpiryAlertItem): string {
  const directName = (alert.namaProduk || '').trim();
  if (
    directName &&
    !/^(DARURAT|CLEARANCE|PERINGATAN)\b/i.test(directName)
  ) {
    return directName;
  }

  const source = directName || (alert.pesan || '').trim();
  if (!source) {
    return alert.idProduk || alert.idProdBatch || 'Produk Batch';
  }

  const matchProdukBatch = source.match(
    /Produk\s+["“']?(.+?)["”']?\s*(?:\(\s*Batch|\[\s*Batch|\s+kedaluwarsa|\s+akan\s+kedaluwarsa)/i
  );
  if (matchProdukBatch?.[1]?.trim()) {
    return matchProdukBatch[1].trim();
  }

  const cleaned = source
    .replace(/^(?:DARURAT|CLEARANCE|PERINGATAN)[^:]*:\s*/i, '')
    .replace(/^Produk\s+/i, '')
    .replace(/\s*[\(\[]\s*Batch:.*$/i, '')
    .replace(/\s+(?:akan\s+)?kedaluwarsa\s+pada.*$/i, '')
    .replace(/^["“']+|["”']+$/g, '')
    .trim();

  return cleaned || alert.idProduk || alert.idProdBatch || 'Produk Batch';
}

const emptySubscribe = () => () => {};
const getTodayStartClientMs = (): number => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
};
const getTodayStartServerMs = (): number | null => null;

function getDaysUntilExpiry(
  tanggalExp: string,
  todayStartMs: number | null
): number | null {
  if (todayStartMs === null || !tanggalExp) return null;
  const parts = tanggalExp.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    const expLocal = new Date(parts[0], parts[1] - 1, parts[2]);
    return Math.round(
      (expLocal.getTime() - todayStartMs) / (1000 * 60 * 60 * 24)
    );
  }
  const expMs = Date.parse(tanggalExp);
  if (Number.isNaN(expMs)) return null;
  return Math.ceil((expMs - todayStartMs) / (1000 * 60 * 60 * 24));
}

export interface ExpiryAlertPanelProps {
  /**
   * 'card' (default): tampilan panel kartu penuh ringkas.
   * 'embedded': tampilan ringkas di dalam panel "Perlu tindakan" (preview N teratas
   * + tombol "Lihat semua (N)" membuka panel samping).
   */
  mode?: 'card' | 'embedded';
  previewLimit?: number;
  alerts?: ExpiryAlertItem[];
  activeCount?: number;
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  showResolved?: boolean;
  onToggleShowResolved?: (checked: boolean) => void;
  onResolveAlert?: (alertItem: ExpiryAlertItem) => void;
  onResolved?: (alertItem: ExpiryAlertItem) => void;
  resolvingAlertId?: string | null;
  onEditBatch?: (alertItem: ExpiryAlertItem) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export default function ExpiryAlertPanel({
  mode = 'card',
  previewLimit = 3,
  alerts: controlledAlerts,
  activeCount: controlledActiveCount,
  isLoading: controlledIsLoading,
  isError: controlledIsError,
  error: controlledError,
  showResolved: controlledShowResolved,
  onToggleShowResolved,
  onResolveAlert,
  onResolved,
  resolvingAlertId: controlledResolvingId,
  onEditBatch,
  onRefresh,
  isRefreshing,
}: ExpiryAlertPanelProps = {}) {
  const queryClient = useQueryClient();
  const isControlled = controlledAlerts !== undefined;

  const todayStartMs = useSyncExternalStore(
    emptySubscribe,
    getTodayStartClientMs,
    getTodayStartServerMs
  );
  const [internalShowResolved, setInternalShowResolved] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [internalResolvingId, setInternalResolvingId] = useState<string | null>(
    null
  );

  const {
    data: internalRawAlerts = [],
    isLoading: internalIsLoading,
    isError: internalIsError,
    error: internalQueryError,
    refetch: internalRefetch,
    isFetching: internalIsFetching,
  } = useQuery<ExpiryAlertItem[]>({
    queryKey: ['admin-expiry-alerts'],
    queryFn: async () => {
      const res = await api.get<ExpiryAlertItem[]>('/api/inventory/alerts', {
        params: { unresolvedOnly: false },
      });
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !isControlled,
    refetchInterval: isControlled ? false : 30000,
  });

  const isClientMounted = useClientMounted();
  useBodyScrollLock(drawerOpen);

  useEffect(() => {
    if (!drawerOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen]);

  const {
    activeAlerts: internalActiveAlerts,
    resolvedAlerts: internalResolvedAlerts,
  } = useMemo(
    () => splitAndDeduplicateExpiryAlerts(internalRawAlerts),
    [internalRawAlerts]
  );

  const resolveMutation = useMutation({
    mutationFn: async (alertItem: ExpiryAlertItem) => {
      setInternalResolvingId(alertItem.idAlert);
      await api.patch(`/api/inventory/alerts/${alertItem.idAlert}/resolve`);

      const duplicateUnresolved = internalRawAlerts.filter(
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
      setInternalError(null);
      queryClient.setQueryData<ExpiryAlertItem[]>(
        ['admin-expiry-alerts'],
        (oldData) => {
          if (!Array.isArray(oldData)) return oldData;
          return oldData.map((item) =>
            item.idAlert === alertItem.idAlert ||
            (item.idProdBatch === alertItem.idProdBatch && !item.isResolved)
              ? { ...item, isResolved: true }
              : item
          );
        }
      );
      queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] });
      onResolved?.(alertItem);
    },
    onError: (err) => {
      setInternalError(
        getErrorMessage(err, 'Gagal menandai peringatan sebagai selesai.')
      );
    },
    onSettled: () => {
      setInternalResolvingId(null);
    },
  });

  const effectiveShowResolved = isControlled
    ? Boolean(controlledShowResolved)
    : internalShowResolved;

  const displayedAlerts = isControlled
    ? controlledAlerts
    : effectiveShowResolved
      ? internalResolvedAlerts
      : internalActiveAlerts;

  const effectiveActiveCount =
    controlledActiveCount !== undefined
      ? controlledActiveCount
      : internalActiveAlerts.length;

  const effectiveIsLoading = isControlled
    ? Boolean(controlledIsLoading)
    : internalIsLoading;

  const effectiveIsError = isControlled
    ? Boolean(controlledIsError)
    : internalIsError;

  const effectiveError = isControlled ? controlledError : internalQueryError;

  const effectiveResolvingId = isControlled
    ? (controlledResolvingId ?? null)
    : internalResolvingId;

  const handleToggle = (checked: boolean) => {
    if (onToggleShowResolved) {
      onToggleShowResolved(checked);
    } else {
      setInternalShowResolved(checked);
      void internalRefetch();
    }
  };

  const handleResolve = (alertItem: ExpiryAlertItem) => {
    if (onResolveAlert) {
      onResolveAlert(alertItem);
    } else {
      resolveMutation.mutate(alertItem);
    }
  };

  const handleRefresh = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void internalRefetch();
    }
  };

  const showRefreshBtn = !isControlled || Boolean(onRefresh);
  const spinning = isControlled ? Boolean(isRefreshing) : internalIsFetching;

  const renderCompactAlertRow = (
    alert: ExpiryAlertItem,
    stackedLayout: boolean
  ) => {
    const diffDays = getDaysUntilExpiry(alert.tanggalExp, todayStartMs);
    const isClearance =
      (alert.pesan || '').toUpperCase().includes('CLEARANCE') ||
      (diffDays !== null && diffDays <= 7);
    const isUrgentExpiry = isClearance || (diffDays !== null && diffDays <= 7);

    const discountPct =
      alert.diskon !== null && alert.diskon !== undefined && alert.diskon > 0
        ? alert.diskon
        : alert.hargaOverride !== null &&
            alert.hargaOverride !== undefined &&
            alert.hargaOverride > 0 &&
            alert.hargaEceran > alert.hargaOverride
          ? Math.round(
              ((alert.hargaEceran - alert.hargaOverride) / alert.hargaEceran) *
                100
            )
          : isClearance
            ? 50
            : 20;

    const badgeLabel = isClearance
      ? `Clearance -${discountPct}%`
      : `FEFO Deal -${discountPct}%`;

    const productName = extractCleanProductName(alert);
    const isResolvedView = effectiveShowResolved || Boolean(alert.isResolved);
    const isItemResolving = effectiveResolvingId === alert.idAlert;
    const uniqueAlertKey = `${alert.idProdBatch}-${alert.idAlert}-${isResolvedView ? 'resolved' : 'active'}`;

    return (
      <div
        key={uniqueAlertKey}
        className={`rounded-xl px-4 py-3 border transition-colors ${
          stackedLayout
            ? 'space-y-2.5'
            : 'flex flex-col sm:flex-row sm:items-center justify-between gap-3'
        } ${
          isResolvedView
            ? 'bg-[#F8FAFF] border-[#E6E8F0]'
            : isClearance
              ? 'bg-[#E5484D]/[0.04] border-[#E5484D]/25'
              : 'bg-[#F75C03]/[0.04] border-[#F75C03]/25'
        }`}
      >
        {/* Kiri: Informasi Ringkas 2 Baris */}
        <div className="min-w-0 flex-1 space-y-1">
          {/* Baris 1: Nama Produk + 1 Badge Tipe/Diskon */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#171725] leading-snug">
              {productName}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${
                isClearance
                  ? 'bg-[#E5484D] text-white'
                  : 'bg-[#F75C03] text-white'
              }`}
            >
              {badgeLabel}
            </span>
          </div>

          {/* Baris 2: Metadata Ringkas 1 Baris */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5E5E6A] tabular-nums">
            <span>
              Batch:{' '}
              <strong className="font-mono font-semibold text-[#171725]">
                {alert.idProdBatch}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1]">
              •
            </span>
            <span>
              Stok:{' '}
              <strong className="font-semibold text-[#171725]">
                {alert.stokOnline} unit
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1]">
              •
            </span>
            <span>
              Exp:{' '}
              <strong
                className={
                  isUrgentExpiry
                    ? 'font-bold text-[#E5484D]'
                    : 'font-semibold text-[#171725]'
                }
              >
                {alert.tanggalExp}
              </strong>
            </span>
          </div>
        </div>

        {/* Kanan: Tombol Aksi Rapi & Sejajar Vertikal */}
        <div
          className={`flex items-center gap-2 shrink-0 ${
            stackedLayout ? 'justify-end pt-0.5' : 'self-end sm:self-center'
          }`}
        >
          {onEditBatch ? (
            <button
              type="button"
              onClick={() => onEditBatch(alert)}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl border border-[#4737FF]/30 bg-white hover:bg-[#E7EFFF] text-[#4737FF] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Atur Diskon</span>
            </button>
          ) : (
            <Link
              href="/admin/products?tab=batch"
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl border border-[#4737FF]/30 bg-white hover:bg-[#E7EFFF] text-[#4737FF] text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Atur Diskon</span>
            </Link>
          )}

          {!isResolvedView ? (
            <button
              type="button"
              disabled={isItemResolving}
              onClick={() => handleResolve(alert)}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl bg-[#159A68] hover:bg-[#118056] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isItemResolving ? 'Menyimpan...' : 'Selesai'}</span>
            </button>
          ) : (
            <span className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-xl bg-[#159A68]/15 text-[#159A68] text-xs font-bold whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Selesai</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  if (mode === 'embedded') {
    const previewAlerts = displayedAlerts.slice(0, previewLimit);

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#171725]">
              Peringatan Kedaluwarsa
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                effectiveActiveCount > 0
                  ? 'bg-[#F75C03] text-white'
                  : 'bg-[#ECFDF5] text-[#0F5132]'
              }`}
            >
              {effectiveActiveCount} Aktif
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="text-xs font-bold text-[#4737FF] hover:text-[#3529BF] hover:underline inline-flex items-center gap-1 cursor-pointer tabular-nums"
          >
            <span>Lihat semua ({displayedAlerts.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] hover:border-[#4737FF]/40 text-xs font-semibold text-[#5E5E6A] cursor-pointer select-none transition-colors">
          <input
            type="checkbox"
            checked={effectiveShowResolved}
            onChange={(e) => handleToggle(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-[#4737FF] cursor-pointer"
          />
          <span>Tampilkan yang sudah selesai</span>
        </label>

        {internalError && !isControlled && (
          <div
            role="alert"
            className="rounded-xl bg-[#E5484D]/10 border border-[#E5484D]/30 px-3.5 py-2.5 text-xs text-[#E5484D] font-medium"
          >
            {internalError}
          </div>
        )}

        {effectiveIsLoading && (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-20 rounded-xl bg-slate-100" />
            <div className="h-20 rounded-xl bg-slate-100" />
          </div>
        )}

        {!effectiveIsLoading && effectiveIsError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-[#B91C1C] flex items-center justify-between gap-3"
          >
            <span>
              {getErrorMessage(
                effectiveError,
                'Gagal memuat daftar peringatan kedaluwarsa.'
              )}
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-3 py-1.5 rounded-xl bg-white text-[#B91C1C] text-xs font-bold border border-red-200 cursor-pointer shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!effectiveIsLoading &&
          !effectiveIsError &&
          previewAlerts.length === 0 && (
            <div className="rounded-xl bg-[#159A68]/10 border border-[#159A68]/25 p-3.5 flex items-center gap-2.5 text-xs text-[#159A68]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-semibold">
                {effectiveShowResolved
                  ? 'Belum ada riwayat peringatan kedaluwarsa yang selesai ditangani.'
                  : 'Tidak ada peringatan kedaluwarsa aktif.'}
              </span>
            </div>
          )}

        {!effectiveIsLoading &&
          !effectiveIsError &&
          previewAlerts.length > 0 && (
            <div className="space-y-2.5">
              {previewAlerts.map((alert) => renderCompactAlertRow(alert, true))}
            </div>
          )}

        {/* Panel Samping Daftar Lengkap FEFO (dapat di-scroll secara mandiri) */}
        {isClientMounted &&
          drawerOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="fefo-drawer-title"
              className="fixed inset-0 z-[999] !m-0 h-dvh w-screen overflow-hidden flex justify-end"
            >
              <div
                aria-hidden="true"
                onClick={() => setDrawerOpen(false)}
                className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity"
              />
              <div
                className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl border-l border-[#E6E8F0]"
                onClick={(e) => e.stopPropagation()}
              >
              <div className="shrink-0 p-4 sm:p-5 border-b border-[#E6E8F0] flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      effectiveActiveCount > 0
                        ? 'bg-[#F75C03]/15 text-[#F75C03]'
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
                      Semua Peringatan Kedaluwarsa ({displayedAlerts.length})
                    </h2>
                    <p className="text-xs text-[#5E5E6A] mt-0.5">
                      Otomasi diskon FEFO H-30 &amp; Clearance H-7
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
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#5E5E6A] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={effectiveShowResolved}
                    onChange={(e) => handleToggle(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[#4737FF] cursor-pointer"
                  />
                  <span>Tampilkan yang sudah selesai</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/admin/products?tab=kedaluwarsa"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
                  >
                    <span>Buka di Produk</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  {showRefreshBtn && (
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={spinning}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F1F3F8] border border-[#E6E8F0] text-xs font-bold text-[#171725] cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#4737FF] ${
                          spinning ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Segarkan</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-2.5">
                {internalError && !isControlled && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#E5484D]/10 border border-[#E5484D]/30 px-3.5 py-2.5 text-xs text-[#E5484D] font-medium"
                  >
                    {internalError}
                  </div>
                )}

                {effectiveIsLoading && (
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-16 rounded-xl bg-[#F1F3F8]" />
                    <div className="h-16 rounded-xl bg-[#F1F3F8]" />
                    <div className="h-16 rounded-xl bg-[#F1F3F8]" />
                  </div>
                )}

                {!effectiveIsLoading &&
                  !effectiveIsError &&
                  displayedAlerts.length === 0 && (
                    <div className="rounded-2xl bg-[#159A68]/10 border border-[#159A68]/25 p-6 text-center space-y-1.5 text-xs text-[#159A68]">
                      <CheckCircle2 className="w-7 h-7 mx-auto" />
                      <p className="font-bold">
                        {effectiveShowResolved
                          ? 'Belum ada riwayat peringatan kedaluwarsa yang selesai ditangani.'
                          : 'Tidak ada peringatan kedaluwarsa aktif.'}
                      </p>
                    </div>
                  )}

                {!effectiveIsLoading &&
                  !effectiveIsError &&
                  displayedAlerts.map((alert) =>
                    renderCompactAlertRow(alert, false)
                  )}
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  return (
    <section className="ff-card bg-white rounded-2xl border border-[#F75C03]/30 p-5 space-y-4">
      {/* Header Panel Ringkas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#E6E8F0]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F75C03]/15 text-[#F75C03] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-extrabold text-[#171725]">
                Peringatan Kedaluwarsa
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F75C03] text-white text-[10px] font-extrabold tabular-nums">
                {effectiveActiveCount} Aktif
              </span>
            </div>
            <p className="text-xs text-[#77788A] mt-0.5">
              Otomasi diskon FEFO H-30 &amp; Clearance H-7
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] hover:border-[#4737FF]/40 text-xs font-semibold text-[#5E5E6A] cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={effectiveShowResolved}
              onChange={(e) => handleToggle(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-[#4737FF] cursor-pointer"
            />
            <span>Tampilkan yang sudah selesai</span>
          </label>

          {showRefreshBtn && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={spinning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFF] hover:bg-[#F1F3F8] border border-[#E6E8F0] text-xs font-semibold text-[#5E5E6A] cursor-pointer transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#4737FF] ${
                  spinning ? 'animate-spin' : ''
                }`}
              />
              <span>Segarkan</span>
            </button>
          )}
        </div>
      </div>

      {internalError && !isControlled && (
        <div
          role="alert"
          className="rounded-xl bg-[#E5484D]/10 border border-[#E5484D]/30 px-3.5 py-2.5 text-xs text-[#E5484D] font-medium"
        >
          {internalError}
        </div>
      )}

      {effectiveIsLoading && (
        <div className="space-y-2.5 animate-pulse">
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
          <div className="h-16 rounded-xl bg-[#F1F3F8]" />
        </div>
      )}

      {!effectiveIsLoading && effectiveIsError && (
        <div
          role="alert"
          className="rounded-xl bg-[#E5484D]/10 border border-[#E5484D]/30 p-4 text-xs text-[#E5484D] flex items-center justify-between gap-3"
        >
          <span>
            {getErrorMessage(
              effectiveError,
              'Gagal memuat daftar peringatan kedaluwarsa.'
            )}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="px-3 py-1.5 rounded-lg bg-white text-[#E5484D] font-bold border border-[#E5484D]/30 cursor-pointer shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!effectiveIsLoading &&
        !effectiveIsError &&
        displayedAlerts.length === 0 && (
          <div className="rounded-xl bg-[#159A68]/10 border border-[#159A68]/25 p-4 flex items-center gap-2.5 text-xs text-[#159A68]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold">
              {effectiveShowResolved
                ? 'Belum ada riwayat peringatan kedaluwarsa yang selesai ditangani.'
                : 'Tidak ada peringatan kedaluwarsa aktif.'}
            </span>
          </div>
        )}

      {!effectiveIsLoading &&
        !effectiveIsError &&
        displayedAlerts.length > 0 && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {displayedAlerts.map((alert) => renderCompactAlertRow(alert, false))}
          </div>
        )}
    </section>
  );
}
