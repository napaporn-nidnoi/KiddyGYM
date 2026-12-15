import type { BookingRecord } from '../types/booking';
import type { CreditBasketRecord, CreditLedgerEntry, ReconciliationReport } from '../types/credit';
import type { ClassScheduleRecord } from '../types/masterData';
import { reconcileBasketWithLedger } from './creditMath';

export interface ClassSeatReconciliationItem {
  classId: string;
  className: string;
  classDate: string;
  status: ClassScheduleRecord['status'];
  recordedBookedCount: number;
  computedNonCancelledBookings: number;
  maxCapacity: number;
  withinCapacity: boolean;
  seatCountMatches: boolean;
  duplicateActiveChildIds: string[];
  discrepancies: string[];
}

export interface BasketAllocationReconciliationItem {
  basketId: string;
  recordedReservedCredits: number;
  allocatedReservedCredits: number;
  matches: boolean;
}

export interface SystemReconciliationSummary {
  checkedAt: string;
  isFullyBalanced: boolean;
  totalBasketsChecked: number;
  totalClassesChecked: number;
  totalBookingsChecked: number;
  basketReports: ReconciliationReport[];
  unbalancedBaskets: ReconciliationReport[];
  reservationAllocations: BasketAllocationReconciliationItem[];
  reservationMismatchCount: number;
  checkInLedgerTotal: number;
  completedBookingCount: number;
  checkInMatchesCompleted: boolean;
  noShowForfeitLedgerTotal: number;
  forfeitedBookingCount: number;
  noShowForfeitMatches: boolean;
  classSeatReports: ClassSeatReconciliationItem[];
  classSeatMismatchCount: number;
  duplicateActiveBookingCount: number;
}

/**
 * Pure non-mutating system reconciliation check per Blueprint Module 07 Section 7.
 * Compares baskets, creditLedger, bookings allocations, CHECK_IN vs COMPLETED,
 * NO_SHOW_FORFEIT vs ABSENT_FORFEITED, class bookedCount, maxCapacity, and active uniqueness.
 */
