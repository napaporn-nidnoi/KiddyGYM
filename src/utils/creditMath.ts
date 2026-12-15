import type { Booking, Child, CreditBasket, GymClass } from '../types/domain';
import { calculateAgeAtDate } from './dateTime';

/**
 * Validates the core credit accounting invariant:
 * Total Purchased = Available + Reserved + Used + Expired
 */
export function isBasketBalanced(basket: CreditBasket): boolean {
  const { totalPurchased, available, reserved, used, expired } = basket;
  if (totalPurchased < 0 || available < 0 || reserved < 0 || used < 0 || expired < 0) {
    return false;
  }
  return totalPurchased === available + reserved + used + expired;
}

export function getBasketBalanceSummary(baskets: CreditBasket[]) {
  return baskets.reduce(
    (acc, b) => {
      acc.totalPurchased += b.totalPurchased;
      acc.available += b.available;
      acc.reserved += b.reserved;
      acc.used += b.used;
      acc.expired += b.expired;
      return acc;
    },
    { totalPurchased: 0, available: 0, reserved: 0, used: 0, expired: 0 }
  );
}

/**
 * First Expired, First Out (FEFO):
 * Orders credit baskets with earliest expiry date first.
 */
export function sortBasketsFEFO(baskets: CreditBasket[]): CreditBasket[] {
  return [...baskets].sort((a, b) => {
    const aHasAvailable = a.available > 0 ? 0 : 1;
    const bHasAvailable = b.available > 0 ? 0 : 1;
    if (aHasAvailable !== bHasAvailable) return aHasAvailable - bHasAvailable;
    return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
  });
}

export interface GroupBookingValidation {
  isValid: boolean;
  reasons: string[];
  requiredCredits: number;
  availableCreditsForCourse: number;
  remainingSeats: number;
  eligibleSelectedCount: number;
  ineligibleChildren: Array<{ childId: string; name: string; reason: string }>;
  fefoAllocationPreview: Array<{ basketId: string; batchLabel: string; willConsume: number }>;
}

