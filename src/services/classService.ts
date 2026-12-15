import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ActorContext,
  ClassScheduleInput,
  ClassScheduleRecord,
  ClassScheduleStatus,
  ServiceResult,
} from '../types/masterData';
import { validateClassScheduleInput } from '../utils/validators';
import { appendAuditLogToBatch, appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const VALID_STATUSES = new Set<ClassScheduleStatus>([
  'DRAFT',
  'OPEN',
  'CLOSED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
]);

export function parseClassSchedule(raw: Record<string, unknown>, id: string): ClassScheduleRecord {
  const statusRaw = typeof raw.status === 'string' ? raw.status : 'DRAFT';
  return {
    classId: String(raw.classId ?? id),
    classTypeId: String(raw.classTypeId ?? ''),
    className: String(raw.className ?? ''),
    description: String(raw.description ?? ''),
    minAge: Number(raw.minAge ?? 5),
    maxAge: Number(raw.maxAge ?? 15),
    classDate: String(raw.classDate ?? ''),
    startAt: timestampToIso(raw.startAt),
    endAt: timestampToIso(raw.endAt),
    maxCapacity: Number(raw.maxCapacity ?? 10),
    bookedCount: Number(raw.bookedCount ?? 0),
    instructor: String(raw.instructor ?? ''),
    location: String(raw.location ?? ''),
    status: VALID_STATUSES.has(statusRaw as ClassScheduleStatus)
      ? (statusRaw as ClassScheduleStatus)
      : 'DRAFT',
    createdBy: String(raw.createdBy ?? ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function listClasses(options?: {
  openOnlyForParent?: boolean;
  limitCount?: number;
}): Promise<ClassScheduleRecord[]> {
  const maxItems = options?.limitCount ?? 200;
  try {
    const q = options?.openOnlyForParent
      ? query(collection(db, 'classes'), where('status', '==', 'OPEN'), limit(maxItems))
      : query(collection(db, 'classes'), orderBy('startAt', 'asc'), limit(maxItems));

    const snap = await getDocs(q);
    const items = snap.docs.map((d) => parseClassSchedule(d.data(), d.id));
    items.sort((a, b) => a.startAt.localeCompare(b.startAt));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'classes');
  }
}

export function subscribeOpenClasses(
  onData: (classes: ClassScheduleRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'classes'), where('status', '==', 'OPEN'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => parseClassSchedule(d.data(), d.id));
      items.sort((a, b) => a.startAt.localeCompare(b.startAt));
      onData(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, 'classes');
      }
    }
  );
}

export async function createClass(
  actor: ActorContext,
  input: ClassScheduleInput,
  activeClassTypeIds: Set<string>
): Promise<ServiceResult<ClassScheduleRecord>> {
  const validation = validateClassScheduleInput(input, { activeClassTypeIds });
  if (!validation.valid || !validation.startAtDate || !validation.endAtDate) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const status: 'DRAFT' | 'OPEN' = input.status === 'OPEN' ? 'OPEN' : 'DRAFT';
  const classId = `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const className = input.className.trim().slice(0, 120);
  const description = input.description.trim().slice(0, 300);
  const instructor = input.instructor.trim().slice(0, 80);
  const location = input.location.trim().slice(0, 80);

  const batch = writeBatch(db);
  batch.set(doc(db, 'classes', classId), {
    classId,
    classTypeId: input.classTypeId.trim(),
    className,
    description,
    minAge: input.minAge,
    maxAge: input.maxAge,
    classDate: input.classDate,
    startAt: Timestamp.fromDate(validation.startAtDate),
    endAt: Timestamp.fromDate(validation.endAtDate),
    maxCapacity: input.maxCapacity,
    bookedCount: 0,
    instructor,
    location,
    status,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAuditLogToBatch(batch, {
    actorUid: actor.uid,
    actorRole: actor.role,
    action: 'CLASS_CREATED',
    entityType: 'class',
    targetId: classId,
    summary: `สร้างรอบคลาส "${className}" (${input.classDate} ${input.startTime}-${input.endTime}) [${status}]`.slice(
      0,
      300
    ),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    data: {
      classId,
      classTypeId: input.classTypeId.trim(),
      className,
      description,
      minAge: input.minAge,
      maxAge: input.maxAge,
      classDate: input.classDate,
      startAt: validation.startAtDate.toISOString(),
      endAt: validation.endAtDate.toISOString(),
      maxCapacity: input.maxCapacity,
      bookedCount: 0,
      instructor,
      location,
      status,
      createdBy: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function updateClass(
  actor: ActorContext,
  classId: string,
  input: ClassScheduleInput,
  activeClassTypeIds: Set<string>,
  expectedUpdatedAt?: string
): Promise<ServiceResult<ClassScheduleRecord>> {
  const ref = doc(db, 'classes', classId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseClassSchedule(snap.data(), snap.id);

      if (expectedUpdatedAt && existing.updatedAt !== expectedUpdatedAt) {
        return { kind: 'STALE' as const };
      }

      const validation = validateClassScheduleInput(input, {
        activeClassTypeIds,
        originalClass: existing,
      });
      if (!validation.valid || !validation.startAtDate || !validation.endAtDate) {
        return { kind: 'INVALID' as const, fieldErrors: validation.errors };
      }

      const className = input.className.trim().slice(0, 120);
      const description = input.description.trim().slice(0, 300);
      const instructor = input.instructor.trim().slice(0, 80);
      const location = input.location.trim().slice(0, 80);

      tx.update(ref, {
        classTypeId: input.classTypeId.trim(),
        className,
        description,
        minAge: input.minAge,
        maxAge: input.maxAge,
        classDate: input.classDate,
        startAt: Timestamp.fromDate(validation.startAtDate),
        endAt: Timestamp.fromDate(validation.endAtDate),
        maxCapacity: input.maxCapacity,
        instructor,
        location,
        status: input.status,
        updatedAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CLASS_UPDATED',
        entityType: 'class',
        targetId: classId,
        summary: `แก้ไขรอบคลาส "${className}" (${input.classDate} ${input.startTime}-${input.endTime})`.slice(0, 300),
      });

      return {
        kind: 'OK' as const,
        record: {
          ...existing,
          classTypeId: input.classTypeId.trim(),
          className,
          description,
          minAge: input.minAge,
          maxAge: input.maxAge,
          classDate: input.classDate,
          startAt: validation.startAtDate.toISOString(),
          endAt: validation.endAtDate.toISOString(),
          maxCapacity: input.maxCapacity,
          instructor,
          location,
          status: input.status,
          updatedAt: new Date().toISOString(),
        } satisfies ClassScheduleRecord,
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบรอบคลาสนี้ในระบบ' };
    if (result.kind === 'STALE') {
      return { ok: false, conflict: true, error: 'รอบคลาสถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก' };
    }
    if (result.kind === 'INVALID') return { ok: false, fieldErrors: result.fieldErrors };
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classes/${classId}`);
  }
}

