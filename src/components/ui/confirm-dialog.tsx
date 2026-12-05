'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  note?: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary' | 'success';
  isPending?: boolean;
  pendingLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog konfirmasi ringan tanpa dependency tambahan untuk aksi penting
 * (mis. Batalkan trip atau Setujui Semua rencana).
 */
export function ConfirmDialog({
  open,
  title,
  description,
  note,
  confirmLabel,
  cancelLabel = 'Kembali',
  tone = 'primary',
  isPending = false,
  pendingLabel = 'Memproses...',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isClientMounted = useClientMounted();
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, isPending, onCancel]);

  if (!open || !isClientMounted) return null;

  const isDanger = tone === 'danger';
  const isSuccess = tone === 'success';
  const confirmButtonClass = isDanger
    ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
    : isSuccess
      ? 'bg-[#0F5132] hover:bg-[#0B3D26] text-white'
      : 'bg-[#4737FF] hover:bg-[#3529BF] text-white';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[1000] !m-0 h-dvh w-screen overflow-hidden flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={() => {
          if (!isPending) onCancel();
        }}
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity"
      />
      <div
        className="relative z-10 bg-white rounded-2xl p-6 max-w-md w-full border border-[#E6E8F0] shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isDanger
                ? 'bg-[#E5484D]/10 text-[#E5484D]'
                : isSuccess
                  ? 'bg-[#159A68]/15 text-[#159A68]'
                  : 'bg-[#E7EFFF] text-[#4737FF]'
            }`}
          >
            {isDanger ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <h2
              id="confirm-dialog-title"
              className="font-heading text-base sm:text-lg font-extrabold text-[#171725]"
            >
              {title}
            </h2>
            <p className="text-sm text-[#4B5068] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {note && (
          <div className="rounded-2xl bg-[#FEF3C7]/70 border border-[#D97706]/30 p-3.5 text-xs font-medium text-[#78350F] leading-relaxed">
            {note}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F1F3F8] disabled:opacity-50 text-[#171725] text-sm font-semibold cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`min-h-[42px] px-4 py-2.5 rounded-xl disabled:opacity-50 text-sm font-extrabold transition-colors cursor-pointer disabled:cursor-not-allowed ${confirmButtonClass}`}
          >
            {isPending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
