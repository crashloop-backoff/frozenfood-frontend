'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw, Snowflake } from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[App Error Boundary]', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#171725] flex flex-col items-center justify-center px-4 py-10">
      <div className="ff-card bg-white max-w-md w-full p-6 sm:p-8 text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#4737FF]/10 text-[#4737FF] text-xs font-semibold">
          <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{BRAND_NAME}</span>
        </div>

        <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] border border-[#E5484D]/25 text-[#E5484D] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="font-heading text-xl sm:text-2xl font-bold text-[#171725]">
            Maaf, terjadi kendala saat memuat halaman
          </h1>
          <p className="text-sm text-[#4B5068] leading-relaxed">
            Halaman tidak dapat ditampilkan untuk sementara waktu. Anda dapat
            mencoba memuat ulang atau kembali ke beranda.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>

          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#E6E8F0] text-[#171725] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          >
            <Home className="w-4 h-4 text-[#4737FF]" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
