'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Snowflake } from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';

export interface AuthFactItem {
  value: string;
  label: string;
}

export interface AuthShellProps {
  /** Judul utama di panel kiri (maks 2 baris). */
  panelTitle: string;
  /** Satu kalimat penjelas di panel kiri. */
  panelDescription: string;
  /** Tiga fakta singkat bergaya tenang di bagian bawah panel kiri. */
  facts: readonly [AuthFactItem, AuthFactItem, AuthFactItem];
  /** Judul H1 di panel kanan (di atas form). */
  formTitle: string;
  /** Deskripsi satu kalimat di bawah H1 form. */
  formDescription: string;
  /** Konten form (masuk atau daftar). */
  children: React.ReactNode;
}

export function AuthShell({
  panelTitle,
  panelDescription,
  facts,
  formTitle,
  formDescription,
  children,
}: AuthShellProps) {
  return (
    <div className="min-h-dvh w-full overflow-x-hidden flex flex-col lg:grid lg:grid-cols-[45%_55%] bg-[var(--ff-surface)]">
      {/* Pita Gradien Ramping Khusus Mobile (< 1024px) */}
      <header className="lg:hidden ff-auth-texture text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <span className="w-9 h-9 rounded-[10px] bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Snowflake className="w-4 h-4 text-white" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="font-heading text-sm font-bold leading-tight block truncate">
              {BRAND_NAME}
            </span>
            <span className="text-xs text-white/85 block truncate">
              Rantai dingin -18°C · Yogyakarta
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white/95 hover:text-white hover:underline shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Lihat katalog</span>
        </Link>
      </header>

      {/* Panel Kiri Desktop (>= 1024px) — 45% lebar, gradien hero + tekstur titik halus */}
      <aside
        aria-label={`Tentang ${BRAND_NAME}`}
        className="hidden lg:flex ff-auth-texture text-white flex-col justify-between p-10 xl:p-14 relative overflow-hidden"
      >
        <div
          style={{ '--i': 0 } as React.CSSProperties}
          className="ff-auth-enter flex flex-col justify-between flex-1"
        >
          {/* Logo + nama toko SEKALI di kiri atas */}
          <Link
            href="/"
            className="inline-flex items-center gap-3 w-fit rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <span className="w-10 h-10 rounded-[12px] bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Snowflake className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <span>
              <span className="font-heading text-lg font-bold tracking-tight block leading-tight">
                {BRAND_NAME}
              </span>
              <span className="text-xs text-white/80 block mt-0.5">
                Rantai dingin -18°C · Yogyakarta
              </span>
            </span>
          </Link>

          {/* Judul & satu kalimat penjelas */}
          <div className="my-auto py-10 max-w-md space-y-3.5">
            <p className="font-heading text-[28px] xl:text-[32px] font-bold leading-[1.2] tracking-[-0.015em] text-white">
              {panelTitle}
            </p>
            <p className="text-[15px] text-white/90 leading-relaxed">
              {panelDescription}
            </p>
          </div>

          {/* Tiga fakta bergaya tenang dipisah garis tipis vertikal */}
          <dl className="pt-6 border-t border-white/20 grid grid-cols-3 divide-x divide-white/20">
            {facts.map((fact, idx) => (
              <div
                key={fact.value}
                className={idx === 0 ? 'pr-4' : idx === 1 ? 'px-4' : 'pl-4'}
              >
                <dt className="font-heading text-[20px] font-semibold leading-tight text-white tabular-nums">
                  {fact.value}
                </dt>
                <dd className="text-[13px] text-white/85 leading-snug mt-1">
                  {fact.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>

      {/* Panel Kanan (55% desktop, penuh mobile) */}
      <main className="flex-1 flex flex-col bg-[var(--ff-surface)] px-5 py-6 sm:px-10 sm:py-8 lg:px-12 lg:py-8">
        {/* Tautan kecil Lihat katalog di pojok kanan atas panel desktop */}
        <div className="hidden lg:flex justify-end mb-2">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-2 text-sm font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] hover:underline transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Lihat katalog</span>
          </Link>
        </div>

        <div
          style={{ '--i': 1 } as React.CSSProperties}
          className="ff-auth-enter my-auto w-full max-w-[440px] mx-auto py-2"
        >
          <div className="mb-6 space-y-1.5">
            <h1 className="font-heading text-[28px] sm:text-[32px] font-bold tracking-[-0.015em] leading-[1.2] text-[var(--ff-text-primary)]">
              {formTitle}
            </h1>
            <p className="text-sm sm:text-[15px] text-[var(--ff-text-secondary)] leading-relaxed">
              {formDescription}
            </p>
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}

export default AuthShell;
