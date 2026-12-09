'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAngka } from '@/lib/format';

export interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
  itemName?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  disabled = false,
  onChange,
  itemName,
  size = 'md',
  className,
}: QuantityStepperProps) {
  const safeVal = Number.isNaN(value) || value < min ? min : Math.floor(value);
  const canDecrease = !disabled && safeVal > min;
  const canIncrease =
    !disabled && (typeof max !== 'number' || safeVal < max);

  const btnSizeClass = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  const countClass =
    size === 'sm' ? 'min-w-[34px] text-sm' : 'min-w-[40px] text-sm sm:text-base';

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-[10px] bg-[var(--ff-surface)] border border-[var(--ff-border)] shrink-0',
        disabled && 'opacity-50',
        className
      )}
    >
      <button
        type="button"
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, safeVal - 1))}
        aria-label={
          itemName ? `Kurangi jumlah ${itemName}` : 'Kurangi jumlah'
        }
        className={cn(
          btnSizeClass,
          'rounded-l-[9px] inline-flex items-center justify-center text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] hover:bg-[var(--ff-bg)] disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[var(--ff-text-secondary)] transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ff-primary)]'
        )}
      >
        <Minus className="w-4 h-4" aria-hidden="true" />
      </button>

      <span
        aria-live="polite"
        className={cn(
          countClass,
          'px-1.5 text-center font-semibold text-[var(--ff-text-primary)] tabular-nums select-none'
        )}
      >
        {formatAngka(safeVal)}
      </span>

      <button
        type="button"
        disabled={!canIncrease}
        onClick={() =>
          onChange(
            typeof max === 'number' ? Math.min(max, safeVal + 1) : safeVal + 1
          )
        }
        aria-label={
          itemName ? `Tambah jumlah ${itemName}` : 'Tambah jumlah'
        }
        title={
          !disabled && typeof max === 'number' && safeVal >= max
            ? `Maksimal sesuai stok tersedia (${max})`
            : 'Tambah jumlah'
        }
        className={cn(
          btnSizeClass,
          'rounded-r-[9px] inline-flex items-center justify-center text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] hover:bg-[var(--ff-bg)] disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[var(--ff-text-secondary)] transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ff-primary)]'
        )}
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export default QuantityStepper;
