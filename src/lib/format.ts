/**
 * Util pemformatan deterministik untuk uang, angka, tanggal, dan waktu.
 *
 * Sengaja tidak memakai `Intl.NumberFormat` / `Intl.DateTimeFormat` dengan locale
 * agar hasil render di server (Node.js) dan klien (browser) selalu identik 100%
 * tanpa risiko hydration mismatch (mis. "Rp25.000" vs "Rp\u00A025.000" vs "Rp 25.000").
 */

const NAMA_HARI_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const NAMA_BULAN_PENDEK_ID = [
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
] as const;

const NAMA_BULAN_PANJANG_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function groupThousandsDot(absInt: number): string {
  const digits = String(absInt);
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    const posFromRight = digits.length - i;
    if (i > 0 && posFromRight % 3 === 0) {
      out += '.';
    }
    out += digits[i];
  }
  return out;
}

/**
 * Memformat bilangan bulat dengan pemisah ribuan titik ("1.234.567").
 * Tanpa Intl dan tanpa karakter non-breaking space.
 */
export function formatAngka(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  const rounded = Math.round(n);
  if (rounded === 0) return '0';
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${groupThousandsDot(Math.abs(rounded))}`;
}

/**
 * Memformat angka desimal bergaya Indonesia (titik ribuan, koma desimal).
 * Tanpa Intl / toLocaleString agar deterministik di SSR dan browser.
 */
export function formatDesimal(
  n: number,
  options?: { minDecimals?: number; maxDecimals?: number }
): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  const maxDecimals = Math.max(0, Math.min(6, options?.maxDecimals ?? 2));
  const minDecimals = Math.max(
    0,
    Math.min(maxDecimals, options?.minDecimals ?? 0)
  );
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(n * factor) / factor;
  const isNegative = rounded < 0;
  const absVal = Math.abs(rounded);

  const fixed = absVal.toFixed(maxDecimals);
  const [intPartRaw, fracRaw = ''] = fixed.split('.');
  const intPart = groupThousandsDot(Number(intPartRaw));

  let frac = fracRaw;
  while (frac.length > minDecimals && frac.endsWith('0')) {
    frac = frac.slice(0, -1);
  }

  const sign = isNegative && (intPart !== '0' || frac.length > 0) ? '-' : '';
  return frac.length > 0 ? `${sign}${intPart},${frac}` : `${sign}${intPart}`;
}

/**
 * Memformat nominal Rupiah secara deterministik:
 * - 0         -> "Rp 0"
 * - 25000     -> "Rp 25.000"
 * - 1234567   -> "Rp 1.234.567"
 * - -25000    -> "-Rp 25.000"
 * - 25000.6   -> "Rp 25.001"
 *
 * Selalu memakai satu spasi ASCII biasa (' '), pemisah ribuan titik ('.'),
 * tanpa Intl, dan tidak pernah mengandung non-breaking space (\u00A0).
 */
export function formatRupiah(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'Rp 0';
  const rounded = Math.round(n);
  if (rounded === 0) return 'Rp 0';
  const prefix = rounded < 0 ? '-Rp ' : 'Rp ';
  return `${prefix}${groupThousandsDot(Math.abs(rounded))}`;
}

interface ParsedWibParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekday: number; // 0..6 (Minggu..Sabtu)
  hour: number; // 0..23
  minute: number; // 0..59
}

function parseToWibParts(input?: string | Date | null): ParsedWibParts | null {
  if (input === null || input === undefined) return null;

  if (input instanceof Date) {
    const ms = input.getTime();
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms + WIB_OFFSET_MS);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      weekday: d.getUTCDay(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
    };
  }

  const trimmed = String(input).trim();
  if (!trimmed) return null;

  // Format tanggal murni YYYY-MM-DD (tanpa pergeseran zona waktu)
  const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const year = parseInt(dateOnly[1], 10);
    const month = parseInt(dateOnly[2], 10);
    const day = parseInt(dateOnly[3], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isFinite(d.getTime())) return null;
    return {
      year,
      month,
      day,
      weekday: d.getUTCDay(),
      hour: 0,
      minute: 0,
    };
  }

  // ISO dengan offset eksplisit (Z atau +07:00) -> konversi deterministik ke Asia/Jakarta (UTC+7)
  const hasExplicitOffset = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  if (hasExplicitOffset) {
    const ms = Date.parse(trimmed);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms + WIB_OFFSET_MS);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      weekday: d.getUTCDay(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
    };
  }

  // ISO lokal tanpa offset (backend mengirim WIB YYYY-MM-DDTHH:mm:ss)
  const localIso = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/
  );
  if (localIso) {
    const year = parseInt(localIso[1], 10);
    const month = parseInt(localIso[2], 10);
    const day = parseInt(localIso[3], 10);
    const hour = parseInt(localIso[4], 10);
    const minute = parseInt(localIso[5], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day, hour, minute));
    if (!Number.isFinite(d.getTime())) return null;
    return {
      year,
      month,
      day,
      weekday: d.getUTCDay(),
      hour,
      minute,
    };
  }

  const fallbackMs = Date.parse(trimmed);
  if (!Number.isFinite(fallbackMs)) return null;
  const d = new Date(fallbackMs + WIB_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export interface FormatTanggalOptions {
  shortMonth?: boolean;
  includeYear?: boolean;
  includeWeekday?: boolean;
  padDay?: boolean;
}

/**
 * Memformat tanggal secara deterministik dalam zona waktu Asia/Jakarta (WIB)
 * tanpa bergantung pada locale default mesin.
 */
export function formatTanggal(
  dateInput?: string | Date | null,
  options?: FormatTanggalOptions
): string {
  if (!dateInput) return '-';
  const p = parseToWibParts(dateInput);
  if (!p) return typeof dateInput === 'string' ? dateInput : '-';

  const shortMonth = options?.shortMonth ?? true;
  const includeYear = options?.includeYear ?? true;
  const includeWeekday = options?.includeWeekday ?? false;
  const padDay = options?.padDay ?? false;

  const dayStr = padDay ? pad2(p.day) : String(p.day);
  const monthName = shortMonth
    ? NAMA_BULAN_PENDEK_ID[p.month - 1]
    : NAMA_BULAN_PANJANG_ID[p.month - 1];
  const weekdayName = NAMA_HARI_ID[p.weekday];

  const datePart = includeYear
    ? `${dayStr} ${monthName} ${p.year}`
    : `${dayStr} ${monthName}`;

  return includeWeekday ? `${weekdayName}, ${datePart}` : datePart;
}

/**
 * Memformat jam secara deterministik dalam zona waktu Asia/Jakarta (WIB).
 * Contoh: "09.15" atau "09.15 WIB".
 */
export function formatWaktu(
  dateInput?: string | Date | null,
  options?: { includeZone?: boolean }
): string {
  if (!dateInput) return '-';
  const p = parseToWibParts(dateInput);
  if (!p) return '-';
  const hhmm = `${pad2(p.hour)}.${pad2(p.minute)}`;
  return options?.includeZone ? `${hhmm} WIB` : hhmm;
}

/**
 * Memformat tanggal + jam WIB singkat: "8 Des 2026, 08.15 WIB".
 */
export function formatTanggalWaktuWib(dateInput?: string | Date | null): string {
  if (!dateInput) return '-';
  const p = parseToWibParts(dateInput);
  if (!p) {
    return typeof dateInput === 'string'
      ? dateInput.trim().replace(/:\d{2}(\.\d+)?$/, '')
      : '-';
  }
  const monthName = NAMA_BULAN_PENDEK_ID[p.month - 1];
  return `${p.day} ${monthName} ${p.year}, ${pad2(p.hour)}.${pad2(p.minute)} WIB`;
}

/**
 * Menghasilkan tanggal YYYY-MM-DD dalam WIB (UTC+7).
 * WAJIB hanya dipanggil di sisi klien (di dalam useEffect / event handler), bukan saat render SSR.
 */
export function getWibYmdFromMs(nowMs: number, offsetDays = 0): string {
  const wibDate = new Date(
    nowMs + WIB_OFFSET_MS + offsetDays * 24 * 60 * 60 * 1000
  );
  const yyyy = wibDate.getUTCFullYear();
  const mm = pad2(wibDate.getUTCMonth() + 1);
  const dd = pad2(wibDate.getUTCDate());
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Menghasilkan jam WIB (0..23) dari timestamp ms secara deterministik (UTC+7).
 * WAJIB hanya dipanggil di sisi klien (di dalam useEffect / event handler).
 */
export function getWibHourFromMs(nowMs: number): number {
  return new Date(nowMs + WIB_OFFSET_MS).getUTCHours();
}