export function validateGroupBookingAllOrNothing(params: {
  selectedChildIds: string[];
  gymClass: GymClass;
  children: Child[];
  baskets: CreditBasket[];
  existingBookings: Booking[];
}): GroupBookingValidation {
  const { selectedChildIds, gymClass, children, baskets, existingBookings } = params;
  const uniqueIds = Array.from(new Set(selectedChildIds));
  const requiredCredits = uniqueIds.length;
  const remainingSeats = Math.max(0, gymClass.capacity - gymClass.bookedCount);

  const matchingBaskets = sortBasketsFEFO(
    baskets.filter(
      (b) => b.courseTypeId === gymClass.courseTypeId || b.eligibleClassTypes.includes(gymClass.courseTypeId)
    )
  );
  const availableCreditsForCourse = matchingBaskets.reduce((sum, b) => sum + b.available, 0);

  const reasons: string[] = [];
  const ineligibleChildren: Array<{ childId: string; name: string; reason: string }> = [];

  if (gymClass.status !== 'Open') {
    reasons.push('คลาสนี้ปิดรับจองหรือที่นั่งเต็มแล้ว');
  }

  if (uniqueIds.length === 0) {
    reasons.push('กรุณาเลือกเด็กอย่างน้อย 1 คน');
  }

  if (uniqueIds.length > remainingSeats) {
    reasons.push(`ที่นั่งว่างไม่พอ (ต้องการ ${uniqueIds.length} ที่นั่ง แต่เหลือ ${remainingSeats} ที่นั่ง)`);
  }

  if (uniqueIds.length > availableCreditsForCourse) {
    reasons.push(
      `เครดิตในตะกร้าคอร์ส "${gymClass.courseName}" ไม่เพียงพอ (ต้องการ ${uniqueIds.length} ครั้ง แต่มีพร้อมใช้ ${availableCreditsForCourse} ครั้ง)`
    );
  }

  const activeBookingChildIds = new Set(
    existingBookings
      .filter((bk) => bk.classId === gymClass.id && bk.status === 'Booked')
      .map((bk) => bk.childId)
  );

  let eligibleSelectedCount = 0;
  for (const childId of uniqueIds) {
    const child = children.find((c) => c.id === childId);
    if (!child) {
      ineligibleChildren.push({ childId, name: childId, reason: 'ไม่พบข้อมูลเด็กในระบบ' });
      continue;
    }
    const ageAtClass = calculateAgeAtDate(child.dateOfBirth, gymClass.startAt);
    if (ageAtClass < gymClass.minAge || ageAtClass > gymClass.maxAge) {
      ineligibleChildren.push({
        childId,
        name: `${child.nickname} (${child.firstName})`,
        reason: `อายุ ณ วันเรียน ${ageAtClass} ปี (คลาสรับ ${gymClass.minAge}–${gymClass.maxAge} ปี)`,
      });
      continue;
    }
    if (activeBookingChildIds.has(childId)) {
      ineligibleChildren.push({
        childId,
        name: `${child.nickname} (${child.firstName})`,
        reason: 'มีรายการจองคลาสนี้แล้ว',
      });
      continue;
    }
    eligibleSelectedCount += 1;
  }

  if (ineligibleChildren.length > 0) {
    reasons.push(`มีเด็ก ${ineligibleChildren.length} คนที่ยังไม่เข้าเงื่อนไข (ระบบจองแบบ All or Nothing)`);
  }

  // FEFO preview allocation
  const fefoAllocationPreview: Array<{ basketId: string; batchLabel: string; willConsume: number }> = [];
  let remainingToAllocate = requiredCredits;
  for (const basket of matchingBaskets) {
    if (remainingToAllocate <= 0) break;
    if (basket.available <= 0) continue;
    const take = Math.min(basket.available, remainingToAllocate);
    fefoAllocationPreview.push({
      basketId: basket.id,
      batchLabel: basket.batchLabel,
      willConsume: take,
    });
    remainingToAllocate -= take;
  }

  return {
    isValid: reasons.length === 0 && uniqueIds.length > 0,
    reasons,
    requiredCredits,
    availableCreditsForCourse,
    remainingSeats,
    eligibleSelectedCount,
    ineligibleChildren,
    fefoAllocationPreview,
  };
}

// ============================================================================
// Module 04 — Payment & Credit Management Pure Accounting Engine
// ============================================================================

import type {
  CourseCreditGroup,
  CreditBasketRecord,
  CreditBasketStatus,
  CreditLedgerEntry,
  CreditSummary,
  LedgerEventType,
  ReconciliationReport,
} from '../types/credit';
import {
  isExpiredAt,
  isExpiringSoon,
  isWithinValidityWindow,
} from './expiryCalculator';

export function assertInvariant(basket: CreditBasketRecord): void {
  const buckets = [
    basket.purchasedCredits,
    basket.availableCredits,
    basket.reservedCredits,
    basket.consumedCredits,
    basket.expiredCredits,
    basket.revokedCredits,
  ];
  for (const value of buckets) {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(
        `ตะกร้า ${basket.basketId} มีจำนวนเครดิตที่ไม่เป็นจำนวนเต็มไม่ติดลบ`
      );
    }
  }
  if (basket.purchasedCredits <= 0) {
    throw new Error(`ตะกร้า ${basket.basketId} ต้องมี purchasedCredits > 0`);
  }
  const sum =
    basket.availableCredits +
    basket.reservedCredits +
    basket.consumedCredits +
    basket.expiredCredits +
    basket.revokedCredits;
  if (basket.purchasedCredits !== sum) {
    throw new Error(
      `สมการเครดิตไม่สมดุลใน ${basket.basketId}: purchased (${basket.purchasedCredits}) != sum (${sum})`
    );
  }
}

export function isCreditBasketBalanced(basket: CreditBasketRecord): boolean {
  try {
    assertInvariant(basket);
    return true;
  } catch {
    return false;
  }
}

/**
 * Summarizes live credit baskets without double-counting expired credits:
 * - effectiveAvailable counts only ACTIVE baskets currently inside [validFrom, expiresAt)
 * - pendingExpiryDerived tracks availableCredits on ACTIVE baskets where now >= expiresAt (not yet reconciled)
 * - totalExpiredEffective = persistedExpired + pendingExpiryDerived
 */