export async function publishClass(
  actor: ActorContext,
  classId: string,
  reason = ''
): Promise<ServiceResult<ClassScheduleRecord>> {
  return transitionClassStatus(actor, classId, 'OPEN', reason || 'เปิดรับจองรอบคลาส');
}

export async function closeClass(
  actor: ActorContext,
  classId: string,
  reason = ''
): Promise<ServiceResult<ClassScheduleRecord>> {
  const bookedSnap = await getDocs(
    query(
      collection(db, 'bookings'),
      where('classId', '==', classId),
      where('status', '==', 'BOOKED'),
      limit(1)
    )
  );
  if (!bookedSnap.empty) {
    return {
      ok: false,
      error:
        'ยังมีรายการรอเช็คชื่อ (BOOKED) ค้างอยู่ในคลาสนี้ กรุณาเช็คชื่อหรือบันทึกขาดเรียนให้ครบก่อนปิดคลาส (รายการ ABSENT_PENDING สามารถค้างในคิวพิจารณาได้)',
    };
  }
  return transitionClassStatus(actor, classId, 'CLOSED', reason || 'ปิดรับจองรอบคลาสชั่วคราว');
}

export async function completeClass(
  actor: ActorContext,
  classId: string,
  reason = ''
): Promise<ServiceResult<ClassScheduleRecord>> {
  const bookedSnap = await getDocs(
    query(
      collection(db, 'bookings'),
      where('classId', '==', classId),
      where('status', '==', 'BOOKED'),
      limit(1)
    )
  );
  if (!bookedSnap.empty) {
    return {
      ok: false,
      error:
        'ยังมีรายการรอเช็คชื่อ (BOOKED) ค้างอยู่ในคลาสนี้ กรุณาเช็คชื่อหรือบันทึกขาดเรียนให้ครบก่อนจบคลาส',
    };
  }
  return transitionClassStatus(actor, classId, 'COMPLETED', reason || 'ปิดจบการสอนรอบคลาสแล้ว');
}

export async function cancelEmptyClass(
  actor: ActorContext,
  classId: string,
  reason = ''
): Promise<ServiceResult<ClassScheduleRecord>> {
  return transitionClassStatus(actor, classId, 'CANCELLED', reason || 'ยกเลิกรอบคลาสที่ยังไม่มีผู้จอง');
}

async function transitionClassStatus(
  actor: ActorContext,
  classId: string,
  nextStatus: 'OPEN' | 'CLOSED' | 'COMPLETED' | 'CANCELLED',
  reason: string
): Promise<ServiceResult<ClassScheduleRecord>> {
  const ref = doc(db, 'classes', classId);
  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseClassSchedule(snap.data(), snap.id);

      if (nextStatus === 'CANCELLED' && existing.bookedCount > 0) {
        return { kind: 'HAS_BOOKINGS' as const };
      }

      if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
        return { kind: 'LOCKED_STATUS' as const };
      }

      tx.update(ref, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CLASS_STATUS_CHANGED',
        entityType: 'class',
        targetId: classId,
        summary: `เปลี่ยนสถานะคลาส "${existing.className}" เป็น ${nextStatus}`.slice(0, 300),
        reason,
      });

      return {
        kind: 'OK' as const,
        record: { ...existing, status: nextStatus, updatedAt: new Date().toISOString() },
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบรอบคลาสนี้ในระบบ' };
    if (result.kind === 'HAS_BOOKINGS') {
      return {
        ok: false,
        error: 'ไม่สามารถยกเลิกคลาสที่มีผู้จองแล้วในโมดูลนี้ได้ (ต้องคืนเครดิตและแจ้งผู้ปกครองผ่าน Module 05)',
      };
    }
    if (result.kind === 'LOCKED_STATUS') {
      return { ok: false, error: 'คลาสที่เรียนจบหรือยกเลิกแล้วไม่สามารถเปลี่ยนสถานะจากหน้านี้ได้' };
    }
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classes/${classId}`);
  }
}