export function reconcileSystemState(params: {
  baskets: CreditBasketRecord[];
  ledgerEntries: CreditLedgerEntry[];
  bookings: BookingRecord[];
  classes: ClassScheduleRecord[];
}): SystemReconciliationSummary {
  const { baskets, ledgerEntries, bookings, classes } = params;

  const basketReports = baskets.map((basket) =>
    reconcileBasketWithLedger(basket, ledgerEntries)
  );
  const unbalancedBaskets = basketReports.filter(
    (r) => !r.balancedInvariant || !r.ledgerMatchesBuckets || !r.purchaseLedgerMatchesPurchased
  );

  // Active reservations: BOOKED + ABSENT_PENDING still hold reservedCredits in source baskets
  const reservedByBasket = new Map<string, number>();
  for (const booking of bookings) {
    if (booking.status === 'BOOKED' || booking.status === 'ABSENT_PENDING') {
      const alloc = booking.allocation;
      if (alloc?.basketId) {
        reservedByBasket.set(
          alloc.basketId,
          (reservedByBasket.get(alloc.basketId) ?? 0) + alloc.quantity
        );
      }
    }
  }

  const reservationAllocations: BasketAllocationReconciliationItem[] = baskets.map((basket) => {
    const allocated = reservedByBasket.get(basket.basketId) ?? 0;
    return {
      basketId: basket.basketId,
      recordedReservedCredits: basket.reservedCredits,
      allocatedReservedCredits: allocated,
      matches: basket.reservedCredits === allocated,
    };
  });
  const reservationMismatchCount = reservationAllocations.filter((r) => !r.matches).length;

  // CHECK_IN vs COMPLETED
  const checkInLedgerTotal = ledgerEntries
    .filter((e) => e.eventType === 'CHECK_IN')
    .reduce((sum, e) => sum + e.quantity, 0);
  const completedBookingCount = bookings.filter((b) => b.status === 'COMPLETED').length;
  const checkInMatchesCompleted = checkInLedgerTotal === completedBookingCount;

  // NO_SHOW_FORFEIT vs ABSENT_FORFEITED (kept separate from attendance KPI)
  const noShowForfeitLedgerTotal = ledgerEntries
    .filter((e) => e.eventType === 'NO_SHOW_FORFEIT')
    .reduce((sum, e) => sum + e.quantity, 0);
  const forfeitedBookingCount = bookings.filter((b) => b.status === 'ABSENT_FORFEITED').length;
  const noShowForfeitMatches = noShowForfeitLedgerTotal === forfeitedBookingCount;

  // Class bookedCount vs non-CANCELLED bookings (Module 05/06 lifecycle)
  const classSeatReports: ClassSeatReconciliationItem[] = classes.map((cls) => {
    const classBookings = bookings.filter((b) => b.classId === cls.classId);
    const nonCancelled = classBookings.filter((b) => b.status !== 'CANCELLED');
    const activeBooked = classBookings.filter((b) => b.status === 'BOOKED');

    const seenChildren = new Set<string>();
    const duplicateActiveChildIds: string[] = [];
    for (const b of activeBooked) {
      if (seenChildren.has(b.childId)) {
        duplicateActiveChildIds.push(b.childId);
      }
      seenChildren.add(b.childId);
    }

    const withinCapacity = cls.bookedCount >= 0 && cls.bookedCount <= cls.maxCapacity;
    const seatCountMatches = cls.bookedCount === nonCancelled.length;
    const discrepancies: string[] = [];
    if (!withinCapacity) {
      discrepancies.push(
        `bookedCount (${cls.bookedCount}) เกินช่วงความจุ 0..${cls.maxCapacity}`
      );
    }
    if (!seatCountMatches) {
      discrepancies.push(
        `bookedCount ในคลาส (${cls.bookedCount}) ไม่ตรงกับจำนวนการจองที่ไม่ถูกยกเลิก (${nonCancelled.length})`
      );
    }
    if (duplicateActiveChildIds.length > 0) {
      discrepancies.push(
        `พบการจอง BOOKED ซ้ำสำหรับเด็ก ${duplicateActiveChildIds.join(', ')}`
      );
    }

    return {
      classId: cls.classId,
      className: cls.className,
      classDate: cls.classDate,
      status: cls.status,
      recordedBookedCount: cls.bookedCount,
      computedNonCancelledBookings: nonCancelled.length,
      maxCapacity: cls.maxCapacity,
      withinCapacity,
      seatCountMatches,
      duplicateActiveChildIds,
      discrepancies,
    };
  });

  const classSeatMismatchCount = classSeatReports.filter((c) => c.discrepancies.length > 0).length;
  const duplicateActiveBookingCount = classSeatReports.reduce(
    (sum, c) => sum + c.duplicateActiveChildIds.length,
    0
  );

  const isFullyBalanced =
    unbalancedBaskets.length === 0 &&
    reservationMismatchCount === 0 &&
    checkInMatchesCompleted &&
    noShowForfeitMatches &&
    classSeatMismatchCount === 0 &&
    duplicateActiveBookingCount === 0;

  return {
    checkedAt: new Date().toISOString(),
    isFullyBalanced,
    totalBasketsChecked: baskets.length,
    totalClassesChecked: classes.length,
    totalBookingsChecked: bookings.length,
    basketReports,
    unbalancedBaskets,
    reservationAllocations,
    reservationMismatchCount,
    checkInLedgerTotal,
    completedBookingCount,
    checkInMatchesCompleted,
    noShowForfeitLedgerTotal,
    forfeitedBookingCount,
    noShowForfeitMatches,
    classSeatReports,
    classSeatMismatchCount,
    duplicateActiveBookingCount,
  };
}
