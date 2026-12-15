import {
  collection,
  doc,
  getDocs,
  limit,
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
  CoursePackageInput,
  CoursePackageRecord,
  MasterStatus,
  ServiceResult,
} from '../types/masterData';
import { validateCourseInput } from '../utils/validators';
import { appendAuditLogToBatch, appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseCourse(raw: Record<string, unknown>, id: string): CoursePackageRecord {
  const accessType = raw.accessType === 'SPECIFIC_CLASSES' ? 'SPECIFIC_CLASSES' : 'ALL_CLASSES';
  const allowed = Array.isArray(raw.allowedClassTypeIds)
    ? raw.allowedClassTypeIds.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    courseId: String(raw.courseId ?? id),
    courseName: String(raw.courseName ?? ''),
    description: String(raw.description ?? ''),
    creditAmount: Number(raw.creditAmount ?? 1),
    priceSatang: Number(raw.priceSatang ?? 0),
    validityDays: Number(raw.validityDays ?? 30),
    accessType,
    allowedClassTypeIds: accessType === 'ALL_CLASSES' ? [] : allowed,
    status: raw.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function listCourses(options?: {
  activeOnlyForParent?: boolean;
  limitCount?: number;
}): Promise<CoursePackageRecord[]> {
  const maxItems = options?.limitCount ?? 100;
  try {
    const q = options?.activeOnlyForParent
      ? query(collection(db, 'courses'), where('status', '==', 'ACTIVE'), limit(maxItems))
      : query(collection(db, 'courses'), orderBy('createdAt', 'desc'), limit(maxItems));

    const snap = await getDocs(q);
    const items = snap.docs.map((d) => parseCourse(d.data(), d.id));
    items.sort((a, b) => a.courseName.localeCompare(b.courseName, 'th'));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'courses');
  }
}

export async function createCourse(
  actor: ActorContext,
  input: CoursePackageInput,
  activeClassTypeIds: Set<string>
): Promise<ServiceResult<CoursePackageRecord>> {
  const validation = validateCourseInput(input, activeClassTypeIds);
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const courseId = `crs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const courseName = input.courseName.trim().slice(0, 100);
  const description = input.description.trim().slice(0, 300);

  const batch = writeBatch(db);
  batch.set(doc(db, 'courses', courseId), {
    courseId,
    courseName,
    description,
    creditAmount: input.creditAmount,
    priceSatang: input.priceSatang,
    validityDays: input.validityDays,
    accessType: input.accessType,
    allowedClassTypeIds: validation.normalizedAllowedIds,
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAuditLogToBatch(batch, {
    actorUid: actor.uid,
    actorRole: actor.role,
    action: 'COURSE_CREATED',
    entityType: 'course',
    targetId: courseId,
    summary: `สร้างแพ็กเกจคอร์ส "${courseName}" (${input.creditAmount} ครั้ง)`.slice(0, 300),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `courses/${courseId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    data: {
      courseId,
      courseName,
      description,
      creditAmount: input.creditAmount,
      priceSatang: input.priceSatang,
      validityDays: input.validityDays,
      accessType: input.accessType,
      allowedClassTypeIds: validation.normalizedAllowedIds,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function updateCourse(
  actor: ActorContext,
  courseId: string,
  input: CoursePackageInput,
  activeClassTypeIds: Set<string>,
  expectedUpdatedAt?: string
): Promise<ServiceResult<CoursePackageRecord>> {
  const validation = validateCourseInput(input, activeClassTypeIds);
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const ref = doc(db, 'courses', courseId);
  const courseName = input.courseName.trim().slice(0, 100);
  const description = input.description.trim().slice(0, 300);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseCourse(snap.data(), snap.id);
      if (expectedUpdatedAt && existing.updatedAt !== expectedUpdatedAt) {
        return { kind: 'STALE' as const };
      }

      tx.update(ref, {
        courseName,
        description,
        creditAmount: input.creditAmount,
        priceSatang: input.priceSatang,
        validityDays: input.validityDays,
        accessType: input.accessType,
        allowedClassTypeIds: validation.normalizedAllowedIds,
        updatedAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'COURSE_UPDATED',
        entityType: 'course',
        targetId: courseId,
        summary: `แก้ไขแพ็กเกจคอร์ส "${courseName}"`.slice(0, 300),
      });

      return {
        kind: 'OK' as const,
        record: {
          ...existing,
          courseName,
          description,
          creditAmount: input.creditAmount,
          priceSatang: input.priceSatang,
          validityDays: input.validityDays,
          accessType: input.accessType,
          allowedClassTypeIds: validation.normalizedAllowedIds,
          updatedAt: new Date().toISOString(),
        },
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบแพ็กเกจคอร์สนี้ในระบบ' };
    if (result.kind === 'STALE') {
      return { ok: false, conflict: true, error: 'ข้อมูลคอร์สถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุด' };
    }
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `courses/${courseId}`);
  }
}

export async function setCourseStatus(
  actor: ActorContext,
  courseId: string,
  nextStatus: MasterStatus,
  reason = ''
): Promise<ServiceResult<CoursePackageRecord>> {
  const ref = doc(db, 'courses', courseId);
  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseCourse(snap.data(), snap.id);

      tx.update(ref, { status: nextStatus, updatedAt: serverTimestamp() });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'COURSE_STATUS_CHANGED',
        entityType: 'course',
        targetId: courseId,
        summary: `${nextStatus === 'INACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}แพ็กเกจ "${existing.courseName}"`.slice(0, 300),
        reason: reason || (nextStatus === 'INACTIVE' ? 'ปิดไม่ให้ขายแพ็กเกจใหม่ (ไม่กระทบเครดิตเดิม)' : 'เปิดจำหน่ายอีกครั้ง'),
      });

      return {
        kind: 'OK' as const,
        record: { ...existing, status: nextStatus, updatedAt: new Date().toISOString() },
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบแพ็กเกจคอร์สนี้ในระบบ' };
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `courses/${courseId}`);
  }
}
