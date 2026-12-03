import React from 'react';
import { Snowflake } from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';

export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat halaman"
      className="min-h-screen bg-[#F8FAFC] text-[#171725] p-4 sm:p-6"
    >
      <div className="max-w-[1200px] mx-auto space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#4737FF] text-white flex items-center justify-center shadow-xs">
            <Snowflake className="w-4 h-4 animate-pulse" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="font-heading text-sm font-bold text-[#171725]">
              {BRAND_NAME}
            </p>
            <p className="text-xs text-[#5F6479]">Memuat halaman...</p>
          </div>
        </div>

        <div className="ff-card bg-white p-5 space-y-3 animate-pulse">
          <div className="h-6 w-56 rounded-lg bg-slate-100" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="ff-card bg-white p-4 space-y-3 h-52"
            >
              <div className="h-28 rounded-xl bg-slate-100" />
              <div className="h-4 w-3/4 rounded bg-slate-100" />
              <div className="h-4 w-1/2 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
