import type {
  Alignment,
  Borders,
  CellValue,
  FillPattern,
  Font,
  Worksheet,
} from 'exceljs';
import { BRAND_NAME } from '@/lib/brand';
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

export type ExcelJsModule = typeof import('exceljs');

export interface DashboardExcelPayload {
  dari: string;
  sampai: string;
  omzet: ReportResponse;
  sales: LaporanPenjualanResponse;
  harian: OmzetHarianItem[];
  topProducts: ProdukTerlarisItem[];
}

const EXCEL_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TOTAL_REPORT_COLUMNS = 7;
const MIN_COLUMN_WIDTH = 12;
const MIN_DATE_COLUMN_WIDTH = 14;
const TEXT_COLUMN_BUFFER = 4;

const FONT_BASE: Partial<Font> = {
  name: 'Calibri',
  size: 11,
  color: { argb: 'FF171725' },
};

const FONT_TITLE: Partial<Font> = {
  ...FONT_BASE,
  size: 14,
  bold: true,
};

const FONT_SECTION: Partial<Font> = {
  ...FONT_BASE,
  size: 12,
  bold: true,
};

const FONT_BOLD: Partial<Font> = {
  ...FONT_BASE,
  bold: true,
};

const HEADER_FILL: FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEEF2FF' },
};

const ZEBRA_FILL: FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const THIN_BORDER_SIDE = {
  style: 'thin' as const,
  color: { argb: 'FFCBD5E1' },
};

const TABLE_CELL_BORDER: Partial<Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: THIN_BORDER_SIDE,
  right: THIN_BORDER_SIDE,
};

const HEADER_BOTTOM_BORDER: Partial<Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
  right: THIN_BORDER_SIDE,
};

const NUM_FMT_INTEGER = '#,##0';
const NUM_FMT_DECIMAL = '0.00';
const NUM_FMT_TEXT = '@';

function getCellDisplayLength(
  value: CellValue,
  numFmt?: string,
  font?: Partial<Font>
): number {
  if (value === null || value === undefined) return 0;

  let baseLength = 0;

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    if (numFmt === NUM_FMT_DECIMAL) {
      baseLength = value.toFixed(2).length;
    } else if (numFmt === NUM_FMT_INTEGER) {
      baseLength = Math.round(value).toLocaleString('id-ID').length;
    } else {
      baseLength = String(value).length;
    }
  } else if (typeof value === 'string') {
    if (value.length === 0) return 0;
    baseLength = Math.max(
      ...value.split(/\r?\n/).map((line) => line.length)
    );
  } else if (value instanceof Date) {
    baseLength = 10;
  } else {
    baseLength = String(value).length;
  }

  if (baseLength === 0) return 0;

  const sizeScale = font?.size && font.size > 11 ? font.size / 11 : 1;
  const boldScale = font?.bold ? 1.08 : 1;

  return Math.ceil(baseLength * sizeScale * boldScale);
}

function styleTableHeaderRow(
  worksheet: Worksheet,
  rowNumber: number,
  columnCount: number,
  alignments: Partial<Alignment>[]
): void {
  const row = worksheet.getRow(rowNumber);
  row.height = 22;
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = HEADER_BOTTOM_BORDER;
    cell.alignment = {
      vertical: 'middle',
      horizontal: alignments[col - 1]?.horizontal ?? 'left',
    };
  }
}

function styleDataRow(
  worksheet: Worksheet,
  rowNumber: number,
  columnCount: number,
  options: {
    alignments: Partial<Alignment>[];
    numFmts?: (string | undefined)[];
    striped?: boolean;
  }
): void {
  const row = worksheet.getRow(rowNumber);
  row.height = 20;
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col);
    cell.font = FONT_BASE;
    cell.border = TABLE_CELL_BORDER;
    if (options.striped) {
      cell.fill = ZEBRA_FILL;
    }
    cell.alignment = {
      vertical: 'middle',
      horizontal: options.alignments[col - 1]?.horizontal ?? 'left',
    };
    const fmt = options.numFmts?.[col - 1];
    if (fmt) {
      cell.numFmt = fmt;
    }
  }
}

function autoFitWorksheetColumns(
  worksheet: Worksheet,
  columnCount: number,
  dateColumnIndices: ReadonlySet<number>,
  mergedTitleRowNumbers: ReadonlySet<number>
): void {
  for (let col = 1; col <= columnCount; col += 1) {
    let maxLength = 0;

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (mergedTitleRowNumbers.has(rowNumber)) return;
      if (col > row.cellCount) return;
      const cell = row.getCell(col);
      if (cell.isMerged) return;
      const displayLength = getCellDisplayLength(
        cell.value,
        cell.numFmt,
        cell.font
      );
      if (displayLength > maxLength) {
        maxLength = displayLength;
      }
    });

    const minWidth = dateColumnIndices.has(col)
      ? MIN_DATE_COLUMN_WIDTH
      : MIN_COLUMN_WIDTH;
    worksheet.getColumn(col).width = Math.max(
      minWidth,
      maxLength + TEXT_COLUMN_BUFFER
    );
  }
}

