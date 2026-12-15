import { describe, expect, it } from 'vitest';
import type { BookingRecord } from '../../types/booking';
import type { CreditBasketRecord, CreditLedgerEntry } from '../../types/credit';
import {
  isTerminalBookingStatus,
  validateAbsenceResolutionReason,
  validateAttendanceTransition,
  validateClassCloseReadiness,
} from '../../utils/attendanceValidation';
import {
  applyBasketTransition,
  isCreditBasketBalanced,
  reconcileBasketWithLedger,
} from '../../utils/creditMath';

function makeBasket(overrides: Partial<CreditBasketRecord> = {}): CreditBasketRecord {
  return {
    basketId: 'bsk_m06_1',
    parentId: 'par_1',
    paymentId: 'pay_1',
    courseId: 'crs_20',
    courseSnapshot: {
      courseName: 'Gymnastics 20 Credits',
      creditAmount: 20,
      priceSatang: 800000,
      validityDays: 90,
      accessType: 'ALL_CLASSES',
      allowedClassTypeIds: [],
    },
    purchasedCredits: 20,
    availableCredits: 15,
    reservedCredits: 5,
    consumedCredits: 0,
    expiredCredits: 0,
    revokedCredits: 0,
    validFrom: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-04-01T16:59:59.000Z',
    status: 'ACTIVE',
    operationId: 'op_pay_1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    bookingId: 'bkg_1',
    parentId: 'par_1',
    childId: 'chd_1',
    classId: 'cls_1',
    groupId: 'grp_1',
    allocation: {
      basketId: 'bsk_m06_1',
      paymentId: 'pay_1',
      courseId: 'crs_20',
      courseName: 'Gymnastics 20 Credits',
      expiresAt: '2026-04-01T16:59:59.000Z',
      quantity: 1,
    },
    classSnapshot: {
      className: 'Kids Tumbling',
      classTypeId: 'ct_1',
      classDate: '2026-02-15',
      startAt: '2026-02-15T03:00:00.000Z',
      endAt: '2026-02-15T04:00:00.000Z',
      instructor: 'Coach Boom',
      location: 'Zone A',
    },
    childSnapshot: {
      firstName: 'นภา',
      lastName: 'ใจดี',
      nickname: 'น้องดาว',
      dateOfBirth: '2018-05-10',
    },
    status: 'BOOKED',
    bookedAt: '2026-02-10T03:00:00.000Z',
    bookedBy: 'uid_parent_1',
    updatedAt: '2026-02-10T03:00:00.000Z',
    operationId: 'op_bkg_1',
    ...overrides,
  };
}

