import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { searchStaticApprovedFaq } from '../../services/aiService';
import type { BookingRecord } from '../../types/booking';
import type { CreditBasketRecord, CreditLedgerEntry } from '../../types/credit';
import type { ClassScheduleRecord } from '../../types/masterData';
import { reconcileSystemState } from '../../utils/reconciliation';

function makeBasket(overrides?: Partial<CreditBasketRecord>): CreditBasketRecord {
  return {
    basketId: 'bsk_1',
    parentId: 'p_1',
    paymentId: 'pay_1',
    courseId: 'crs_1',
    courseSnapshot: {
      courseName: 'Gymnastics 10',
      creditAmount: 10,
      priceSatang: 500000,
      validityDays: 90,
      accessType: 'ALL_CLASSES',
      allowedClassTypeIds: [],
    },
    purchasedCredits: 10,
    availableCredits: 5,
    reservedCredits: 2,
    consumedCredits: 3,
    expiredCredits: 0,
    revokedCredits: 0,
    validFrom: '2026-12-01T00:00:00.000Z',
    expiresAt: '2027-03-01T00:00:00.000Z',
    status: 'ACTIVE',
    operationId: 'op_pay_1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

function makeClass(overrides?: Partial<ClassScheduleRecord>): ClassScheduleRecord {
  return {
    classId: 'cls_1',
    classTypeId: 'ct_1',
    className: 'Kids Tumbling',
    description: 'Basic gymnastics',
    minAge: 5,
    maxAge: 10,
    classDate: '2026-12-20',
    startAt: '2026-12-20T03:00:00.000Z',
    endAt: '2026-12-20T04:00:00.000Z',
    maxCapacity: 10,
    bookedCount: 5,
    instructor: 'Coach Mint',
    location: 'Studio A',
    status: 'OPEN',
    createdBy: 'admin_1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

function makeBooking(
  bookingId: string,
  childId: string,
  status: BookingRecord['status']
): BookingRecord {
  return {
    bookingId,
    parentId: 'p_1',
    childId,
    classId: 'cls_1',
    groupId: 'grp_1',
    allocation: {
      basketId: 'bsk_1',
      paymentId: 'pay_1',
      courseId: 'crs_1',
      courseName: 'Gymnastics 10',
      expiresAt: '2027-03-01T00:00:00.000Z',
      quantity: 1,
    },
    classSnapshot: {
      className: 'Kids Tumbling',
      classTypeId: 'ct_1',
      classDate: '2026-12-20',
      startAt: '2026-12-20T03:00:00.000Z',
      endAt: '2026-12-20T04:00:00.000Z',
      instructor: 'Coach Mint',
      location: 'Studio A',
    },
    childSnapshot: {
      firstName: 'เด็ก',
      lastName: 'ดี',
      nickname: childId,
      dateOfBirth: '2019-05-01',
    },
    status,
    bookedAt: '2026-12-10T00:00:00.000Z',
    bookedBy: 'uid_p1',
    updatedAt: '2026-12-10T00:00:00.000Z',
    operationId: 'op_bkg_1',
  };
}

function makeLedger(
  entryId: string,
  eventType: CreditLedgerEntry['eventType'],
  quantity: number,
  deltas: Partial<
    Pick<
      CreditLedgerEntry,
      'deltaAvailable' | 'deltaReserved' | 'deltaConsumed' | 'deltaExpired' | 'deltaRevoked'
    >
  >
): CreditLedgerEntry {
  return {
    entryId,
    operationId: `op_${entryId}`,
    parentId: 'p_1',
    basketId: 'bsk_1',
    eventType,
    quantity,
    deltaAvailable: deltas.deltaAvailable ?? 0,
    deltaReserved: deltas.deltaReserved ?? 0,
    deltaConsumed: deltas.deltaConsumed ?? 0,
    deltaExpired: deltas.deltaExpired ?? 0,
    deltaRevoked: deltas.deltaRevoked ?? 0,
    actorUid: 'admin_1',
    reasonCode: 'TEST_FIXTURE',
    createdAt: '2026-12-10T00:00:00.000Z',
  };
}

describe('Module 07 — Full Reconciliation & Client Bundle Safeguards', () => {
  it('R19: verifies full credit, ledger, reservation allocation, and class bookedCount reconciliation', () => {
    const basket = makeBasket();
    const cls = makeClass({ bookedCount: 5 });
    // 2 BOOKED + 0 ABSENT_PENDING = 2 reserved; 2 COMPLETED + 1 ABSENT_FORFEITED = 3 consumed; 1 CANCELLED (seat released)
    const bookings: BookingRecord[] = [
      makeBooking('b_1', 'c_1', 'BOOKED'),
      makeBooking('b_2', 'c_2', 'BOOKED'),
      makeBooking('b_3', 'c_3', 'COMPLETED'),
      makeBooking('b_4', 'c_4', 'COMPLETED'),
      makeBooking('b_5', 'c_5', 'ABSENT_FORFEITED'),
      makeBooking('b_6', 'c_6', 'CANCELLED'),
    ];
    const ledgerEntries: CreditLedgerEntry[] = [
      makeLedger('l_1', 'PURCHASE', 10, { deltaAvailable: 10 }),
      makeLedger('l_2', 'RESERVE', 6, { deltaAvailable: -6, deltaReserved: 6 }),
      makeLedger('l_3', 'RELEASE_VALID', 1, { deltaAvailable: 1, deltaReserved: -1 }),
      makeLedger('l_4', 'CHECK_IN', 2, { deltaReserved: -2, deltaConsumed: 2 }),
      makeLedger('l_5', 'NO_SHOW_FORFEIT', 1, { deltaReserved: -1, deltaConsumed: 1 }),
    ];

    const report = reconcileSystemState({
      baskets: [basket],
      ledgerEntries,
      bookings,
      classes: [cls],
    });

    expect(report.isFullyBalanced).toBe(true);
    expect(report.unbalancedBaskets).toHaveLength(0);
    expect(report.reservationMismatchCount).toBe(0);
    expect(report.checkInMatchesCompleted).toBe(true);
    expect(report.noShowForfeitMatches).toBe(true);
    expect(report.classSeatMismatchCount).toBe(0);
    expect(report.duplicateActiveBookingCount).toBe(0);
  });

  it('R19: detects seat drift, duplicate active booking, and reserved mismatch without mutating', () => {
    const basket = makeBasket({ reservedCredits: 3 });
    const cls = makeClass({ bookedCount: 1 });
    const bookings: BookingRecord[] = [
      makeBooking('b_1', 'c_1', 'BOOKED'),
      makeBooking('b_2', 'c_1', 'BOOKED'),
    ];
    const ledgerEntries: CreditLedgerEntry[] = [
      makeLedger('l_1', 'PURCHASE', 10, { deltaAvailable: 10 }),
      makeLedger('l_2', 'RESERVE', 5, { deltaAvailable: -5, deltaReserved: 5 }),
      makeLedger('l_3', 'CHECK_IN', 2, { deltaReserved: -2, deltaConsumed: 2 }),
    ];

    const report = reconcileSystemState({
      baskets: [basket],
      ledgerEntries,
      bookings,
      classes: [cls],
    });

    expect(report.isFullyBalanced).toBe(false);
    expect(report.reservationMismatchCount).toBe(1);
    expect(report.classSeatMismatchCount).toBe(1);
    expect(report.duplicateActiveBookingCount).toBe(1);
  });

  it('R30: static approved FAQ search continues working when AI Live is disabled', () => {
    const match = searchStaticApprovedFaq('ดูเครดิตที่ไหน', 'parent');
    expect(match?.id).toBe('FAQ-03');
    expect(match?.recommendedRoutes).toContain('/parent/credits');
  });

  it('R24: client src/ files never import netlify/functions or embed secret key names/values', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'tests') continue;
          walk(full);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          files.push(full);
        }
      }
    }

    walk(srcRoot);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/from\s+['"][^'"]*netlify\/functions/);
      expect(content).not.toMatch(/import\s*\([^)]*netlify\/functions/);
      expect(content).not.toContain('BU_AI_API_KEY');
      expect(content).not.toContain('VITE_BU_AI');
    }
  });
});
