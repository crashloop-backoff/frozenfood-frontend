'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface TablePaginationProps {
  /** Halaman aktif (1-based) */
  currentPage: number;
  /** Total item hasil filter saat ini */
  totalItems: number;
  /** Jumlah item per halaman */
  pageSize: number;
  /** Label satuan item, mis. "produk", "batch", "pelanggan" */
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function TablePagination({
  currentPage,
  totalItems,
  pageSize,
  itemLabel = 'data',
  onPageChange,
}: TablePaginationProps) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  return (
    <nav
      aria-label={`Navigasi halaman ${itemLabel}`}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 mt-4 border-t border-[#E6E8F0] text-xs sm:text-sm tabular-nums"
    >
      <p className="text-[#4B5068]">
        Menampilkan{' '}
        <strong className="text-[#171725]">
          {startItem}–{endItem}
        </strong>{' '}
        dari{' '}
        <strong className="text-[#171725]">
          {totalItems.toLocaleString('id-ID')}
        </strong>{' '}
        {itemLabel}
      </p>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
        <span className="text-xs font-medium text-[#5F6479]">
          Halaman <strong className="text-[#171725]">{safePage}</strong> dari{' '}
          <strong className="text-[#171725]">{totalPages}</strong>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            title={safePage <= 1 ? 'Sudah di halaman pertama' : undefined}
            aria-label={`Halaman sebelumnya (${itemLabel})`}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF]/40 disabled:opacity-45 text-[#171725] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <button
            type="button"
            disabled={safePage >= totalPages}
            title={
              safePage >= totalPages ? 'Sudah di halaman terakhir' : undefined
            }
            aria-label={`Halaman berikutnya (${itemLabel})`}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF]/40 disabled:opacity-45 text-[#171725] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
}
