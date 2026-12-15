import type { CreditBasketRecord } from '../types/credit';
import { bangkokDateTimeToDate, dateToBangkokDateString } from './dateUtils';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function addCalendarDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function diffCalendarDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export interface CalculatedExpiry {
  validFrom: Date;
  expiresAt: Date;
  validFromYmd: string;
  lastValidYmd: string;
  expiresAtYmd: string;
}

/**
 * Calculates Asia/Bangkok calendar validity window using an exclusive end timestamp:
 * - validFrom: 00:00 Bangkok time of the payment date
 * - lastValidYmd: validFromYmd + (validityDays - 1) days (inclusive last usable date)
 * - expiresAt: 00:00 Bangkok time of validFromYmd + validityDays (exclusive end)
 *
 * Example: paid 2027-01-01, validityDays = 30
 *   -> validFrom = 2027-01-01 00:00+07:00
 *   -> lastValidYmd = 2027-01-30
 *   -> expiresAt = 2027-01-31 00:00+07:00
 */
export function calculateExpiry(
  paidAt: Date | string,
  validityDays: number
): CalculatedExpiry {
  if (!Number.isInteger(validityDays) || validityDays <= 0 || validityDays > 3650) {
    throw new Error('อายุการใช้งานคอร์สต้องเป็นจำนวนเต็มบวกระหว่าง 1 ถึง 3,650 วัน');
  }
  const paidDateObj = typeof paidAt === 'string' ? new Date(paidAt) : paidAt;
  if (Number.isNaN(paidDateObj.getTime())) {
    throw new Error('วันที่ชำระเงินไม่ถูกต้อง');
  }

  const validFromYmd = dateToBangkokDateString(paidDateObj);
  const lastValidYmd = addCalendarDaysYmd(validFromYmd, validityDays - 1);
  const expiresAtYmd = addCalendarDaysYmd(validFromYmd, validityDays);

  const validFrom = bangkokDateTimeToDate(validFromYmd, '00:00');
  const expiresAt = bangkokDateTimeToDate(expiresAtYmd, '00:00');
  if (!validFrom || !expiresAt) {
    throw new Error('ไม่สามารถคำนวณช่วงเวลาใช้งานในเขตเวลาไทยได้');
  }

  return {
    validFrom,
    expiresAt,
    validFromYmd,
    lastValidYmd,
    expiresAtYmd,
  };
}

export function isWithinValidityWindow(
  targetTime: Date | string,
  validFrom: Date | string,
  expiresAt: Date | string
): boolean {
  const targetMs = (typeof targetTime === 'string' ? new Date(targetTime) : targetTime).getTime();
  const startMs = (typeof validFrom === 'string' ? new Date(validFrom) : validFrom).getTime();
  const endMs = (typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt).getTime();
  if (Number.isNaN(targetMs) || Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return false;
  }
  return targetMs >= startMs && targetMs < endMs;
}

export function isExpiredAt(expiresAt: Date | string, now: Date = new Date()): boolean {
  const endMs = (typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt).getTime();
  if (Number.isNaN(endMs)) return true;
  return now.getTime() >= endMs;
}

export function getRemainingUsableDaysBangkok(
  expiresAt: Date | string,
  now: Date = new Date()
): number {
  if (isExpiredAt(expiresAt, now)) return 0;
  const todayYmd = dateToBangkokDateString(now);
  const expiresYmd = dateToBangkokDateString(expiresAt);
  return Math.max(0, diffCalendarDaysYmd(todayYmd, expiresYmd));
}

export function getLastUsableBangkokDate(expiresAt: Date | string): string {
  const expiresYmd = dateToBangkokDateString(expiresAt);
  return addCalendarDaysYmd(expiresYmd, -1);
}

export function isExpiringSoon(
  basket: Pick<CreditBasketRecord, 'status' | 'availableCredits' | 'validFrom' | 'expiresAt'>,
  now: Date = new Date(),
  thresholdDays = 7
): boolean {
  if (basket.status !== 'ACTIVE' || basket.availableCredits <= 0) return false;
  if (!isWithinValidityWindow(now, basket.validFrom, basket.expiresAt)) return false;
  const daysLeft = getRemainingUsableDaysBangkok(basket.expiresAt, now);
  return daysLeft >= 1 && daysLeft <= thresholdDays;
}
