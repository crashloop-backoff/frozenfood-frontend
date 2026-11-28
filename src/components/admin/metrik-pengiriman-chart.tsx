'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MetrikPengiriman } from '@/types/api';

type PerHariItem = MetrikPengiriman['perHari'][number];

interface MetrikPengirimanChartProps {
  perHari: PerHariItem[];
}

const BULAN_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatTanggalPendek(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  const idx = parseInt(m[2], 10) - 1;
  return `${parseInt(m[3], 10)} ${BULAN_ID[idx] ?? m[2]}`;
}

function formatTanggalLengkap(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  const idx = parseInt(m[2], 10) - 1;
  return `${parseInt(m[3], 10)} ${BULAN_ID[idx] ?? m[2]} ${m[1]}`;
}

function formatKm(val: number, digits = 1): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function computeNiceMaxKm(rawMax: number): { maxVal: number; ticks: number[] } {
  const safe = Number.isFinite(rawMax) ? Math.max(0, rawMax) : 0;
  if (safe <= 0) {
    return { maxVal: 10, ticks: [0, 5, 10] };
  }
  const magnitude = Math.pow(10, Math.floor(Math.log10(safe)));
  const normalized = safe / magnitude;
  let niceNorm = 10;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 6) niceNorm = 6;
  else if (normalized <= 8) niceNorm = 8;

  const niceMax = niceNorm * magnitude;
  return {
    maxVal: niceMax,
    ticks: [0, niceMax * 0.25, niceMax * 0.5, niceMax * 0.75, niceMax],
  };
}

function computeXLabelIndices(count: number, maxLabels: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  if (count <= maxLabels) {
    return Array.from({ length: count }, (_, i) => i);
  }
  const indices = new Set<number>([0, count - 1]);
  const step = (count - 1) / (maxLabels - 1);
  for (let i = 1; i < maxLabels - 1; i++) {
    indices.add(Math.round(i * step));
  }
  return Array.from(indices).sort((a, b) => a - b);
}

function useContainerWidth(defaultWidth = 520) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: defaultWidth,
    height: 240,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(260, Math.round(entry.contentRect.width));
      const nextHeight = Math.max(210, Math.round(entry.contentRect.height));
      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, size };
}

