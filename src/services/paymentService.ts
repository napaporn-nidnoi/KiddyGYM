import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { CourseSnapshot, CreditBasketRecord, CreditLedgerEntry } from '../types/credit';
import type { ActorContext, ServiceResult } from '../types/masterData';
import type {
  ConfirmPaymentInput,
  ConfirmPaymentResult,
  PaymentMethod,
  PaymentRecord,
  ReversePaymentInput,
  ReversePaymentResult,
} from '../types/payment';
import { bangkokDateTimeToDate, dateToBangkokDateString, formatSatangToThb } from '../utils/dateUtils';
import { calculateExpiry } from '../utils/expiryCalculator';
import { computePayloadFingerprint, validatePaymentInput } from '../utils/validators';
import { appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function parseCourseSnapshot(raw: unknown): CourseSnapshot {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const accessType = obj.accessType === 'SPECIFIC_CLASSES' ? 'SPECIFIC_CLASSES' : 'ALL_CLASSES';
  const allowed = Array.isArray(obj.allowedClassTypeIds)
    ? obj.allowedClassTypeIds.filter((x): x is string => typeof x === 'string')
    : [];

  return {
    courseName: String(obj.courseName ?? ''),
    creditAmount: Number(obj.creditAmount ?? 1),
    priceSatang: Number(obj.priceSatang ?? 0),
    validityDays: Number(obj.validityDays ?? 30),
    accessType,
    allowedClassTypeIds: accessType === 'ALL_CLASSES' ? [] : allowed,
  };
}

export function parsePaymentRecord(raw: Record<string, unknown>, id: string): PaymentRecord {
  const method: PaymentMethod =
    raw.paymentMethod === 'CASH' || raw.paymentMethod === 'TRANSFER' || raw.paymentMethod === 'OTHER'
      ? raw.paymentMethod
      : 'TRANSFER';

  return {
    paymentId: String(raw.paymentId ?? id),
    parentId: String(raw.parentId ?? ''),
    courseId: String(raw.courseId ?? ''),
    basketId: String(raw.basketId ?? ''),
    courseSnapshot: parseCourseSnapshot(raw.courseSnapshot),
    amountSatang: Number(raw.amountSatang ?? 0),
    currency: 'THB',
    paymentMethod: method,
    paymentReference: typeof raw.paymentReference === 'string' ? raw.paymentReference : undefined,
    paidAt: timestampToIso(raw.paidAt),
    recordedAt: timestampToIso(raw.recordedAt),
    recordedBy: String(raw.recordedBy ?? ''),
    status: raw.status === 'REVERSED' ? 'REVERSED' : 'CONFIRMED',
    operationId: String(raw.operationId ?? ''),
    reversalReason: typeof raw.reversalReason === 'string' ? raw.reversalReason : undefined,
    reversedAt: raw.reversedAt ? timestampToIso(raw.reversedAt) : undefined,
    reversedBy: typeof raw.reversedBy === 'string' ? raw.reversedBy : undefined,
  };
}

export function parseCreditBasketRecord(raw: Record<string, unknown>, id: string): CreditBasketRecord {
  return {
    basketId: String(raw.basketId ?? id),
    parentId: String(raw.parentId ?? ''),
    paymentId: String(raw.paymentId ?? ''),
    courseId: String(raw.courseId ?? ''),
    courseSnapshot: parseCourseSnapshot(raw.courseSnapshot),
    purchasedCredits: Number(raw.purchasedCredits ?? 0),
    availableCredits: Number(raw.availableCredits ?? 0),
    reservedCredits: Number(raw.reservedCredits ?? 0),
    consumedCredits: Number(raw.consumedCredits ?? 0),
    expiredCredits: Number(raw.expiredCredits ?? 0),
    revokedCredits: Number(raw.revokedCredits ?? 0),
    validFrom: timestampToIso(raw.validFrom),
    expiresAt: timestampToIso(raw.expiresAt),
    status: raw.status === 'REVERSED' ? 'REVERSED' : 'ACTIVE',
    operationId: String(raw.operationId ?? ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function parseLedgerEntry(raw: Record<string, unknown>, id: string): CreditLedgerEntry {
  return {
    entryId: String(raw.entryId ?? id),
    operationId: String(raw.operationId ?? ''),
    parentId: String(raw.parentId ?? ''),
    basketId: String(raw.basketId ?? ''),
    paymentId: typeof raw.paymentId === 'string' ? raw.paymentId : undefined,
    bookingId: typeof raw.bookingId === 'string' ? raw.bookingId : undefined,
    childId: typeof raw.childId === 'string' ? raw.childId : undefined,
    eventType: String(raw.eventType ?? 'PURCHASE') as CreditLedgerEntry['eventType'],
    quantity: Number(raw.quantity ?? 0),
    deltaAvailable: Number(raw.deltaAvailable ?? 0),
    deltaReserved: Number(raw.deltaReserved ?? 0),
    deltaConsumed: Number(raw.deltaConsumed ?? 0),
    deltaExpired: Number(raw.deltaExpired ?? 0),
    deltaRevoked: Number(raw.deltaRevoked ?? 0),
    actorUid: String(raw.actorUid ?? ''),
    reasonCode: String(raw.reasonCode ?? ''),
    note: typeof raw.note === 'string' ? raw.note : undefined,
    createdAt: timestampToIso(raw.createdAt),
  };
}

export function createOperationId(prefix = 'op'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'op';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${safePrefix}_${Date.now()}_${rand}`.slice(0, 80);
}

function deriveSafeId(prefix: string, operationId: string): string {
  const sanitizedOp = operationId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${prefix}_${sanitizedOp}`.slice(0, 128);
}

export async function confirmPayment(
  actor: ActorContext,
  input: ConfirmPaymentInput,
  operationId: string
): Promise<ServiceResult<ConfirmPaymentResult>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin ที่ใช้งานอยู่เท่านั้นจึงจะบันทึกรับชำระเงินได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถยืนยันรับชำระเงินและเติมเครดิตได้จนกว่าจะเชื่อมต่อเครือข่าย',
    };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'รหัส operationId ไม่ถูกต้อง' };
  }

  const baseValidation = validatePaymentInput(input);
  if (!baseValidation.valid) {
    return { ok: false, fieldErrors: baseValidation.errors };
  }

  const cleanReference = (input.paymentReference ?? '').trim().slice(0, 120);
  const payloadFingerprint = await computePayloadFingerprint({
    parentId: input.parentId,
    courseId: input.courseId,
    paidDate: input.paidDate,
    paymentMethod: input.paymentMethod,
    amountSatang: input.amountSatang,
    paymentReference: cleanReference,
  });

  const opRef = doc(db, 'operations', operationId);
  const parentRef = doc(db, 'parents', input.parentId);
  const courseRef = doc(db, 'courses', input.courseId);

  const paymentId = deriveSafeId('pay', operationId);
  const basketId = deriveSafeId('bsk', operationId);
  const entryId = deriveSafeId('ldg', operationId);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, parentSnap, courseSnap] = await Promise.all([
        tx.get(opRef),
        tx.get(parentRef),
        tx.get(courseRef),
      ]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'PAYMENT_TOPUP' ||
          opData.parentId !== input.parentId ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        const ids = Array.isArray(opData.resultIds) ? opData.resultIds.map(String) : [];
        const existingPayId = ids[0] || paymentId;
        const existingBskId = ids[1] || basketId;
        const existingLdgId = ids[2] || entryId;

        const [paySnap, bskSnap, ldgSnap] = await Promise.all([
          tx.get(doc(db, 'payments', existingPayId)),
          tx.get(doc(db, 'creditBaskets', existingBskId)),
          tx.get(doc(db, 'creditLedger', existingLdgId)),
        ]);

        if (!paySnap.exists() || !bskSnap.exists() || !ldgSnap.exists()) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }

        return {
          kind: 'REPLAY' as const,
          data: {
            payment: parsePaymentRecord(paySnap.data(), paySnap.id),
            basket: parseCreditBasketRecord(bskSnap.data(), bskSnap.id),
            ledgerEntry: parseLedgerEntry(ldgSnap.data(), ldgSnap.id),
            idempotentReplay: true,
          } satisfies ConfirmPaymentResult,
        };
      }

      if (!parentSnap.exists()) return { kind: 'PARENT_NOT_FOUND' as const };
      const parentData = parentSnap.data();
      if (parentData.status !== 'active') return { kind: 'PARENT_SUSPENDED' as const };

      if (!courseSnap.exists()) return { kind: 'COURSE_NOT_FOUND' as const };
      const courseData = courseSnap.data();
      if (courseData.status !== 'ACTIVE') return { kind: 'COURSE_INACTIVE' as const };

      const courseSnapshot = parseCourseSnapshot(courseData);
      if (
        !Number.isInteger(courseSnapshot.creditAmount) ||
        courseSnapshot.creditAmount <= 0 ||
        !Number.isInteger(courseSnapshot.validityDays) ||
        courseSnapshot.validityDays <= 0
      ) {
        return { kind: 'COURSE_INVALID' as const };
      }

      if (input.amountSatang !== courseSnapshot.priceSatang) {
        return {
          kind: 'AMOUNT_MISMATCH' as const,
          expectedSatang: courseSnapshot.priceSatang,
        };
      }

      const todayBangkok = dateToBangkokDateString(new Date());
      const paidAtDate =
        input.paidDate === todayBangkok
          ? new Date()
          : (bangkokDateTimeToDate(input.paidDate, '12:00') ?? new Date());
      const expiry = calculateExpiry(paidAtDate, courseSnapshot.validityDays);

      const paymentRef = doc(db, 'payments', paymentId);
      const basketRef = doc(db, 'creditBaskets', basketId);
      const ledgerRef = doc(db, 'creditLedger', entryId);

      const paymentPayload: Record<string, unknown> = {
        paymentId,
        parentId: input.parentId,
        courseId: input.courseId,
        basketId,
        courseSnapshot,
        amountSatang: input.amountSatang,
        currency: 'THB',
        paymentMethod: input.paymentMethod,
        paidAt: Timestamp.fromDate(paidAtDate),
        recordedAt: serverTimestamp(),
        recordedBy: actor.uid,
        status: 'CONFIRMED',
        operationId,
      };
      if (cleanReference) {
        paymentPayload.paymentReference = cleanReference;
      }

      const basketPayload = {
        basketId,
        parentId: input.parentId,
        paymentId,
        courseId: input.courseId,
        courseSnapshot,
        purchasedCredits: courseSnapshot.creditAmount,
        availableCredits: courseSnapshot.creditAmount,
        reservedCredits: 0,
        consumedCredits: 0,
        expiredCredits: 0,
        revokedCredits: 0,
        validFrom: Timestamp.fromDate(expiry.validFrom),
        expiresAt: Timestamp.fromDate(expiry.expiresAt),
        status: 'ACTIVE',
        operationId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const ledgerPayload = {
        entryId,
        operationId,
        parentId: input.parentId,
        basketId,
        paymentId,
        eventType: 'PURCHASE',
        quantity: courseSnapshot.creditAmount,
        deltaAvailable: courseSnapshot.creditAmount,
        deltaReserved: 0,
        deltaConsumed: 0,
        deltaExpired: 0,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode: 'ADMIN_PAYMENT_CONFIRMED',
        note: `รับชำระคอร์ส "${courseSnapshot.courseName}" (${formatSatangToThb(input.amountSatang)} บาท)`.slice(0, 200),
        createdAt: serverTimestamp(),
      };

      tx.set(paymentRef, paymentPayload);
      tx.set(basketRef, basketPayload);
      tx.set(ledgerRef, ledgerPayload);
      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: input.parentId,
        operationType: 'PAYMENT_TOPUP',
        payloadFingerprint,
        resultIds: [paymentId, basketId, entryId],
        createdAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'PAYMENT_CONFIRMED',
        entityType: 'payment',
        targetId: paymentId,
        operationId,
        summary: `รับชำระ ${formatSatangToThb(input.amountSatang)} บาท · เติม ${courseSnapshot.creditAmount} ครั้ง (${courseSnapshot.courseName})`.slice(0, 300),
      });

      const nowIso = new Date().toISOString();
      return {
        kind: 'CREATED' as const,
        data: {
          payment: {
            paymentId,
            parentId: input.parentId,
            courseId: input.courseId,
            basketId,
            courseSnapshot,
            amountSatang: input.amountSatang,
            currency: 'THB',
            paymentMethod: input.paymentMethod,
            paymentReference: cleanReference || undefined,
            paidAt: paidAtDate.toISOString(),
            recordedAt: nowIso,
            recordedBy: actor.uid,
            status: 'CONFIRMED',
            operationId,
          },
          basket: {
            basketId,
            parentId: input.parentId,
            paymentId,
            courseId: input.courseId,
            courseSnapshot,
            purchasedCredits: courseSnapshot.creditAmount,
            availableCredits: courseSnapshot.creditAmount,
            reservedCredits: 0,
            consumedCredits: 0,
            expiredCredits: 0,
            revokedCredits: 0,
            validFrom: expiry.validFrom.toISOString(),
            expiresAt: expiry.expiresAt.toISOString(),
            status: 'ACTIVE',
            operationId,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          ledgerEntry: {
            entryId,
            operationId,
            parentId: input.parentId,
            basketId,
            paymentId,
            eventType: 'PURCHASE',
            quantity: courseSnapshot.creditAmount,
            deltaAvailable: courseSnapshot.creditAmount,
            deltaReserved: 0,
            deltaConsumed: 0,
            deltaExpired: 0,
            deltaRevoked: 0,
            actorUid: actor.uid,
            reasonCode: 'ADMIN_PAYMENT_CONFIRMED',
            note: ledgerPayload.note,
            createdAt: nowIso,
          },
          idempotentReplay: false,
        } satisfies ConfirmPaymentResult,
      };
    });

    switch (txResult.kind) {
      case 'OPERATION_CONFLICT':
        return {
          ok: false,
          conflict: true,
          error: 'รหัสรายการ (operationId) นี้ถูกใช้งานกับข้อมูลชุดอื่นแล้ว กรุณาสร้างรายการใหม่',
        };
      case 'PARENT_NOT_FOUND':
        return { ok: false, error: 'ไม่พบบัญชีผู้ปกครองในระบบ' };
      case 'PARENT_SUSPENDED':
        return { ok: false, error: 'บัญชีผู้ปกครองถูกระงับการใช้งาน ไม่สามารถเติมเครดิตได้' };
      case 'COURSE_NOT_FOUND':
        return { ok: false, error: 'ไม่พบแพ็กเกจคอร์สที่เลือก' };
      case 'COURSE_INACTIVE':
        return { ok: false, error: 'แพ็กเกจคอร์สถูกปิดใช้งานแล้ว กรุณาเลือกแพ็กเกจอื่น' };
      case 'COURSE_INVALID':
        return { ok: false, error: 'ข้อมูลเครดิตหรืออายุคอร์สไม่ถูกต้อง' };
      case 'AMOUNT_MISMATCH':
        return {
          ok: false,
          fieldErrors: {
            amountSatang: `จำนวนเงินไม่ตรงราคาแพ็กเกจล่าสุด (${formatSatangToThb(txResult.expectedSatang)} บาท)`,
          },
          error: 'จำนวนเงินที่รับไม่ตรงกับราคาแพ็กเกจ',
        };
      case 'REPLAY':
      case 'CREATED':
        return { ok: true, data: txResult.data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export async function reverseUnusedPayment(
  actor: ActorContext,
  input: ReversePaymentInput,
  operationId: string
): Promise<ServiceResult<ReversePaymentResult>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้นที่สามารถยกเลิกรายการรับเงินที่ผิดพลาดได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถยกเลิกรายการได้' };
  }
  const reason = input.reason.trim().slice(0, 200);
  if (!reason) {
    return { ok: false, fieldErrors: { reason: 'กรุณาระบุเหตุผลในการยกเลิกรายการ' } };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'รหัส operationId ไม่ถูกต้อง' };
  }

  const payloadFingerprint = await computePayloadFingerprint({
    paymentId: input.paymentId,
    reason,
  });

  const opRef = doc(db, 'operations', operationId);
  const paymentRef = doc(db, 'payments', input.paymentId);
  const entryId = deriveSafeId('ldg_rev', operationId);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, paySnap] = await Promise.all([tx.get(opRef), tx.get(paymentRef)]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'PAYMENT_REVERSE' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        const ids = Array.isArray(opData.resultIds) ? opData.resultIds.map(String) : [];
        const existingBskId = ids[1] ?? '';
        const existingLdgId = ids[2] ?? entryId;
        const [bskSnap, ldgSnap] = await Promise.all([
          existingBskId ? tx.get(doc(db, 'creditBaskets', existingBskId)) : Promise.resolve(null),
          tx.get(doc(db, 'creditLedger', existingLdgId)),
        ]);
        if (!paySnap.exists() || !bskSnap?.exists() || !ldgSnap.exists()) {
          return { kind: 'OPERATION_CONFLICT' as const };
        }
        return {
          kind: 'REPLAY' as const,
          data: {
            payment: parsePaymentRecord(paySnap.data(), paySnap.id),
            basket: parseCreditBasketRecord(bskSnap.data(), bskSnap.id),
            ledgerEntry: parseLedgerEntry(ldgSnap.data(), ldgSnap.id),
            idempotentReplay: true,
          } satisfies ReversePaymentResult,
        };
      }

      if (!paySnap.exists()) return { kind: 'NOT_FOUND' as const };
      const existingPayment = parsePaymentRecord(paySnap.data(), paySnap.id);

      const basketRef = doc(db, 'creditBaskets', existingPayment.basketId);
      const bskSnap = await tx.get(basketRef);
      if (!bskSnap.exists()) return { kind: 'BASKET_NOT_FOUND' as const };
      const existingBasket = parseCreditBasketRecord(bskSnap.data(), bskSnap.id);

      if (existingPayment.status === 'REVERSED' || existingBasket.status === 'REVERSED') {
        return { kind: 'ALREADY_REVERSED' as const };
      }

      if (
        existingBasket.reservedCredits > 0 ||
        existingBasket.consumedCredits > 0 ||
        existingBasket.expiredCredits > 0 ||
        existingBasket.revokedCredits > 0 ||
        existingBasket.availableCredits !== existingBasket.purchasedCredits
      ) {
        return { kind: 'BASKET_ALREADY_USED' as const };
      }

      const qty = existingBasket.availableCredits;
      const ledgerRef = doc(db, 'creditLedger', entryId);

      tx.update(paymentRef, {
        status: 'REVERSED',
        reversalReason: reason,
        reversedAt: serverTimestamp(),
        reversedBy: actor.uid,
      });
      tx.update(basketRef, {
        status: 'REVERSED',
        availableCredits: 0,
        revokedCredits: qty,
        updatedAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        entryId,
        operationId,
        parentId: existingPayment.parentId,
        basketId: existingBasket.basketId,
        paymentId: existingPayment.paymentId,
        eventType: 'REVERSE_UNUSED',
        quantity: qty,
        deltaAvailable: -qty,
        deltaReserved: 0,
        deltaConsumed: 0,
        deltaExpired: 0,
        deltaRevoked: qty,
        actorUid: actor.uid,
        reasonCode: 'ADMIN_PAYMENT_REVERSAL',
        note: reason,
        createdAt: serverTimestamp(),
      });
      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: existingPayment.parentId,
        operationType: 'PAYMENT_REVERSE',
        payloadFingerprint,
        resultIds: [existingPayment.paymentId, existingBasket.basketId, entryId],
        createdAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'PAYMENT_REVERSED',
        entityType: 'payment',
        targetId: existingPayment.paymentId,
        operationId,
        summary: `ยกเลิกรายการรับเงิน ${existingPayment.paymentId} (${qty} เครดิตถูกเพิกถอน)`.slice(0, 300),
        reason,
      });

      const nowIso = new Date().toISOString();
      return {
        kind: 'REVERSED' as const,
        data: {
          payment: {
            ...existingPayment,
            status: 'REVERSED',
            reversalReason: reason,
            reversedAt: nowIso,
            reversedBy: actor.uid,
          },
          basket: {
            ...existingBasket,
            status: 'REVERSED',
            availableCredits: 0,
            revokedCredits: qty,
            updatedAt: nowIso,
          },
          ledgerEntry: {
            entryId,
            operationId,
            parentId: existingPayment.parentId,
            basketId: existingBasket.basketId,
            paymentId: existingPayment.paymentId,
            eventType: 'REVERSE_UNUSED',
            quantity: qty,
            deltaAvailable: -qty,
            deltaReserved: 0,
            deltaConsumed: 0,
            deltaExpired: 0,
            deltaRevoked: qty,
            actorUid: actor.uid,
            reasonCode: 'ADMIN_PAYMENT_REVERSAL',
            note: reason,
            createdAt: nowIso,
          },
          idempotentReplay: false,
        } satisfies ReversePaymentResult,
      };
    });

    switch (txResult.kind) {
      case 'OPERATION_CONFLICT':
        return {
          ok: false,
          conflict: true,
          error: 'รหัสรายการ (operationId) ซ้ำกับคำสั่งอื่น กรุณาลองใหม่อีกครั้ง',
        };
      case 'NOT_FOUND':
      case 'BASKET_NOT_FOUND':
        return { ok: false, error: 'ไม่พบรายการชำระเงินหรือตะกร้าเครดิตที่ระบุ' };
      case 'ALREADY_REVERSED':
        return { ok: false, error: 'รายการนี้ถูกยกเลิกไปแล้ว ไม่สามารถยกเลิกซ้ำได้' };
      case 'BASKET_ALREADY_USED':
        return {
          ok: false,
          error:
            'ไม่สามารถยกเลิกได้ เนื่องจากตะกร้าเครดิตนี้มีการจอง ใช้เรียน หรือหมดอายุบางส่วนแล้ว กรุณาตรวจสอบกับผู้ดูแลระบบ',
        };
      case 'REPLAY':
      case 'REVERSED':
        return { ok: true, data: txResult.data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${input.paymentId}`);
  }
}

export interface ListPaymentsResponse {
  items: PaymentRecord[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function listPayments(options?: {
  parentId?: string;
  limitCount?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
}): Promise<ListPaymentsResponse> {
  const pageSize = options?.limitCount ?? 50;
  try {
    let q;
    if (options?.parentId) {
      q = query(
        collection(db, 'payments'),
        where('parentId', '==', options.parentId),
        limit(pageSize + 1)
      );
    } else if (options?.cursorDoc) {
      q = query(
        collection(db, 'payments'),
        orderBy('recordedAt', 'desc'),
        startAfter(options.cursorDoc),
        limit(pageSize + 1)
      );
    } else {
      q = query(
        collection(db, 'payments'),
        orderBy('recordedAt', 'desc'),
        limit(pageSize + 1)
      );
    }

    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = docs.map((d) => parsePaymentRecord(d.data(), d.id));
    if (options?.parentId) {
      items.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
    }
    return {
      items,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}
