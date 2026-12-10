'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertTriangle,
  MoreVertical,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { DeliveryResponse } from '@/types/api';

export type EmergencyTargetStatus =
  | 'DALAM_PERJALANAN'
  | 'TERKIRIM'
  | 'GAGAL_KIRIM';

interface DeliveryEmergencyMenuProps {
  delivery: DeliveryResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  buttonSizeClass?: string;
  onSelectEmergencyStatus: (
    delivery: DeliveryResponse,
    nextStatus: EmergencyTargetStatus
  ) => void;
}

interface MenuPosition {
  left: number;
  top?: number;
  bottom?: number;
  placement: 'top' | 'bottom';
}

const MENU_WIDTH = 236;
const VIEWPORT_PADDING = 12;
const TRIGGER_GAP = 6;

function computeMenuPosition(
  triggerEl: HTMLElement | null,
  statusDelivery: string
): MenuPosition | null {
  if (!triggerEl || typeof window === 'undefined') return null;
  const rect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const estimatedHeight = statusDelivery === 'DALAM_PERJALANAN' ? 168 : 124;
  const idealLeft = rect.right - MENU_WIDTH;
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(idealLeft, vw - VIEWPORT_PADDING - MENU_WIDTH)
  );

  const spaceBelow = vh - rect.bottom - VIEWPORT_PADDING;
  const spaceAbove = rect.top - VIEWPORT_PADDING;

  if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
    return {
      left,
      bottom: Math.max(VIEWPORT_PADDING, vh - rect.top + TRIGGER_GAP),
      placement: 'top',
    };
  }

  return {
    left,
    top: Math.min(
      rect.bottom + TRIGGER_GAP,
      Math.max(VIEWPORT_PADDING, vh - VIEWPORT_PADDING - estimatedHeight)
    ),
    placement: 'bottom',
  };
}

/**
 * Menu darurat tersembunyi (⋮) khusus pengiriman Motor Toko pada status
 * Disiapkan / Dalam Perjalanan. Dirender melalui React Portal ke document.body
 * agar tidak terpotong oleh container tabel overflow-x-auto dan otomatis naik
 * ke atas bila dekat tepi bawah layar.
 */
export function DeliveryEmergencyMenu({
  delivery,
  open,
  onOpenChange,
  disabled = false,
  buttonSizeClass = 'h-8 w-8',
  onSelectEmergencyStatus,
}: DeliveryEmergencyMenuProps) {
  const isClientMounted = useClientMounted();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const shortOrderId = delivery.idOrder.slice(0, 8);
  const isDisiapkan = delivery.statusDelivery === 'DISIAPKAN';
  const isDalamPerjalanan = delivery.statusDelivery === 'DALAM_PERJALANAN';

  const closeMenu = useCallback(() => {
    setPosition(null);
    onOpenChangeRef.current(false);
  }, []);

  const isPortalActive = open && isClientMounted && position !== null;

  useEffect(() => {
    if (!isPortalActive) return;

    const isInsideContainer = (
      container: HTMLElement | null,
      event: Event
    ): boolean => {
      if (!container) return false;
      const target = event.target;
      if (target instanceof Node && container.contains(target)) {
        return true;
      }
      if (typeof event.composedPath === 'function') {
        return event.composedPath().includes(container);
      }
      return false;
    };

    const handleOutsidePointer = (e: Event) => {
      if (
        isInsideContainer(triggerRef.current, e) ||
        isInsideContainer(menuRef.current, e)
      ) {
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
        triggerRef.current?.focus();
      }
    };

    const handleScroll = (e: Event) => {
      if (isInsideContainer(menuRef.current, e)) {
        return;
      }
      closeMenu();
    };

    const handleResize = () => {
      closeMenu();
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('touchstart', handleOutsidePointer, {
      passive: true,
    });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('touchstart', handleOutsidePointer);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isPortalActive, closeMenu]);

  if (!isDisiapkan && !isDalamPerjalanan) {
    return null;
  }

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      closeMenu();
      return;
    }
    setPosition(computeMenuPosition(triggerRef.current, delivery.statusDelivery));
    onOpenChange(true);
  };

  const handleTriggerEmergency = (nextStatus: EmergencyTargetStatus) => {
    onSelectEmergencyStatus(delivery, nextStatus);
    closeMenu();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu opsi kurir dan aksi darurat untuk pesanan #${shortOrderId}`}
        title="Opsi Mode Kurir & Aksi Darurat"
        className={`${buttonSizeClass} shrink-0 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? 'bg-[#E7EFFF] border-[#4737FF]/40 text-[#4737FF]'
            : 'bg-white border-[#E6E8F0] hover:bg-[#F8FAFF] hover:border-[#CBD5E1] text-[#4B5068] hover:text-[#171725]'
        }`}
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>

      {isPortalActive &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Opsi pengiriman pesanan #${shortOrderId}`}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: position.left,
              top: position.top,
              bottom: position.bottom,
              width: MENU_WIDTH,
              maxHeight: 'calc(100dvh - 24px)',
            }}
            className="z-[950] overflow-y-auto rounded-xl bg-white border border-[#E6E8F0] shadow-xl shadow-slate-900/12 p-1.5 text-left"
          >
            <Link
              href="/admin/deliveries/kurir"
              role="menuitem"
              onClick={closeMenu}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#171725] hover:bg-[#E7EFFF]/65 hover:text-[#3529BF] transition-colors"
            >
              <Smartphone
                className="w-4 h-4 text-[#4737FF] shrink-0"
                aria-hidden="true"
              />
              <span>Buka Mode Kurir (HP)</span>
            </Link>

            <div
              role="separator"
              className="my-1.5 border-t border-[#E6E8F0]"
            />

            {isDisiapkan && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleTriggerEmergency('DALAM_PERJALANAN')}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#9A3412] hover:bg-orange-50 transition-colors cursor-pointer text-left"
              >
                <AlertTriangle
                  className="w-4 h-4 text-[#C2410C] shrink-0"
                  aria-hidden="true"
                />
                <span>Kirim Manual (Darurat)</span>
              </button>
            )}

            {isDalamPerjalanan && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleTriggerEmergency('TERKIRIM')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#9A3412] hover:bg-orange-50 transition-colors cursor-pointer text-left"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-[#C2410C] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Tandai Terkirim (Darurat)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleTriggerEmergency('GAGAL_KIRIM')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer text-left"
                >
                  <XCircle
                    className="w-4 h-4 text-[#E5484D] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Gagal Kirim (Darurat)</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
