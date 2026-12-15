import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type {
  BasketDeltaSummary,
  BookingAllocation,
  BookingChildSnapshot,
  BookingClassSnapshot,
  BookingErrorCode,
  BookingGroupRecord,
  BookingPreviewResult,
  BookingRecord,
  BookingStatus,
  CancelBookingsInput,
  CancelBookingsResult,
  ClassCancellationImpact,
  ConfirmBookingInput,
  ConfirmBookingResult,
} from '../types/booking';
import type { CreditBasketRecord, SnapshotSyncStatus } from '../types/credit';
import type { ActorContext, ChildRecord, ClassScheduleRecord, ServiceResult } from '../types/masterData';
import { calculateCompletedAgeYears } from '../utils/ageCalculator';
import {
  buildActiveBookingKey,
  estimateBookingRulesLookups,
  estimateCancelRulesLookups,
  hasClassStarted,
  MAX_RULES_DOCUMENT_LOOKUPS_PER_TX,
  previewBookingAllOrNothing,
} from '../utils/bookingValidation';
import { allocateFEFO } from '../utils/creditAllocation';
import { applyBasketTransition } from '../utils/creditMath';
import { isExpiredAt, isWithinValidityWindow } from '../utils/expiryCalculator';
import { computePayloadFingerprint } from '../utils/validators';
import { appendAuditLogToTransaction } from './auditService';
import { listChildren } from './childService';
import { parseClassSchedule } from './classService';
import { listBasketsForParent } from './creditService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parseCreditBasketRecord } from './paymentService';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const VALID_BOOKING_STATUSES = new Set<BookingStatus>([
  'BOOKED',
  'CANCELLED',
  'COMPLETED',
  'ABSENT_PENDING',
  'ABSENT_REFUNDED',
  'ABSENT_FORFEITED',
]);

export function parseBookingRecord(raw: Record<string, unknown>, id: string): BookingRecord {
  const allocRaw = (raw.allocation && typeof raw.allocation === 'object' ? raw.allocation : {}) as Record<
    string,
    unknown
  >;
  const classSnapRaw = (
    raw.classSnapshot && typeof raw.classSnapshot === 'object' ? raw.classSnapshot : {}
  ) as Record<string, unknown>;
  const childSnapRaw = (
    raw.childSnapshot && typeof raw.childSnapshot === 'object' ? raw.childSnapshot : {}
  ) as Record<string, unknown>;

  const statusRaw = typeof raw.status === 'string' ? raw.status : 'BOOKED';

  return {
    bookingId: String(raw.bookingId ?? id),
    parentId: String(raw.parentId ?? ''),
    childId: String(raw.childId ?? ''),
    classId: String(raw.classId ?? ''),
    groupId: String(raw.groupId ?? ''),
    allocation: {
      basketId: String(allocRaw.basketId ?? ''),
      paymentId: String(allocRaw.paymentId ?? ''),
      courseId: String(allocRaw.courseId ?? ''),
      courseName: String(allocRaw.courseName ?? ''),
      expiresAt: timestampToIso(allocRaw.expiresAt),
      quantity: 1,
    },
    classSnapshot: {
      className: String(classSnapRaw.className ?? ''),
      classTypeId: String(classSnapRaw.classTypeId ?? ''),
      classDate: String(classSnapRaw.classDate ?? ''),
      startAt: timestampToIso(classSnapRaw.startAt),
      endAt: timestampToIso(classSnapRaw.endAt),
      instructor: String(classSnapRaw.instructor ?? ''),
      location: String(classSnapRaw.location ?? ''),
    },
    childSnapshot: {
      firstName: String(childSnapRaw.firstName ?? ''),
      lastName: String(childSnapRaw.lastName ?? ''),
      nickname: String(childSnapRaw.nickname ?? ''),
      dateOfBirth: String(childSnapRaw.dateOfBirth ?? ''),
    },
    status: VALID_BOOKING_STATUSES.has(statusRaw as BookingStatus)
      ? (statusRaw as BookingStatus)
      : 'BOOKED',
    bookedAt: timestampToIso(raw.bookedAt),
    bookedBy: String(raw.bookedBy ?? ''),
    updatedAt: timestampToIso(raw.updatedAt),
    cancelledAt: raw.cancelledAt ? timestampToIso(raw.cancelledAt) : undefined,
    cancelledBy: typeof raw.cancelledBy === 'string' ? raw.cancelledBy : undefined,
    cancellationReason: typeof raw.cancellationReason === 'string' ? raw.cancellationReason : undefined,
    cancelOperationId: typeof raw.cancelOperationId === 'string' ? raw.cancelOperationId : undefined,
    checkedInAt: raw.checkedInAt ? timestampToIso(raw.checkedInAt) : undefined,
    checkedInBy: typeof raw.checkedInBy === 'string' ? raw.checkedInBy : undefined,
    absenceMarkedAt: raw.absenceMarkedAt ? timestampToIso(raw.absenceMarkedAt) : undefined,
    absenceMarkedBy: typeof raw.absenceMarkedBy === 'string' ? raw.absenceMarkedBy : undefined,
    resolvedAt: raw.resolvedAt ? timestampToIso(raw.resolvedAt) : undefined,
    resolvedBy: typeof raw.resolvedBy === 'string' ? raw.resolvedBy : undefined,
    resolutionReason: typeof raw.resolutionReason === 'string' ? raw.resolutionReason : undefined,
    attendanceOperationId: typeof raw.attendanceOperationId === 'string' ? raw.attendanceOperationId : undefined,
    resolutionOperationId: typeof raw.resolutionOperationId === 'string' ? raw.resolutionOperationId : undefined,
    lastOperationId: typeof raw.lastOperationId === 'string' ? raw.lastOperationId : undefined,
    operationId: String(raw.operationId ?? ''),
  };
}

export function createBookingOperationId(prefix = 'op_bkg'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 100);
}

