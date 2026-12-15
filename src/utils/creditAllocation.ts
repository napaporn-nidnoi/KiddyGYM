import type {
  BasketEligibilityResult,
  CreditBasketRecord,
  FefoAllocationItem,
  FefoAllocationResult,
} from '../types/credit';
import { isWithinValidityWindow } from './expiryCalculator';

export interface FefoAllocationContext {
  classTypeId: string;
  classStart: Date | string;
  now?: Date;
}

/**
 * Checks whether a credit basket can be used for a specific class type and class start time.
 * Both current time (now) and classStart must fall inside [validFrom, expiresAt).
 */
export function isEligible(
  basket: CreditBasketRecord,
  classTypeId: string,
  classStart: Date | string,
  now: Date = new Date()
): BasketEligibilityResult {
  const reasons: string[] = [];

  if (basket.status !== 'ACTIVE') {
    reasons.push('ตะกร้าถูกยกเลิกหรือปิดใช้งานแล้ว');
  }
  if (!Number.isInteger(basket.availableCredits) || basket.availableCredits <= 0) {
    reasons.push('ไม่มีเครดิตพร้อมใช้คงเหลือในตะกร้านี้');
  }
  if (!isWithinValidityWindow(now, basket.validFrom, basket.expiresAt)) {
    reasons.push('ตะกร้าเครดิตหมดอายุหรือยังไม่ถึงวันเริ่มต้นใช้งาน ณ ปัจจุบัน');
  }
  if (!isWithinValidityWindow(classStart, basket.validFrom, basket.expiresAt)) {
    reasons.push('วันเริ่มคลาสเรียนอยู่นอกช่วงอายุการใช้งานของตะกร้า');
  }

  const snap = basket.courseSnapshot;
  if (snap.accessType === 'SPECIFIC_CLASSES') {
    if (!snap.allowedClassTypeIds.includes(classTypeId)) {
      reasons.push('แพ็กเกจนี้ไม่ครอบคลุมประเภทคลาสที่เลือก');
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

/**
 * Deterministic FEFO ordering:
 * 1. Earliest expiresAt ascending
 * 2. Earliest purchase/createdAt ascending
 * 3. Lexicographical basketId ascending
 */
export function sortEligibleBasketsFEFO(baskets: CreditBasketRecord[]): CreditBasketRecord[] {
  return [...baskets].sort((a, b) => {
    const expDiff = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
    if (expDiff !== 0) return expDiff;

    const createdDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (createdDiff !== 0) return createdDiff;

    return a.basketId.localeCompare(b.basketId);
  });
}

/**
 * Pure All-or-Nothing FEFO allocator across multiple baskets of a single parent account.
 * Filters eligible baskets first, sorts deterministically by FEFO, and either allocates
 * the exact requested quantity or rejects the entire request without partial allocation.
 */
export function allocateFEFO(
  baskets: CreditBasketRecord[],
  quantity: number,
  context: FefoAllocationContext
): FefoAllocationResult {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return {
      ok: false,
      requestedQuantity: quantity,
      totalEligibleAvailable: 0,
      allocations: [],
      error: 'จำนวนเครดิตที่ต้องการจัดสรรต้องเป็นจำนวนเต็มบวก',
    };
  }

  const now = context.now ?? new Date();
  const eligibleBaskets = sortEligibleBasketsFEFO(
    baskets.filter(
      (basket) => isEligible(basket, context.classTypeId, context.classStart, now).eligible
    )
  );

  const totalEligibleAvailable = eligibleBaskets.reduce(
    (sum, b) => sum + b.availableCredits,
    0
  );

  if (totalEligibleAvailable < quantity) {
    return {
      ok: false,
      requestedQuantity: quantity,
      totalEligibleAvailable,
      allocations: [],
      error: `เครดิตที่ตรงเงื่อนไขไม่เพียงพอ (ต้องการ ${quantity} ครั้ง แต่มีที่ใช้ได้ ${totalEligibleAvailable} ครั้ง)`,
    };
  }

  const allocations: FefoAllocationItem[] = [];
  let remaining = quantity;

  for (const basket of eligibleBaskets) {
    if (remaining <= 0) break;
    const take = Math.min(basket.availableCredits, remaining);
    if (take <= 0) continue;
    allocations.push({
      basketId: basket.basketId,
      paymentId: basket.paymentId,
      courseId: basket.courseId,
      courseName: basket.courseSnapshot.courseName,
      expiresAt: basket.expiresAt,
      creditsAllocated: take,
    });
    remaining -= take;
  }

  return {
    ok: true,
    requestedQuantity: quantity,
    totalEligibleAvailable,
    allocations,
  };
}
