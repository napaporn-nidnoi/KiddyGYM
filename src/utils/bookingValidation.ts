import type {
  BasketDeltaSummary,
  BookingAllocation,
  BookingErrorCode,
  BookingPreviewResult,
  BookingRecord,
  ChildAllocationPreview,
  EvaluatedChildForBooking,
} from '../types/booking';
import type { CreditBasketRecord } from '../types/credit';
import type { ChildRecord, ClassScheduleRecord } from '../types/masterData';
import { calculateCompletedAgeYears } from './ageCalculator';
import { allocateFEFO, isEligible } from './creditAllocation';
import { isExpiredAt, isWithinValidityWindow } from './expiryCalculator';

export const MAX_RULES_DOCUMENT_LOOKUPS_PER_TX = 20;

export function buildActiveBookingKey(classId: string, childId: string): string {
  return `${classId}__${childId}`;
}

export function estimateBookingRulesLookups(
  childCount: number,
  distinctBasketCount: number
): number {
  // users/{uid} (1) + classes/{classId} (1) + operations/{opId} (1) + N children + K creditBaskets
  return 3 + childCount + distinctBasketCount;
}

export function estimateCancelRulesLookups(
  bookingCount: number,
  distinctBasketCount: number
): number {
  // users/{uid} (1) + classes/{classId} (1) + operations/{opId} (1) + M bookings (activeBookingKeys delete) + K creditBaskets
  return 3 + bookingCount + distinctBasketCount;
}

export function isClassFull(gymClass: Pick<ClassScheduleRecord, 'maxCapacity' | 'bookedCount'>): boolean {
  return gymClass.maxCapacity - gymClass.bookedCount <= 0;
}

export function hasClassStarted(
  gymClass: Pick<ClassScheduleRecord, 'startAt'>,
  now: Date = new Date()
): boolean {
  const startMs = new Date(gymClass.startAt).getTime();
  if (Number.isNaN(startMs)) return true;
  return now.getTime() >= startMs;
}

export function canParentCancelBooking(
  booking: Pick<BookingRecord, 'status' | 'classSnapshot'>,
  now: Date = new Date()
): boolean {
  if (booking.status !== 'BOOKED') return false;
  const startMs = new Date(booking.classSnapshot.startAt).getTime();
  if (Number.isNaN(startMs)) return false;
  return now.getTime() < startMs;
}

export function evaluateChildrenForBooking(params: {
  children: ChildRecord[];
  gymClass: ClassScheduleRecord;
  existingBookings: BookingRecord[];
}): EvaluatedChildForBooking[] {
  const { children, gymClass, existingBookings } = params;
  const targetStartMs = new Date(gymClass.startAt).getTime();
  const targetEndMs = new Date(gymClass.endAt).getTime();

  const activeBookingsSameClass = new Set(
    existingBookings
      .filter((b) => b.classId === gymClass.classId && b.status === 'BOOKED')
      .map((b) => b.childId)
  );

  const activeOtherBookingsByChild = new Map<string, BookingRecord[]>();
  for (const b of existingBookings) {
    if (b.status !== 'BOOKED' || b.classId === gymClass.classId) continue;
    const arr = activeOtherBookingsByChild.get(b.childId) ?? [];
    arr.push(b);
    activeOtherBookingsByChild.set(b.childId, arr);
  }

  const evaluated = children.map((child): EvaluatedChildForBooking => {
    const ageAtClass = calculateCompletedAgeYears(child.dateOfBirth, gymClass.classDate);
    const alreadyBooked = activeBookingsSameClass.has(child.childId);

    let overlapWarning: string | undefined;
    const otherList = activeOtherBookingsByChild.get(child.childId) ?? [];
    for (const other of otherList) {
      const oStart = new Date(other.classSnapshot.startAt).getTime();
      const oEnd = new Date(other.classSnapshot.endAt).getTime();
      if (targetStartMs < oEnd && targetEndMs > oStart) {
        overlapWarning = `มีคลาส "${other.classSnapshot.className}" ในช่วงเวลาทับซ้อนกัน`;
        break;
      }
    }

    let eligible = true;
    let reason: string | undefined;
    let errorCode: BookingErrorCode | undefined;

    if (child.status !== 'ACTIVE') {
      eligible = false;
      errorCode = 'CHILD_INACTIVE';
      reason = 'สถานะเด็กถูกระงับการใช้งาน (INACTIVE)';
    } else if (alreadyBooked) {
      eligible = false;
      errorCode = 'DUPLICATE_BOOKING';
      reason = 'น้องมีรายการจองรอบคลาสนี้อยู่แล้ว';
    } else if (
      ageAtClass < 5 ||
      ageAtClass > 15 ||
      ageAtClass < gymClass.minAge ||
      ageAtClass > gymClass.maxAge
    ) {
      eligible = false;
      errorCode = 'AGE_INELIGIBLE';
      reason = `อายุ ณ วันเรียน ${ageAtClass} ปี (คลาสรับ ${gymClass.minAge}–${gymClass.maxAge} ปี)`;
    }

    return {
      childId: child.childId,
      firstName: child.firstName,
      lastName: child.lastName,
      nickname: child.nickname,
      dateOfBirth: child.dateOfBirth,
      ageAtClass,
      status: child.status,
      eligible,
      reason,
      errorCode,
      alreadyBooked,
      overlapWarning,
    };
  });

  return evaluated.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    const nickCmp = a.nickname.localeCompare(b.nickname, 'th');
    if (nickCmp !== 0) return nickCmp;
    return a.childId.localeCompare(b.childId);
  });
}

