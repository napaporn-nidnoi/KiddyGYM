import { describe, expect, it } from 'vitest';
import type { CreditBasketRecord, CreditLedgerEntry } from '../../types/credit';
import { allocateFEFO, isEligible, sortEligibleBasketsFEFO } from '../../utils/creditAllocation';
import {
  applyBasketTransition,
  assertInvariant,
  groupBasketsByCourse,
  isCreditBasketBalanced,
  reconcileBasketWithLedger,
  summarizeCredits,
} from '../../utils/creditMath';
import {
  calculateExpiry,
  getLastUsableBangkokDate,
  getRemainingUsableDaysBangkok,
  isExpiredAt,
  isExpiringSoon,
  isWithinValidityWindow,
} from '../../utils/expiryCalculator';
import { computePayloadFingerprint, validatePaymentInput } from '../../utils/validators';

function makeBasket(overrides: Partial<CreditBasketRecord> = {}): CreditBasketRecord {
  return {
    basketId: 'bsk_001',
    parentId: 'par_001',
    paymentId: 'pay_001',
    courseId: 'crs_basic_20',
    courseSnapshot: {
      courseName: 'Basic Gym 20 ครั้ง',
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
    validFrom: '2027-01-01T00:00:00+07:00',
    expiresAt: '2027-04-01T00:00:00+07:00',
    status: 'ACTIVE',
    operationId: 'op_001',
    createdAt: '2027-01-01T09:00:00+07:00',
    updatedAt: '2027-01-01T09:00:00+07:00',
    ...overrides,
  };
}

function makeLedgerEntry(overrides: Partial<CreditLedgerEntry> = {}): CreditLedgerEntry {
  return {
    entryId: 'led_001',
    operationId: 'op_001',
    parentId: 'par_001',
    basketId: 'bsk_001',
    paymentId: 'pay_001',
    eventType: 'PURCHASE',
    quantity: 20,
    deltaAvailable: 0,
    deltaReserved: 0,
    deltaConsumed: 0,
    deltaExpired: 0,
    deltaRevoked: 0,
    actorUid: 'adm_001',
    reasonCode: 'PAYMENT_CONFIRMED',
    createdAt: '2027-01-01T09:00:00+07:00',
    ...overrides,
  };
}

describe('Module 04 — Calendar Expiry Calculator (Asia/Bangkok)', () => {
  it('calculates exclusive 00:00 Bangkok expiry accurately (AC17)', () => {
    // Paid 2027-01-01, validity 30 days -> usable 1..30 Jan, expires 31 Jan 00:00+07:00
    const calc = calculateExpiry('2027-01-01T14:30:00+07:00', 30);
    expect(calc.validFromYmd).toBe('2027-01-01');
    expect(calc.lastValidYmd).toBe('2027-01-30');
    expect(calc.expiresAtYmd).toBe('2027-01-31');
    expect(calc.validFrom.getTime()).toBe(new Date('2027-01-01T00:00:00+07:00').getTime());
    expect(calc.expiresAt.getTime()).toBe(new Date('2027-01-31T00:00:00+07:00').getTime());
  });

  it('handles leap-year February boundaries accurately', () => {
    const leap = calculateExpiry('2028-02-28T10:00:00+07:00', 3);
    expect(leap.lastValidYmd).toBe('2028-03-01');
    expect(leap.expiresAtYmd).toBe('2028-03-02');

    const nonLeap = calculateExpiry('2027-02-28T10:00:00+07:00', 3);
    expect(nonLeap.lastValidYmd).toBe('2027-03-02');
    expect(nonLeap.expiresAtYmd).toBe('2027-03-03');
  });

  it('enforces exclusive end boundary strictly before, at, and after expiresAt (AC17)', () => {
    const validFrom = '2027-01-01T00:00:00+07:00';
    const expiresAt = '2027-01-31T00:00:00+07:00';

    expect(isWithinValidityWindow('2027-01-30T23:59:59+07:00', validFrom, expiresAt)).toBe(true);
    expect(isWithinValidityWindow('2027-01-31T00:00:00+07:00', validFrom, expiresAt)).toBe(false);
    expect(isWithinValidityWindow('2027-01-31T00:00:01+07:00', validFrom, expiresAt)).toBe(false);

    expect(isExpiredAt(expiresAt, new Date('2027-01-30T23:59:59+07:00'))).toBe(false);
    expect(isExpiredAt(expiresAt, new Date('2027-01-31T00:00:00+07:00'))).toBe(true);
    expect(getLastUsableBangkokDate(expiresAt)).toBe('2027-01-30');
    expect(getRemainingUsableDaysBangkok(expiresAt, new Date('2027-01-25T10:00:00+07:00'))).toBe(6);
  });

  it('detects baskets expiring within 7 days', () => {
    const basket = makeBasket({
      validFrom: '2027-01-01T00:00:00+07:00',
      expiresAt: '2027-01-31T00:00:00+07:00',
    });
    expect(isExpiringSoon(basket, new Date('2027-01-25T09:00:00+07:00'), 7)).toBe(true);
    expect(isExpiringSoon(basket, new Date('2027-01-20T09:00:00+07:00'), 7)).toBe(false);
    expect(isExpiringSoon(basket, new Date('2027-01-31T00:00:00+07:00'), 7)).toBe(false);
  });
});

describe('Module 04 — Payment Validation & Idempotency Fingerprint (AC05–AC08)', () => {
  it('validates exact course price, non-negative integer satang, and valid dates (AC05, AC06)', () => {
    const validRes = validatePaymentInput(
      {
        parentId: 'par_001',
        courseId: 'crs_001',
        paidDate: '2026-12-01',
        paymentMethod: 'TRANSFER',
        amountSatang: 650000,
        paymentReference: 'TXN-001',
      },
      650000
    );
    expect(validRes.valid).toBe(true);

    const mismatchRes = validatePaymentInput(
      {
        parentId: 'par_001',
        courseId: 'crs_001',
        paidDate: '2026-12-01',
        paymentMethod: 'CASH',
        amountSatang: 600000,
      },
      650000
    );
    expect(mismatchRes.valid).toBe(false);
    expect(mismatchRes.errors.amountSatang).toBeDefined();

    const negativeOrFloat = validatePaymentInput(
      {
        parentId: 'par_001',
        courseId: 'crs_001',
        paidDate: '2026-12-01',
        paymentMethod: 'CASH',
        amountSatang: 100.5,
      },
      100
    );
    expect(negativeOrFloat.valid).toBe(false);

    const futurePaidDate = validatePaymentInput(
      {
        parentId: 'par_001',
        courseId: 'crs_001',
        paidDate: '2099-01-01',
        paymentMethod: 'CASH',
        amountSatang: 650000,
      },
      650000
    );
    expect(futurePaidDate.valid).toBe(false);
    expect(futurePaidDate.errors.paidDate).toBeDefined();
  });

  it('produces identical payload fingerprint regardless of key order, and detects payload conflict (AC07, AC08)', async () => {
    const fp1 = await computePayloadFingerprint({
      parentId: 'par_001',
      courseId: 'crs_001',
      amountSatang: 650000,
      paidDate: '2027-01-01',
    });
    const fp2 = await computePayloadFingerprint({
      paidDate: '2027-01-01',
      amountSatang: 650000,
      courseId: 'crs_001',
      parentId: 'par_001',
    });
    const fpConflict = await computePayloadFingerprint({
      parentId: 'par_001',
      courseId: 'crs_002',
      amountSatang: 650000,
      paidDate: '2027-01-01',
    });

    expect(fp1).toBe(fp2);
    expect(fp1).toHaveLength(64);
    expect(fp1).not.toBe(fpConflict);
  });
});

describe('Module 04 — Basket Invariants & Summary without Double-Counting (AC01, AC02, AC05, AC26)', () => {
  it('enforces integer non-negative buckets and accounting invariant', () => {
    const valid = makeBasket({
      purchasedCredits: 20,
      availableCredits: 15,
      reservedCredits: 2,
      consumedCredits: 3,
    });
    expect(() => assertInvariant(valid)).not.toThrow();
    expect(isCreditBasketBalanced(valid)).toBe(true);

    const broken = makeBasket({
      purchasedCredits: 20,
      availableCredits: 16,
      reservedCredits: 2,
      consumedCredits: 3,
    });
    expect(() => assertInvariant(broken)).toThrow();
    expect(isCreditBasketBalanced(broken)).toBe(false);

    const fractional = makeBasket({
      purchasedCredits: 20,
      availableCredits: 19.5,
      consumedCredits: 0.5,
    });
    expect(isCreditBasketBalanced(fractional)).toBe(false);

    const zeroPurchased = makeBasket({ purchasedCredits: 0, availableCredits: 0 });
    expect(isCreditBasketBalanced(zeroPurchased)).toBe(false);
  });

  it('summarizes multi-basket credits and separates pendingExpiryDerived without double-counting', () => {
    const b1 = makeBasket({
      basketId: 'bsk_1',
      purchasedCredits: 20,
      availableCredits: 12,
      reservedCredits: 3,
      consumedCredits: 5,
      validFrom: '2027-01-01T00:00:00+07:00',
      expiresAt: '2027-03-01T00:00:00+07:00',
    });
    const b2ExpiredNotReconciled = makeBasket({
      basketId: 'bsk_2',
      purchasedCredits: 10,
      availableCredits: 4, // passed expiresAt, pending reconcile
      consumedCredits: 6,
      validFrom: '2026-11-01T00:00:00+07:00',
      expiresAt: '2027-01-15T00:00:00+07:00',
    });
    const b3Reversed = makeBasket({
      basketId: 'bsk_3',
      purchasedCredits: 10,
      availableCredits: 0,
      revokedCredits: 10,
      status: 'REVERSED',
      validFrom: '2027-01-01T00:00:00+07:00',
      expiresAt: '2027-03-01T00:00:00+07:00',
    });

    const summary = summarizeCredits(
      [b1, b2ExpiredNotReconciled, b3Reversed],
      new Date('2027-02-01T10:00:00+07:00')
    );

    expect(summary.totalPurchased).toBe(40);
    expect(summary.effectiveAvailable).toBe(12);
    expect(summary.persistedAvailable).toBe(16);
    expect(summary.pendingExpiryDerived).toBe(4);
    expect(summary.persistedExpired).toBe(0);
    expect(summary.totalExpiredEffective).toBe(4);
    expect(summary.reserved).toBe(3);
    expect(summary.consumed).toBe(11);
    expect(summary.revoked).toBe(10);

    const groups = groupBasketsByCourse(
      [b1, b2ExpiredNotReconciled],
      new Date('2027-02-01T10:00:00+07:00')
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].baskets).toHaveLength(2);
    expect(groups[0].earliestExpiryAt).toBe('2027-03-01T00:00:00+07:00');
  });
});

