import type {
  AttendanceKpiSummary,
  AttendanceTrendPoint,
  ClassUtilizationPoint,
  CreditMovementChartPoint,
  CreditMovementSummary,
  PaymentReportSummary,
  PaymentTrendPoint,
  ReportDatePreset,
} from '../types/attendance';
import type { BookingRecord } from '../types/booking';
import type { CreditLedgerEntry } from '../types/credit';
import type { ClassScheduleRecord } from '../types/masterData';
import type { PaymentRecord } from '../types/payment';
import { dateToBangkokDateString, formatThaiYmd } from './dateUtils';

export function shiftBangkokYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + deltaDays, 5, 0, 0));
  return dateToBangkokDateString(utcDate);
}

export function getBangkokPresetRange(
  preset: Exclude<ReportDatePreset, 'CUSTOM'>,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const todayYmd = dateToBangkokDateString(now);

  if (preset === 'TODAY') {
    return { startDate: todayYmd, endDate: todayYmd };
  }

  if (preset === 'THIS_WEEK') {
    const dt = new Date(`${todayYmd}T12:00:00+07:00`);
    const weekdayName = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Bangkok',
      weekday: 'short',
    }).format(dt);
    const offsetFromMonday: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    const diff = offsetFromMonday[weekdayName] ?? 0;
    const startDate = shiftBangkokYmd(todayYmd, -diff);
    const endDate = shiftBangkokYmd(startDate, 6);
    return { startDate, endDate };
  }

  // THIS_MONTH
  const [yearStr, monthStr] = todayYmd.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startDate: `${yearStr}-${monthStr}-01`,
    endDate: `${yearStr}-${monthStr}-${String(lastDayOfMonth).padStart(2, '0')}`,
  };
}

export function isYmdInRange(ymd: string, startDate: string, endDate: string): boolean {
  if (!ymd) return false;
  if (startDate && ymd < startDate) return false;
  if (endDate && ymd > endDate) return false;
  return true;
}

export function isIsoInBangkokDateRange(
  isoString: string,
  startDate: string,
  endDate: string
): boolean {
  if (!isoString) return false;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return false;
  const ymd = dateToBangkokDateString(parsed);
  return isYmdInRange(ymd, startDate, endDate);
}

/**
 * Attendance Rate = COMPLETED / (COMPLETED + all 3 ABSENT statuses) * 100.
 * Returns null when denominator is zero (displayed as "—" in UI, never 0%).
 */
export function calculateAttendanceRate(
  completedCount: number,
  absentTotalCount: number
): number | null {
  const denominator = completedCount + absentTotalCount;
  if (denominator <= 0) return null;
  return Number(((completedCount / denominator) * 100).toFixed(1));
}

export function calculateAbsenceRate(
  completedCount: number,
  absentTotalCount: number
): number | null {
  const denominator = completedCount + absentTotalCount;
  if (denominator <= 0) return null;
  return Number(((absentTotalCount / denominator) * 100).toFixed(1));
}