export function summarizeCredits(
  baskets: CreditBasketRecord[],
  now: Date = new Date()
): CreditSummary {
  const summary: CreditSummary = {
    totalPurchased: 0,
    effectiveAvailable: 0,
    persistedAvailable: 0,
    reserved: 0,
    consumed: 0,
    persistedExpired: 0,
    pendingExpiryDerived: 0,
    totalExpiredEffective: 0,
    revoked: 0,
    expiringSoonCredits: 0,
    expiringSoonBasketCount: 0,
    activeBasketCount: 0,
  };

  for (const basket of baskets) {
    summary.totalPurchased += basket.purchasedCredits;
    summary.reserved += basket.reservedCredits;
    summary.consumed += basket.consumedCredits;
    summary.persistedExpired += basket.expiredCredits;
    summary.revoked += basket.revokedCredits;

    if (basket.status === 'ACTIVE') {
      summary.activeBasketCount += 1;
      summary.persistedAvailable += basket.availableCredits;

      if (isExpiredAt(basket.expiresAt, now)) {
        summary.pendingExpiryDerived += basket.availableCredits;
      } else if (isWithinValidityWindow(now, basket.validFrom, basket.expiresAt)) {
        summary.effectiveAvailable += basket.availableCredits;
        if (isExpiringSoon(basket, now, 7)) {
          summary.expiringSoonCredits += basket.availableCredits;
          summary.expiringSoonBasketCount += 1;
        }
      }
    }
  }

  summary.totalExpiredEffective = summary.persistedExpired + summary.pendingExpiryDerived;
  return summary;
}