export interface BookingServiceResult<T> extends ServiceResult<T> {
  errorCode?: BookingErrorCode;
}

export async function listBookings(options?: {
  parentId?: string;
  classId?: string;
  status?: BookingStatus | 'ALL';
  limitCount?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
}): Promise<{
  items: BookingRecord[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = options?.limitCount ?? 100;
  try {
    let q;
    if (options?.parentId) {
      q = query(
        collection(db, 'bookings'),
        where('parentId', '==', options.parentId),
        limit(250)
      );
    } else if (options?.classId) {
      q = query(
        collection(db, 'bookings'),
        where('classId', '==', options.classId),
        limit(250)
      );
    } else if (options?.cursorDoc) {
      q = query(
        collection(db, 'bookings'),
        orderBy('bookedAt', 'desc'),
        startAfter(options.cursorDoc),
        limit(pageSize + 1)
      );
    } else {
      q = query(
        collection(db, 'bookings'),
        orderBy('bookedAt', 'desc'),
        limit(pageSize + 1)
      );
    }

    const snap = await getDocs(q);
    if (options?.parentId || options?.classId) {
      let items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
      if (options.parentId && options.classId) {
        items = items.filter((b) => b.classId === options.classId);
      }
      if (options.status && options.status !== 'ALL') {
        items = items.filter((b) => b.status === options.status);
      }
      items.sort((a, b) => new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime());
      return {
        items: items.slice(0, pageSize),
        lastDoc: null,
        hasMore: items.length > pageSize,
      };
    }

    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    let items = docs.map((d) => parseBookingRecord(d.data(), d.id));
    if (options?.status && options.status !== 'ALL') {
      items = items.filter((b) => b.status === options.status);
    }
    return {
      items,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export function subscribeBookings(
  options: {
    parentId?: string;
    classId?: string;
    limitCount?: number;
  },
  onUpdate: (bookings: BookingRecord[], syncStatus: SnapshotSyncStatus) => void,
  onError?: (err: Error) => void
): () => void {
  const maxItems = options.limitCount ?? 200;
  if (!options.parentId && !options.classId) {
    const q = query(collection(db, 'bookings'), orderBy('bookedAt', 'desc'), limit(maxItems));
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        const items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
        onUpdate(items, {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
          lastSyncedAt: snap.metadata.fromCache ? null : new Date().toISOString(),
          isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
        });
      },
      (err) => {
        if (onError) onError(err);
        else handleFirestoreError(err, OperationType.LIST, 'bookings');
      }
    );
  }

  const q = options.parentId
    ? query(collection(db, 'bookings'), where('parentId', '==', options.parentId), limit(maxItems))
    : query(collection(db, 'bookings'), where('classId', '==', options.classId), limit(maxItems));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      let items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
      if (options.parentId && options.classId) {
        items = items.filter((b) => b.classId === options.classId);
      }
      items.sort((a, b) => new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime());
      onUpdate(items, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
        lastSyncedAt: snap.metadata.fromCache ? null : new Date().toISOString(),
        isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
      });
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'bookings');
    }
  );
}

export async function previewBooking(input: ConfirmBookingInput): Promise<BookingPreviewResult> {
  const classSnap = await getDoc(doc(db, 'classes', input.classId));
  if (!classSnap.exists()) {
    return {
      ok: false,
      errorCode: 'CLASS_CLOSED',
      error: 'ไม่พบรอบคลาสเรียนที่เลือกในระบบ',
      requestedCount: input.childIds.length,
      seatsLeft: 0,
      eligibleCreditsTotal: 0,
      estimatedRulesLookups: 0,
      exceedsRulesLimit: false,
      childEvaluations: [],
      selectedAllocations: [],
      basketDeltas: [],
      warnings: [],
    };
  }
  const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);

  const [children, baskets, bookingsRes] = await Promise.all([
    listChildren({ parentId: input.parentId, limitCount: 300 }),
    listBasketsForParent(input.parentId),
    listBookings({ parentId: input.parentId, limitCount: 250 }),
  ]);

  return previewBookingAllOrNothing({
    gymClass,
    children,
    selectedChildIds: input.childIds,
    baskets,
    existingBookings: bookingsRes.items,
  });
}

