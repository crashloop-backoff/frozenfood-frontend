'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { getSumberRuteInfo } from '@/lib/label-pengiriman';

interface LencanaSumberRuteProps {
  sumber: string | null | undefined;
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  width: number;
  placement: 'top' | 'bottom';
}

function computeTooltipCoords(el: HTMLElement | null): TooltipCoords | null {
  if (!el || typeof window === 'undefined') return null;
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const pad = 16;
  const width = Math.min(264, Math.max(200, vw - pad * 2));
  const idealLeft = rect.left + rect.width / 2 - width / 2;
  const left = Math.max(pad, Math.min(idealLeft, vw - pad - width));
  const preferTop = rect.top > 110;
  return {
    top: preferTop ? rect.top - 8 : rect.bottom + 8,
    left,
    width,
    placement: preferTop ? 'top' : 'bottom',
  };
}

/**
 * Menampilkan lencana ramah pengguna ("Jarak via jalan" atau "Estimasi garis lurus")
 * dengan tooltip fixed yang tidak terpotong overflow-hidden serta bisa dibuka lewat
 * klik/tap (layar sentuh), hover (mouse), maupun fokus keyboard.
 */
export function LencanaSumberRute({
  sumber,
  className = '',
}: LencanaSumberRuteProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const suppressNextFocusOpenRef = useRef(false);
  const openedByHoverRef = useRef(false);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const handleDismissOnMove = () => {
      openedByHoverRef.current = false;
      setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleDismissOnMove, true);
    window.addEventListener('resize', handleDismissOnMove);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleDismissOnMove, true);
      window.removeEventListener('resize', handleDismissOnMove);
    };
  }, [open]);

  if (!sumber) return null;
  const info = getSumberRuteInfo(sumber);

  const openTooltip = (viaHover: boolean) => {
    if (!info.tooltip) return;
    openedByHoverRef.current = viaHover;
    setCoords(computeTooltipCoords(triggerRef.current));
    setOpen(true);
  };

  if (!info.tooltip) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${info.badgeClass} ${className}`}
      >
        <span>{info.label}</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          suppressNextFocusOpenRef.current = true;
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (open && openedByHoverRef.current) {
            openedByHoverRef.current = false;
            return;
          }
          if (open) {
            openedByHoverRef.current = false;
            setOpen(false);
          } else {
            openTooltip(false);
          }
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') {
            openTooltip(true);
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && openedByHoverRef.current) {
            openedByHoverRef.current = false;
            setOpen(false);
          }
        }}
        onFocus={() => {
          if (suppressNextFocusOpenRef.current) {
            suppressNextFocusOpenRef.current = false;
            return;
          }
          openTooltip(false);
        }}
        onBlur={() => {
          openedByHoverRef.current = false;
          setOpen(false);
        }}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        aria-label={`${info.label}. Ketuk untuk melihat penjelasan`}
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${info.badgeClass}`}
      >
        <span>{info.label}</span>
        <Info className="w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />
      </button>

      {open && coords && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            width: coords.width,
            transform:
              coords.placement === 'top' ? 'translateY(-100%)' : undefined,
          }}
          className="pointer-events-none z-[1100] rounded-xl bg-[#171725] text-white text-xs font-medium leading-relaxed px-3 py-2.5 shadow-xl border border-white/10 text-left"
        >
          {info.tooltip}
        </span>
      )}
    </span>
  );
}
