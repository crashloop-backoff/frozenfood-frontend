'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import type { OmzetHarianItem } from '@/types/api';
import {
  formatAxisRupiah,
  formatRupiahExact,
  formatTanggalPendek,
  formatTanggalPendekTahun,
} from '@/lib/dashboard-report';

export type ChartSeriesMode = 'penjualan' | 'laba';

interface OmzetHarianChartProps {
  harian: OmzetHarianItem[];
  prevHarian?: OmzetHarianItem[];
  showComparison: boolean;
  onToggleComparison: () => void;
  isLoadingComparison?: boolean;
  periodeLabel: string;
  prevPeriodeLabel?: string;
}

function computeNiceScale(rawMin: number, rawMax: number): {
  minVal: number;
  maxVal: number;
  ticks: number[];
} {
  const safeMax = Number.isFinite(rawMax) ? Math.max(0, rawMax) : 0;
  const safeMin = Number.isFinite(rawMin) ? Math.min(0, rawMin) : 0;
  const maxAbs = Math.max(safeMax, Math.abs(safeMin));

  if (maxAbs <= 0) {
    return { minVal: 0, maxVal: 100_000, ticks: [0, 50_000, 100_000] };
  }

  const magnitude = Math.pow(10, Math.floor(Math.log10(maxAbs)));
  const normalized = maxAbs / magnitude;
  let niceNorm: number;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 6) niceNorm = 6;
  else if (normalized <= 8) niceNorm = 8;
  else niceNorm = 10;
  const niceBound = niceNorm * magnitude;

  if (safeMin < 0) {
    const step = niceBound / 2;
    const minVal = safeMin < -step ? -niceBound : -step;
    const maxVal = safeMax > step ? niceBound : safeMax > 0 ? step : 0;
    const ticks: number[] = [];
    for (let v = minVal; v <= maxVal + 0.001; v += step) {
      ticks.push(Math.round(v));
    }
    return { minVal, maxVal, ticks };
  }

  return {
    minVal: 0,
    maxVal: niceBound,
    ticks: [0, niceBound * 0.25, niceBound * 0.5, niceBound * 0.75, niceBound],
  };
}

function getSeriesValue(item: OmzetHarianItem, mode: ChartSeriesMode): number {
  const raw = mode === 'laba' ? (item.labaKotor ?? 0) : item.omzetBersih;
  return Number.isFinite(raw) ? raw : 0;
}