export function previewBookingAllOrNothing(params: {
  gymClass: ClassScheduleRecord;
  children: ChildRecord[];
  selectedChildIds: string[];
  baskets: CreditBasketRecord[];
  existingBookings: BookingRecord[];
  now?: Date;
}): BookingPreviewResult {
  const { gymClass, children, selectedChildIds, baskets, existingBookings } = params;
  const now = params.now ?? new Date();
  const seatsLeft = Math.max(0, gymClass.maxCapacity - gymClass.bookedCount);

  const childEvaluations = evaluateChildrenForBooking({
    children,
    gymClass,
    existingBookings,
  });

  const eligibleBaskets = baskets.filter(
    (b) => isEligible(b, gymClass.classTypeId, gymClass.startAt, now).eligible
  );
  const eligibleCreditsTotal = eligibleBaskets.reduce(
    (sum, b) => sum + b.availableCredits,
    0
  );

  // Reject explicit duplicate childIds in payload immediately
  if (new Set(selectedChildIds).size !== selectedChildIds.length) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'พบรายชื่อเด็กซ้ำกันในคำขอจองเดียว กรุณาตรวจสอบรายการที่เลือก',
      requestedCount: selectedChildIds.length,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings: [],
    };
  }

  const orderedSelectedIds = [...selectedChildIds].sort((a, b) => a.localeCompare(b));
  const requestedCount = orderedSelectedIds.length;

  if (requestedCount === 0) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'กรุณาเลือกเด็กอย่างน้อย 1 คนเพื่อดำเนินการจอง',
      requestedCount: 0,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings: [],
    };
  }

  if (gymClass.status !== 'OPEN') {
    return {
      ok: false,
      errorCode: 'CLASS_CLOSED',
      error: 'คลาสนี้ปิดรับจองหรือถูกยกเลิกแล้ว ไม่สามารถทำรายการได้',
      requestedCount,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings: [],
    };
  }

  if (hasClassStarted(gymClass, now)) {
    return {
      ok: false,
      errorCode: 'CLASS_STARTED',
      error: 'ถึงเวลาเริ่มคลาสเรียนแล้ว ระบบปิดรับจองสำหรับรอบนี้',
      requestedCount,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings: [],
    };
  }

  const evalMap = new Map(childEvaluations.map((e) => [e.childId, e]));
  const warnings: string[] = [];

  for (const childId of orderedSelectedIds) {
    const ev = evalMap.get(childId);
    if (!ev) {
      return {
        ok: false,
        errorCode: 'PERMISSION_DENIED',
        error: 'ไม่พบข้อมูลเด็กในบัญชีผู้ปกครองนี้ (ไม่สามารถจองข้ามบัญชีได้)',
        requestedCount,
        seatsLeft,
        eligibleCreditsTotal,
        estimatedRulesLookups: 0,
        exceedsRulesLimit: false,
        childEvaluations,
        selectedAllocations: [],
        basketDeltas: [],
        warnings: [],
      };
    }
    if (!ev.eligible) {
      return {
        ok: false,
        errorCode: ev.errorCode ?? 'VALIDATION_ERROR',
        error: `${ev.nickname}: ${ev.reason ?? 'ไม่เข้าเงื่อนไขการจอง'} (ระบบจองกลุ่มแบบ All or Nothing)`,
        requestedCount,
        seatsLeft,
        eligibleCreditsTotal,
        estimatedRulesLookups: 0,
        exceedsRulesLimit: false,
        childEvaluations,
        selectedAllocations: [],
        basketDeltas: [],
        warnings: [],
      };
    }
    if (ev.overlapWarning) {
      warnings.push(`${ev.nickname}: ${ev.overlapWarning}`);
    }
  }

  if (requestedCount > seatsLeft) {
    return {
      ok: false,
      errorCode: 'CAPACITY_INSUFFICIENT',
      error: `ที่นั่งว่างไม่เพียงพอสำหรับทั้งกลุ่ม (ต้องการ ${requestedCount} ที่นั่ง แต่เหลือ ${seatsLeft} ที่นั่ง) กรุณาลดจำนวนเด็กที่เลือก`,
      requestedCount,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings,
    };
  }

  const fefo = allocateFEFO(baskets, requestedCount, {
    classTypeId: gymClass.classTypeId,
    classStart: gymClass.startAt,
    now,
  });

  if (!fefo.ok) {
    const hasExpiredOrOutOfWindowCredits = baskets.some(
      (b) =>
        b.status === 'ACTIVE' &&
        b.availableCredits > 0 &&
        (b.courseSnapshot.accessType === 'ALL_CLASSES' ||
          b.courseSnapshot.allowedClassTypeIds.includes(gymClass.classTypeId)) &&
        (isExpiredAt(b.expiresAt, now) ||
          !isWithinValidityWindow(gymClass.startAt, b.validFrom, b.expiresAt))
    );

    return {
      ok: false,
      errorCode:
        eligibleCreditsTotal === 0 && hasExpiredOrOutOfWindowCredits
          ? 'CREDIT_EXPIRED'
          : 'CREDIT_INSUFFICIENT',
      error:
        eligibleCreditsTotal === 0 && hasExpiredOrOutOfWindowCredits
          ? 'เครดิตคอร์สที่ตรงเงื่อนไขหมดอายุแล้ว หรือวันเรียนอยู่นอกช่วงอายุการใช้งานของคอร์ส'
          : fefo.error ??
            `เครดิตที่ตรงเงื่อนไขไม่เพียงพอ (ต้องการ ${requestedCount} ครั้ง แต่พร้อมใช้ ${eligibleCreditsTotal} ครั้ง)`,
      requestedCount,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations,
      selectedAllocations: [],
      basketDeltas: [],
      warnings,
    };
  }

  const basketDeltas: BasketDeltaSummary[] = fefo.allocations.map((a) => ({
    basketId: a.basketId,
    courseName: a.courseName,
    expiresAt: a.expiresAt,
    quantity: a.creditsAllocated,
  }));

  // Expand FEFO allocations 1-credit per child in deterministic child order
  const unitPool: BookingAllocation[] = [];
  for (const item of fefo.allocations) {
    for (let i = 0; i < item.creditsAllocated; i += 1) {
      unitPool.push({
        basketId: item.basketId,
        paymentId: item.paymentId,
        courseId: item.courseId,
        courseName: item.courseName,
        expiresAt: item.expiresAt,
        quantity: 1,
      });
    }
  }

  const selectedAllocations: ChildAllocationPreview[] = orderedSelectedIds.map((childId, idx) => {
    const ev = evalMap.get(childId)!;
    return {
      childId,
      childLabel: `${ev.nickname} (${ev.firstName} ${ev.lastName})`,
      ageAtClass: ev.ageAtClass,
      allocation: unitPool[idx],
    };
  });

  const estimatedRulesLookups = estimateBookingRulesLookups(
    requestedCount,
    basketDeltas.length
  );
  const exceedsRulesLimit = estimatedRulesLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX;

  if (exceedsRulesLimit) {
    return {
      ok: false,
      errorCode: 'TRANSACTION_LIMIT',
      error: `จำนวนเอกสารที่ต้องตรวจสอบสิทธิ์ในธุรกรรมเดียว (${estimatedRulesLookups} เอกสาร) เกินขีดจำกัด Security Rules ของ Firestore (${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX} เอกสารต่อ 1 ธุรกรรม) กรุณาแบ่งจองเป็นชุดละไม่เกิน ${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX - 3 - basketDeltas.length} คน เพื่อรักษาความถูกต้องแบบ All or Nothing`,
      requestedCount,
      seatsLeft,
      eligibleCreditsTotal,
      estimatedRulesLookups,
      exceedsRulesLimit: true,
      childEvaluations,
      selectedAllocations,
      basketDeltas,
      warnings,
    };
  }

  return {
    ok: true,
    requestedCount,
    seatsLeft,
    eligibleCreditsTotal,
    estimatedRulesLookups,
    exceedsRulesLimit: false,
    childEvaluations,
    selectedAllocations,
    basketDeltas,
    warnings,
  };
}