export async function buildDashboardExcelBuffer(
  ExcelJS: ExcelJsModule,
  { dari, sampai, omzet, sales, harian, topProducts }: DashboardExcelPayload
): Promise<ArrayBuffer> {
  const unpaidOrders = Math.max(
    0,
    (sales.jumlahPesanan ?? 0) - (omzet.jumlahTransaksiLunas ?? 0)
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = BRAND_NAME;
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Laporan Omzet', {
    views: [{ showGridLines: true }],
  });

  const mergedTitleRows = new Set<number>();

  // === Bagian 1: Ringkasan Laporan Omzet & Penjualan ===
  const titleRow = worksheet.addRow(['Ringkasan Laporan Omzet & Penjualan']);
  titleRow.height = 24;
  titleRow.getCell(1).font = FONT_TITLE;
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
  worksheet.mergeCells(titleRow.number, 1, titleRow.number, TOTAL_REPORT_COLUMNS);
  mergedTitleRows.add(titleRow.number);

  const metaRows: { label: string; value: string; isDate?: boolean }[] = [
    { label: 'Periode', value: formatRentangTanggal(dari, sampai) },
    { label: 'Tanggal Mulai', value: dari, isDate: true },
    { label: 'Tanggal Akhir', value: sampai, isDate: true },
  ];

  for (const meta of metaRows) {
    const row = worksheet.addRow([meta.label, meta.value]);
    row.height = 20;
    row.getCell(1).font = FONT_BOLD;
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
    row.getCell(2).font = FONT_BASE;
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
    if (meta.isDate) {
      row.getCell(2).numFmt = NUM_FMT_TEXT;
    }
  }

  worksheet.addRow([]);

  // === Bagian 2: Metrik & Nilai ===
  const metricHeaderRow = worksheet.addRow(['Metrik', 'Nilai']);
  styleTableHeaderRow(worksheet, metricHeaderRow.number, 2, [
    { horizontal: 'left' },
    { horizontal: 'right' },
  ]);

  const marginKotorValue: number | string =
    typeof omzet.marginPersen === 'number' && Number.isFinite(omzet.marginPersen)
      ? Number(omzet.marginPersen.toFixed(2))
      : '-';

  const metricRows: { label: string; value: number | string; numFmt?: string }[] = [
    {
      label: 'Omzet / Penjualan (Rp)',
      value: Math.round(omzet.totalOmzet ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'HPP Total (Rp)',
      value: Math.round(omzet.hppTotal ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Laba Kotor (Rp)',
      value: Math.round(omzet.labaKotor ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Margin Kotor (%)',
      value: marginKotorValue,
      numFmt: typeof marginKotorValue === 'number' ? NUM_FMT_DECIMAL : undefined,
    },
    {
      label: 'Item Tanpa Modal',
      value: omzet.jumlahItemTanpaModal ?? 0,
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Status Modal',
      value:
        omzet.modalEstimasi || (omzet.jumlahItemTanpaModal ?? 0) > 0
          ? 'Estimasi / Belum Lengkap'
          : 'Aktual',
    },
    {
      label: 'Transaksi Lunas',
      value: omzet.jumlahTransaksiLunas ?? 0,
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Rata-rata per Transaksi (Rp)',
      value: Math.round(omzet.rataRataTransaksi ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Unit Terjual',
      value: sales.totalUnitTerjual ?? 0,
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Omzet B2C (Rp)',
      value: Math.round(omzet.totalOmzetB2C ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Omzet B2B (Rp)',
      value: Math.round(omzet.totalOmzetB2B ?? 0),
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Pesanan Masuk',
      value: sales.jumlahPesanan ?? 0,
      numFmt: NUM_FMT_INTEGER,
    },
    {
      label: 'Pesanan Belum Lunas',
      value: unpaidOrders,
      numFmt: NUM_FMT_INTEGER,
    },
  ];

  metricRows.forEach((metric, index) => {
    const row = worksheet.addRow([metric.label, metric.value]);
    styleDataRow(worksheet, row.number, 2, {
      alignments: [{ horizontal: 'left' }, { horizontal: 'right' }],
      numFmts: [undefined, metric.numFmt],
      striped: index % 2 === 1,
    });
  });

  worksheet.addRow([]);

  // === Bagian 3: Tren Harian (Penjualan & Laba Kotor) ===
  const dailyTitleRow = worksheet.addRow(['Tren Harian (Penjualan & Laba Kotor)']);
  dailyTitleRow.height = 22;
  dailyTitleRow.getCell(1).font = FONT_SECTION;
  dailyTitleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
  worksheet.mergeCells(
    dailyTitleRow.number,
    1,
    dailyTitleRow.number,
    TOTAL_REPORT_COLUMNS
  );
  mergedTitleRows.add(dailyTitleRow.number);

  const dailyHeaderRow = worksheet.addRow([
    'Tanggal',
    'Omzet / Penjualan (Rp)',
    'Laba Kotor (Rp)',
    'Jumlah Transaksi',
    'Omzet B2C (Rp)',
    'Omzet B2B (Rp)',
    'Unit Terjual',
  ]);
  const dailyAlignments: Partial<Alignment>[] = [
    { horizontal: 'left' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
  ];
  styleTableHeaderRow(
    worksheet,
    dailyHeaderRow.number,
    TOTAL_REPORT_COLUMNS,
    dailyAlignments
  );

  harian.forEach((item, index) => {
    const row = worksheet.addRow([
      item.tanggal,
      Math.round(item.omzetBersih ?? 0),
      Math.round(item.labaKotor ?? 0),
      item.jumlahTransaksi ?? 0,
      Math.round(item.omzetB2C ?? 0),
      Math.round(item.omzetB2B ?? 0),
      item.unitTerjual ?? 0,
    ]);
    styleDataRow(worksheet, row.number, TOTAL_REPORT_COLUMNS, {
      alignments: dailyAlignments,
      numFmts: [
        NUM_FMT_TEXT,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
      ],
      striped: index % 2 === 1,
    });
  });

  worksheet.addRow([]);

  // === Bagian 4: Produk Terlaris (Top 5) ===
  const topTitleRow = worksheet.addRow(['Produk Terlaris (Top 5)']);
  topTitleRow.height = 22;
  topTitleRow.getCell(1).font = FONT_SECTION;
  topTitleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
  worksheet.mergeCells(
    topTitleRow.number,
    1,
    topTitleRow.number,
    TOTAL_REPORT_COLUMNS
  );
  mergedTitleRows.add(topTitleRow.number);

  const topHeaderRow = worksheet.addRow([
    'Peringkat',
    'ID Produk',
    'Nama Produk',
    'Unit Terjual',
    'Omzet (Rp)',
    'Laba Kotor (Rp)',
    'Margin (%)',
  ]);
  const topAlignments: Partial<Alignment>[] = [
    { horizontal: 'center' },
    { horizontal: 'left' },
    { horizontal: 'left' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
    { horizontal: 'right' },
  ];
  styleTableHeaderRow(
    worksheet,
    topHeaderRow.number,
    TOTAL_REPORT_COLUMNS,
    topAlignments
  );

  topProducts.slice(0, 5).forEach((item, index) => {
    const labaKotorVal: number | string =
      typeof item.labaKotor === 'number' && Number.isFinite(item.labaKotor)
        ? Math.round(item.labaKotor)
        : '-';
    const marginVal: number | string =
      typeof item.marginPersen === 'number' && Number.isFinite(item.marginPersen)
        ? Number(item.marginPersen.toFixed(2))
        : '-';

    const row = worksheet.addRow([
      index + 1,
      item.idProduk,
      item.namaProduk,
      item.totalUnitTerjual ?? 0,
      Math.round(item.totalPenjualan ?? 0),
      labaKotorVal,
      marginVal,
    ]);
    styleDataRow(worksheet, row.number, TOTAL_REPORT_COLUMNS, {
      alignments: topAlignments,
      numFmts: [
        NUM_FMT_INTEGER,
        NUM_FMT_TEXT,
        NUM_FMT_TEXT,
        NUM_FMT_INTEGER,
        NUM_FMT_INTEGER,
        typeof labaKotorVal === 'number' ? NUM_FMT_INTEGER : undefined,
        typeof marginVal === 'number' ? NUM_FMT_DECIMAL : undefined,
      ],
      striped: index % 2 === 1,
    });
  });

  // Auto-fit seluruh lebar kolom (kolom 1 & 2 memuat sel tanggal sehingga minimal lebar 14)
  autoFitWorksheetColumns(
    worksheet,
    TOTAL_REPORT_COLUMNS,
    new Set([1, 2]),
    mergedTitleRows
  );

  return workbook.xlsx.writeBuffer();
}

export function triggerExcelBlobDownload(
  buffer: BlobPart,
  dari: string,
  sampai: string
): void {
  const blob = new Blob([buffer], { type: EXCEL_MIME_TYPE });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-omzet-${dari}-sd-${sampai}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
