'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useClientMounted } from '@/hooks/use-client-mounted';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  title?: string;
  message: string;
}

export function useToast(autoDismissMs = 5000) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (variant: ToastVariant, message: string, title?: string) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, variant, title, message }]);
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, autoDismissMs);
      timersRef.current.set(id, timer);
    },
    [autoDismissMs]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return { toasts, pushToast, dismissToast };
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  const isClientMounted = useClientMounted();

  if (toasts.length === 0 || !isClientMounted) return null;

  return createPortal(
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-[1020] !m-0 flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.variant === 'error';
        const isSuccess = toast.variant === 'success';
        const styleClass = isError
          ? 'bg-[#FEF2F2] border-[#E5484D]/40 text-[#991B1B]'
          : isSuccess
            ? 'bg-[#ECFDF5] border-[#159A68]/40 text-[#0F5132]'
            : 'bg-[#E7EFFF] border-[#4737FF]/35 text-[#171725]';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto rounded-2xl border p-4 shadow-lg flex items-start gap-3 ${styleClass}`}
          >
            {isError ? (
              <AlertCircle
                className="w-5 h-5 text-[#E5484D] shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : isSuccess ? (
              <CheckCircle2
                className="w-5 h-5 text-[#159A68] shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <Info
                className="w-5 h-5 text-[#4737FF] shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}

            <div className="min-w-0 flex-1 space-y-0.5">
              {toast.title && (
                <p className="text-sm font-extrabold leading-snug">
                  {toast.title}
                </p>
              )}
              <p className="text-sm font-medium leading-snug break-words">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
}