describe('Module 06 — Attendance Transitions & Credit Integrity (AC03–AC15, AC23, AC32–AC33)', () => {
  it('AC03/AC04/AC09/AC32: allows BOOKED -> COMPLETED, rejects duplicate check-in, cancelled, and terminal edits', () => {
    expect(validateAttendanceTransition('BOOKED', 'CHECK_IN', 'OPEN')).toEqual({
      valid: true,
      nextStatus: 'COMPLETED',
    });

    const dup = validateAttendanceTransition('COMPLETED', 'CHECK_IN', 'OPEN');
    expect(dup.valid).toBe(false);
    expect(dup.errorCode).toBe('ALREADY_COMPLETED');

    const cancelled = validateAttendanceTransition('CANCELLED', 'CHECK_IN', 'OPEN');
    expect(cancelled.valid).toBe(false);
    expect(cancelled.errorCode).toBe('BOOKING_CANCELLED');

    const termRefunded = validateAttendanceTransition('ABSENT_REFUNDED', 'CHECK_IN', 'OPEN');
    expect(termRefunded.valid).toBe(false);
    expect(termRefunded.errorCode).toBe('TERMINAL_LOCKED');

    expect(isTerminalBookingStatus('COMPLETED')).toBe(true);
    expect(isTerminalBookingStatus('ABSENT_REFUNDED')).toBe(true);
    expect(isTerminalBookingStatus('ABSENT_FORFEITED')).toBe(true);
    expect(isTerminalBookingStatus('CANCELLED')).toBe(true);
    expect(isTerminalBookingStatus('BOOKED')).toBe(false);
    expect(isTerminalBookingStatus('ABSENT_PENDING')).toBe(false);
  });

  it('AC10/AC15: allows BOOKED -> ABSENT_PENDING and requires non-empty reason for resolution', () => {
    expect(validateAttendanceTransition('BOOKED', 'MARK_ABSENT', 'OPEN')).toEqual({
      valid: true,
      nextStatus: 'ABSENT_PENDING',
    });
    expect(validateAbsenceResolutionReason('   ').valid).toBe(false);
    expect(validateAbsenceResolutionReason('ป่วยมีใบรับรองแพทย์')).toEqual({
      valid: true,
      cleanReason: 'ป่วยมีใบรับรองแพทย์',
    });
  });

  it('AC11/AC12/AC13/AC23: reproduces Blueprint Section 10 20-credit accounting example and reconciles with ledger', () => {
    // Buy 20, reserve 5 -> available 15, reserved 5
    let basket = makeBasket();
    const entries: CreditLedgerEntry[] = [
      {
        entryId: 'e0',
        operationId: 'op_0',
        parentId: 'par_1',
        basketId: basket.basketId,
        eventType: 'PURCHASE',
        quantity: 20,
        deltaAvailable: 20,
        deltaReserved: 0,
        deltaConsumed: 0,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: 'admin',
        reasonCode: 'PURCHASE',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        entryId: 'e_res',
        operationId: 'op_res',
        parentId: 'par_1',
        basketId: basket.basketId,
        eventType: 'RESERVE',
        quantity: 5,
        deltaAvailable: -5,
        deltaReserved: 5,
        deltaConsumed: 0,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: 'parent',
        reasonCode: 'BOOKING',
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ];

    const validNow = new Date('2026-02-15T05:00:00.000Z');
    // Check in 3 children -> available 15, reserved 2, consumed 3
    for (let i = 1; i <= 3; i += 1) {
      const tr = applyBasketTransition(basket, 'CHECK_IN', 1, validNow);
      basket = tr.nextBasket;
      entries.push({
        entryId: `e_chk_${i}`,
        operationId: `op_chk_${i}`,
        parentId: 'par_1',
        basketId: basket.basketId,
        eventType: 'CHECK_IN',
        quantity: 1,
        ...tr.deltas,
        actorUid: 'admin',
        reasonCode: 'ATTENDANCE_CHECK_IN',
        createdAt: validNow.toISOString(),
      });
    }
    expect(basket.availableCredits).toBe(15);
    expect(basket.reservedCredits).toBe(2);
    expect(basket.consumedCredits).toBe(3);

    // Absent 1 refunded before expiry -> available 16, reserved 1, consumed 3
    const trRefund = applyBasketTransition(basket, 'RELEASE_VALID', 1, validNow);
    basket = trRefund.nextBasket;
    entries.push({
      entryId: 'e_ref',
      operationId: 'op_ref',
      parentId: 'par_1',
      basketId: basket.basketId,
      eventType: 'RELEASE_VALID',
      quantity: 1,
      ...trRefund.deltas,
      actorUid: 'admin',
      reasonCode: 'ADMIN_ABSENCE_REFUND_VALID',
      createdAt: validNow.toISOString(),
    });
    expect(basket.availableCredits).toBe(16);
    expect(basket.reservedCredits).toBe(1);
    expect(basket.consumedCredits).toBe(3);

    // Absent 1 forfeited -> available 16, reserved 0, consumed 4
    const trForfeit = applyBasketTransition(basket, 'NO_SHOW_FORFEIT', 1, validNow);
    basket = trForfeit.nextBasket;
    entries.push({
      entryId: 'e_forf',
      operationId: 'op_forf',
      parentId: 'par_1',
      basketId: basket.basketId,
      eventType: 'NO_SHOW_FORFEIT',
      quantity: 1,
      ...trForfeit.deltas,
      actorUid: 'admin',
      reasonCode: 'ADMIN_ABSENCE_FORFEIT',
      createdAt: validNow.toISOString(),
    });
    expect(basket.availableCredits).toBe(16);
    expect(basket.reservedCredits).toBe(0);
    expect(basket.consumedCredits).toBe(4);
    expect(isCreditBasketBalanced(basket)).toBe(true);

    const recon = reconcileBasketWithLedger(basket, entries);
    expect(recon.balancedInvariant).toBe(true);
    expect(recon.ledgerMatchesBuckets).toBe(true);
    expect(recon.discrepancies).toEqual([]);
  });

  it('AC12: refunds on expired basket move reserved to expired instead of available', () => {
    const expiredBasket = makeBasket({
      availableCredits: 0,
      reservedCredits: 1,
      consumedCredits: 19,
      expiresAt: '2026-02-01T16:59:59.000Z',
    });
    const afterExpiry = new Date('2026-02-10T05:00:00.000Z');
    expect(() => applyBasketTransition(expiredBasket, 'RELEASE_VALID', 1, afterExpiry)).toThrow();

    const tr = applyBasketTransition(expiredBasket, 'RELEASE_EXPIRED', 1, afterExpiry);
    expect(tr.nextBasket.availableCredits).toBe(0);
    expect(tr.nextBasket.reservedCredits).toBe(0);
    expect(tr.nextBasket.expiredCredits).toBe(1);
    expect(isCreditBasketBalanced(tr.nextBasket)).toBe(true);
  });

  it('AC33: blocks class close when unclassified BOOKED bookings remain, allows ABSENT_PENDING', () => {
    const withBooked = [makeBooking({ status: 'COMPLETED' }), makeBooking({ bookingId: 'bkg_2', status: 'BOOKED' })];
    const blocked = validateClassCloseReadiness(withBooked);
    expect(blocked.canClose).toBe(false);
    expect(blocked.unclassifiedBookedCount).toBe(1);

    const withAbsentPending = [
      makeBooking({ status: 'COMPLETED' }),
      makeBooking({ bookingId: 'bkg_2', status: 'ABSENT_PENDING' }),
      makeBooking({ bookingId: 'bkg_3', status: 'CANCELLED' }),
    ];
    const allowed = validateClassCloseReadiness(withAbsentPending);
    expect(allowed.canClose).toBe(true);
    expect(allowed.pendingAbsenceCount).toBe(1);
  });
});
