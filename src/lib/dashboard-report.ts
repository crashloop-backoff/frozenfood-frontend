import type {
  LaporanPenjualanResponse,
  OmzetHarianItem,
  ProdukTerlarisItem,
  ReportResponse,
} from '@/types/api';

export type PeriodPreset =
  | 'hari-ini'
  | '7-hari'
  | 'bulan-ini'
  | 'bulan-lalu'
  | 'kustom';

export interface DateRangeYmd {
  dari: string;
  sampai: string;
}

const NAMA_BULAN_PENDEK = [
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

export const MAX_REPORT_DAYS = 366;

export function getTodayWibYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidYmd(value?: string | null): value is string {
  if (!value) return false;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function parseYmdToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map((v) => parseInt(v, 10));
  return Date.UTC(y, m - 1, d);
}

export function utcDateToYmd(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function shiftYmd(ymd: string, deltaDays: number): string {
  if (!isValidYmd(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map((v) => parseInt(v, 10));
  return utcDateToYmd(new Date(Date.UTC(y, m - 1, d + deltaDays)));
}

export function diffDaysInclusive(dari: string, sampai: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((parseYmdToUtcMs(sampai) - parseYmdToUtcMs(dari)) / msPerDay) + 1;
}

export function computePresetRange(
  preset: Exclude<PeriodPreset, 'kustom'>,
  todayYmd: string
): DateRangeYmd {
  if (preset === 'hari-ini') {
    return { dari: todayYmd, sampai: todayYmd };
  }
  if (preset === '7-hari') {
    return { dari: shiftYmd(todayYmd, -6), sampai: todayYmd };
  }
  const [year, month] = todayYmd.split('-').map((v) => parseInt(v, 10));
  if (preset === 'bulan-ini') {
    const first = utcDateToYmd(new Date(Date.UTC(year, month - 1, 1)));
    return { dari: first, sampai: todayYmd };
  }
  // bulan-lalu
  const firstPrevMonth = utcDateToYmd(new Date(Date.UTC(year, month - 2, 1)));
  const lastPrevMonth = utcDateToYmd(new Date(Date.UTC(year, month - 1, 0)));
  return { dari: firstPrevMonth, sampai: lastPrevMonth };
}

export function computePreviousPeriod(
  dari: string,
  sampai: string
): DateRangeYmd & { lengthDays: number } {
  const lengthDays = Math.max(1, diffDaysInclusive(dari, sampai));
  const prevSampai = shiftYmd(dari, -1);
  const prevDari = shiftYmd(prevSampai, -(lengthDays - 1));
  return { dari: prevDari, sampai: prevSampai, lengthDays };
}

export function formatTanggalPendekTahun(ymd?: string | null): string {
  if (!ymd || !isValidYmd(ymd)) return ymd || '-';
  const [yearStr, monthStr, dayStr] = ymd.split('-');
  const day = parseInt(dayStr, 10);
  const monthIdx = parseInt(monthStr, 10) - 1;
  return `${day} ${NAMA_BULAN_PENDEK[monthIdx] ?? monthStr} ${yearStr}`;
}

export function formatTanggalPendek(ymd?: string | null): string {
  if (!ymd || !isValidYmd(ymd)) return ymd || '-';
  const [, monthStr, dayStr] = ymd.split('-');
  const day = parseInt(dayStr, 10);
  const monthIdx = parseInt(monthStr, 10) - 1;
  return `${day} ${NAMA_BULAN_PENDEK[monthIdx] ?? monthStr}`;
}

/**
 * Format rentang tampilan: "1 Nov 2026 - 28 Nov 2026"
 */
export function formatRentangTanggal(dari: string, sampai: string): string {
  return `${formatTanggalPendekTahun(dari)} - ${formatTanggalPendekTahun(sampai)}`;
}

/**
 * Format angka rupiah konsisten: "Rp 2.162.500"
 */
export function formatRupiahExact(nominal: number | null | undefined): string {
  const safe =
    typeof nominal === 'number' && Number.isFinite(nominal) ? nominal : 0;
  const rounded = Math.round(safe);
  const absFormatted = Math.abs(rounded).toLocaleString('id-ID');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export interface CompactRupiahResult {
  display: string;
  full: string;
  isCompacted: boolean;
}

/**
 * Memadatkan angka rupiah sangat besar (>= 100 jt) agar kartu KPI tetap rapi
 * pada layar 375 px, selalu disertai nilai penuh untuk tooltip.
 */
export function formatRupiahKpi(
  nominal: number | null | undefined
): CompactRupiahResult {
  const safe =
    typeof nominal === 'number' && Number.isFinite(nominal) ? nominal : 0;
  const full = formatRupiahExact(safe);
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    return { display: `${sign}Rp ${val} M`, full, isCompacted: true };
  }

  if (abs >= 100_000_000) {
    const val = (abs / 1_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return { display: `${sign}Rp ${val} jt`, full, isCompacted: true };
  }

  return { display: full, full, isCompacted: false };
}

export function formatAxisRupiah(nominal: number): string {
  const abs = Math.abs(nominal);
  const sign = nominal < 0 ? '-' : '';
  if (abs === 0) return 'Rp 0';
  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 1,
    });
    return `${sign}Rp ${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 1,
    });
    return `${sign}Rp ${val} jt`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toLocaleString('id-ID', {
      maximumFractionDigits: 0,
    });
    return `${sign}Rp ${val} rb`;
  }
  return formatRupiahExact(nominal);
}

export function formatMarginPersen(
  margin: number | null | undefined
): string {
  if (typeof margin !== 'number' || !Number.isFinite(margin)) return '-';
  const rounded = Math.round(margin * 10) / 10;
  return `${rounded.toLocaleString('id-ID', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  })}%`;
}

export interface KpiDelta {
  direction: 'up' | 'down' | 'flat' | 'none';
  label: string;
  pct: number | null;
}

export function computeKpiDelta(
  current: number | null | undefined,
  previous: number | null | undefined
): KpiDelta {
  if (
    typeof current !== 'number' ||
    !Number.isFinite(current) ||
    typeof previous !== 'number' ||
    !Number.isFinite(previous) ||
    previous <= 0
  ) {
    return { direction: 'none', label: '-', pct: null };
  }

  const rawPct = ((current - previous) / previous) * 100;
  const rounded = Math.round(rawPct * 10) / 10;

  if (rounded > 0) {
    return {
      direction: 'up',
      pct: rounded,
      label: `+${rounded.toLocaleString('id-ID', {
        minimumFractionDigits: rounded % 1 === 0 ? 0 : 1,
        maximumFractionDigits: 1,
      })}%`,
    };
  }
  if (rounded < 0) {
    return {
      direction: 'down',
      pct: rounded,
      label: `${rounded.toLocaleString('id-ID', {
        minimumFractionDigits: rounded % 1 === 0 ? 0 : 1,
        maximumFractionDigits: 1,
      })}%`,
    };
  }
  return { direction: 'flat', pct: 0, label: '0%' };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = raw !== '-' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function csvRow(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export interface DashboardCsvPayload {
  dari: string;
  sampai: string;
  omzet: ReportResponse;
  sales: LaporanPenjualanResponse;
  harian: OmzetHarianItem[];
  topProducts: ProdukTerlarisItem[];
}

export function buildDashboardCsvContent({
  dari,
  sampai,
  omzet,
  sales,
  harian,
  topProducts,
}: DashboardCsvPayload): string {
  const unpaidOrders = Math.max(
    0,
    (sales.jumlahPesanan ?? 0) - (omzet.jumlahTransaksiLunas ?? 0)
  );

  const lines: string[] = [];

  lines.push(csvRow(['Ringkasan Laporan Omzet & Penjualan']));
  lines.push(csvRow(['Periode', formatRentangTanggal(dari, sampai)]));
  lines.push(csvRow(['Tanggal Mulai', dari]));
  lines.push(csvRow(['Tanggal Akhir', sampai]));
  lines.push('');
  lines.push(csvRow(['Metrik', 'Nilai']));
  lines.push(
    csvRow(['Omzet / Penjualan (Rp)', Math.round(omzet.totalOmzet ?? 0)])
  );
  lines.push(csvRow(['HPP Total (Rp)', Math.round(omzet.hppTotal ?? 0)]));
  lines.push(csvRow(['Laba Kotor (Rp)', Math.round(omzet.labaKotor ?? 0)]));
  lines.push(
    csvRow([
      'Margin Kotor (%)',
      typeof omzet.marginPersen === 'number'
        ? Number(omzet.marginPersen.toFixed(2))
        : '-',
    ])
  );
  lines.push(csvRow(['Item Tanpa Modal', omzet.jumlahItemTanpaModal ?? 0]));
  lines.push(
    csvRow([
      'Status Modal',
      omzet.modalEstimasi || (omzet.jumlahItemTanpaModal ?? 0) > 0
        ? 'Estimasi / Belum Lengkap'
        : 'Aktual',
    ])
  );
  lines.push(csvRow(['Transaksi Lunas', omzet.jumlahTransaksiLunas ?? 0]));
  lines.push(
    csvRow([
      'Rata-rata per Transaksi (Rp)',
      Math.round(omzet.rataRataTransaksi ?? 0),
    ])
  );
  lines.push(csvRow(['Unit Terjual', sales.totalUnitTerjual ?? 0]));
  lines.push(csvRow(['Omzet B2C (Rp)', Math.round(omzet.totalOmzetB2C ?? 0)]));
  lines.push(csvRow(['Omzet B2B (Rp)', Math.round(omzet.totalOmzetB2B ?? 0)]));
  lines.push(csvRow(['Pesanan Masuk', sales.jumlahPesanan ?? 0]));
  lines.push(csvRow(['Pesanan Belum Lunas', unpaidOrders]));

  lines.push('');
  lines.push(csvRow(['Tren Harian (Penjualan & Laba Kotor)']));
  lines.push(
    csvRow([
      'Tanggal',
      'Omzet / Penjualan (Rp)',
      'Laba Kotor (Rp)',
      'Jumlah Transaksi',
      'Omzet B2C (Rp)',
      'Omzet B2B (Rp)',
      'Unit Terjual',
    ])
  );
  for (const row of harian) {
    lines.push(
      csvRow([
        row.tanggal,
        Math.round(row.omzetBersih ?? 0),
        Math.round(row.labaKotor ?? 0),
        row.jumlahTransaksi ?? 0,
        Math.round(row.omzetB2C ?? 0),
        Math.round(row.omzetB2B ?? 0),
        row.unitTerjual ?? 0,
      ])
    );
  }

  lines.push('');
  lines.push(csvRow(['Produk Terlaris (Top 5)']));
  lines.push(
    csvRow([
      'Peringkat',
      'ID Produk',
      'Nama Produk',
      'Unit Terjual',
      'Omzet (Rp)',
      'Laba Kotor (Rp)',
      'Margin (%)',
    ])
  );
  topProducts.slice(0, 5).forEach((item, idx) => {
    lines.push(
      csvRow([
        idx + 1,
        item.idProduk,
        item.namaProduk,
        item.totalUnitTerjual ?? 0,
        Math.round(item.totalPenjualan ?? 0),
        typeof item.labaKotor === 'number' ? Math.round(item.labaKotor) : '-',
        typeof item.marginPersen === 'number'
          ? Number(item.marginPersen.toFixed(2))
          : '-',
      ])
    );
  });

  // UTF-8 BOM agar Excel membaca karakter & pemisah dengan benar
  return '\uFEFF' + lines.join('\r\n');
}

export function triggerCsvDownload(payload: DashboardCsvPayload): void {
  const csv = buildDashboardCsvContent(payload);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-omzet-${payload.dari}-sd-${payload.sampai}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