export function formatPercentageOrDash(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}%`;
}

export function summarizeAttendance(
  bookings: BookingRecord[],
  classes: ClassScheduleRecord[] = []
): AttendanceKpiSummary {
  const nonCancelledClassIds = new Set<string>();
  const cancelledClassIds = new Set<string>();

  for (const cls of classes) {
    if (cls.status === 'CANCELLED') {
      cancelledClassIds.add(cls.classId);
    } else {
      nonCancelledClassIds.add(cls.classId);
    }
  }

  let activeBookingsCount = 0;
  let cancelledBookingsCount = 0;
  let completedCount = 0;
  let absentPendingCount = 0;
  let absentRefundedCount = 0;
  let absentForfeitedCount = 0;
  let pendingCheckInCount = 0;

  for (const b of bookings) {
    if (classes.length === 0 && b.classId) {
      nonCancelledClassIds.add(b.classId);
    }
    if (b.status === 'CANCELLED') {
      cancelledBookingsCount += 1;
      continue;
    }

    activeBookingsCount += 1;
    switch (b.status) {
      case 'BOOKED':
        pendingCheckInCount += 1;
        break;
      case 'COMPLETED':
        completedCount += 1;
        break;
      case 'ABSENT_PENDING':
        absentPendingCount += 1;
        break;
      case 'ABSENT_REFUNDED':
        absentRefundedCount += 1;
        break;
      case 'ABSENT_FORFEITED':
        absentForfeitedCount += 1;
        break;
    }
  }

  const absentTotalCount = absentPendingCount + absentRefundedCount + absentForfeitedCount;

  return {
    uniqueClassCount: nonCancelledClassIds.size,
    cancelledClassCount: cancelledClassIds.size,
    activeBookingsCount,
    cancelledBookingsCount,
    completedCount,
    absentPendingCount,
    absentRefundedCount,
    absentForfeitedCount,
    absentTotalCount,
    pendingCheckInCount,
    attendanceRate: calculateAttendanceRate(completedCount, absentTotalCount),
    absenceRate: calculateAbsenceRate(completedCount, absentTotalCount),
  };
}

export function summarizeCreditMovements(entries: CreditLedgerEntry[]): CreditMovementSummary {
  const summary: CreditMovementSummary = {
    purchasedCredits: 0,
    reservedCredits: 0,
    checkInCredits: 0,
    forfeitCredits: 0,
    releasedValidCredits: 0,
    releasedExpiredCredits: 0,
    expiredCredits: 0,
    reversedCredits: 0,
  };

  for (const entry of entries) {
    switch (entry.eventType) {
      case 'PURCHASE':
        summary.purchasedCredits += entry.quantity;
        break;
      case 'RESERVE':
        summary.reservedCredits += entry.quantity;
        break;
      case 'CHECK_IN':
        summary.checkInCredits += entry.quantity;
        break;
      case 'NO_SHOW_FORFEIT':
        summary.forfeitCredits += entry.quantity;
        break;
      case 'RELEASE_VALID':
        summary.releasedValidCredits += entry.quantity;
        break;
      case 'RELEASE_EXPIRED':
        summary.releasedExpiredCredits += entry.quantity;
        break;
      case 'EXPIRE':
        summary.expiredCredits += entry.quantity;
        break;
      case 'REVERSE_UNUSED':
        summary.reversedCredits += entry.quantity;
        break;
    }
  }

  return summary;
}

export function summarizePayments(payments: PaymentRecord[]): PaymentReportSummary {
  let confirmedCount = 0;
  let confirmedSatang = 0;
  let reversedCount = 0;
  let reversedSatang = 0;

  for (const p of payments) {
    if (p.status === 'CONFIRMED') {
      confirmedCount += 1;
      confirmedSatang += p.amountSatang;
    } else if (p.status === 'REVERSED') {
      reversedCount += 1;
      reversedSatang += p.amountSatang;
    }
  }

  return {
    confirmedCount,
    confirmedSatang,
    reversedCount,
    reversedSatang,
  };
}

export function buildAttendanceTrendSeries(bookings: BookingRecord[]): AttendanceTrendPoint[] {
  const byDate = new Map<string, AttendanceTrendPoint>();

  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    const ymd = b.classSnapshot.classDate || dateToBangkokDateString(b.classSnapshot.startAt);
    const point = byDate.get(ymd) ?? {
      date: ymd,
      label: formatThaiYmd(ymd, 'BE'),
      completed: 0,
      absent: 0,
      bookedPending: 0,
    };

    if (b.status === 'COMPLETED') point.completed += 1;
    else if (b.status === 'BOOKED') point.bookedPending += 1;
    else point.absent += 1;

    byDate.set(ymd, point);
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function buildUtilizationSeries(
  classes: ClassScheduleRecord[],
  bookings: BookingRecord[]
): ClassUtilizationPoint[] {
  const activeBookingsByClass = new Map<string, number>();
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    activeBookingsByClass.set(b.classId, (activeBookingsByClass.get(b.classId) ?? 0) + 1);
  }

  return classes
    .filter((c) => c.status !== 'CANCELLED')
    .map((c) => {
      const nonCancelledCount = activeBookingsByClass.get(c.classId) ?? c.bookedCount;
      const utilizationPct =
        c.maxCapacity > 0
          ? Number(((nonCancelledCount / c.maxCapacity) * 100).toFixed(1))
          : null;
      return {
        classId: c.classId,
        className: c.className,
        classDate: c.classDate,
        bookedNonCancelled: nonCancelledCount,
        maxCapacity: c.maxCapacity,
        utilizationPct,
      };
    })
    .sort((a, b) => a.classDate.localeCompare(b.classDate));
}

export function buildCreditMovementSeries(
  summary: CreditMovementSummary
): CreditMovementChartPoint[] {
  return [
    { eventType: 'PURCHASE', label: 'เติมเครดิต', quantity: summary.purchasedCredits },
    { eventType: 'RESERVE', label: 'จองคลาส', quantity: summary.reservedCredits },
    { eventType: 'CHECK_IN', label: 'เช็คชื่อใช้เรียน', quantity: summary.checkInCredits },
    { eventType: 'RELEASE_VALID', label: 'คืนเข้าพร้อมใช้', quantity: summary.releasedValidCredits },
    { eventType: 'NO_SHOW_FORFEIT', label: 'ขาดเรียนไม่คืน', quantity: summary.forfeitCredits },
    { eventType: 'RELEASE_EXPIRED', label: 'คืนแต่หมดอายุ', quantity: summary.releasedExpiredCredits },
    { eventType: 'EXPIRE', label: 'ตัดหมดอายุ', quantity: summary.expiredCredits },
    { eventType: 'REVERSE_UNUSED', label: 'ยกเลิกรับเงิน', quantity: summary.reversedCredits },
  ];
}

export function buildPaymentTrendSeries(payments: PaymentRecord[]): PaymentTrendPoint[] {
  const byDate = new Map<string, PaymentTrendPoint>();
  for (const p of payments) {
    const ymd = dateToBangkokDateString(p.paidAt);
    const existing = byDate.get(ymd) ?? {
      date: ymd,
      label: formatThaiYmd(ymd, 'BE'),
      confirmedBaht: 0,
      reversedBaht: 0,
    };
    if (p.status === 'CONFIRMED') {
      existing.confirmedBaht += p.amountSatang / 100;
    } else if (p.status === 'REVERSED') {
      existing.reversedBaht += p.amountSatang / 100;
    }
    byDate.set(ymd, existing);
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}
