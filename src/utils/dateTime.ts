import type { EraFormat, TimeOfDayFilter } from '../types/domain';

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
const THAI_DAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

interface BangkokParts {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  hour: number;
  minute: number;
  weekday: number; // 0-6 (Sun-Sat)
}

export function getBangkokDateParts(isoString: string): BangkokParts {
  const date = new Date(isoString);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const hourRaw = Number(get('hour'));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(get('minute')),
    weekday: weekdayMap[get('weekday')] ?? 0,
  };
}

export function getBangkokDateKey(isoString: string): string {
  const p = getBangkokDateParts(isoString);
  const m = String(p.month).padStart(2, '0');
  const d = String(p.day).padStart(2, '0');
  return `${p.year}-${m}-${d}`;
}

export function formatThaiDate(isoString: string, era: EraFormat = 'BE'): string {
  const p = getBangkokDateParts(isoString);
  const yearDisplay = era === 'BE' ? p.year + 543 : p.year;
  return `${p.day} ${THAI_MONTHS_SHORT[p.month - 1]} ${yearDisplay}`;
}

export function formatThaiDateTime(isoString: string, era: EraFormat = 'BE'): string {
  return `${formatThaiDate(isoString, era)} ${formatThaiTime(isoString)} น.`;
}

export function formatThaiWeekdayAndDate(isoString: string, era: EraFormat = 'BE'): string {
  const p = getBangkokDateParts(isoString);
  const yearDisplay = era === 'BE' ? p.year + 543 : p.year;
  return `วัน${THAI_DAYS_FULL[p.weekday]} ${p.day} ${THAI_MONTHS_SHORT[p.month - 1]} ${yearDisplay}`;
}

export function formatThaiDayChip(isoString: string): { dayShort: string; dayNum: number; monthShort: string; isWeekend: boolean } {
  const p = getBangkokDateParts(isoString);
  return {
    dayShort: THAI_DAYS_SHORT[p.weekday],
    dayNum: p.day,
    monthShort: THAI_MONTHS_SHORT[p.month - 1],
    isWeekend: p.weekday === 0 || p.weekday === 6,
  };
}

export function formatThaiTime(isoString: string): string {
  const p = getBangkokDateParts(isoString);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

export function formatThaiTimeRange(startIso: string, endIso: string): string {
  return `${formatThaiTime(startIso)} – ${formatThaiTime(endIso)} น.`;
}

export function getTimeOfDaySlot(startIso: string): Exclude<TimeOfDayFilter, 'all'> {
  const { hour } = getBangkokDateParts(startIso);
  if (hour < 12) return 'morning';
  if (hour < 16) return 'afternoon';
  return 'evening';
}

export function getTimeOfDayLabel(slot: Exclude<TimeOfDayFilter, 'all'>): string {
  if (slot === 'morning') return 'ช่วงเช้า';
  if (slot === 'afternoon') return 'ช่วงบ่าย';
  return 'ช่วงเย็น';
}

/**
 * Calculates exact completed years of age on the class date in Asia/Bangkok timezone.
 * Never relies on manually entered age fields.
 */
export function calculateAgeAtDate(dateOfBirth: string, targetIso: string): number {
  const [dobYear, dobMonth, dobDay] = dateOfBirth.split('-').map(Number);
  const target = getBangkokDateParts(targetIso);

  let age = target.year - dobYear;
  const hasNotHadBirthdayYet =
    target.month < dobMonth || (target.month === dobMonth && target.day < dobDay);

  if (hasNotHadBirthdayYet) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function daysUntil(targetIso: string, referenceIso: string): number {
  const targetMs = new Date(targetIso).getTime();
  const refMs = new Date(referenceIso).getTime();
  return Math.ceil((targetMs - refMs) / (1000 * 60 * 60 * 24));
}
