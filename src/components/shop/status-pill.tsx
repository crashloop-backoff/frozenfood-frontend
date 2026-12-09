'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export interface UnifiedStatusInfo {
  label: string;
  tone: StatusTone;
  badgeClass: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-[#ECFDF5] text-[#0F5132] border-[#159A68]/30',
  info: 'bg-[var(--ff-pill-indigo-bg)] text-[var(--ff-primary-hover)] border-[var(--ff-header-border)]',
  warning: 'bg-[var(--ff-accent-soft)] text-[var(--ff-accent-text)] border-[var(--ff-accent)]/25',
  danger: 'bg-[#FEF2F2] text-[var(--ff-danger-text)] border-[var(--ff-danger)]/30',
  neutral: 'bg-[var(--ff-bg)] text-[var(--ff-text-secondary)] border-[var(--ff-border)]',
};

const STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
  // Status Pesanan & Pembayaran
  PENDING: { label: 'Menunggu pembayaran', tone: 'warning' },
  MENUNGGU_PEMBAYARAN: { label: 'Menunggu pembayaran', tone: 'warning' },
  UNPAID: { label: 'Menunggu pembayaran', tone: 'warning' },
  LUNAS: { label: 'Sudah dibayar', tone: 'success' },
  DIBAYAR: { label: 'Sudah dibayar', tone: 'success' },
  PAID: { label: 'Sudah dibayar', tone: 'success' },
  SETTLEMENT: { label: 'Sudah dibayar', tone: 'success' },
  DIPROSES: { label: 'Sedang diproses', tone: 'info' },
  DIKIRIM: { label: 'Sedang dikirim', tone: 'info' },
  SELESAI: { label: 'Selesai', tone: 'success' },
  DIBATALKAN: { label: 'Dibatalkan', tone: 'danger' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
  GAGAL: { label: 'Gagal', tone: 'danger' },
  FAILED: { label: 'Gagal', tone: 'danger' },
  EXPIRED: { label: 'Kedaluwarsa', tone: 'danger' },
  // Status Pengiriman
  MENUNGGU_KONFIRMASI_ADMIN: { label: 'Menunggu konfirmasi ongkir', tone: 'warning' },
  MENUNGGU_PICKUP: { label: 'Menunggu diambil kurir', tone: 'info' },
  DISIAPKAN: { label: 'Disiapkan', tone: 'info' },
  DALAM_PERJALANAN: { label: 'Sedang diantar', tone: 'info' },
  TERKIRIM: { label: 'Terkirim', tone: 'success' },
  GAGAL_KIRIM: { label: 'Gagal kirim', tone: 'danger' },
};

function formatFallbackStatus(raw?: string | null): string {
  if (!raw || !raw.trim()) return '-';
  const words = raw
    .trim()
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean);
  if (words.length === 0) return '-';
  return (
    words[0].charAt(0).toUpperCase() +
    words[0].slice(1) +
    (words.length > 1 ? ` ${words.slice(1).join(' ')}` : '')
  );
}

export type StatusDomain = 'order' | 'payment' | 'delivery';

export function getUnifiedStatusInfo(
  status?: string | null,
  domain?: StatusDomain
): UnifiedStatusInfo {
  const key = (status ?? '').trim().toUpperCase();
  if (
    domain === 'payment' &&
    (key === 'LUNAS' || key === 'PAID' || key === 'SUCCESS' || key === 'SETTLEMENT')
  ) {
    return {
      label: 'Lunas',
      tone: 'success',
      badgeClass: TONE_CLASSES.success,
    };
  }
  const entry = STATUS_MAP[key];
  const tone: StatusTone = entry ? entry.tone : 'neutral';
  return {
    label: entry ? entry.label : formatFallbackStatus(status),
    tone,
    badgeClass: TONE_CLASSES[tone],
  };
}

export interface StatusPillProps {
  status?: string | null;
  domain?: StatusDomain;
  labelOverride?: string;
  toneOverride?: StatusTone;
  className?: string;
}

export function StatusPill({
  status,
  domain,
  labelOverride,
  toneOverride,
  className,
}: StatusPillProps) {
  const info = getUnifiedStatusInfo(status, domain);
  const badgeClass = toneOverride ? TONE_CLASSES[toneOverride] : info.badgeClass;

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold leading-none whitespace-nowrap',
        badgeClass,
        className
      )}
    >
      {labelOverride ?? info.label}
    </span>
  );
}

export default StatusPill;
