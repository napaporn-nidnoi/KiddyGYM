import { describe, expect, it } from 'vitest';
import type { BookingRecord } from '../../types/booking';
import type { CreditLedgerEntry } from '../../types/credit';
import type { ClassScheduleRecord } from '../../types/masterData';
import type { PaymentRecord } from '../../types/payment';
import { buildCsvWithBom, escapeCsvCell } from '../../utils/csvExport';
import {
  calculateAttendanceRate,
  formatPercentageOrDash,
  isIsoInBangkokDateRange,
  summarizeAttendance,
  summarizeCreditMovements,
  summarizePayments,
} from '../../utils/reportMath';

function makeBooking(
  id: string,
  status: BookingRecord['status'],
  classDate = '2026-02-15'
): BookingRecord {
  return {
    bookingId: id,
    parentId: 'par_1',
    childId: `chd_${id}`,
    classId: 'cls_1',
    groupId: 'grp_1',
    allocation: {
      basketId: 'bsk_1',
      paymentId: 'pay_1',
      courseId: 'crs_1',
      courseName: 'Course 10',
      expiresAt: '2026-05-01T16:59:59.000Z',
      quantity: 1,
    },
    classSnapshot: {
      className: 'Junior Floor',
      classTypeId: 'ct_1',
      classDate,
      startAt: `${classDate}T03:00:00.000Z`,
      endAt: `${classDate}T04:00:00.000Z`,
      instructor: 'Coach A',
      location: 'Hall 1',
    },
    childSnapshot: {
      firstName: 'กิตติ',
      lastName: 'ดี',
      nickname: 'น้องปั้น',
      dateOfBirth: '2018-01-01',
    },
    status,
    bookedAt: '2026-02-10T03:00:00.000Z',
    bookedBy: 'uid_1',
    updatedAt: '2026-02-10T03:00:00.000Z',
    operationId: `op_${id}`,
  };
}