export function groupBasketsByCourse(
  baskets: CreditBasketRecord[],
  now: Date = new Date()
): CourseCreditGroup[] {
  const byCourse = new Map<string, CreditBasketRecord[]>();
  for (const basket of baskets) {
    const arr = byCourse.get(basket.courseId) ?? [];
    arr.push(basket);
    byCourse.set(basket.courseId, arr);
  }

  const groups: CourseCreditGroup[] = [];
  for (const [courseId, groupBaskets] of byCourse.entries()) {
    const sorted = [...groupBaskets].sort(
      (a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()
    );
    const first = sorted[0];
    const summary = summarizeCredits(sorted, now);
    const activeFuture = sorted.find(
      (b) =>
        b.status === 'ACTIVE' &&
        b.availableCredits > 0 &&
        !isExpiredAt(b.expiresAt, now)
    );

    groups.push({
      courseId,
      courseName: first.courseSnapshot.courseName,
      accessType: first.courseSnapshot.accessType,
      allowedClassTypeIds: first.courseSnapshot.allowedClassTypeIds,
      baskets: sorted,
      summary,
      earliestExpiryAt: activeFuture?.expiresAt ?? null,
    });
  }

  return groups.sort((a, b) => {
    if (a.summary.effectiveAvailable !== b.summary.effectiveAvailable) {
      return b.summary.effectiveAvailable - a.summary.effectiveAvailable;
    }
    return a.courseName.localeCompare(b.courseName, 'th');
  });
}

export interface TransitionContractOutput {
  nextBasket: CreditBasketRecord;
  deltas: {
    deltaAvailable: number;
    deltaReserved: number;
    deltaConsumed: number;
    deltaExpired: number;
    deltaRevoked: number;
  };
}

/**
 * Pure transition contract enforcing Section 6 Ledger Matrix.
 * Used in Module 04 for PURCHASE, EXPIRE, REVERSE_UNUSED and as contract verification
 * for Module 05/06 transitions (RESERVE, CHECK_IN, RELEASE_VALID, RELEASE_EXPIRED, NO_SHOW_FORFEIT).
 */
export function applyBasketTransition(
  basket: CreditBasketRecord,
  eventType: LedgerEventType,
  quantity: number,
  now: Date = new Date()
): TransitionContractOutput {
  assertInvariant(basket);

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('จำนวนเครดิตที่เปลี่ยนแปลงต้องเป็นจำนวนเต็มบวก');
  }
  if (basket.status !== 'ACTIVE') {
    throw new Error(`ตะกร้า ${basket.basketId} ไม่อยู่ในสถานะ ACTIVE`);
  }

  let deltaAvailable = 0;
  let deltaReserved = 0;
  let deltaConsumed = 0;
  let deltaExpired = 0;
  let deltaRevoked = 0;
  let nextStatus: CreditBasketStatus = basket.status;

  switch (eventType) {
    case 'PURCHASE': {
      throw new Error('PURCHASE ใช้สำหรับสร้างตะกร้าใหม่เท่านั้น ไม่สามารถเติมลงตะกร้าเดิมได้');
    }
    case 'RESERVE': {
      if (isExpiredAt(basket.expiresAt, now)) {
        throw new Error('ไม่สามารถจองจากตะกร้าที่หมดอายุแล้ว');
      }
      if (basket.availableCredits < quantity) {
        throw new Error('เครดิตพร้อมใช้ไม่พอสำหรับการจอง');
      }
      deltaAvailable = -quantity;
      deltaReserved = quantity;
      break;
    }
    case 'CHECK_IN': {
      if (basket.reservedCredits < quantity) {
        throw new Error('ไม่มีเครดิตที่จองไว้เพียงพอสำหรับเช็คชื่อเข้าเรียน');
      }
      deltaReserved = -quantity;
      deltaConsumed = quantity;
      break;
    }
    case 'RELEASE_VALID': {
      if (isExpiredAt(basket.expiresAt, now)) {
        throw new Error('ตะกร้าหมดอายุแล้ว กรุณาใช้ RELEASE_EXPIRED');
      }
      if (basket.reservedCredits < quantity) {
        throw new Error('ไม่มีเครดิตที่จองไว้เพียงพอสำหรับคืนกลับพร้อมใช้');
      }
      deltaAvailable = quantity;
      deltaReserved = -quantity;
      break;
    }
    case 'RELEASE_EXPIRED': {
      if (!isExpiredAt(basket.expiresAt, now)) {
        throw new Error('ตะกร้ายังไม่หมดอายุ ต้องคืนกลับ available ด้วย RELEASE_VALID');
      }
      if (basket.reservedCredits < quantity) {
        throw new Error('ไม่มีเครดิตที่จองไว้เพียงพอสำหรับย้ายเป็นหมดอายุ');
      }
      deltaReserved = -quantity;
      deltaExpired = quantity;
      break;
    }
    case 'NO_SHOW_FORFEIT': {
      if (basket.reservedCredits < quantity) {
        throw new Error('ไม่มีเครดิตที่จองไว้เพียงพอสำหรับตัดสิทธิ์กรณีขาดเรียน');
      }
      deltaReserved = -quantity;
      deltaConsumed = quantity;
      break;
    }
    case 'EXPIRE': {
      if (!isExpiredAt(basket.expiresAt, now)) {
        throw new Error('ยังไม่ถึงเวลาหมดอายุของตะกร้า');
      }
      if (basket.availableCredits < quantity) {
        throw new Error('ยอดพร้อมใช้ไม่พอสำหรับบันทึกหมดอายุ');
      }
      deltaAvailable = -quantity;
      deltaExpired = quantity;
      break;
    }
    case 'REVERSE_UNUSED': {
      if (
        basket.reservedCredits > 0 ||
        basket.consumedCredits > 0 ||
        basket.expiredCredits > 0 ||
        basket.revokedCredits > 0 ||
        basket.availableCredits !== basket.purchasedCredits ||
        quantity !== basket.availableCredits
      ) {
        throw new Error('ไม่สามารถยกเลิกย้อนกลับได้ เนื่องจากตะกร้ามีการใช้งาน จอง หรือหมดอายุแล้ว');
      }
      deltaAvailable = -quantity;
      deltaRevoked = quantity;
      nextStatus = 'REVERSED';
      break;
    }
  }

  const nextBasket: CreditBasketRecord = {
    ...basket,
    availableCredits: basket.availableCredits + deltaAvailable,
    reservedCredits: basket.reservedCredits + deltaReserved,
    consumedCredits: basket.consumedCredits + deltaConsumed,
    expiredCredits: basket.expiredCredits + deltaExpired,
    revokedCredits: basket.revokedCredits + deltaRevoked,
    status: nextStatus,
    updatedAt: now.toISOString(),
  };

  assertInvariant(nextBasket);

  return {
    nextBasket,
    deltas: {
      deltaAvailable,
      deltaReserved,
      deltaConsumed,
      deltaExpired,
      deltaRevoked,
    },
  };
}

