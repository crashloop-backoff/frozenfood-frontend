'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeadingProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function PageHeading({
  title,
  description,
  action,
  className,
}: PageHeadingProps) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-end justify-between gap-4',
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="font-heading text-2xl sm:text-[28px] font-bold tracking-[-0.015em] leading-tight text-[var(--ff-text-primary)]">
          {title}
        </h1>
        {description && (
          <p className="text-sm sm:text-base text-[var(--ff-text-secondary)] leading-relaxed max-w-2xl">
            {description}
          </p>
        )}
      </div>

      {action && <div className="shrink-0 self-start sm:self-auto">{action}</div>}
    </div>
  );
}

export default PageHeading;