export function OmzetHarianChart({
  harian,
  prevHarian,
  showComparison,
  onToggleComparison,
  isLoadingComparison = false,
  periodeLabel,
  prevPeriodeLabel,
}: OmzetHarianChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 640,
    height: 260,
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [seriesMode, setSeriesMode] = useState<ChartSeriesMode>('penjualan');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(260, Math.round(entry.contentRect.width));
      const nextHeight = Math.max(200, Math.round(entry.contentRect.height));
      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const validActiveIdx =
    activeIndex !== null && activeIndex >= 0 && activeIndex < harian.length
      ? activeIndex
      : null;

  const isCompactWidth = size.width < 480;
  const padLeft = isCompactWidth ? 64 : 76;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 32;
  const plotW = Math.max(120, size.width - padLeft - padRight);
  const plotH = Math.max(100, size.height - padTop - padBottom);

  const { minVal, maxVal, ticks: yTicks } = useMemo(() => {
    let rawMin = 0;
    let rawMax = 0;
    for (const item of harian) {
      const val = getSeriesValue(item, seriesMode);
      if (val > rawMax) rawMax = val;
      if (val < rawMin) rawMin = val;
    }
    if (showComparison && prevHarian) {
      for (const item of prevHarian) {
        const val = getSeriesValue(item, seriesMode);
        if (val > rawMax) rawMax = val;
        if (val < rawMin) rawMin = val;
      }
    }
    return computeNiceScale(rawMin, rawMax);
  }, [harian, prevHarian, showComparison, seriesMode]);

  const yRange = Math.max(1, maxVal - minVal);
  const yForValue = (val: number): number => {
    const safe = Number.isFinite(val) ? val : 0;
    const clamped = Math.max(minVal, Math.min(maxVal, safe));
    const ratio = (clamped - minVal) / yRange;
    return padTop + plotH - ratio * plotH;
  };

  const zeroY = yForValue(0);
  const primaryColor = seriesMode === 'laba' ? '#159A68' : '#4737FF';
  const gradientId =
    seriesMode === 'laba' ? 'ffLabaAreaGradient' : 'ffOmzetAreaGradient';

  const currentPoints = useMemo(() => {
    const count = harian.length;
    return harian.map((item, idx) => {
      const x =
        count <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
      const val = getSeriesValue(item, seriesMode);
      const clamped = Math.max(minVal, Math.min(maxVal, val));
      const y = padTop + plotH - ((clamped - minVal) / yRange) * plotH;
      return { x, y, val, item };
    });
  }, [harian, seriesMode, plotW, plotH, padLeft, padTop, minVal, maxVal, yRange]);

  const prevPoints = useMemo(() => {
    if (!showComparison || !prevHarian || prevHarian.length === 0) return [];
    const total = harian.length;
    const count = Math.min(total, prevHarian.length);
    return Array.from({ length: count }, (_, idx) => {
      const x =
        total <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (total - 1)) * plotW;
      const val = getSeriesValue(prevHarian[idx], seriesMode);
      const clamped = Math.max(minVal, Math.min(maxVal, val));
      const y = padTop + plotH - ((clamped - minVal) / yRange) * plotH;
      return { x, y, val, item: prevHarian[idx] };
    });
  }, [
    showComparison,
    prevHarian,
    harian.length,
    seriesMode,
    plotW,
    plotH,
    padLeft,
    padTop,
    minVal,
    maxVal,
    yRange,
  ]);

  const currentLinePath = useMemo(() => {
    if (currentPoints.length === 0) return '';
    return currentPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }, [currentPoints]);

  const currentAreaPath = useMemo(() => {
    if (currentPoints.length < 2) return '';
    const first = currentPoints[0];
    const last = currentPoints[currentPoints.length - 1];
    return `${currentLinePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(1)} ${zeroY.toFixed(1)} Z`;
  }, [currentLinePath, currentPoints, zeroY]);

  const prevLinePath = useMemo(() => {
    if (prevPoints.length < 2) return '';
    return prevPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }, [prevPoints]);

  const xLabelIndices = useMemo(() => {
    const n = harian.length;
    if (n === 0) return [];
    if (n === 1) return [0];
    const maxLabels = isCompactWidth ? 4 : 6;
    if (n <= maxLabels) {
      return Array.from({ length: n }, (_, i) => i);
    }
    const indices = new Set<number>([0, n - 1]);
    const step = (n - 1) / (maxLabels - 1);
    for (let i = 1; i < maxLabels - 1; i++) {
      indices.add(Math.round(i * step));
    }
    return Array.from(indices).sort((a, b) => a - b);
  }, [harian.length, isCompactWidth]);

  const activePoint =
    validActiveIdx !== null ? currentPoints[validActiveIdx] : null;
  const activePrevItem =
    validActiveIdx !== null && showComparison && prevHarian
      ? prevHarian[validActiveIdx] ?? null
      : null;

  const slotWidth =
    harian.length <= 1 ? plotW : plotW / Math.max(1, harian.length - 1);

  return (
    <div className="space-y-4">
      {/* Header Grafik: Judul, Toggle Seri "Penjualan | Laba kotor" & Toggle Pembanding */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
              {seriesMode === 'laba'
                ? 'Tren Laba Kotor Harian'
                : 'Tren Penjualan Harian'}
            </h2>
            <p className="text-sm text-[#4B5068] mt-0.5">{periodeLabel}</p>
          </div>

          <div
            role="group"
            aria-label="Pilih seri grafik harian"
            className="inline-flex rounded-xl bg-[#F1F3F8] p-1 border border-[#E6E8F0] self-start sm:self-auto"
          >
            <button
              type="button"
              aria-pressed={seriesMode === 'penjualan'}
              onClick={() => setSeriesMode('penjualan')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                seriesMode === 'penjualan'
                  ? 'bg-white text-[#4737FF] shadow-2xs'
                  : 'text-[#4B5068] hover:text-[#171725]'
              }`}
            >
              Penjualan
            </button>
            <button
              type="button"
              aria-pressed={seriesMode === 'laba'}
              onClick={() => setSeriesMode('laba')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                seriesMode === 'laba'
                  ? 'bg-white text-[#0F5132] shadow-2xs'
                  : 'text-[#4B5068] hover:text-[#171725]'
              }`}
            >
              Laba kotor
            </button>
          </div>
        </div>

        {/* Baris Legenda + Toggle Bandingkan Periode Sebelumnya */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#4B5068]">
            <span className="inline-flex items-center gap-2 font-semibold text-[#171725]">
              <span
                className="w-4 h-0.5 inline-block rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <span>
                {seriesMode === 'laba'
                  ? 'Laba kotor periode terpilih'
                  : 'Penjualan periode terpilih'}
              </span>
            </span>
            {showComparison && (
              <span className="inline-flex items-center gap-2 font-medium text-[#5F6479]">
                <span className="w-4 border-t-2 border-dashed border-[#94A3B8] inline-block" />
                <span>
                  Periode sebelumnya
                  {prevPeriodeLabel ? ` (${prevPeriodeLabel})` : ''}
                </span>
              </span>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={showComparison}
            onClick={onToggleComparison}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              showComparison
                ? 'bg-[#E7EFFF] border-[#4737FF]/40 text-[#4737FF]'
                : 'bg-white border-[#E6E8F0] hover:border-[#CBD5E1] text-[#4B5068]'
            }`}
          >
            <span
              className={`w-7 h-4 rounded-full relative transition-colors inline-flex items-center ${
                showComparison ? 'bg-[#4737FF]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${
                  showComparison ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>
              {isLoadingComparison
                ? 'Memuat pembanding...'
                : 'Bandingkan periode sebelumnya'}
            </span>
          </button>
        </div>
      </div>

      {/* Area Grafik Responsif (220px pada 375px, 280px pada layar >= sm) */}
      <div
        ref={containerRef}
        className="relative w-full h-[220px] sm:h-[280px] select-none"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`Grafik tren ${seriesMode === 'laba' ? 'laba kotor' : 'omzet'} harian untuk periode ${periodeLabel}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primaryColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Grid Horizontal & Label Sumbu Y */}
          {yTicks.map((val, idx) => {
            const y = yForValue(val);
            const isZero = val === 0;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={size.width - padRight}
                  y2={y}
                  stroke={isZero ? '#94A3B8' : '#E6E8F0'}
                  strokeDasharray={isZero ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="#5F6479"
                >
                  {formatAxisRupiah(val)}
                </text>
              </g>
            );
          })}

          {/* Garis Putus-putus Periode Sebelumnya */}
          {showComparison && prevLinePath && (
            <path
              d={prevLinePath}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeDasharray="6 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Area & Garis Periode Terpilih */}
          {currentAreaPath && (
            <path d={currentAreaPath} fill={`url(#${gradientId})`} />
          )}

          {currentPoints.length >= 2 && (
            <path
              d={currentLinePath}
              fill="none"
              stroke={primaryColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Tampilan Khusus 1 Hari (Hari Ini) */}
          {currentPoints.length === 1 && (
            <g>
              <line
                x1={currentPoints[0].x}
                y1={currentPoints[0].y}
                x2={currentPoints[0].x}
                y2={zeroY}
                stroke={currentPoints[0].val < 0 ? '#E5484D' : primaryColor}
                strokeOpacity="0.28"
                strokeWidth="18"
                strokeLinecap="round"
              />
              {showComparison && prevPoints.length === 1 && (
                <circle
                  cx={prevPoints[0].x}
                  cy={prevPoints[0].y}
                  r="5"
                  fill="#94A3B8"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}
              <circle
                cx={currentPoints[0].x}
                cy={currentPoints[0].y}
                r="6"
                fill={currentPoints[0].val < 0 ? '#E5484D' : primaryColor}
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* Titik Data Kecil (tampilkan bila <= 31 hari agar grafik bersih) */}
          {currentPoints.length > 1 &&
            currentPoints.length <= 31 &&
            currentPoints.map((pt, idx) => {
              const dotColor =
                pt.val < 0
                  ? '#E5484D'
                  : pt.val > 0
                    ? primaryColor
                    : '#CBD5E1';
              return (
                <circle
                  key={pt.item.tanggal}
                  cx={pt.x}
                  cy={pt.y}
                  r={validActiveIdx === idx ? 5.5 : 3}
                  fill={validActiveIdx === idx ? primaryColor : dotColor}
                  stroke="#FFFFFF"
                  strokeWidth={validActiveIdx === idx ? 2.5 : 1.5}
                />
              );
            })}

          {/* Garis Vertikal & Penyorot Titik Aktif */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + plotH}
                stroke={primaryColor}
                strokeOpacity="0.35"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              {activePrevItem &&
                validActiveIdx !== null &&
                prevPoints[validActiveIdx] && (
                  <circle
                    cx={prevPoints[validActiveIdx].x}
                    cy={prevPoints[validActiveIdx].y}
                    r="4.5"
                    fill="#94A3B8"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                )}
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="6"
                fill={activePoint.val < 0 ? '#E5484D' : primaryColor}
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* Label Sumbu X */}
          {xLabelIndices.map((idx) => {
            const pt = currentPoints[idx];
            if (!pt) return null;
            const anchor =
              harian.length === 1
                ? 'middle'
                : idx === 0
                  ? 'start'
                  : idx === harian.length - 1
                    ? 'end'
                    : 'middle';
            return (
              <text
                key={pt.item.tanggal}
                x={pt.x}
                y={size.height - 8}
                textAnchor={anchor}
                fontSize="12"
                fill="#5F6479"
              >
                {formatTanggalPendek(pt.item.tanggal)}
              </text>
            );
          })}

          {/* Kolom Interaktif untuk Hover, Tap & Fokus Keyboard */}
          {currentPoints.map((pt, idx) => {
            const hitX =
              harian.length === 1
                ? padLeft
                : Math.max(padLeft, pt.x - slotWidth / 2);
            const hitW =
              harian.length === 1
                ? plotW
                : Math.min(size.width - padRight - hitX, slotWidth);
            return (
              <rect
                key={`hit-${pt.item.tanggal}`}
                x={hitX}
                y={padTop}
                width={Math.max(4, hitW)}
                height={plotH}
                fill="transparent"
                className="cursor-pointer outline-none"
                tabIndex={0}
                aria-label={`${formatTanggalPendekTahun(pt.item.tanggal)}: penjualan ${formatRupiahExact(pt.item.omzetBersih)}, laba kotor ${formatRupiahExact(pt.item.labaKotor ?? 0)}, ${pt.item.jumlahTransaksi} transaksi lunas`}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onClick={() =>
                  setActiveIndex((prev) => (prev === idx ? null : idx))
                }
              />
            );
          })}
        </svg>

        {/* Tooltip Melayang */}
        {activePoint && (
          <div
            role="status"
            className="pointer-events-none absolute z-20 top-2 rounded-xl bg-[#171725] text-white px-3.5 py-2.5 shadow-lg border border-white/10 min-w-[195px] max-w-[250px]"
            style={{
              left:
                activePoint.x > size.width * 0.54
                  ? Math.max(8, activePoint.x - 220)
                  : Math.min(size.width - 210, Math.max(8, activePoint.x + 12)),
            }}
          >
            <p className="text-xs font-semibold text-slate-300">
              {formatTanggalPendekTahun(activePoint.item.tanggal)}
            </p>
            <p className="text-sm font-extrabold text-white mt-0.5 tabular-nums">
              {seriesMode === 'laba'
                ? `Laba: ${formatRupiahExact(activePoint.item.labaKotor ?? 0)}`
                : formatRupiahExact(activePoint.item.omzetBersih)}
            </p>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {seriesMode === 'laba'
                ? `Penjualan: ${formatRupiahExact(activePoint.item.omzetBersih)}`
                : `Laba kotor: ${formatRupiahExact(activePoint.item.labaKotor ?? 0)}`}
            </p>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {activePoint.item.jumlahTransaksi} transaksi lunas
            </p>

            {showComparison && activePrevItem && (
              <div className="mt-2 pt-2 border-t border-white/15 space-y-0.5">
                <p className="text-xs text-slate-400">
                  Sebelumnya ({formatTanggalPendekTahun(activePrevItem.tanggal)})
                </p>
                <p className="text-xs font-bold text-slate-200 tabular-nums">
                  {formatRupiahExact(
                    getSeriesValue(activePrevItem, seriesMode)
                  )}{' '}
                  • {activePrevItem.jumlahTransaksi} transaksi
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
