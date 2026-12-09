'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: 'default' | 'danger' | 'warning';
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  actions,
  tone = 'default',
  className,
}: EmptyStateProps) {
  const renderedAction = action ?? actions;
  const iconBoxClass =
    tone === 'danger'
      ? 'bg-[#FEF2F2] text-[var(--ff-danger-text)] border border-[var(--ff-danger)]/25'
      : tone === 'warning'
        ? 'bg-[var(--ff-accent-soft)] text-[var(--ff-accent-text)] border border-[var(--ff-accent)]/25'
        : 'bg-[var(--ff-pill-indigo-bg)] text-[var(--ff-primary)] border border-[var(--ff-header-border)]';

  const borderClass =
    tone === 'danger'
      ? 'border-[var(--ff-danger)]/30'
      : 'border-[var(--ff-border)]';

  return (
    <div
      className={cn(
        'rounded-[12px] bg-[var(--ff-surface)] border p-8 sm:p-10 text-center max-w-lg mx-auto space-y-4 shadow-xs',
        borderClass,
        className
      )}
    >
      <div
        className={cn(
          'w-12 h-12 rounded-xl flex items-center justify-center mx-auto',
          iconBoxClass
        )}
      >
        {icon}
      </div>

      <div className="space-y-1.5">
        <h2 className="font-heading text-lg font-bold text-[var(--ff-text-primary)]">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {renderedAction && (
        <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
          {renderedAction}
        </div>
      )}
    </div>
  );
}

export default EmptyState;