describe('Module 06 — Reporting KPIs, Bangkok Timezone Boundaries & CSV Security (AC26–AC30)', () => {
  it('AC26/AC27: excludes CANCELLED and pending BOOKED from attendance rate denominator, returns null (—) when zero', () => {
    expect(calculateAttendanceRate(0, 0)).toBeNull();
    expect(formatPercentageOrDash(null)).toBe('—');

    const classes: ClassScheduleRecord[] = [
      {
        classId: 'cls_1',
        classTypeId: 'ct_1',
        className: 'Junior Floor',
        description: '',
        minAge: 5,
        maxAge: 8,
        classDate: '2026-02-15',
        startAt: '2026-02-15T03:00:00.000Z',
        endAt: '2026-02-15T04:00:00.000Z',
        maxCapacity: 10,
        bookedCount: 6,
        instructor: 'Coach A',
        location: 'Hall 1',
        status: 'OPEN',
        createdBy: 'admin',
        createdAt: '2026-02-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
      {
        classId: 'cls_can',
        classTypeId: 'ct_1',
        className: 'Cancelled Class',
        description: '',
        minAge: 5,
        maxAge: 8,
        classDate: '2026-02-16',
        startAt: '2026-02-16T03:00:00.000Z',
        endAt: '2026-02-16T04:00:00.000Z',
        maxCapacity: 10,
        bookedCount: 0,
        instructor: 'Coach A',
        location: 'Hall 1',
        status: 'CANCELLED',
        createdBy: 'admin',
        createdAt: '2026-02-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
    ];

    const bookings: BookingRecord[] = [
      makeBooking('1', 'COMPLETED'),
      makeBooking('2', 'COMPLETED'),
      makeBooking('3', 'COMPLETED'),
      makeBooking('4', 'ABSENT_PENDING'),
      makeBooking('5', 'ABSENT_REFUNDED'),
      makeBooking('6', 'ABSENT_FORFEITED'),
      makeBooking('7', 'BOOKED'), // pending check-in
      makeBooking('8', 'CANCELLED'), // cancelled booking
    ];

    const kpi = summarizeAttendance(bookings, classes);
    expect(kpi.uniqueClassCount).toBe(1);
    expect(kpi.cancelledClassCount).toBe(1);
    expect(kpi.activeBookingsCount).toBe(7);
    expect(kpi.cancelledBookingsCount).toBe(1);
    expect(kpi.completedCount).toBe(3);
    expect(kpi.absentTotalCount).toBe(3);
    expect(kpi.pendingCheckInCount).toBe(1);
    // 3 / (3 + 3) = 50.0%
    expect(kpi.attendanceRate).toBe(50);
    expect(kpi.absenceRate).toBe(50);
  });

  it('AC13: keeps CHECK_IN separate from NO_SHOW_FORFEIT in credit movement summary and CONFIRMED separate from REVERSED in payments', () => {
    const entries: CreditLedgerEntry[] = [
      {
        entryId: 'l1',
        operationId: 'op1',
        parentId: 'p1',
        basketId: 'b1',
        eventType: 'CHECK_IN',
        quantity: 1,
        deltaAvailable: 0,
        deltaReserved: -1,
        deltaConsumed: 1,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: 'adm',
        reasonCode: 'ATTENDANCE_CHECK_IN',
        createdAt: '2026-02-15T05:00:00.000Z',
      },
      {
        entryId: 'l2',
        operationId: 'op2',
        parentId: 'p1',
        basketId: 'b1',
        eventType: 'NO_SHOW_FORFEIT',
        quantity: 1,
        deltaAvailable: 0,
        deltaReserved: -1,
        deltaConsumed: 1,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: 'adm',
        reasonCode: 'ADMIN_ABSENCE_FORFEIT',
        createdAt: '2026-02-15T06:00:00.000Z',
      },
    ];
    const creditSum = summarizeCreditMovements(entries);
    expect(creditSum.checkInCredits).toBe(1);
    expect(creditSum.forfeitCredits).toBe(1);

    const payments: PaymentRecord[] = [
      {
        paymentId: 'pay1',
        parentId: 'p1',
        courseId: 'c1',
        basketId: 'b1',
        courseSnapshot: {
          courseName: '10 Credits',
          creditAmount: 10,
          priceSatang: 450000,
          validityDays: 90,
          accessType: 'ALL_CLASSES',
          allowedClassTypeIds: [],
        },
        amountSatang: 450000,
        currency: 'THB',
        paymentMethod: 'TRANSFER',
        paidAt: '2026-02-15T05:00:00.000Z',
        recordedAt: '2026-02-15T05:00:00.000Z',
        recordedBy: 'adm',
        status: 'CONFIRMED',
        operationId: 'op_p1',
      },
      {
        paymentId: 'pay2',
        parentId: 'p1',
        courseId: 'c1',
        basketId: 'b2',
        courseSnapshot: {
          courseName: '10 Credits',
          creditAmount: 10,
          priceSatang: 450000,
          validityDays: 90,
          accessType: 'ALL_CLASSES',
          allowedClassTypeIds: [],
        },
        amountSatang: 450000,
        currency: 'THB',
        paymentMethod: 'CASH',
        paidAt: '2026-02-15T05:30:00.000Z',
        recordedAt: '2026-02-15T05:30:00.000Z',
        recordedBy: 'adm',
        status: 'REVERSED',
        operationId: 'op_p2',
      },
    ];
    const paySum = summarizePayments(payments);
    expect(paySum.confirmedCount).toBe(1);
    expect(paySum.confirmedSatang).toBe(450000);
    expect(paySum.reversedCount).toBe(1);
    expect(paySum.reversedSatang).toBe(450000);
  });

  it('AC28: evaluates Asia/Bangkok midnight and cross-month boundaries accurately', () => {
    // 2026-02-28 23:30 Asia/Bangkok = 2026-02-28T16:30:00.000Z
    const febLastLateNight = '2026-02-28T16:30:00.000Z';
    // 2026-03-01 00:15 Asia/Bangkok = 2026-02-28T17:15:00.000Z (still Feb 28 in UTC!)
    const marFirstAfterMidnight = '2026-02-28T17:15:00.000Z';

    expect(isIsoInBangkokDateRange(febLastLateNight, '2026-02-01', '2026-02-28')).toBe(true);
    expect(isIsoInBangkokDateRange(marFirstAfterMidnight, '2026-02-01', '2026-02-28')).toBe(false);
    expect(isIsoInBangkokDateRange(marFirstAfterMidnight, '2026-03-01', '2026-03-31')).toBe(true);
  });

  it('AC30: prepends UTF-8 BOM for Thai CSV and neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(escapeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(escapeCsvCell('-10')).toBe('"\'-10"');
    expect(escapeCsvCell('@cmd')).toBe('"\'@cmd"');
    expect(escapeCsvCell('\t=1')).toBe('"\'\t=1"');
    expect(escapeCsvCell('น้อง "ปั้น", รอบเช้า')).toBe('"น้อง ""ปั้น"", รอบเช้า"');

    const csv = buildCsvWithBom(['ชื่อ', 'หมายเหตุ'], [['น้องดาว', '=1+1']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('น้องดาว,"\'=1+1"');
  });
});