describe('Module 04 — Snapshot Eligibility & Deterministic FEFO Allocation (AC11–AC16, AC18)', () => {
  it('enforces courseSnapshot access rules even if live course changes later (AC11, AC12)', () => {
    const specificBasket = makeBasket({
      basketId: 'bsk_spec',
      courseSnapshot: {
        courseName: 'Tumbling Spec',
        creditAmount: 10,
        priceSatang: 350000,
        validityDays: 60,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: ['ct_tumbling'],
      },
      validFrom: '2027-01-01T00:00:00+07:00',
      expiresAt: '2027-03-02T00:00:00+07:00',
    });

    const now = new Date('2027-01-10T09:00:00+07:00');
    expect(isEligible(specificBasket, 'ct_tumbling', '2027-01-15T10:00:00+07:00', now).eligible).toBe(true);
    expect(isEligible(specificBasket, 'ct_parkour', '2027-01-15T10:00:00+07:00', now).eligible).toBe(false);
    // Class starting at or after expiresAt is ineligible (AC18)
    expect(isEligible(specificBasket, 'ct_tumbling', '2027-03-02T00:00:00+07:00', now).eligible).toBe(false);
  });

  it('allocates across eligible baskets using FEFO & rejects All-or-Nothing when short (AC13, AC15)', () => {
    // Blueprint Section 8 example: A=4 (exp Jan 20), B=8 (exp Feb 10), C=20 (ineligible classType)
    const basketA = makeBasket({
      basketId: 'bsk_A',
      availableCredits: 4,
      purchasedCredits: 4,
      expiresAt: '2027-01-20T00:00:00+07:00',
    });
    const basketB = makeBasket({
      basketId: 'bsk_B',
      availableCredits: 8,
      purchasedCredits: 8,
      expiresAt: '2027-02-10T00:00:00+07:00',
    });
    const basketC = makeBasket({
      basketId: 'bsk_C',
      availableCredits: 20,
      purchasedCredits: 20,
      expiresAt: '2027-01-15T00:00:00+07:00',
      courseSnapshot: {
        courseName: 'Rhythmic Only',
        creditAmount: 20,
        priceSatang: 650000,
        validityDays: 30,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: ['ct_rhythmic'],
      },
    });

    const ctx = {
      classTypeId: 'ct_basic',
      classStart: '2027-01-10T10:00:00+07:00',
      now: new Date('2027-01-05T09:00:00+07:00'),
    };

    const alloc10 = allocateFEFO([basketC, basketB, basketA], 10, ctx);
    expect(alloc10.ok).toBe(true);
    expect(alloc10.totalEligibleAvailable).toBe(12);
    expect(alloc10.allocations).toEqual([
      expect.objectContaining({ basketId: 'bsk_A', creditsAllocated: 4 }),
      expect.objectContaining({ basketId: 'bsk_B', creditsAllocated: 6 }),
    ]);

    const alloc13 = allocateFEFO([basketC, basketB, basketA], 13, ctx);
    expect(alloc13.ok).toBe(false);
    expect(alloc13.allocations).toEqual([]);
  });

  it('orders tied expiry dates deterministically by createdAt then basketId (AC14)', () => {
    const b1 = makeBasket({
      basketId: 'bsk_b',
      createdAt: '2027-01-01T10:00:00+07:00',
      expiresAt: '2027-02-01T00:00:00+07:00',
    });
    const b2 = makeBasket({
      basketId: 'bsk_a',
      createdAt: '2027-01-01T10:00:00+07:00',
      expiresAt: '2027-02-01T00:00:00+07:00',
    });
    const b3 = makeBasket({
      basketId: 'bsk_earlier',
      createdAt: '2027-01-01T08:00:00+07:00',
      expiresAt: '2027-02-01T00:00:00+07:00',
    });

    const sorted = sortEligibleBasketsFEFO([b1, b2, b3]);
    expect(sorted.map((b) => b.basketId)).toEqual(['bsk_earlier', 'bsk_a', 'bsk_b']);
  });

  it('allocates cleanly for 30 and 50 children batches across multiple baskets (AC16)', () => {
    const baskets = [
      makeBasket({ basketId: 'bsk_1', availableCredits: 18, purchasedCredits: 20, consumedCredits: 2, expiresAt: '2027-02-01T00:00:00+07:00' }),
      makeBasket({ basketId: 'bsk_2', availableCredits: 20, purchasedCredits: 20, expiresAt: '2027-03-01T00:00:00+07:00' }),
      makeBasket({ basketId: 'bsk_3', availableCredits: 20, purchasedCredits: 20, expiresAt: '2027-04-01T00:00:00+07:00' }),
    ];
    const ctx = {
      classTypeId: 'ct_basic',
      classStart: '2027-01-15T10:00:00+07:00',
      now: new Date('2027-01-10T09:00:00+07:00'),
    };

    const alloc30 = allocateFEFO(baskets, 30, ctx);
    expect(alloc30.ok).toBe(true);
    expect(alloc30.allocations.reduce((s, a) => s + a.creditsAllocated, 0)).toBe(30);

    const alloc50 = allocateFEFO(baskets, 50, ctx);
    expect(alloc50.ok).toBe(true);
    expect(alloc50.allocations).toEqual([
      expect.objectContaining({ basketId: 'bsk_1', creditsAllocated: 18 }),
      expect.objectContaining({ basketId: 'bsk_2', creditsAllocated: 20 }),
      expect.objectContaining({ basketId: 'bsk_3', creditsAllocated: 12 }),
    ]);
  });
});