function parseChildDoc(raw: Record<string, unknown>, id: string): ChildRecord {
  return {
    childId: String(raw.childId ?? id),
    parentId: String(raw.parentId ?? ''),
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    nickname: String(raw.nickname ?? ''),
    dateOfBirth: String(raw.dateOfBirth ?? ''),
    status: raw.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    notes: String(raw.notes ?? ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function confirmBooking(
  actor: ActorContext,
  input: ConfirmBookingInput,
  operationId: string
): Promise<BookingServiceResult<ConfirmBookingResult>> {
  if (!actor.uid || actor.role !== 'parent' || !actor.parentId || actor.parentId !== input.parentId) {
    return {
      ok: false,
      errorCode: 'PERMISSION_DENIED',
      error: 'เฉพาะผู้ปกครองที่ได้รับสิทธิ์ของบัญชีนี้เท่านั้นที่สามารถยืนยันการจองได้',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      errorCode: 'OFFLINE',
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถยืนยันการจองได้ กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนทำรายการ',
    };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'รหัสธุรกรรม (operationId) ไม่ถูกต้อง',
    };
  }
  if (input.childIds.length === 0) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'กรุณาเลือกเด็กอย่างน้อย 1 คนเพื่อทำการจอง',
    };
  }
  if (new Set(input.childIds).size !== input.childIds.length) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'พบรายชื่อเด็กซ้ำกันในคำขอเดียว ระบบปฏิเสธรายการนี้',
    };
  }

  const orderedChildIds = [...input.childIds].sort((a, b) => a.localeCompare(b));
  const payloadFingerprint = await computePayloadFingerprint({
    action: 'BOOKING_CREATE',
    parentId: input.parentId,
    classId: input.classId,
    childIds: orderedChildIds,
  });

  // Load candidate basket IDs for this parent beforehand (verified again inside runTransaction)
  const candidateBaskets = await listBasketsForParent(input.parentId);
  const candidateBasketIds = candidateBaskets
    .filter((b) => b.status === 'ACTIVE' && b.availableCredits > 0)
    .map((b) => b.basketId);

  const opRef = doc(db, 'operations', operationId);
  const parentRef = doc(db, 'parents', input.parentId);
  const classRef = doc(db, 'classes', input.classId);

  const safeOpSlug = operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const groupId = `grp_${safeOpSlug}`.slice(0, 128);
  const groupRef = doc(db, 'bookingGroups', groupId);

  try {
    const txRes = await runTransaction(db, async (tx) => {
      // 1. Strict READ PHASE before any writes
      const opSnap = await tx.get(opRef);
      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'BOOKING_CREATE' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'CONFLICT' as BookingErrorCode,
            conflict: true,
            error: 'รหัสรายการ (operationId) นี้ถูกใช้กับข้อมูลอื่นแล้ว (Conflict)',
          };
        }
        const existingGroupSnap = await tx.get(groupRef);
        return {
          kind: 'REPLAY' as const,
          groupId,
          bookingIds: Array.isArray(opData.resultIds)
            ? (opData.resultIds as string[]).filter((id) => id !== groupId)
            : [],
          group: existingGroupSnap.exists()
            ? (existingGroupSnap.data() as Record<string, unknown>)
            : null,
        };
      }

      const [parentSnap, classSnap, childSnaps, activeKeySnaps, basketSnaps] = await Promise.all([
        tx.get(parentRef),
        tx.get(classRef),
        Promise.all(orderedChildIds.map((cid) => tx.get(doc(db, 'children', cid)))),
        Promise.all(
          orderedChildIds.map((cid) =>
            tx.get(doc(db, 'activeBookingKeys', buildActiveBookingKey(input.classId, cid)))
          )
        ),
        Promise.all(candidateBasketIds.map((bid) => tx.get(doc(db, 'creditBaskets', bid)))),
      ]);

      if (!parentSnap.exists() || parentSnap.data().status !== 'active') {
        return {
          kind: 'ERROR' as const,
          errorCode: 'PERMISSION_DENIED' as BookingErrorCode,
          error: 'บัญชีผู้ปกครองไม่อยู่ในสถานะใช้งาน (active)',
        };
      }

      if (!classSnap.exists()) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_CLOSED' as BookingErrorCode,
          error: 'ไม่พบรอบคลาสเรียนนี้ในระบบ',
        };
      }

      const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);
      const now = new Date();

      if (gymClass.status !== 'OPEN') {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_CLOSED' as BookingErrorCode,
          error: 'รอบคลาสนี้ปิดรับจองหรือถูกยกเลิกแล้ว',
        };
      }

      if (hasClassStarted(gymClass, now)) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_STARTED' as BookingErrorCode,
          error: 'ถึงเวลาเริ่มคลาสเรียนแล้ว ไม่สามารถจองเพิ่มได้',
        };
      }

      const seatsLeft = gymClass.maxCapacity - gymClass.bookedCount;
      if (seatsLeft < orderedChildIds.length) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CAPACITY_INSUFFICIENT' as BookingErrorCode,
          error: `ที่นั่งว่างไม่เพียงพอ (ต้องการ ${orderedChildIds.length} ที่ แต่เหลือ ${Math.max(0, seatsLeft)} ที่นั่ง)`,
        };
      }

      const validatedChildren: ChildRecord[] = [];
      for (let i = 0; i < orderedChildIds.length; i += 1) {
        const cSnap = childSnaps[i];
        const kSnap = activeKeySnaps[i];
        if (!cSnap.exists()) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'PERMISSION_DENIED' as BookingErrorCode,
            error: 'ไม่พบข้อมูลเด็กในระบบ',
          };
        }
        const child = parseChildDoc(cSnap.data(), cSnap.id);
        if (child.parentId !== input.parentId) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'PERMISSION_DENIED' as BookingErrorCode,
            error: `ไม่มีสิทธิ์จองให้เด็ก ${child.nickname} (คนละบัญชีผู้ปกครอง)`,
          };
        }
        if (child.status !== 'ACTIVE') {
          return {
            kind: 'ERROR' as const,
            errorCode: 'CHILD_INACTIVE' as BookingErrorCode,
            error: `${child.nickname} อยู่ในสถานะระงับการใช้งาน (INACTIVE)`,
          };
        }
        if (kSnap.exists()) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'DUPLICATE_BOOKING' as BookingErrorCode,
            error: `${child.nickname} มีรายการจองคลาสนี้ที่ยังไม่ถูกยกเลิกอยู่แล้ว`,
          };
        }
        const ageAtClass = calculateCompletedAgeYears(child.dateOfBirth, gymClass.classDate);
        if (
          ageAtClass < 5 ||
          ageAtClass > 15 ||
          ageAtClass < gymClass.minAge ||
          ageAtClass > gymClass.maxAge
        ) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'AGE_INELIGIBLE' as BookingErrorCode,
            error: `${child.nickname} อายุ ณ วันเรียน ${ageAtClass} ปี (คลาสรับ ${gymClass.minAge}–${gymClass.maxAge} ปี)`,
          };
        }
        validatedChildren.push(child);
      }

      const freshBaskets: CreditBasketRecord[] = basketSnaps
        .filter((s) => s.exists())
        .map((s) => parseCreditBasketRecord(s.data()!, s.id));

      const fefo = allocateFEFO(freshBaskets, orderedChildIds.length, {
        classTypeId: gymClass.classTypeId,
        classStart: gymClass.startAt,
        now,
      });

      if (!fefo.ok) {
        const hasExpired = freshBaskets.some(
          (b) =>
            b.status === 'ACTIVE' &&
            b.availableCredits > 0 &&
            (isExpiredAt(b.expiresAt, now) ||
              !isWithinValidityWindow(gymClass.startAt, b.validFrom, b.expiresAt))
        );
        return {
          kind: 'ERROR' as const,
          errorCode: (fefo.totalEligibleAvailable === 0 && hasExpired
            ? 'CREDIT_EXPIRED'
            : 'CREDIT_INSUFFICIENT') as BookingErrorCode,
          error:
            fefo.error ??
            `เครดิตพร้อมใช้ไม่เพียงพอ (ต้องการ ${orderedChildIds.length} ครั้ง แต่มี ${fefo.totalEligibleAvailable} ครั้ง)`,
        };
      }

      const estimatedRulesLookups = estimateBookingRulesLookups(
        orderedChildIds.length,
        fefo.allocations.length
      );
      if (estimatedRulesLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'TRANSACTION_LIMIT' as BookingErrorCode,
          error: `จำนวนเอกสารตรวจสอบสิทธิ์ (${estimatedRulesLookups}) เกินขีดจำกัด Security Rules ของ Firestore (${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX}) กรุณาลดจำนวนเด็กต่อคำขอเพื่อรักษาความถูกต้องแบบ All or Nothing`,
        };
      }

      // Build unit allocations deterministically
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

      const classSnapshot: BookingClassSnapshot = {
        className: gymClass.className,
        classTypeId: gymClass.classTypeId,
        classDate: gymClass.classDate,
        startAt: gymClass.startAt,
        endAt: gymClass.endAt,
        instructor: gymClass.instructor,
        location: gymClass.location,
      };

      const createdBookings: BookingRecord[] = [];
      const bookingIds: string[] = [];
      const nowIso = now.toISOString();

      // 2. WRITE PHASE (All-or-Nothing atomic commit)
      for (let i = 0; i < validatedChildren.length; i += 1) {
        const child = validatedChildren[i];
        const alloc = unitPool[i];
        const bookingId = `bkg_${safeOpSlug}_${String(i + 1).padStart(2, '0')}`.slice(0, 128);
        const activeKey = buildActiveBookingKey(gymClass.classId, child.childId);
        const childSnapshot: BookingChildSnapshot = {
          firstName: child.firstName,
          lastName: child.lastName,
          nickname: child.nickname,
          dateOfBirth: child.dateOfBirth,
        };

        bookingIds.push(bookingId);

        tx.set(doc(db, 'bookings', bookingId), {
          bookingId,
          parentId: input.parentId,
          childId: child.childId,
          classId: gymClass.classId,
          groupId,
          allocation: {
            ...alloc,
            expiresAt: Timestamp.fromDate(new Date(alloc.expiresAt)),
          },
          classSnapshot: {
            ...classSnapshot,
            startAt: Timestamp.fromDate(new Date(classSnapshot.startAt)),
            endAt: Timestamp.fromDate(new Date(classSnapshot.endAt)),
          },
          childSnapshot,
          status: 'BOOKED',
          bookedAt: serverTimestamp(),
          bookedBy: actor.uid,
          updatedAt: serverTimestamp(),
          operationId,
        });

        tx.set(doc(db, 'activeBookingKeys', activeKey), {
          key: activeKey,
          parentId: input.parentId,
          classId: gymClass.classId,
          childId: child.childId,
          bookingId,
          operationId,
          createdAt: serverTimestamp(),
        });

        createdBookings.push({
          bookingId,
          parentId: input.parentId,
          childId: child.childId,
          classId: gymClass.classId,
          groupId,
          allocation: alloc,
          classSnapshot,
          childSnapshot,
          status: 'BOOKED',
          bookedAt: nowIso,
          bookedBy: actor.uid,
          updatedAt: nowIso,
          operationId,
        });
      }

      tx.set(groupRef, {
        groupId,
        parentId: input.parentId,
        classId: gymClass.classId,
        requestedCount: orderedChildIds.length,
        childIds: orderedChildIds,
        bookingIds,
        operationId,
        createdAt: serverTimestamp(),
      });

      const basketMap = new Map(freshBaskets.map((b) => [b.basketId, b]));
      const basketDeltas: BasketDeltaSummary[] = [];

      for (let bIdx = 0; bIdx < fefo.allocations.length; bIdx += 1) {
        const item = fefo.allocations[bIdx];
        const basket = basketMap.get(item.basketId)!;
        const transition = applyBasketTransition(basket, 'RESERVE', item.creditsAllocated, now);
        const ledgerId = `ldg_rsv_${safeOpSlug}_${String(bIdx + 1).padStart(2, '0')}`.slice(0, 128);

        tx.update(doc(db, 'creditBaskets', item.basketId), {
          availableCredits: transition.nextBasket.availableCredits,
          reservedCredits: transition.nextBasket.reservedCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'creditLedger', ledgerId), {
          entryId: ledgerId,
          operationId,
          parentId: input.parentId,
          basketId: item.basketId,
          paymentId: item.paymentId,
          eventType: 'RESERVE',
          quantity: item.creditsAllocated,
          deltaAvailable: transition.deltas.deltaAvailable,
          deltaReserved: transition.deltas.deltaReserved,
          deltaConsumed: 0,
          deltaExpired: 0,
          deltaRevoked: 0,
          actorUid: actor.uid,
          reasonCode: 'CLASS_BOOKING_RESERVED',
          note: `จองคลาส "${gymClass.className}" จำนวน ${item.creditsAllocated} คน`.slice(0, 200),
          createdAt: serverTimestamp(),
        });

        basketDeltas.push({
          basketId: item.basketId,
          courseName: item.courseName,
          expiresAt: item.expiresAt,
          quantity: item.creditsAllocated,
        });
      }

      tx.update(classRef, {
        bookedCount: gymClass.bookedCount + orderedChildIds.length,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: input.parentId,
        operationType: 'BOOKING_CREATE',
        classId: gymClass.classId,
        seatDelta: orderedChildIds.length,
        payloadFingerprint,
        resultIds: [groupId, ...bookingIds],
        createdAt: serverTimestamp(),
      });

      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'BOOKING_CREATED',
        entityType: 'bookingGroup',
        targetId: groupId,
        operationId,
        summary: `จองคลาส "${gymClass.className}" จำนวน ${orderedChildIds.length} คน (หักเครดิตพร้อมใช้ -> จองไว้)`.slice(
          0,
          300
        ),
      });

      return {
        kind: 'COMMITTED' as const,
        group: {
          groupId,
          parentId: input.parentId,
          classId: gymClass.classId,
          requestedCount: orderedChildIds.length,
          childIds: orderedChildIds,
          bookingIds,
          operationId,
          createdAt: nowIso,
        } satisfies BookingGroupRecord,
        bookings: createdBookings,
        basketDeltas,
      };
    });

    if (txRes.kind === 'ERROR') {
      return {
        ok: false,
        errorCode: txRes.errorCode,
        conflict: txRes.conflict,
        error: txRes.error,
      };
    }

    if (txRes.kind === 'REPLAY') {
      const replayedBookings = await Promise.all(
        txRes.bookingIds.map(async (bid) => {
          const snap = await getDoc(doc(db, 'bookings', bid));
          return snap.exists() ? parseBookingRecord(snap.data(), snap.id) : null;
        })
      );
      const validReplayed = replayedBookings.filter((b): b is BookingRecord => Boolean(b));
      const gRaw = txRes.group ?? {};
      return {
        ok: true,
        data: {
          group: {
            groupId: txRes.groupId,
            parentId: input.parentId,
            classId: input.classId,
            requestedCount: Number(gRaw.requestedCount ?? validReplayed.length),
            childIds: Array.isArray(gRaw.childIds) ? (gRaw.childIds as string[]) : orderedChildIds,
            bookingIds: txRes.bookingIds,
            operationId,
            createdAt: timestampToIso(gRaw.createdAt),
          },
          bookings: validReplayed,
          basketDeltas: [],
          idempotentReplay: true,
        },
      };
    }

    return {
      ok: true,
      data: {
        group: txRes.group,
        bookings: txRes.bookings,
        basketDeltas: txRes.basketDeltas,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookings/group/${groupId}`);
  }
}

export async function cancelBookings(
  actor: ActorContext,
  input: CancelBookingsInput,
  operationId: string
): Promise<BookingServiceResult<CancelBookingsResult>> {
  const isParentOwner =
    actor.role === 'parent' && actor.parentId && actor.parentId === input.parentId;
  const isAdminActor = actor.role === 'admin';

  if (!actor.uid || (!isParentOwner && !isAdminActor)) {
    return {
      ok: false,
      errorCode: 'PERMISSION_DENIED',
      error: 'ไม่มีสิทธิ์ยกเลิกรายการจองของบัญชีนี้',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      errorCode: 'OFFLINE',
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถยกเลิกรายการจองได้',
    };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'รหัสธุรกรรม (operationId) ไม่ถูกต้อง',
    };
  }

  const uniqueBookingIds = Array.from(new Set(input.bookingIds)).sort((a, b) => a.localeCompare(b));
  if (uniqueBookingIds.length === 0) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'กรุณาเลือกรายการจองอย่างน้อย 1 รายการเพื่อยกเลิก',
    };
  }

  const reason = (input.reason ?? 'ผู้ปกครองขอยกเลิกก่อนเริ่มคลาสเรียน').trim().slice(0, 200);
  const payloadFingerprint = await computePayloadFingerprint({
    action: 'BOOKING_CANCEL',
    parentId: input.parentId,
    classId: input.classId,
    bookingIds: uniqueBookingIds,
  });

  const opRef = doc(db, 'operations', operationId);
  const classRef = doc(db, 'classes', input.classId);
  const safeOpSlug = operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);

  try {
    const txRes = await runTransaction(db, async (tx) => {
      const opSnap = await tx.get(opRef);
      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'BOOKING_CANCEL' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'CONFLICT' as BookingErrorCode,
            conflict: true,
            error: 'รหัส operationId ถูกใช้กับคำขอยกเลิกอื่นแล้ว (Conflict)',
          };
        }
        return {
          kind: 'REPLAY' as const,
          bookingIds: uniqueBookingIds,
        };
      }

      const [classSnap, bookingSnaps] = await Promise.all([
        tx.get(classRef),
        Promise.all(uniqueBookingIds.map((bid) => tx.get(doc(db, 'bookings', bid)))),
      ]);

      if (!classSnap.exists()) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_CLOSED' as BookingErrorCode,
          error: 'ไม่พบข้อมูลคลาสเรียนที่ต้องการยกเลิก',
        };
      }

      const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);
      const now = new Date();
      if (hasClassStarted(gymClass, now)) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_STARTED' as BookingErrorCode,
          error: 'ถึงเวลาเริ่มเรียนแล้ว ไม่สามารถยกเลิกก่อนเริ่มคลาสได้',
        };
      }

      const targetBookings: BookingRecord[] = [];
      for (const bSnap of bookingSnaps) {
        if (!bSnap.exists()) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'VALIDATION_ERROR' as BookingErrorCode,
            error: 'ไม่พบรายการจองบางรายการในระบบ',
          };
        }
        const bk = parseBookingRecord(bSnap.data(), bSnap.id);
        if (bk.parentId !== input.parentId || bk.classId !== input.classId) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'PERMISSION_DENIED' as BookingErrorCode,
            error: 'รายการจองไม่อยู่ในบัญชีหรือคลาสเดียวกัน',
          };
        }
        if (bk.status !== 'BOOKED') {
          return {
            kind: 'ERROR' as const,
            errorCode: 'CONFLICT' as BookingErrorCode,
            error: `รายการของ ${bk.childSnapshot.nickname} ไม่อยู่ในสถานะ BOOKED แล้ว (สถานะปัจจุบัน: ${bk.status})`,
          };
        }
        targetBookings.push(bk);
      }

      const distinctBasketIds = Array.from(
        new Set(targetBookings.map((b) => b.allocation.basketId))
      ).sort((a, b) => a.localeCompare(b));

      const estimatedRulesLookups = estimateCancelRulesLookups(
        targetBookings.length,
        distinctBasketIds.length
      );
      if (estimatedRulesLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'TRANSACTION_LIMIT' as BookingErrorCode,
          error: `จำนวนเอกสารที่ต้องคืนสิทธิ์ในคำขอเดียว (${estimatedRulesLookups}) เกินขีดจำกัด Security Rules ของ Firestore (${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX}) กรุณาเลือกยกเลิกครั้งละไม่เกิน ${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX - 3 - distinctBasketIds.length} รายการ`,
        };
      }

      const [basketSnaps, activeKeySnaps] = await Promise.all([
        Promise.all(distinctBasketIds.map((bid) => tx.get(doc(db, 'creditBaskets', bid)))),
        Promise.all(
          targetBookings.map((bk) =>
            tx.get(doc(db, 'activeBookingKeys', buildActiveBookingKey(bk.classId, bk.childId)))
          )
        ),
      ]);

      const basketMap = new Map<string, CreditBasketRecord>();
      for (const bSnap of basketSnaps) {
        if (!bSnap.exists()) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'VALIDATION_ERROR' as BookingErrorCode,
            error: 'ไม่พบตะกร้าเครดิตต้นทางของรายการจอง',
          };
        }
        basketMap.set(bSnap.id, parseCreditBasketRecord(bSnap.data(), bSnap.id));
      }

      // Group quantities to refund per basketId
      const refundQtyByBasket = new Map<string, number>();
      for (const bk of targetBookings) {
        refundQtyByBasket.set(
          bk.allocation.basketId,
          (refundQtyByBasket.get(bk.allocation.basketId) ?? 0) + 1
        );
      }

      let refundedValidCount = 0;
      let releasedExpiredCount = 0;
      const nowIso = now.toISOString();

      // WRITE PHASE
      for (let idx = 0; idx < distinctBasketIds.length; idx += 1) {
        const basketId = distinctBasketIds[idx];
        const qty = refundQtyByBasket.get(basketId) ?? 0;
        const basket = basketMap.get(basketId)!;
        const expiredNow = isExpiredAt(basket.expiresAt, now);
        const eventType = expiredNow ? 'RELEASE_EXPIRED' : 'RELEASE_VALID';
        const transition = applyBasketTransition(basket, eventType, qty, now);

        if (expiredNow) releasedExpiredCount += qty;
        else refundedValidCount += qty;

        tx.update(doc(db, 'creditBaskets', basketId), {
          availableCredits: transition.nextBasket.availableCredits,
          reservedCredits: transition.nextBasket.reservedCredits,
          expiredCredits: transition.nextBasket.expiredCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });

        const ledgerId = `ldg_rel_${safeOpSlug}_${String(idx + 1).padStart(2, '0')}`.slice(0, 128);
        tx.set(doc(db, 'creditLedger', ledgerId), {
          entryId: ledgerId,
          operationId,
          parentId: input.parentId,
          basketId,
          paymentId: basket.paymentId,
          eventType,
          quantity: qty,
          deltaAvailable: transition.deltas.deltaAvailable,
          deltaReserved: transition.deltas.deltaReserved,
          deltaConsumed: 0,
          deltaExpired: transition.deltas.deltaExpired,
          deltaRevoked: 0,
          actorUid: actor.uid,
          reasonCode: expiredNow ? 'CANCELLED_BASKET_EXPIRED' : 'CANCELLED_BEFORE_CLASS',
          note: expiredNow
            ? `ยกเลิกจอง "${gymClass.className}" แต่ตะกร้าหมดอายุแล้ว (${qty} เครดิตย้ายไปหมดอายุ)`.slice(0, 200)
            : `ยกเลิกจอง "${gymClass.className}" คืน ${qty} เครดิตเข้าตะกร้าพร้อมใช้`.slice(0, 200),
          createdAt: serverTimestamp(),
        });
      }

      const updatedBookings: BookingRecord[] = [];
      for (let i = 0; i < targetBookings.length; i += 1) {
        const bk = targetBookings[i];
        tx.update(doc(db, 'bookings', bk.bookingId), {
          status: 'CANCELLED',
          cancelledAt: serverTimestamp(),
          cancelledBy: actor.uid,
          cancellationReason: reason,
          cancelOperationId: operationId,
          updatedAt: serverTimestamp(),
        });

        if (activeKeySnaps[i].exists()) {
          tx.delete(doc(db, 'activeBookingKeys', buildActiveBookingKey(bk.classId, bk.childId)));
        }

        updatedBookings.push({
          ...bk,
          status: 'CANCELLED',
          cancelledAt: nowIso,
          cancelledBy: actor.uid,
          cancellationReason: reason,
          cancelOperationId: operationId,
          updatedAt: nowIso,
        });
      }

      tx.update(classRef, {
        bookedCount: Math.max(0, gymClass.bookedCount - targetBookings.length),
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: input.parentId,
        operationType: 'BOOKING_CANCEL',
        classId: gymClass.classId,
        seatDelta: -targetBookings.length,
        payloadFingerprint,
        resultIds: uniqueBookingIds,
        createdAt: serverTimestamp(),
      });

      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'BOOKING_CANCELLED',
        entityType: 'booking',
        targetId: gymClass.classId,
        operationId,
        summary: `ยกเลิกการจองคลาส "${gymClass.className}" จำนวน ${targetBookings.length} คน (คืนพร้อมใช้ ${refundedValidCount}, หมดอายุ ${releasedExpiredCount})`.slice(
          0,
          300
        ),
        reason,
      });

      return {
        kind: 'COMMITTED' as const,
        cancelledBookings: updatedBookings,
        refundedValidCount,
        releasedExpiredCount,
      };
    });

    if (txRes.kind === 'ERROR') {
      return {
        ok: false,
        errorCode: txRes.errorCode,
        conflict: txRes.conflict,
        error: txRes.error,
      };
    }

    if (txRes.kind === 'REPLAY') {
      const snaps = await Promise.all(
        txRes.bookingIds.map((bid) => getDoc(doc(db, 'bookings', bid)))
      );
      return {
        ok: true,
        data: {
          cancelledBookings: snaps.filter((s) => s.exists()).map((s) => parseBookingRecord(s.data()!, s.id)),
          refundedValidCount: 0,
          releasedExpiredCount: 0,
          idempotentReplay: true,
        },
      };
    }

    return {
      ok: true,
      data: {
        cancelledBookings: txRes.cancelledBookings,
        refundedValidCount: txRes.refundedValidCount,
        releasedExpiredCount: txRes.releasedExpiredCount,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookings/cancel/${input.classId}`);
  }
}