function JarakHarianChartCard({ perHari }: { perHari: PerHariItem[] }) {
  const { ref, size } = useContainerWidth(520);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const validActiveIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < perHari.length
      ? activeIdx
      : null;

  const isCompact = size.width < 420;
  const padLeft = isCompact ? 56 : 62;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 34;
  const plotW = Math.max(120, size.width - padLeft - padRight);
  const plotH = Math.max(110, size.height - padTop - padBottom);

  const { maxVal, ticks } = useMemo(() => {
    let rawMax = 0;
    for (const d of perHari) {
      rawMax = Math.max(rawMax, d.km || 0, d.kmBaseline || 0);
    }
    return computeNiceMaxKm(rawMax);
  }, [perHari]);

  const yForKm = (km: number) => {
    const safe = Number.isFinite(km) ? Math.max(0, Math.min(maxVal, km)) : 0;
    return padTop + plotH - (safe / Math.max(0.001, maxVal)) * plotH;
  };

  const zeroY = padTop + plotH;
  const slotW = plotW / Math.max(1, perHari.length);
  const pairGap = Math.max(1, Math.min(4, slotW * 0.08));
  const barW = Math.max(3, Math.min(18, (slotW * 0.72 - pairGap) / 2));

  const maxLabels = isCompact ? 4 : size.width < 560 ? 5 : 7;
  const xLabelIndices = useMemo(
    () => computeXLabelIndices(perHari.length, maxLabels),
    [perHari.length, maxLabels]
  );

  const activeItem = validActiveIdx !== null ? perHari[validActiveIdx] : null;
  const activeCenterX =
    validActiveIdx !== null ? padLeft + (validActiveIdx + 0.5) * slotW : 0;

  return (
    <div className="ff-card bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            Perbandingan Jarak Harian (km)
          </h3>
          <p className="text-xs text-[#4B5068]">
            Jarak hasil optimasi dibanding pengiriman kirim satu per satu
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-[#4B5068]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#4737FF] inline-block" />
            <span>Optimasi</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#94A3B8] inline-block" />
            <span>Kirim satu-satu</span>
          </span>
        </div>
      </div>

      <div
        ref={ref}
        className="relative w-full h-[230px] sm:h-[250px] select-none"
        onMouseLeave={() => setActiveIdx(null)}
      >
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="Grafik batang perbandingan jarak harian"
        >
          {/* Garis grid & skala sumbu Y */}
          {ticks.map((t, i) => {
            const y = yForKm(t);
            const tickLabel =
              maxVal >= 10 ? `${Math.round(t)} km` : `${formatKm(t, 1)} km`;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={size.width - padRight}
                  y2={y}
                  stroke={t === 0 ? '#CBD5E1' : '#E6E8F0'}
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="#4B5068"
                  className="tabular-nums"
                >
                  {tickLabel}
                </text>
              </g>
            );
          })}

          {/* Highlight kolom aktif */}
          {validActiveIdx !== null && (
            <rect
              x={padLeft + validActiveIdx * slotW}
              y={padTop}
              width={slotW}
              height={plotH}
              rx={4}
              fill="#E7EFFF"
              opacity={0.55}
            />
          )}

          {/* Batang per hari — nilai 0 km benar-benar tinggi 0 */}
          {perHari.map((item, idx) => {
            const centerX = padLeft + (idx + 0.5) * slotW;
            const optVal = Number.isFinite(item.km) ? Math.max(0, item.km) : 0;
            const baseVal = Number.isFinite(item.kmBaseline)
              ? Math.max(0, item.kmBaseline)
              : 0;

            const optRawH =
              optVal > 0 ? Math.max(2, (optVal / maxVal) * plotH) : 0;
            const baseRawH =
              baseVal > 0 ? Math.max(2, (baseVal / maxVal) * plotH) : 0;

            const optX = centerX - pairGap / 2 - barW;
            const baseX = centerX + pairGap / 2;

            return (
              <g key={item.tanggal}>
                {optRawH > 0 && (
                  <rect
                    x={optX}
                    y={zeroY - optRawH}
                    width={barW}
                    height={optRawH}
                    rx={Math.min(3, barW / 2)}
                    fill="#4737FF"
                  />
                )}
                {baseRawH > 0 && (
                  <rect
                    x={baseX}
                    y={zeroY - baseRawH}
                    width={barW}
                    height={baseRawH}
                    rx={Math.min(3, barW / 2)}
                    fill="#94A3B8"
                  />
                )}
                {/* Area interaksi sentuh / hover */}
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH + padBottom}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() =>
                    setActiveIdx((prev) => (prev === idx ? null : idx))
                  }
                />
              </g>
            );
          })}

          {/* Label sumbu X yang dijarangkan agar tidak bertabrakan */}
          {xLabelIndices.map((idx) => {
            const item = perHari[idx];
            if (!item) return null;
            const x = padLeft + (idx + 0.5) * slotW;
            const anchor =
              idx === 0
                ? 'start'
                : idx === perHari.length - 1
                  ? 'end'
                  : 'middle';
            const adjustedX =
              idx === 0
                ? Math.max(padLeft, x - 12)
                : idx === perHari.length - 1
                  ? Math.min(size.width - padRight, x + 12)
                  : x;
            return (
              <text
                key={item.tanggal}
                x={adjustedX}
                y={size.height - 8}
                textAnchor={anchor}
                fontSize="12"
                fill="#4B5068"
                className="tabular-nums"
              >
                {formatTanggalPendek(item.tanggal)}
              </text>
            );
          })}
        </svg>

        {/* Tooltip Interaktif */}
        {activeItem && (
          <div
            role="status"
            style={{
              left: `${Math.max(
                12,
                Math.min(activeCenterX - 95, size.width - 202)
              )}px`,
            }}
            className="pointer-events-none absolute top-2 z-20 w-[190px] rounded-xl bg-[#171725] text-white p-2.5 text-xs shadow-xl border border-white/10 space-y-1 tabular-nums"
          >
            <p className="font-bold text-white">
              {formatTanggalLengkap(activeItem.tanggal)}
            </p>
            <div className="flex items-center justify-between gap-2 text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-[#818CF8]" />
                <span>Optimasi</span>
              </span>
              <strong className="text-white">
                {formatKm(activeItem.km, 2)} km
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-[#CBD5E1]" />
                <span>Satu-satu</span>
              </span>
              <strong className="text-white">
                {formatKm(activeItem.kmBaseline, 2)} km
              </strong>
            </div>
            {activeItem.kmBaseline > activeItem.km && (
              <p className="text-[#6EE7B7] font-bold pt-0.5 border-t border-white/10">
                Hemat {formatKm(activeItem.kmBaseline - activeItem.km, 2)} km
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function KetepatanWaktuChartCard({ perHari }: { perHari: PerHariItem[] }) {
  const { ref, size } = useContainerWidth(520);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const validActiveIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < perHari.length
      ? activeIdx
      : null;

  const isCompact = size.width < 420;
  const padLeft = isCompact ? 44 : 50;
  const padRight = 18;
  // Padding atas lega agar garis 100%, titik, dan label tidak menabrak tepi atas
  const padTop = 28;
  const padBottom = 34;
  const plotW = Math.max(120, size.width - padLeft - padRight);
  const plotH = Math.max(110, size.height - padTop - padBottom);

  const xForIndex = (idx: number) => {
    if (perHari.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (perHari.length - 1)) * plotW;
  };

  const yForPct = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const segments = useMemo(() => {
    const segs: { x: number; y: number; pct: number; tanggal: string }[][] = [];
    let current: { x: number; y: number; pct: number; tanggal: string }[] = [];

    perHari.forEach((item, idx) => {
      if (
        typeof item.tepatWaktuPersen === 'number' &&
        Number.isFinite(item.tepatWaktuPersen)
      ) {
        const x =
          perHari.length <= 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (perHari.length - 1)) * plotW;
        const clamped = Math.max(0, Math.min(100, item.tepatWaktuPersen));
        const y = padTop + plotH - (clamped / 100) * plotH;
        current.push({ x, y, pct: item.tepatWaktuPersen, tanggal: item.tanggal });
      } else if (current.length > 0) {
        segs.push(current);
        current = [];
      }
    });
    if (current.length > 0) segs.push(current);
    return segs;
  }, [perHari, padLeft, padTop, plotW, plotH]);

  const maxLabels = isCompact ? 4 : size.width < 560 ? 5 : 7;
  const xLabelIndices = useMemo(
    () => computeXLabelIndices(perHari.length, maxLabels),
    [perHari.length, maxLabels]
  );

  const showInlinePctLabels = perHari.length <= 10;
  const slotWidth =
    perHari.length <= 1 ? plotW : plotW / Math.max(1, perHari.length - 1);

  const activeItem = validActiveIdx !== null ? perHari[validActiveIdx] : null;
  const activeX = validActiveIdx !== null ? xForIndex(validActiveIdx) : 0;

  return (
    <div className="ff-card bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
            Tren Ketepatan Waktu (%)
          </h3>
          <p className="text-xs text-[#4B5068]">
            Persentase pengiriman tiba sesuai slot atau perkiraan + toleransi
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F5132]">
          <span className="w-3.5 h-1 rounded-full bg-[#159A68] inline-block" />
          <span>Tepat Waktu (%)</span>
        </span>
      </div>

      <div
        ref={ref}
        className="relative w-full h-[230px] sm:h-[250px] select-none"
        onMouseLeave={() => setActiveIdx(null)}
      >
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="Grafik garis tren ketepatan waktu harian"
        >
          {/* Garis grid horizontal 0%, 50%, 100% */}
          {[0, 50, 100].map((val) => {
            const y = yForPct(val);
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={size.width - padRight}
                  y2={y}
                  stroke={val === 0 ? '#CBD5E1' : '#E6E8F0'}
                  strokeDasharray={val === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="#4B5068"
                  className="tabular-nums"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* Garis vertikal panduan hover */}
          {validActiveIdx !== null && (
            <line
              x1={activeX}
              y1={padTop - 4}
              x2={activeX}
              y2={padTop + plotH}
              stroke="#94A3B8"
              strokeDasharray="3 3"
            />
          )}

          {/* Polyline per segmen valid */}
          {segments.map((seg, segIdx) =>
            seg.length >= 2 ? (
              <polyline
                key={segIdx}
                fill="none"
                stroke="#159A68"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={seg
                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(' ')}
              />
            ) : null
          )}

          {/* Titik & zona interaksi */}
          {perHari.map((item, idx) => {
            const x = xForIndex(idx);
            const hasVal =
              typeof item.tepatWaktuPersen === 'number' &&
              Number.isFinite(item.tepatWaktuPersen);
            const y = hasVal ? yForPct(item.tepatWaktuPersen as number) : null;
            const isHovered = validActiveIdx === idx;
            const hitX =
              perHari.length <= 1 ? padLeft : Math.max(padLeft, x - slotWidth / 2);
            const hitW =
              perHari.length <= 1
                ? plotW
                : Math.min(size.width - padRight - hitX, slotWidth);

            return (
              <g key={item.tanggal}>
                {hasVal && y !== null && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r={isHovered ? 6 : perHari.length > 14 ? 3.5 : 4.5}
                      fill="#159A68"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    {showInlinePctLabels && (
                      <text
                        x={
                          idx === 0
                            ? x + 4
                            : idx === perHari.length - 1
                              ? x - 4
                              : x
                        }
                        y={y - 10}
                        textAnchor={
                          idx === 0
                            ? 'start'
                            : idx === perHari.length - 1
                              ? 'end'
                              : 'middle'
                        }
                        fontSize="12"
                        fontWeight="700"
                        fill="#171725"
                        className="tabular-nums"
                      >
                        {Math.round(item.tepatWaktuPersen as number)}%
                      </text>
                    )}
                  </>
                )}

                <rect
                  x={hitX}
                  y={padTop - 8}
                  width={Math.max(8, hitW)}
                  height={plotH + padBottom + 8}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() =>
                    setActiveIdx((prev) => (prev === idx ? null : idx))
                  }
                />
              </g>
            );
          })}

          {/* Label sumbu X yang dijarangkan */}
          {xLabelIndices.map((idx) => {
            const item = perHari[idx];
            if (!item) return null;
            const x = xForIndex(idx);
            const anchor =
              idx === 0
                ? 'start'
                : idx === perHari.length - 1
                  ? 'end'
                  : 'middle';
            return (
              <text
                key={item.tanggal}
                x={x}
                y={size.height - 8}
                textAnchor={anchor}
                fontSize="12"
                fill="#4B5068"
                className="tabular-nums"
              >
                {formatTanggalPendek(item.tanggal)}
              </text>
            );
          })}
        </svg>

        {/* Tooltip Interaktif */}
        {activeItem && (
          <div
            role="status"
            style={{
              left: `${Math.max(12, Math.min(activeX - 90, size.width - 192))}px`,
            }}
            className="pointer-events-none absolute top-2 z-20 w-[180px] rounded-xl bg-[#171725] text-white p-2.5 text-xs shadow-xl border border-white/10 space-y-1 tabular-nums"
          >
            <p className="font-bold text-white">
              {formatTanggalLengkap(activeItem.tanggal)}
            </p>
            {typeof activeItem.tepatWaktuPersen === 'number' &&
            Number.isFinite(activeItem.tepatWaktuPersen) ? (
              <p className="text-[#6EE7B7] font-extrabold">
                Tepat waktu:{' '}
                {activeItem.tepatWaktuPersen.toLocaleString('id-ID', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                %
              </p>
            ) : (
              <p className="text-slate-300">Belum ada data pengiriman selesai</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function MetrikPengirimanChart({ perHari }: MetrikPengirimanChartProps) {
  if (!perHari || perHari.length === 0) {
    return (
      <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center text-sm text-[#4B5068]">
        Grafik harian akan muncul setelah ada perjalanan pengiriman yang selesai
        pada periode ini.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <JarakHarianChartCard perHari={perHari} />
      <KetepatanWaktuChartCard perHari={perHari} />
    </div>
  );
}
