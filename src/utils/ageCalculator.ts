const BANGKOK_TZ = 'Asia/Bangkok';

export const MIN_GYM_AGE = 5;
export const MAX_GYM_AGE = 15;

/**
 * Validates that a YYYY-MM-DD string represents an actual Common Era calendar date
 * (including proper leap-year handling for February 29).
 */
export function isValidCalendarDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Returns today's YYYY-MM-DD calendar date in Asia/Bangkok timezone.
 */
export function getBangkokTodayDateString(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(referenceDate);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function isFutureDateString(dateStr: string, referenceDate: Date = new Date()): boolean {
  if (!isValidCalendarDateString(dateStr)) return false;
  const todayStr = getBangkokTodayDateString(referenceDate);
  return dateStr > todayStr;
}

/**
 * Calculates exact completed years of age for a YYYY-MM-DD dateOfBirth
 * at a given YYYY-MM-DD reference date (default: today in Asia/Bangkok).
 */
export function calculateCompletedAgeYears(
  dateOfBirth: string,
  referenceDateYmd: string = getBangkokTodayDateString()
): number {
  if (!isValidCalendarDateString(dateOfBirth) || !isValidCalendarDateString(referenceDateYmd)) {
    return -1;
  }
  const [dobYear, dobMonth, dobDay] = dateOfBirth.split('-').map(Number);
  const [refYear, refMonth, refDay] = referenceDateYmd.split('-').map(Number);

  let age = refYear - dobYear;
  if (refMonth < dobMonth || (refMonth === dobMonth && refDay < dobDay)) {
    age -= 1;
  }
  return age;
}

export function isEligibleGymnasticsAge(
  ageYears: number,
  minAge: number = MIN_GYM_AGE,
  maxAge: number = MAX_GYM_AGE
): boolean {
  return Number.isInteger(ageYears) && ageYears >= minAge && ageYears <= maxAge;
}

export function getAgeBandLabel(ageYears: number): '5-7' | '8-11' | '12-15' | 'other' {
  if (ageYears >= 5 && ageYears <= 7) return '5-7';
  if (ageYears >= 8 && ageYears <= 11) return '8-11';
  if (ageYears >= 12 && ageYears <= 15) return '12-15';
  return 'other';
}