describe('Module 04 — Ledger Transition Matrix Contracts & Reversal/Expiry (AC19–AC25)', () => {
  it('follows Section 6 example: purchase 20 -> reserve 5 -> check-in 3 -> release valid 2', () => {
    const validNow = new Date('2027-01-10T10:00:00+07:00');
    const b0 = makeBasket({
      purchasedCredits: 20,
      availableCredits: 20,
      expiresAt: '2027-02-01T00:00:00+07:00',
    });

    const t1 = applyBasketTransition(b0, 'RESERVE', 5, validNow);
    expect(t1.nextBasket.availableCredits).toBe(15);
    expect(t1.nextBasket.reservedCredits).toBe(5);
    expect(t1.deltas).toEqual({
      deltaAvailable: -5,
      deltaReserved: 5,
      deltaConsumed: 0,
      deltaExpired: 0,
      deltaRevoked: 0,
    });

    const t2 = applyBasketTransition(t1.nextBasket, 'CHECK_IN', 3, validNow);
    expect(t2.nextBasket.availableCredits).toBe(15);
    expect(t2.nextBasket.reservedCredits).toBe(2);
    expect(t2.nextBasket.consumedCredits).toBe(3);

    const t3 = applyBasketTransition(t2.nextBasket, 'RELEASE_VALID', 2, validNow);
    expect(t3.nextBasket.availableCredits).toBe(17);
    expect(t3.nextBasket.reservedCredits).toBe(0);
    expect(t3.nextBasket.consumedCredits).toBe(3);
  });

  it('moves expired reserved credit to expired instead of available on RELEASE_EXPIRED (AC20, AC21)', () => {
    const afterExpiry = new Date('2027-02-01T00:00:00+07:00');
    const reservedBasket = makeBasket({
      purchasedCredits: 10,
      availableCredits: 8,
      reservedCredits: 2,
      expiresAt: '2027-02-01T00:00:00+07:00',
    });

    // Cannot RELEASE_VALID once expired
    expect(() => applyBasketTransition(reservedBasket, 'RELEASE_VALID', 1, afterExpiry)).toThrow();

    const relExp = applyBasketTransition(reservedBasket, 'RELEASE_EXPIRED', 2, afterExpiry);
    expect(relExp.nextBasket.availableCredits).toBe(8);
    expect(relExp.nextBasket.reservedCredits).toBe(0);
    expect(relExp.nextBasket.expiredCredits).toBe(2);
  });

  it('prevents duplicate CHECK_IN beyond reserved credits and supports NO_SHOW_FORFEIT (AC22, AC23)', () => {
    const now = new Date('2027-01-10T10:00:00+07:00');
    const b = makeBasket({
      purchasedCredits: 10,
      availableCredits: 9,
      reservedCredits: 1,
      expiresAt: '2027-02-01T00:00:00+07:00',
    });

    const checkedIn = applyBasketTransition(b, 'CHECK_IN', 1, now);
    expect(checkedIn.nextBasket.consumedCredits).toBe(1);
    expect(() => applyBasketTransition(checkedIn.nextBasket, 'CHECK_IN', 1, now)).toThrow();

    const forfeited = applyBasketTransition(b, 'NO_SHOW_FORFEIT', 1, now);
    expect(forfeited.nextBasket.reservedCredits).toBe(0);
    expect(forfeited.nextBasket.consumedCredits).toBe(1);
  });

  it('prevents duplicate EXPIRE after available reaches zero (AC19)', () => {
    const afterExpiry = new Date('2027-02-01T00:00:00+07:00');
    const b = makeBasket({
      purchasedCredits: 10,
      availableCredits: 4,
      consumedCredits: 6,
      expiresAt: '2027-02-01T00:00:00+07:00',
    });

    const expired = applyBasketTransition(b, 'EXPIRE', 4, afterExpiry);
    expect(expired.nextBasket.availableCredits).toBe(0);
    expect(expired.nextBasket.expiredCredits).toBe(4);
    expect(() => applyBasketTransition(expired.nextBasket, 'EXPIRE', 4, afterExpiry)).toThrow();
  });

  it('allows REVERSE_UNUSED only when completely untouched and rejects repeat or used reversals (AC24, AC25)', () => {
    const now = new Date('2027-01-05T10:00:00+07:00');
    const untouched = makeBasket({ purchasedCredits: 20, availableCredits: 20 });
    const reversed = applyBasketTransition(untouched, 'REVERSE_UNUSED', 20, now);
    expect(reversed.nextBasket.status).toBe('REVERSED');
    expect(reversed.nextBasket.availableCredits).toBe(0);
    expect(reversed.nextBasket.revokedCredits).toBe(20);

    // Reject duplicate reversal
    expect(() => applyBasketTransition(reversed.nextBasket, 'REVERSE_UNUSED', 20, now)).toThrow();

    // Reject reversal when basket has reserved/consumed/expired
    const used = makeBasket({ purchasedCredits: 20, availableCredits: 19, reservedCredits: 1 });
    expect(() => applyBasketTransition(used, 'REVERSE_UNUSED', 19, now)).toThrow();
  });
});

