import { describe, expect, it } from 'vitest';
import type { BookingRecord } from '../../types/booking';
import type { CreditBasketRecord } from '../../types/credit';
import type { ChildRecord, ClassScheduleRecord } from '../../types/masterData';
import {
  buildActiveBookingKey,
  canParentCancelBooking,
  estimateBookingRulesLookups,
  estimateCancelRulesLookups,
  evaluateChildrenForBooking,
  hasClassStarted,
  isClassFull,
  MAX_RULES_DOCUMENT_LOOKUPS_PER_TX,
  previewBookingAllOrNothing,
} from '../../utils/bookingValidation';
import { applyBasketTransition, assertInvariant } from '../../utils/creditMath';

function makeClass(overrides: Partial<ClassScheduleRecord> = {}): ClassScheduleRecord {
  return {
    classId: 'cls_001',
    classTypeId: 'ct_basic',
    className: 'Basic Gymnastics เสาร์เช้า',
    description: 'คลาสพื้นฐานสำหรับเด็ก',
    minAge: 6,
    maxAge: 10,
    classDate: '2026-06-20',
    startAt: '2026-06-20T03:00:00.000Z', // 10:00 Asia/Bangkok
    endAt: '2026-06-20T04:00:00.000Z',   // 11:00 Asia/Bangkok
    maxCapacity: 20,
    bookedCount: 0,
    instructor: 'Coach Mint',
    location: 'Studio A',
    status: 'OPEN',
    createdBy: 'adm_001',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeChild(index: number, overrides: Partial<ChildRecord> = {}): ChildRecord {
  const id = `chd_${String(index).padStart(3, '0')}`;
  return {
    childId: id,
    parentId: 'par_001',
    firstName: `Child${index}`,
    lastName: 'Gym',
    nickname: `น้อง${String(index).padStart(2, '0')}`,
    dateOfBirth: '2018-01-15', // 8 years old on 2026-06-20
    status: 'ACTIVE',
    notes: '',
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeBasket(overrides: Partial<CreditBasketRecord> = {}): CreditBasketRecord {
  return {
    basketId: 'bsk_001',
    parentId: 'par_001',
    paymentId: 'pay_001',
    courseId: 'crs_001',
    courseSnapshot: {
      courseName: 'Basic 20 ครั้ง',
      creditAmount: 20,
      priceSatang: 650000,
      validityDays: 90,
      accessType: 'ALL_CLASSES',
      allowedClassTypeIds: [],
    },
    purchasedCredits: 20,
    availableCredits: 20,
    reservedCredits: 0,
    consumedCredits: 0,
    expiredCredits: 0,
    revokedCredits: 0,
    validFrom: '2026-06-01T00:00:00.000Z',
    expiresAt: '2026-09-01T16:59:59.000Z',
    status: 'ACTIVE',
    operationId: 'op_pay_001',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    bookingId: 'bkg_001',
    parentId: 'par_001',
    childId: 'chd_001',
    classId: 'cls_001',
    groupId: 'grp_001',
    allocation: {
      basketId: 'bsk_001',
      paymentId: 'pay_001',
      courseId: 'crs_001',
      courseName: 'Basic 20 ครั้ง',
      expiresAt: '2026-09-01T16:59:59.000Z',
      quantity: 1,
    },
    classSnapshot: {
      className: 'Basic Gymnastics เสาร์เช้า',
      classTypeId: 'ct_basic',
      classDate: '2026-06-20',
      startAt: '2026-06-20T03:00:00.000Z',
      endAt: '2026-06-20T04:00:00.000Z',
      instructor: 'Coach Mint',
      location: 'Studio A',
    },
    childSnapshot: {
      firstName: 'Child1',
      lastName: 'Gym',
      nickname: 'น้อง01',
      dateOfBirth: '2018-01-15',
    },
    status: 'BOOKED',
    bookedAt: '2026-06-10T02:00:00.000Z',
    bookedBy: 'uid_parent_001',
    updatedAt: '2026-06-10T02:00:00.000Z',
    operationId: 'op_bkg_001',
    ...overrides,
  };
}

const NOW_BEFORE_CLASS = new Date('2026-06-15T05:00:00.000Z');

describe('Blueprint Module 05 — Class & Multi-Child Booking Engine (Pure & Scale Tests)', () => {
  it('AC01: allows booking 1 eligible child with sufficient seat and credit', () => {
    const gymClass = makeClass({ maxCapacity: 10, bookedCount: 2 });
    const children = [makeChild(1)];
    const baskets = [makeBasket({ availableCredits: 5 })];

    const preview = previewBookingAllOrNothing({
      gymClass,
      children,
      selectedChildIds: ['chd_001'],
      baskets,
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });

    expect(preview.ok).toBe(true);
    expect(preview.requestedCount).toBe(1);
    expect(preview.seatsLeft).toBe(8);
    expect(preview.selectedAllocations).toHaveLength(1);
    expect(preview.selectedAllocations[0].allocation.basketId).toBe('bsk_001');
    expect(preview.basketDeltas).toEqual([
      {
        basketId: 'bsk_001',
        courseName: 'Basic 20 ครั้ง',
        expiresAt: '2026-09-01T16:59:59.000Z',
        quantity: 1,
      },
    ]);
  });

  it('AC02 & AC14 & AC15: allocates 15 children across FEFO baskets skipping wrong SPECIFIC_CLASSES', () => {
    const gymClass = makeClass({ maxCapacity: 20, bookedCount: 5, classTypeId: 'ct_basic' });
    const children = Array.from({ length: 15 }, (_, idx) => makeChild(idx + 1));

    const basketA = makeBasket({
      basketId: 'bsk_A',
      purchasedCredits: 4,
      availableCredits: 4,
      expiresAt: '2026-07-01T16:59:59.000Z',
      courseSnapshot: {
        courseName: 'Early Expiring 4',
        creditAmount: 4,
        priceSatang: 200000,
        validityDays: 30,
        accessType: 'ALL_CLASSES',
        allowedClassTypeIds: [],
      },
    });
    const basketCWrongType = makeBasket({
      basketId: 'bsk_C_wrong',
      purchasedCredits: 20,
      availableCredits: 20,
      expiresAt: '2026-06-25T16:59:59.000Z', // earliest expiry, but restricted to ct_tumbling
      courseSnapshot: {
        courseName: 'Tumbling Only 20',
        creditAmount: 20,
        priceSatang: 500000,
        validityDays: 30,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: ['ct_tumbling'],
      },
    });
    const basketB = makeBasket({
      basketId: 'bsk_B',
      purchasedCredits: 12,
      availableCredits: 12,
      expiresAt: '2026-08-01T16:59:59.000Z',
      courseSnapshot: {
        courseName: 'Standard 12',
        creditAmount: 12,
        priceSatang: 450000,
        validityDays: 60,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: ['ct_basic'],
      },
    });

    const preview = previewBookingAllOrNothing({
      gymClass,
      children,
      selectedChildIds: children.map((c) => c.childId),
      baskets: [basketB, basketCWrongType, basketA],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });

    expect(preview.ok).toBe(true);
    expect(preview.requestedCount).toBe(15);
    expect(preview.eligibleCreditsTotal).toBe(16);
    expect(preview.estimatedRulesLookups).toBe(20); // 3 + 15 + 2 = 20 (fits exact Rules ceiling)
    expect(preview.exceedsRulesLimit).toBe(false);
    expect(preview.basketDeltas).toEqual([
      {
        basketId: 'bsk_A',
        courseName: 'Early Expiring 4',
        expiresAt: '2026-07-01T16:59:59.000Z',
        quantity: 4,
      },
      {
        basketId: 'bsk_B',
        courseName: 'Standard 12',
        expiresAt: '2026-08-01T16:59:59.000Z',
        quantity: 11,
      },
    ]);
    // Ensure deterministic child order allocation
    expect(preview.selectedAllocations[0].allocation.basketId).toBe('bsk_A');
    expect(preview.selectedAllocations[3].allocation.basketId).toBe('bsk_A');
    expect(preview.selectedAllocations[4].allocation.basketId).toBe('bsk_B');
    expect(preview.selectedAllocations[14].allocation.basketId).toBe('bsk_B');
  });

  it('AC03: rejects entire group (All-or-Nothing) when credits are short by 1', () => {
    const gymClass = makeClass({ maxCapacity: 20, bookedCount: 0 });
    const children = Array.from({ length: 15 }, (_, idx) => makeChild(idx + 1));
    const baskets = [makeBasket({ purchasedCredits: 14, availableCredits: 14 })];

    const preview = previewBookingAllOrNothing({
      gymClass,
      children,
      selectedChildIds: children.map((c) => c.childId),
      baskets,
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });

    expect(preview.ok).toBe(false);
    expect(preview.errorCode).toBe('CREDIT_INSUFFICIENT');
    expect(preview.selectedAllocations).toHaveLength(0);
  });

  it('AC04: rejects entire group (All-or-Nothing) when seats are short by 1', () => {
    const gymClass = makeClass({ maxCapacity: 20, bookedCount: 6 }); // 14 seats left
    const children = Array.from({ length: 15 }, (_, idx) => makeChild(idx + 1));
    const baskets = [makeBasket({ purchasedCredits: 20, availableCredits: 20 })];

    const preview = previewBookingAllOrNothing({
      gymClass,
      children,
      selectedChildIds: children.map((c) => c.childId),
      baskets,
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });

    expect(preview.ok).toBe(false);
    expect(preview.errorCode).toBe('CAPACITY_INSUFFICIENT');
    expect(preview.selectedAllocations).toHaveLength(0);
  });

  it('AC05 & AC06: checks completed age at classDate including exact birthday boundary', () => {
    const gymClass = makeClass({ classDate: '2026-06-20', minAge: 6, maxAge: 10 });
    // Turns 6 exactly on 2026-06-20 -> eligible!
    const exactMin = makeChild(1, { dateOfBirth: '2020-06-20', nickname: 'Exact6' });
    // Turns 6 tomorrow (2026-06-21) -> still 5 years old -> ineligible!
    const oneDayTooYoung = makeChild(2, { dateOfBirth: '2020-06-21', nickname: 'Almost6' });
    // Turns 11 today -> ineligible (maxAge=10)
    const tooOld = makeChild(3, { dateOfBirth: '2015-06-20', nickname: 'Turned11' });

    const evals = evaluateChildrenForBooking({
      children: [exactMin, oneDayTooYoung, tooOld],
      gymClass,
      existingBookings: [],
    });

    const byId = new Map(evals.map((e) => [e.childId, e]));
    expect(byId.get('chd_001')?.ageAtClass).toBe(6);
    expect(byId.get('chd_001')?.eligible).toBe(true);
    expect(byId.get('chd_002')?.ageAtClass).toBe(5);
    expect(byId.get('chd_002')?.eligible).toBe(false);
    expect(byId.get('chd_002')?.errorCode).toBe('AGE_INELIGIBLE');
    expect(byId.get('chd_003')?.ageAtClass).toBe(11);
    expect(byId.get('chd_003')?.eligible).toBe(false);

    // Group containing 1 ineligible child rejects the whole group (AC05)
    const preview = previewBookingAllOrNothing({
      gymClass,
      children: [exactMin, oneDayTooYoung],
      selectedChildIds: ['chd_001', 'chd_002'],
      baskets: [makeBasket()],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(preview.ok).toBe(false);
    expect(preview.errorCode).toBe('AGE_INELIGIBLE');
  });

  it('AC07 & AC09 & AC10: blocks INACTIVE child, duplicate childIds in payload, and already booked child', () => {
    const gymClass = makeClass();
    const activeChild = makeChild(1);
    const inactiveChild = makeChild(2, { status: 'INACTIVE', nickname: 'InactiveKid' });
    const alreadyBookedChild = makeChild(3, { nickname: 'AlreadyKid' });
    const existing = [
      makeBooking({ bookingId: 'bkg_exist', childId: 'chd_003', classId: 'cls_001', status: 'BOOKED' }),
    ];

    const evals = evaluateChildrenForBooking({
      children: [activeChild, inactiveChild, alreadyBookedChild],
      gymClass,
      existingBookings: existing,
    });
    const byId = new Map(evals.map((e) => [e.childId, e]));
    expect(byId.get('chd_002')?.errorCode).toBe('CHILD_INACTIVE');
    expect(byId.get('chd_003')?.errorCode).toBe('DUPLICATE_BOOKING');
    expect(byId.get('chd_003')?.alreadyBooked).toBe(true);

    // Duplicate childIds in request payload (AC09)
    const dupPayload = previewBookingAllOrNothing({
      gymClass,
      children: [activeChild],
      selectedChildIds: ['chd_001', 'chd_001'],
      baskets: [makeBasket()],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(dupPayload.ok).toBe(false);
    expect(dupPayload.errorCode).toBe('VALIDATION_ERROR');
  });

  it('AC16 & AC17 & AC18 & AC19: enforces expiry window, closed/full class, and class start time', () => {
    const child = makeChild(1);

    // AC16: Basket already expired at now
    const expiredAtNow = previewBookingAllOrNothing({
      gymClass: makeClass(),
      children: [child],
      selectedChildIds: ['chd_001'],
      baskets: [makeBasket({ expiresAt: '2026-06-14T16:59:59.000Z' })],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(expiredAtNow.ok).toBe(false);
    expect(expiredAtNow.errorCode).toBe('CREDIT_EXPIRED');

    // AC17: Basket active now, but class starts on or after expiresAt
    const classAtExpiry = previewBookingAllOrNothing({
      gymClass: makeClass({ startAt: '2026-06-19T00:00:00.000Z', classDate: '2026-06-19' }),
      children: [child],
      selectedChildIds: ['chd_001'],
      baskets: [makeBasket({ expiresAt: '2026-06-19T00:00:00.000Z' })],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(classAtExpiry.ok).toBe(false);
    expect(classAtExpiry.errorCode).toBe('CREDIT_EXPIRED');

    // AC18: CLOSED or FULL class
    expect(isClassFull(makeClass({ maxCapacity: 10, bookedCount: 10 }))).toBe(true);
    const closedPreview = previewBookingAllOrNothing({
      gymClass: makeClass({ status: 'CLOSED' }),
      children: [child],
      selectedChildIds: ['chd_001'],
      baskets: [makeBasket()],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(closedPreview.ok).toBe(false);
    expect(closedPreview.errorCode).toBe('CLASS_CLOSED');

    // AC19: Started class
    const startedClass = makeClass({ startAt: '2026-06-15T05:00:00.000Z' });
    expect(hasClassStarted(startedClass, NOW_BEFORE_CLASS)).toBe(true);
    const startedPreview = previewBookingAllOrNothing({
      gymClass: startedClass,
      children: [child],
      selectedChildIds: ['chd_001'],
      baskets: [makeBasket()],
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(startedPreview.ok).toBe(false);
    expect(startedPreview.errorCode).toBe('CLASS_STARTED');
  });

  it('AC23 & AC24 & AC26 & AC34: handles cancellation valid vs expired refund math & re-booking after cancel', () => {
    const classStart = new Date('2026-06-20T03:00:00.000Z');
    const beforeStart = new Date('2026-06-19T12:00:00.000Z');
    const atStart = new Date('2026-06-20T03:00:00.000Z');

    const activeBooking = makeBooking({
      status: 'BOOKED',
      classSnapshot: {
        className: 'Basic',
        classTypeId: 'ct_basic',
        classDate: '2026-06-20',
        startAt: classStart.toISOString(),
        endAt: '2026-06-20T04:00:00.000Z',
        instructor: 'Coach Mint',
        location: 'Studio A',
      },
    });
    expect(canParentCancelBooking(activeBooking, beforeStart)).toBe(true);
    expect(canParentCancelBooking(activeBooking, atStart)).toBe(false);

    // Reserve -> Release Valid (AC23, AC34)
    const basket = makeBasket({ purchasedCredits: 10, availableCredits: 10 });
    const reserved = applyBasketTransition(basket, 'RESERVE', 3, beforeStart);
    expect(reserved.nextBasket.availableCredits).toBe(7);
    expect(reserved.nextBasket.reservedCredits).toBe(3);
    expect(() => assertInvariant(reserved.nextBasket)).not.toThrow();

    const releasedValid = applyBasketTransition(reserved.nextBasket, 'RELEASE_VALID', 2, beforeStart);
    expect(releasedValid.nextBasket.availableCredits).toBe(9);
    expect(releasedValid.nextBasket.reservedCredits).toBe(1);
    expect(() => assertInvariant(releasedValid.nextBasket)).not.toThrow();

    // Release Expired when basket has passed expiresAt (AC24, AC34)
    const afterBasketExpiry = new Date('2026-09-02T00:00:00.000Z');
    const releasedExpired = applyBasketTransition(
      releasedValid.nextBasket,
      'RELEASE_EXPIRED',
      1,
      afterBasketExpiry
    );
    expect(releasedExpired.nextBasket.availableCredits).toBe(9);
    expect(releasedExpired.nextBasket.reservedCredits).toBe(0);
    expect(releasedExpired.nextBasket.expiredCredits).toBe(1);
    expect(() => assertInvariant(releasedExpired.nextBasket)).not.toThrow();

    // AC26: Cancelled history in same class does NOT block re-booking
    const cancelledPrev = makeBooking({
      bookingId: 'bkg_old_cancelled',
      childId: 'chd_001',
      classId: 'cls_001',
      status: 'CANCELLED',
    });
    const evalAfterCancel = evaluateChildrenForBooking({
      children: [makeChild(1)],
      gymClass: makeClass(),
      existingBookings: [cancelledPrev],
    });
    expect(evalAfterCancel[0].alreadyBooked).toBe(false);
    expect(evalAfterCancel[0].eligible).toBe(true);
  });

  it('AC30 & AC31: evaluates 50+ children cleanly, detects overlap warnings, and blocks 30/50 single-tx beyond 20-lookup Rules cap', () => {
    const gymClass = makeClass({ maxCapacity: 60, bookedCount: 0 });
    const children50 = Array.from({ length: 50 }, (_, idx) => makeChild(idx + 1));
    const baskets = [
      makeBasket({ basketId: 'bsk_1', purchasedCredits: 25, availableCredits: 25 }),
      makeBasket({ basketId: 'bsk_2', purchasedCredits: 25, availableCredits: 25 }),
    ];

    // Overlap warning check (Section 7)
    const overlapOther = makeBooking({
      bookingId: 'bkg_other',
      classId: 'cls_other',
      childId: 'chd_001',
      status: 'BOOKED',
      classSnapshot: {
        className: 'Tumbling Concurrent',
        classTypeId: 'ct_tumbling',
        classDate: '2026-06-20',
        startAt: '2026-06-20T03:30:00.000Z',
        endAt: '2026-06-20T04:30:00.000Z',
        instructor: 'Coach B',
        location: 'Studio B',
      },
    });

    const eval50 = evaluateChildrenForBooking({
      children: children50,
      gymClass,
      existingBookings: [overlapOther],
    });
    expect(eval50).toHaveLength(50);
    expect(eval50.filter((e) => e.eligible)).toHaveLength(50);
    expect(eval50.find((e) => e.childId === 'chd_001')?.overlapWarning).toContain('Tumbling Concurrent');

    // 30 children across 2 baskets -> 3 + 30 + 2 = 35 > 20 Rules lookup cap -> TRANSACTION_LIMIT (no partial commit!)
    const preview30 = previewBookingAllOrNothing({
      gymClass,
      children: children50,
      selectedChildIds: children50.slice(0, 30).map((c) => c.childId),
      baskets,
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(preview30.ok).toBe(false);
    expect(preview30.errorCode).toBe('TRANSACTION_LIMIT');
    expect(preview30.exceedsRulesLimit).toBe(true);
    expect(preview30.estimatedRulesLookups).toBe(35);

    // 50 children -> 3 + 50 + 2 = 55 > 20 Rules lookup cap -> TRANSACTION_LIMIT
    const preview50 = previewBookingAllOrNothing({
      gymClass,
      children: children50,
      selectedChildIds: children50.map((c) => c.childId),
      baskets,
      existingBookings: [],
      now: NOW_BEFORE_CLASS,
    });
    expect(preview50.ok).toBe(false);
    expect(preview50.errorCode).toBe('TRANSACTION_LIMIT');
    expect(preview50.exceedsRulesLimit).toBe(true);
    expect(preview50.estimatedRulesLookups).toBe(55);

    expect(estimateBookingRulesLookups(15, 2)).toBe(MAX_RULES_DOCUMENT_LOOKUPS_PER_TX);
    expect(estimateCancelRulesLookups(15, 2)).toBe(MAX_RULES_DOCUMENT_LOOKUPS_PER_TX);
    expect(buildActiveBookingKey('cls_001', 'chd_001')).toBe('cls_001__chd_001');
  });
});
