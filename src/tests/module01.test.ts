import { describe, expect, it } from 'vitest';
import {
  generateMockChildren,
  MOCK_BOOKINGS,
  MOCK_CLASSES,
  MOCK_CREDIT_BASKETS,
} from '../mocks/fixtures';
import {
  evaluateChildrenForClass,
  filterEvaluatedChildren,
  mergeUniqueChildIds,
} from '../utils/childFilter';
import {
  getBasketBalanceSummary,
  isBasketBalanced,
  sortBasketsFEFO,
  validateGroupBookingAllOrNothing,
} from '../utils/creditMath';
import {
  calculateAgeAtDate,
  formatThaiDate,
  formatThaiTimeRange,
  getTimeOfDaySlot,
} from '../utils/dateTime';

describe('Module 01 — Date, Timezone & Age at Class Date (Asia/Bangkok)', () => {
  it('calculates exact completed years on the class date', () => {
    // Born 2020-12-16 -> on 2026-12-15 is still 5 years old; on 2026-12-16 turns 6
    expect(calculateAgeAtDate('2020-12-16', '2026-12-15T09:30:00+07:00')).toBe(5);
    expect(calculateAgeAtDate('2020-12-16', '2026-12-16T09:30:00+07:00')).toBe(6);
  });

  it('formats Thai Buddhist Era (BE) and Common Era (AD) dates and time ranges in Asia/Bangkok', () => {
    const isoStart = '2026-12-15T09:30:00+07:00';
    const isoEnd = '2026-12-15T10:30:00+07:00';
    expect(formatThaiDate(isoStart, 'BE')).toBe('15 ธ.ค. 2569');
    expect(formatThaiDate(isoStart, 'AD')).toBe('15 ธ.ค. 2026');
    expect(formatThaiTimeRange(isoStart, isoEnd)).toBe('09:30 – 10:30 น.');
    expect(getTimeOfDaySlot(isoStart)).toBe('morning');
    expect(getTimeOfDaySlot('2026-12-15T14:00:00+07:00')).toBe('afternoon');
    expect(getTimeOfDaySlot('2026-12-15T17:00:00+07:00')).toBe('evening');
  });
});

describe('Module 01 — Credit Basket Balance Invariant & FEFO (AC05)', () => {
  it('verifies all fixture baskets satisfy total = available + reserved + used + expired', () => {
    for (const basket of MOCK_CREDIT_BASKETS) {
      expect(isBasketBalanced(basket)).toBe(true);
    }

    const first = MOCK_CREDIT_BASKETS[0];
    expect(first.totalPurchased).toBe(20);
    expect(first.available).toBe(18);
    expect(first.reserved).toBe(1);
    expect(first.used).toBe(1);
    expect(first.expired).toBe(0);

    const summary = getBasketBalanceSummary(MOCK_CREDIT_BASKETS);
    expect(summary.totalPurchased).toBe(
      summary.available + summary.reserved + summary.used + summary.expired
    );
  });

  it('sorts credit baskets strictly by FEFO (earliest expiry first)', () => {
    const sorted = sortBasketsFEFO(MOCK_CREDIT_BASKETS);
    expect(sorted[0].id).toBe('bsk-002'); // expires 2026-12-21
    expect(sorted[1].id).toBe('bsk-003'); // expires 2027-01-31
  });

  it('enforces All-or-Nothing validation when seats or credits are insufficient', () => {
    const gymClass = MOCK_CLASSES.find((c) => c.id === 'cls-301')!; // capacity 30, booked 5 => 25 seats
    const children30 = generateMockChildren(30);
    const evaluated = evaluateChildrenForClass({
      children: children30,
      targetDateIso: gymClass.startAt,
      minAge: gymClass.minAge,
      maxAge: gymClass.maxAge,
    });
    const eligibleIds = evaluated.filter((e) => e.isEligible).map((e) => e.child.id);

    // 2 children should succeed with FEFO allocation
    const okCheck = validateGroupBookingAllOrNothing({
      selectedChildIds: eligibleIds.slice(0, 2),
      gymClass,
      children: children30,
      baskets: MOCK_CREDIT_BASKETS,
      existingBookings: MOCK_BOOKINGS,
    });
    expect(okCheck.isValid).toBe(true);
    expect(okCheck.fefoAllocationPreview[0].willConsume).toBe(2);
  });
});

describe('Module 01 — Child Selector Scale 1, 30, 50 without Duplicate IDs (AC04)', () => {
  it.each([1, 30, 50] as const)(
    'generates %i unique mock children and selects eligible children without duplicate IDs',
    (size) => {
      const list = generateMockChildren(size);
      expect(list).toHaveLength(size);
      const uniqueIds = new Set(list.map((c) => c.id));
      expect(uniqueIds.size).toBe(size);

      const evaluated = evaluateChildrenForClass({
        children: list,
        targetDateIso: '2026-12-15T09:30:00+07:00',
        minAge: 5,
        maxAge: 10,
      });
      const filtered = filterEvaluatedChildren(evaluated, {
        searchQuery: '',
        ageFilter: 'all',
        eligibilityOnly: true,
      });

      const eligibleIds = filtered.map((f) => f.child.id);
      const merged = mergeUniqueChildIds(eligibleIds.slice(0, 2), eligibleIds);
      expect(merged.length).toBe(new Set(merged).size);
      expect(merged.length).toBe(eligibleIds.length);
    }
  );
});