/**
 * Reconciles a basket's persisted buckets against all ledger entries referencing it.
 * Never mutates or auto-fixes data; surfaces exact discrepancies for Admin audit.
 */
export function reconcileBasketWithLedger(
  basket: CreditBasketRecord,
  entries: CreditLedgerEntry[]
): ReconciliationReport {
  const scoped = entries.filter((e) => e.basketId === basket.basketId);
  const balancedInvariant = isCreditBasketBalanced(basket);

  let purchaseTotal = 0;
  let available = 0;
  let reserved = 0;
  let consumed = 0;
  let expired = 0;
  let revoked = 0;

  for (const entry of scoped) {
    if (entry.eventType === 'PURCHASE') {
      purchaseTotal += entry.quantity;
    }
    available += entry.deltaAvailable;
    reserved += entry.deltaReserved;
    consumed += entry.deltaConsumed;
    expired += entry.deltaExpired;
    revoked += entry.deltaRevoked;
  }

  const purchaseLedgerMatchesPurchased = purchaseTotal === basket.purchasedCredits;
  const ledgerMatchesBuckets =
    available === basket.availableCredits &&
    reserved === basket.reservedCredits &&
    consumed === basket.consumedCredits &&
    expired === basket.expiredCredits &&
    revoked === basket.revokedCredits;

  const discrepancies: string[] = [];
  if (!balancedInvariant) {
    discrepancies.push('สมการสมดุลภายในตะกร้าไม่ตรงตามยอดที่ซื้อ');
  }
  if (!purchaseLedgerMatchesPurchased) {
    discrepancies.push(
      `ผลรวม PURCHASE ใน Ledger (${purchaseTotal}) ไม่ตรงกับ purchasedCredits (${basket.purchasedCredits})`
    );
  }
  if (available !== basket.availableCredits) {
    discrepancies.push(
      `ยอดพร้อมใช้ใน Ledger (${available}) ไม่ตรงกับตะกร้า (${basket.availableCredits})`
    );
  }
  if (reserved !== basket.reservedCredits) {
    discrepancies.push(
      `ยอดจองไว้ใน Ledger (${reserved}) ไม่ตรงกับตะกร้า (${basket.reservedCredits})`
    );
  }
  if (consumed !== basket.consumedCredits) {
    discrepancies.push(
      `ยอดใช้แล้วใน Ledger (${consumed}) ไม่ตรงกับตะกร้า (${basket.consumedCredits})`
    );
  }
  if (expired !== basket.expiredCredits) {
    discrepancies.push(
      `ยอดหมดอายุใน Ledger (${expired}) ไม่ตรงกับตะกร้า (${basket.expiredCredits})`
    );
  }
  if (revoked !== basket.revokedCredits) {
    discrepancies.push(
      `ยอดถูกยกเลิกใน Ledger (${revoked}) ไม่ตรงกับตะกร้า (${basket.revokedCredits})`
    );
  }

  return {
    basketId: basket.basketId,
    parentId: basket.parentId,
    courseName: basket.courseSnapshot.courseName,
    balancedInvariant,
    ledgerMatchesBuckets,
    purchaseLedgerMatchesPurchased,
    expectedFromLedger: {
      purchased: purchaseTotal,
      available,
      reserved,
      consumed,
      expired,
      revoked,
    },
    actualBuckets: {
      purchased: basket.purchasedCredits,
      available: basket.availableCredits,
      reserved: basket.reservedCredits,
      consumed: basket.consumedCredits,
      expired: basket.expiredCredits,
      revoked: basket.revokedCredits,
    },
    discrepancies,
  };
}