describe('Module 04 — Ledger Reconciliation Report (AC29)', () => {
  it('passes balanced basket matching PURCHASE + transitions and surfaces discrepancies without auto-fixing', () => {
    const basket = makeBasket({
      purchasedCredits: 20,
      availableCredits: 15,
      reservedCredits: 2,
      consumedCredits: 3,
    });
    const entries: CreditLedgerEntry[] = [
      makeLedgerEntry({ entryId: 'l1', eventType: 'PURCHASE', quantity: 20, deltaAvailable: 20 }),
      makeLedgerEntry({
        entryId: 'l2',
        eventType: 'RESERVE',
        quantity: 5,
        deltaAvailable: -5,
        deltaReserved: 5,
      }),
      makeLedgerEntry({
        entryId: 'l3',
        eventType: 'CHECK_IN',
        quantity: 3,
        deltaAvailable: 0,
        deltaReserved: -3,
        deltaConsumed: 3,
      }),
    ];

    const okReport = reconcileBasketWithLedger(basket, entries);
    expect(okReport.balancedInvariant).toBe(true);
    expect(okReport.ledgerMatchesBuckets).toBe(true);
    expect(okReport.purchaseLedgerMatchesPurchased).toBe(true);
    expect(okReport.discrepancies).toEqual([]);

    // Tampered basket should surface discrepancy without mutating original basket
    const tamperedBasket = makeBasket({
      purchasedCredits: 20,
      availableCredits: 16,
      reservedCredits: 2,
      consumedCredits: 2,
    });
    const badReport = reconcileBasketWithLedger(tamperedBasket, entries);
    expect(badReport.ledgerMatchesBuckets).toBe(false);
    expect(badReport.discrepancies.length).toBeGreaterThan(0);
    expect(tamperedBasket.availableCredits).toBe(16);
  });
});
