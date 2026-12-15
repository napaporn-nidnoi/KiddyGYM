import { isValidCalendarDateString } from './ageCalculator';

const BANGKOK_TZ = 'Asia/Bangkok';

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function isValidTimeString(timeStr: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

/**
 * Converts a calendar date (YYYY-MM-DD) and wall time (HH:mm) in Asia/Bangkok (+07:00)
 * into a JS Date object.
 */
export function bangkokDateTimeToDate(dateStr: string, timeStr: string): Date | null {
  if (!isValidCalendarDateString(dateStr) || !isValidTimeString(timeStr)) {
    return null;
  }
  const parsed = new Date(`${dateStr}T${timeStr}:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function dateToBangkokDateString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function dateToBangkokTimeString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const formatted = formatter.format(d);
  return formatted.startsWith('24:') ? `00:${formatted.slice(3)}` : formatted;
}

export function formatThaiYmd(ymd: string, era: 'BE' | 'AD' = 'BE'): string {
  if (!isValidCalendarDateString(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  const yearDisplay = era === 'BE' ? y + 543 : y;
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${yearDisplay}`;
}

export function formatThaiYmdShortChip(ymd: string): {
  dayShort: string;
  dayNum: number;
  monthShort: string;
  isWeekend: boolean;
} {
  const dt = bangkokDateTimeToDate(ymd, '12:00') ?? new Date();
  const weekdayName = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGKOK_TZ,
    weekday: 'short',
  }).format(dt);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const wd = weekdayMap[weekdayName] ?? 0;
  const [, m, d] = ymd.split('-').map(Number);
  return {
    dayShort: THAI_DAYS_SHORT[wd],
    dayNum: d,
    monthShort: THAI_MONTHS_SHORT[m - 1],
    isWeekend: wd === 0 || wd === 6,
  };
}

/**
 * Converts integer satang to Thai Baht string (e.g., 450000 -> "4,500", 450050 -> "4,500.50").
 */
export function formatSatangToThb(priceSatang: number): string {
  const baht = priceSatang / 100;
  const hasDecimals = priceSatang % 100 !== 0;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(baht);
}

/**
 * Converts a Baht input string or number to integer satang safely.
 * Returns null if negative, NaN, or more than 2 decimal places.
 */
export function thbInputToSatang(raw: string | number): number | null {
  const cleaned = typeof raw === 'number' ? String(raw) : raw.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}
