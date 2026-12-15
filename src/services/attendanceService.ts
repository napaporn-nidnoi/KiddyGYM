import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import type {
  AttendanceTransitionResult,
  ResolveAbsenceInput,
} from '../types/attendance';
import type { BookingRecord } from '../types/booking';
import type { CreditBasketRecord, CreditLedgerEntry, SnapshotSyncStatus } from '../types/credit';
import type { ActorContext, ServiceResult } from '../types/masterData';
import {
  validateAbsenceResolutionReason,
  validateAttendanceTransition,
} from '../utils/attendanceValidation';
import { applyBasketTransition } from '../utils/creditMath';
import { isExpiredAt } from '../utils/expiryCalculator';
import { isIsoInBangkokDateRange } from '../utils/reportMath';
import { computePayloadFingerprint } from '../utils/validators';
import { appendAuditLogToTransaction } from './auditService';
import { parseBookingRecord } from './bookingService';
import { parseClassSchedule } from './classService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parseCreditBasketRecord, parseLedgerEntry } from './paymentService';

export function createAttendanceOperationId(prefix = 'op_att'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'op_att';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${safePrefix}_${Date.now()}_${rand}`.slice(0, 100);
}

function buildSyncStatus(snapFromCache: boolean, pendingWrites: boolean): SnapshotSyncStatus {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  return {
    fromCache: snapFromCache,
    hasPendingWrites: pendingWrites,
    lastSyncedAt: snapFromCache ? null : new Date().toISOString(),
    isOnline,
  };
}

export function subscribeRoster(
  classId: string,
  onUpdate: (bookings: BookingRecord[], syncStatus: SnapshotSyncStatus) => void,
  onError?: (err: Error) => void
): () => void {
  if (!classId) {
    onUpdate([], buildSyncStatus(false, false));
    return () => undefined;
  }

  const q = query(
    collection(db, 'bookings'),
    where('classId', '==', classId),
    limit(250)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
      items.sort((a, b) => {
        const nickCompare = a.childSnapshot.nickname.localeCompare(b.childSnapshot.nickname, 'th');
        if (nickCompare !== 0) return nickCompare;
        return a.childSnapshot.firstName.localeCompare(b.childSnapshot.firstName, 'th');
      });
      onUpdate(items, buildSyncStatus(snap.metadata.fromCache, snap.metadata.hasPendingWrites));
    },
    (err) => {
      if (onError) {
        onError(err);
        return;
      }
      handleFirestoreError(err, OperationType.LIST, `bookings?classId=${classId}`);
    }
  );
}

export function subscribePendingAbsences(
  onUpdate: (bookings: BookingRecord[], syncStatus: SnapshotSyncStatus) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'bookings'),
    where('status', '==', 'ABSENT_PENDING'),
    limit(250)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
      items.sort(
        (a, b) =>
          new Date(b.classSnapshot.startAt).getTime() - new Date(a.classSnapshot.startAt).getTime()
      );
      onUpdate(items, buildSyncStatus(snap.metadata.fromCache, snap.metadata.hasPendingWrites));
    },
    (err) => {
      if (onError) {
        onError(err);
        return;
      }
      handleFirestoreError(err, OperationType.LIST, 'bookings?status=ABSENT_PENDING');
    }
  );
}

export async function listChildAttendance(options: {
  parentId?: string;
  childId?: string;
  startDate?: string;
  endDate?: string;
  limitCount?: number;
}): Promise<BookingRecord[]> {
  try {
    const q = options.parentId
      ? query(
          collection(db, 'bookings'),
          where('parentId', '==', options.parentId),
          limit(options.limitCount ?? 250)
        )
      : query(collection(db, 'bookings'), limit(options.limitCount ?? 250));

    const snap = await getDocs(q);
    let items = snap.docs.map((d) => parseBookingRecord(d.data(), d.id));
    if (options.childId && options.childId !== 'ALL') {
      items = items.filter((b) => b.childId === options.childId);
    }
    if (options.startDate || options.endDate) {
      items = items.filter((b) =>
        isIsoInBangkokDateRange(
          b.classSnapshot.startAt,
          options.startDate ?? '',
          options.endDate ?? ''
        )
      );
    }
    items.sort(
      (a, b) =>
        new Date(b.classSnapshot.startAt).getTime() - new Date(a.classSnapshot.startAt).getTime()
    );
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function checkIn(
  actor: ActorContext,
  bookingId: string,
  operationId: string
): Promise<ServiceResult<AttendanceTransitionResult>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้นที่สามารถเช็คชื่อเข้าเรียนได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถเช็คชื่อและตัดเครดิตเข้าเรียนได้จนกว่าจะเชื่อมต่อเครือข่าย',
    };
  }
  if (!bookingId || !operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'ข้อมูลการจองหรือรหัส operationId ไม่ถูกต้อง' };
  }

  const payloadFingerprint = await computePayloadFingerprint({
    action: 'ATTENDANCE_CHECK_IN',
    bookingId,
  });

  const opRef = doc(db, 'operations', operationId);
  const bookingRef = doc(db, 'bookings', bookingId);
  const safeOpSlug = operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const ledgerId = `ldg_chk_${safeOpSlug}`.slice(0, 128);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, bookingSnap] = await Promise.all([tx.get(opRef), tx.get(bookingRef)]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'ATTENDANCE_CHECK_IN' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        if (!bookingSnap.exists()) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        const existingBooking = parseBookingRecord(bookingSnap.data(), bookingSnap.id);
        const [bskSnap, ldgSnap] = await Promise.all([
          tx.get(doc(db, 'creditBaskets', existingBooking.allocation.basketId)),
          tx.get(doc(db, 'creditLedger', ledgerId)),
        ]);
        return {
          kind: 'REPLAY' as const,
          data: {
            booking: existingBooking,
            basket: bskSnap.exists()
              ? parseCreditBasketRecord(bskSnap.data()!, bskSnap.id)
              : undefined,
            ledgerEntry: ldgSnap.exists()
              ? parseLedgerEntry(ldgSnap.data()!, ldgSnap.id)
              : undefined,
            idempotentReplay: true,
          } satisfies AttendanceTransitionResult,
        };
      }

      if (!bookingSnap.exists()) {
        return { kind: 'BOOKING_NOT_FOUND' as const };
      }

      const booking = parseBookingRecord(bookingSnap.data(), bookingSnap.id);
      const classRef = doc(db, 'classes', booking.classId);
      const basketRef = doc(db, 'creditBaskets', booking.allocation.basketId);

      const [classSnap, basketSnap] = await Promise.all([tx.get(classRef), tx.get(basketRef)]);
      if (!classSnap.exists()) {
        return { kind: 'CLASS_NOT_FOUND' as const };
      }
      if (!basketSnap.exists()) {
        return { kind: 'BASKET_NOT_FOUND' as const };
      }

      const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);
      const basket = parseCreditBasketRecord(basketSnap.data(), basketSnap.id);

      const validation = validateAttendanceTransition(
        booking.status,
        'CHECK_IN',
        gymClass.status
      );
      if (!validation.valid) {
        return {
          kind: 'INVALID_STATE' as const,
          error: validation.error ?? 'ไม่สามารถเช็คชื่อรายการนี้ได้',
          conflict:
            validation.errorCode === 'ALREADY_COMPLETED' ||
            validation.errorCode === 'BOOKING_CANCELLED' ||
            validation.errorCode === 'TERMINAL_LOCKED',
        };
      }

      const now = new Date();
      let transition;
      try {
        transition = applyBasketTransition(basket, 'CHECK_IN', 1, now);
      } catch (err) {
        return {
          kind: 'BASKET_ERROR' as const,
          error: err instanceof Error ? err.message : 'ยอดเครดิตที่จองไว้ไม่เพียงพอสำหรับเช็คชื่อ',
        };
      }

      const ledgerRef = doc(db, 'creditLedger', ledgerId);
      const childDisplay = `${booking.childSnapshot.nickname} (${booking.childSnapshot.firstName})`;
      const note = `เช็คชื่อเข้าเรียน "${gymClass.className}" · ${childDisplay}`.slice(0, 200);

      tx.update(bookingRef, {
        status: 'COMPLETED',
        checkedInAt: serverTimestamp(),
        checkedInBy: actor.uid,
        attendanceOperationId: operationId,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.update(basketRef, {
        reservedCredits: transition.nextBasket.reservedCredits,
        consumedCredits: transition.nextBasket.consumedCredits,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(ledgerRef, {
        entryId: ledgerId,
        operationId,
        parentId: booking.parentId,
        basketId: basket.basketId,
        paymentId: basket.paymentId,
        bookingId: booking.bookingId,
        childId: booking.childId,
        eventType: 'CHECK_IN',
        quantity: 1,
        deltaAvailable: 0,
        deltaReserved: -1,
        deltaConsumed: 1,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode: 'ATTENDANCE_CHECK_IN',
        note,
        createdAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: booking.parentId,
        operationType: 'ATTENDANCE_CHECK_IN',
        classId: booking.classId,
        bookingId: booking.bookingId,
        payloadFingerprint,
        resultIds: [booking.bookingId, basket.basketId, ledgerId],
        createdAt: serverTimestamp(),
      });

      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'ATTENDANCE_CHECKED_IN',
        entityType: 'booking',
        targetId: booking.bookingId,
        operationId,
        summary: `เช็คชื่อเข้าเรียน ${childDisplay} ในคลาส "${gymClass.className}" (reserved -1, consumed +1)`.slice(
          0,
          300
        ),
      });

      const nowIso = now.toISOString();
      const nextBooking: BookingRecord = {
        ...booking,
        status: 'COMPLETED',
        checkedInAt: nowIso,
        checkedInBy: actor.uid,
        attendanceOperationId: operationId,
        lastOperationId: operationId,
        updatedAt: nowIso,
      };
      const nextLedger: CreditLedgerEntry = {
        entryId: ledgerId,
        operationId,
        parentId: booking.parentId,
        basketId: basket.basketId,
        paymentId: basket.paymentId,
        bookingId: booking.bookingId,
        childId: booking.childId,
        eventType: 'CHECK_IN',
        quantity: 1,
        deltaAvailable: 0,
        deltaReserved: -1,
        deltaConsumed: 1,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode: 'ATTENDANCE_CHECK_IN',
        note,
        createdAt: nowIso,
      };

      return {
        kind: 'COMMITTED' as const,
        data: {
          booking: nextBooking,
          basket: transition.nextBasket,
          ledgerEntry: nextLedger,
          idempotentReplay: false,
        } satisfies AttendanceTransitionResult,
      };
    });

    switch (txResult.kind) {
      case 'OPERATION_CONFLICT':
        return {
          ok: false,
          conflict: true,
          error: 'รหัสรายการ (operationId) ซ้ำกับคำสั่งอื่นแล้ว กรุณาโหลดข้อมูลล่าสุด',
        };
      case 'BOOKING_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรายการจองสำหรับเด็กคนนี้ (ต้องจองผ่านระบบจองคลาสก่อน)' };
      case 'CLASS_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรอบคลาสของรายการจองนี้' };
      case 'BASKET_NOT_FOUND':
        return { ok: false, error: 'ไม่พบตะกร้าเครดิตต้นทางของการจองนี้' };
      case 'INVALID_STATE':
        return { ok: false, conflict: txResult.conflict, error: txResult.error };
      case 'BASKET_ERROR':
        return { ok: false, error: txResult.error };
      case 'REPLAY':
      case 'COMMITTED':
        return { ok: true, data: txResult.data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function markAbsent(
  actor: ActorContext,
  bookingId: string,
  operationId: string
): Promise<ServiceResult<AttendanceTransitionResult>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้นที่สามารถบันทึกขาดเรียนได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถบันทึกสถานะขาดเรียนได้จนกว่าจะเชื่อมต่อเครือข่าย',
    };
  }
  if (!bookingId || !operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'ข้อมูลการจองหรือรหัส operationId ไม่ถูกต้อง' };
  }

  const payloadFingerprint = await computePayloadFingerprint({
    action: 'ABSENCE_MARK',
    bookingId,
  });

  const opRef = doc(db, 'operations', operationId);
  const bookingRef = doc(db, 'bookings', bookingId);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, bookingSnap] = await Promise.all([tx.get(opRef), tx.get(bookingRef)]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'ABSENCE_MARK' ||
          opData.payloadFingerprint !== payloadFingerprint ||
          !bookingSnap.exists()
        ) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        return {
          kind: 'REPLAY' as const,
          data: {
            booking: parseBookingRecord(bookingSnap.data(), bookingSnap.id),
            idempotentReplay: true,
          } satisfies AttendanceTransitionResult,
        };
      }

      if (!bookingSnap.exists()) {
        return { kind: 'BOOKING_NOT_FOUND' as const };
      }
      const booking = parseBookingRecord(bookingSnap.data(), bookingSnap.id);
      const classSnap = await tx.get(doc(db, 'classes', booking.classId));
      if (!classSnap.exists()) {
        return { kind: 'CLASS_NOT_FOUND' as const };
      }
      const gymClass = parseClassSchedule(classSnap.data(), classSnap.id);

      const validation = validateAttendanceTransition(
        booking.status,
        'MARK_ABSENT',
        gymClass.status
      );
      if (!validation.valid) {
        return {
          kind: 'INVALID_STATE' as const,
          error: validation.error ?? 'ไม่สามารถบันทึกขาดเรียนรายการนี้ได้',
          conflict: true,
        };
      }

      tx.update(bookingRef, {
        status: 'ABSENT_PENDING',
        absenceMarkedAt: serverTimestamp(),
        absenceMarkedBy: actor.uid,
        attendanceOperationId: operationId,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: booking.parentId,
        operationType: 'ABSENCE_MARK',
        classId: booking.classId,
        bookingId: booking.bookingId,
        payloadFingerprint,
        resultIds: [booking.bookingId],
        createdAt: serverTimestamp(),
      });

      const childDisplay = `${booking.childSnapshot.nickname} (${booking.childSnapshot.firstName})`;
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'ABSENCE_MARKED',
        entityType: 'booking',
        targetId: booking.bookingId,
        operationId,
        summary: `บันทึกขาดเรียนรอพิจารณา ${childDisplay} ในคลาส "${gymClass.className}" (ยังไม่เปลี่ยนยอดเครดิต)`.slice(
          0,
          300
        ),
      });

      const nowIso = new Date().toISOString();
      return {
        kind: 'COMMITTED' as const,
        data: {
          booking: {
            ...booking,
            status: 'ABSENT_PENDING',
            absenceMarkedAt: nowIso,
            absenceMarkedBy: actor.uid,
            attendanceOperationId: operationId,
            lastOperationId: operationId,
            updatedAt: nowIso,
          },
          idempotentReplay: false,
        } satisfies AttendanceTransitionResult,
      };
    });

    switch (txResult.kind) {
      case 'OPERATION_CONFLICT':
        return {
          ok: false,
          conflict: true,
          error: 'รหัส operationId ซ้ำกับคำสั่งอื่นแล้ว กรุณาโหลดข้อมูลล่าสุด',
        };
      case 'BOOKING_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรายการจองนี้' };
      case 'CLASS_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรอบคลาสของรายการจองนี้' };
      case 'INVALID_STATE':
        return { ok: false, conflict: txResult.conflict, error: txResult.error };
      case 'REPLAY':
      case 'COMMITTED':
        return { ok: true, data: txResult.data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function resolveAbsence(
  actor: ActorContext,
  input: ResolveAbsenceInput,
  operationId: string
): Promise<ServiceResult<AttendanceTransitionResult>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้นที่สามารถพิจารณาคืนเครดิตกรณีขาดเรียนได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถบันทึกรายการพิจารณาขาดเรียนได้',
    };
  }
  if (!input.bookingId || !operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'รหัสการจองหรือ operationId ไม่ถูกต้อง' };
  }

  const reasonCheck = validateAbsenceResolutionReason(input.reason);
  if (!reasonCheck.valid) {
    return {
      ok: false,
      fieldErrors: { reason: reasonCheck.error ?? 'กรุณาระบุเหตุผล' },
      error: reasonCheck.error,
    };
  }

  const cleanReason = reasonCheck.cleanReason;
  const opType = input.decision === 'REFUND' ? 'ABSENCE_REFUND' : 'ABSENCE_FORFEIT';
  const payloadFingerprint = await computePayloadFingerprint({
    action: opType,
    bookingId: input.bookingId,
    decision: input.decision,
    reason: cleanReason,
  });

  const opRef = doc(db, 'operations', operationId);
  const bookingRef = doc(db, 'bookings', input.bookingId);
  const safeOpSlug = operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const ledgerId = `ldg_abs_${safeOpSlug}`.slice(0, 128);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, bookingSnap] = await Promise.all([tx.get(opRef), tx.get(bookingRef)]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== opType ||
          opData.payloadFingerprint !== payloadFingerprint ||
          !bookingSnap.exists()
        ) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        const existingBooking = parseBookingRecord(bookingSnap.data(), bookingSnap.id);
        const [bskSnap, ldgSnap] = await Promise.all([
          tx.get(doc(db, 'creditBaskets', existingBooking.allocation.basketId)),
          tx.get(doc(db, 'creditLedger', ledgerId)),
        ]);
        return {
          kind: 'REPLAY' as const,
          data: {
            booking: existingBooking,
            basket: bskSnap.exists()
              ? parseCreditBasketRecord(bskSnap.data()!, bskSnap.id)
              : undefined,
            ledgerEntry: ldgSnap.exists()
              ? parseLedgerEntry(ldgSnap.data()!, ldgSnap.id)
              : undefined,
            idempotentReplay: true,
          } satisfies AttendanceTransitionResult,
        };
      }

      if (!bookingSnap.exists()) {
        return { kind: 'BOOKING_NOT_FOUND' as const };
      }

      const booking = parseBookingRecord(bookingSnap.data(), bookingSnap.id);
      const basketRef = doc(db, 'creditBaskets', booking.allocation.basketId);
      const basketSnap = await tx.get(basketRef);
      if (!basketSnap.exists()) {
        return { kind: 'BASKET_NOT_FOUND' as const };
      }
      const basket = parseCreditBasketRecord(basketSnap.data(), basketSnap.id);

      const action = input.decision === 'REFUND' ? 'RESOLVE_REFUND' : 'RESOLVE_FORFEIT';
      const validation = validateAttendanceTransition(booking.status, action);
      if (!validation.valid) {
        return {
          kind: 'INVALID_STATE' as const,
          error: validation.error ?? 'รายการนี้ไม่อยู่ในสถานะรอพิจารณาขาดเรียนแล้ว',
          conflict: true,
        };
      }

      const now = new Date();
      let eventType: 'RELEASE_VALID' | 'RELEASE_EXPIRED' | 'NO_SHOW_FORFEIT';
      let nextBookingStatus: 'ABSENT_REFUNDED' | 'ABSENT_FORFEITED';

      if (input.decision === 'REFUND') {
        const expiredNow = isExpiredAt(basket.expiresAt, now);
        eventType = expiredNow ? 'RELEASE_EXPIRED' : 'RELEASE_VALID';
        nextBookingStatus = 'ABSENT_REFUNDED';
      } else {
        eventType = 'NO_SHOW_FORFEIT';
        nextBookingStatus = 'ABSENT_FORFEITED';
      }

      let transition;
      try {
        transition = applyBasketTransition(basket, eventType, 1, now);
      } catch (err) {
        return {
          kind: 'BASKET_ERROR' as const,
          error: err instanceof Error ? err.message : 'ไม่สามารถปรับยอดตะกร้าเครดิตได้',
        };
      }

      if (eventType === 'RELEASE_VALID') {
        tx.update(basketRef, {
          availableCredits: transition.nextBasket.availableCredits,
          reservedCredits: transition.nextBasket.reservedCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });
      } else if (eventType === 'RELEASE_EXPIRED') {
        tx.update(basketRef, {
          reservedCredits: transition.nextBasket.reservedCredits,
          expiredCredits: transition.nextBasket.expiredCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(basketRef, {
          reservedCredits: transition.nextBasket.reservedCredits,
          consumedCredits: transition.nextBasket.consumedCredits,
          lastOperationId: operationId,
          updatedAt: serverTimestamp(),
        });
      }

      const ledgerRef = doc(db, 'creditLedger', ledgerId);
      const childDisplay = `${booking.childSnapshot.nickname} (${booking.childSnapshot.firstName})`;
      const note =
        input.decision === 'REFUND'
          ? `คืนเครดิตขาดเรียน (${eventType === 'RELEASE_EXPIRED' ? 'หมดอายุไป expired' : 'กลับพร้อมใช้'}) · ${childDisplay}: ${cleanReason}`.slice(
              0,
              200
            )
          : `ไม่คืนเครดิตขาดเรียน (ตัดสิทธิ์) · ${childDisplay}: ${cleanReason}`.slice(0, 200);

      const reasonCode =
        eventType === 'RELEASE_VALID'
          ? 'ADMIN_ABSENCE_REFUND_VALID'
          : eventType === 'RELEASE_EXPIRED'
            ? 'ADMIN_ABSENCE_REFUND_EXPIRED'
            : 'ADMIN_ABSENCE_FORFEIT';

      tx.set(ledgerRef, {
        entryId: ledgerId,
        operationId,
        parentId: booking.parentId,
        basketId: basket.basketId,
        paymentId: basket.paymentId,
        bookingId: booking.bookingId,
        childId: booking.childId,
        eventType,
        quantity: 1,
        deltaAvailable: transition.deltas.deltaAvailable,
        deltaReserved: transition.deltas.deltaReserved,
        deltaConsumed: transition.deltas.deltaConsumed,
        deltaExpired: transition.deltas.deltaExpired,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode,
        note,
        createdAt: serverTimestamp(),
      });

      tx.update(bookingRef, {
        status: nextBookingStatus,
        resolvedAt: serverTimestamp(),
        resolvedBy: actor.uid,
        resolutionReason: cleanReason,
        resolutionOperationId: operationId,
        lastOperationId: operationId,
        updatedAt: serverTimestamp(),
      });

      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: booking.parentId,
        operationType: opType,
        classId: booking.classId,
        bookingId: booking.bookingId,
        payloadFingerprint,
        resultIds: [booking.bookingId, basket.basketId, ledgerId],
        createdAt: serverTimestamp(),
      });

      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: input.decision === 'REFUND' ? 'ABSENCE_REFUNDED' : 'ABSENCE_FORFEITED',
        entityType: 'booking',
        targetId: booking.bookingId,
        operationId,
        summary:
          input.decision === 'REFUND'
            ? `คืนเครดิตขาดเรียนให้ ${childDisplay} (${eventType === 'RELEASE_EXPIRED' ? 'หมดอายุ -> expired' : 'คืนเข้าพร้อมใช้'})`.slice(
                0,
                300
              )
            : `ไม่คืนเครดิตขาดเรียน ${childDisplay} (reserved -1, consumed +1 / NO_SHOW_FORFEIT)`.slice(
                0,
                300
              ),
        reason: cleanReason,
      });

      const nowIso = now.toISOString();
      const nextBooking: BookingRecord = {
        ...booking,
        status: nextBookingStatus,
        resolvedAt: nowIso,
        resolvedBy: actor.uid,
        resolutionReason: cleanReason,
        resolutionOperationId: operationId,
        lastOperationId: operationId,
        updatedAt: nowIso,
      };
      const nextLedger: CreditLedgerEntry = {
        entryId: ledgerId,
        operationId,
        parentId: booking.parentId,
        basketId: basket.basketId,
        paymentId: basket.paymentId,
        bookingId: booking.bookingId,
        childId: booking.childId,
        eventType,
        quantity: 1,
        deltaAvailable: transition.deltas.deltaAvailable,
        deltaReserved: transition.deltas.deltaReserved,
        deltaConsumed: transition.deltas.deltaConsumed,
        deltaExpired: transition.deltas.deltaExpired,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode,
        note,
        createdAt: nowIso,
      };

      return {
        kind: 'COMMITTED' as const,
        data: {
          booking: nextBooking,
          basket: transition.nextBasket,
          ledgerEntry: nextLedger,
          idempotentReplay: false,
        } satisfies AttendanceTransitionResult,
      };
    });

    switch (txResult.kind) {
      case 'OPERATION_CONFLICT':
        return {
          ok: false,
          conflict: true,
          error: 'รหัส operationId ซ้ำกับคำสั่งอื่นแล้ว กรุณาลองใหม่อีกครั้ง',
        };
      case 'BOOKING_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรายการจองนี้ในระบบ' };
      case 'BASKET_NOT_FOUND':
        return { ok: false, error: 'ไม่พบตะกร้าเครดิตต้นทางของรายการนี้' };
      case 'INVALID_STATE':
        return { ok: false, conflict: txResult.conflict, error: txResult.error };
      case 'BASKET_ERROR':
        return { ok: false, error: txResult.error };
      case 'REPLAY':
      case 'COMMITTED':
        return { ok: true, data: txResult.data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${input.bookingId}`);
  }
}