export async function getClassCancellationImpact(classId: string): Promise<ClassCancellationImpact> {
  const classSnap = await getDoc(doc(db, 'classes', classId));
  if (!classSnap.exists()) {
    throw new Error('ไม่พบรอบคลาสเรียนนี้ในระบบ');
  }
  const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);
  const bookingsRes = await listBookings({ classId, status: 'BOOKED', limitCount: 250 });
  const activeBookings = bookingsRes.items;
  const distinctBaskets = new Set(activeBookings.map((b) => b.allocation.basketId));

  const now = new Date();
  let refundValidCount = 0;
  let releaseExpiredCount = 0;
  for (const bk of activeBookings) {
    if (isExpiredAt(bk.allocation.expiresAt, now)) releaseExpiredCount += 1;
    else refundValidCount += 1;
  }

  const estimatedRulesLookups = estimateCancelRulesLookups(
    activeBookings.length,
    distinctBaskets.size
  );

  return {
    classId: gymClass.classId,
    className: gymClass.className,
    bookedCount: gymClass.bookedCount,
    activeBookings,
    refundValidCount,
    releaseExpiredCount,
    estimatedRulesLookups,
    exceedsRulesLimit: estimatedRulesLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX,
  };
}

export async function cancelClassWithBookings(
  actor: ActorContext,
  input: { classId: string; reason: string },
  operationId: string
): Promise<BookingServiceResult<{ cancelledCount: number; refundValidCount: number; releaseExpiredCount: number }>> {
  if (!actor.uid || actor.role !== 'admin') {
    return {
      ok: false,
      errorCode: 'PERMISSION_DENIED',
      error: 'เฉพาะ Admin เท่านั้นที่สามารถยกเลิกรอบคลาสและคืนสิทธิ์ทั้งคลาสได้',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      errorCode: 'OFFLINE',
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถยกเลิกคลาสได้',
    };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'รหัส operationId ไม่ถูกต้อง',
    };
  }

  const bookingsRes = await listBookings({ classId: input.classId, status: 'BOOKED', limitCount: 250 });
  const activeBookings = bookingsRes.items;
  const distinctBasketIds = Array.from(
    new Set(activeBookings.map((b) => b.allocation.basketId))
  ).sort((a, b) => a.localeCompare(b));

  const estimatedRulesLookups = estimateCancelRulesLookups(
    activeBookings.length,
    distinctBasketIds.length
  );
  if (estimatedRulesLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX) {
    return {
      ok: false,
      errorCode: 'TRANSACTION_LIMIT',
      error: `คลาสนี้มีรายการจองที่ต้องคืนสิทธิ์ทั้งหมด ${activeBookings.length} รายการ (รวมตรวจสอบ ${estimatedRulesLookups} เอกสาร ซึ่งเกินขีดจำกัด Security Rules ${MAX_RULES_DOCUMENT_LOOKUPS_PER_TX} เอกสารต่อ 1 atomic transaction) ระบบจึงบล็อกเพื่อป้องกันการคืนเครดิตบางส่วน`,
    };
  }

  const reason = input.reason.trim().slice(0, 200) || 'Admin ยกเลิกรอบคลาสก่อนเริ่มเรียน';
  const payloadFingerprint = await computePayloadFingerprint({
    action: 'CLASS_CANCEL_WITH_BOOKINGS',
    classId: input.classId,
    bookingIds: activeBookings.map((b) => b.bookingId).sort(),
  });

  const opRef = doc(db, 'operations', operationId);
  const classRef = doc(db, 'classes', input.classId);
  const safeOpSlug = operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);

  try {
    const txRes = await runTransaction(db, async (tx) => {
      const opSnap = await tx.get(opRef);
      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'CLASS_CANCEL_WITH_BOOKINGS' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'CONFLICT' as BookingErrorCode,
            conflict: true,
            error: 'รหัส operationId ซ้ำกับคำสั่งอื่นแล้ว',
          };
        }
        return { kind: 'REPLAY' as const };
      }

      const [classSnap, bookingSnaps, basketSnaps, activeKeySnaps] = await Promise.all([
        tx.get(classRef),
        Promise.all(activeBookings.map((b) => tx.get(doc(db, 'bookings', b.bookingId)))),
        Promise.all(distinctBasketIds.map((bid) => tx.get(doc(db, 'creditBaskets', bid)))),
        Promise.all(
          activeBookings.map((b) =>
            tx.get(doc(db, 'activeBookingKeys', buildActiveBookingKey(b.classId, b.childId)))
          )
        ),
      ]);

      if (!classSnap.exists()) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_CLOSED' as BookingErrorCode,
          error: 'ไม่พบรอบคลาสเรียนนี้',
        };
      }

      const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);
      const now = new Date();
      if (gymClass.status !== 'OPEN' && gymClass.status !== 'CLOSED') {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_CLOSED' as BookingErrorCode,
          error: `คลาสอยู่ในสถานะ ${gymClass.status} ไม่สามารถยกเลิกด้วยขั้นตอนนี้ได้`,
        };
      }
      if (hasClassStarted(gymClass, now)) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CLASS_STARTED' as BookingErrorCode,
          error: 'คลาสเริ่มเรียนแล้ว ต้องใช้นโยบายหลังเริ่มคลาสที่ได้รับอนุมัติแยกต่างหาก',
        };
      }

      const freshBookings = bookingSnaps
        .filter((s) => s.exists())
        .map((s) => parseBookingRecord(s.data()!, s.id))
        .filter((b) => b.status === 'BOOKED');

      if (freshBookings.length !== gymClass.bookedCount) {
        return {
          kind: 'ERROR' as const,
          errorCode: 'CONFLICT' as BookingErrorCode,
          conflict: true,
          error: 'มีการเปลี่ยนแปลงรายการจองระหว่างทำรายการ กรุณาตรวจสอบผลกระทบอีกครั้ง',
        };
      }

      const basketMap = new Map<string, CreditBasketRecord>();
      for (const bSnap of basketSnaps) {
        if (!bSnap.exists()) {
          return {
            kind: 'ERROR' as const,
            errorCode: 'VALIDATION_ERROR' as BookingErrorCode,
            error: 'ไม่พบตะกร้าเครดิตต้นทางของรายการจองบางรายการ',
          };
        }
        basketMap.set(bSnap.id, parseCreditBasketRecord(bSnap.data()!, bSnap.id));
      }

      const refundQtyByBasket = new Map<string, number>();
      for (const bk of freshBookings) {
        refundQtyByBasket.set(
          bk.allocation.basketId,
          (refundQtyByBasket.get(bk.allocation.basketId) ?? 0) + 1
        );
      }

      let refundValidCount = 0;
      let releaseExpiredCount = 0;

      for (let idx = 0; idx < distinctBasketIds.length; idx += 1) {
        const basketId = distinctBasketIds[idx];
        const qty = refundQtyByBasket.get(basketId) ?? 0;
        if (qty <= 0) continue;

        const basket = basketMap.get(basketId)!;
        const expiredNow = isExpiredAt(basket.expiresAt, now);
        const eventType = expiredNow ? 'RELEASE_EXPIRED' : 'RELEASE_VALID';
        const transition = applyBasketTransition(basket, eventType, qty, now);

        if (expiredNow) releaseExpiredCount += qty;
        else refundValidCount += qty;

        tx.update(doc(db, 'creditBaskets', basketId), {
          availableCredits: transition.nextBasket.availableCredits,
          reservedCredits: transition.nextBasket.reservedCredits,
          expiredCredits: transition.nextBasket.expiredCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });

        const ledgerId = `ldg_crel_${safeOpSlug}_${String(idx + 1).padStart(2, '0')}`.slice(0, 128);
        tx.set(doc(db, 'creditLedger', ledgerId), {
          entryId: ledgerId,
          operationId,
          parentId: basket.parentId,
          basketId,
          paymentId: basket.paymentId,
          eventType,
          quantity: qty,
          deltaAvailable: transition.deltas.deltaAvailable,
          deltaReserved: transition.deltas.deltaReserved,
          deltaConsumed: 0,
          deltaExpired: transition.deltas.deltaExpired,
          deltaRevoked: 0,
          actorUid: actor.uid,
          reasonCode: expiredNow ? 'CLASS_CANCELLED_BASKET_EXPIRED' : 'CLASS_CANCELLED_REFUND',
          note: `แอดมินยกเลิกคลาส "${gymClass.className}" (${qty} เครดิต)`.slice(0, 200),
          createdAt: serverTimestamp(),
        });
      }

      for (let i = 0; i < freshBookings.length; i += 1) {
        const bk = freshBookings[i];
        tx.update(doc(db, 'bookings', bk.bookingId), {
          status: 'CANCELLED',
          cancelledAt: serverTimestamp(),
          cancelledBy: actor.uid,
          cancellationReason: reason,
          cancelOperationId: operationId,
          updatedAt: serverTimestamp(),
        });
        if (activeKeySnaps[i]?.exists()) {
          tx.delete(doc(db, 'activeBookingKeys', buildActiveBookingKey(bk.classId, bk.childId)));
        }
      }

      tx.update(classRef, {
        status: 'CANCELLED',
        bookedCount: 0,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: freshBookings[0]?.parentId ?? actor.uid,
        operationType: 'CLASS_CANCEL_WITH_BOOKINGS',
        classId: gymClass.classId,
        seatDelta: -freshBookings.length,
        payloadFingerprint,
        resultIds: [gymClass.classId, ...freshBookings.map((b) => b.bookingId)],
        createdAt: serverTimestamp(),
      });

      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CLASS_CANCELLED_WITH_BOOKINGS',
        entityType: 'class',
        targetId: gymClass.classId,
        operationId,
        summary: `แอดมินยกเลิกคลาส "${gymClass.className}" และคืนเครดิต ${freshBookings.length} รายการครบทั้งคลาส`.slice(
          0,
          300
        ),
        reason,
      });

      return {
        kind: 'COMMITTED' as const,
        cancelledCount: freshBookings.length,
        refundValidCount,
        releaseExpiredCount,
      };
    });

    if (txRes.kind === 'ERROR') {
      return {
        ok: false,
        errorCode: txRes.errorCode,
        conflict: txRes.conflict,
        error: txRes.error,
      };
    }

    if (txRes.kind === 'REPLAY') {
      return {
        ok: true,
        data: { cancelledCount: 0, refundValidCount: 0, releaseExpiredCount: 0 },
      };
    }

    return {
      ok: true,
      data: {
        cancelledCount: txRes.cancelledCount,
        refundValidCount: txRes.refundValidCount,
        releaseExpiredCount: txRes.releaseExpiredCount,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classes/${input.classId}`);
  }
}
