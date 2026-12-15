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
  writeBatch,
} from 'firebase/firestore';
import type {
  ActorContext,
  ClassTypeInput,
  ClassTypeRecord,
  MasterStatus,
  ServiceResult,
} from '../types/masterData';
import { validateClassTypeInput } from '../utils/validators';
import { appendAuditLogToBatch, appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseClassType(raw: Record<string, unknown>, id: string): ClassTypeRecord {
  return {
    classTypeId: String(raw.classTypeId ?? id),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    status: raw.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function listClassTypes(limitCount = 100): Promise<ClassTypeRecord[]> {
  try {
    const q = query(collection(db, 'classTypes'), orderBy('name', 'asc'), limit(limitCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseClassType(d.data(), d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'classTypes');
  }
}

export async function createClassType(
  actor: ActorContext,
  input: ClassTypeInput,
  existingTypes: ClassTypeRecord[]
): Promise<ServiceResult<ClassTypeRecord>> {
  const validation = validateClassTypeInput(input, existingTypes);
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const classTypeId = `ct_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const name = input.name.trim().slice(0, 80);
  const description = input.description.trim().slice(0, 300);

  const batch = writeBatch(db);
  batch.set(doc(db, 'classTypes', classTypeId), {
    classTypeId,
    name,
    description,
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAuditLogToBatch(batch, {
    actorUid: actor.uid,
    actorRole: actor.role,
    action: 'CLASS_TYPE_CREATED',
    entityType: 'classType',
    targetId: classTypeId,
    summary: `สร้างประเภทคลาส "${name}"`.slice(0, 300),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `classTypes/${classTypeId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    data: {
      classTypeId,
      name,
      description,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function updateClassType(
  actor: ActorContext,
  classTypeId: string,
  input: ClassTypeInput,
  existingTypes: ClassTypeRecord[],
  expectedUpdatedAt?: string
): Promise<ServiceResult<ClassTypeRecord>> {
  const validation = validateClassTypeInput(input, existingTypes, classTypeId);
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const ref = doc(db, 'classTypes', classTypeId);
  const name = input.name.trim().slice(0, 80);
  const description = input.description.trim().slice(0, 300);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseClassType(snap.data(), snap.id);
      if (expectedUpdatedAt && existing.updatedAt !== expectedUpdatedAt) {
        return { kind: 'STALE' as const };
      }

      tx.update(ref, { name, description, updatedAt: serverTimestamp() });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CLASS_TYPE_UPDATED',
        entityType: 'classType',
        targetId: classTypeId,
        summary: `แก้ไขประเภทคลาส "${name}"`.slice(0, 300),
      });

      return {
        kind: 'OK' as const,
        record: { ...existing, name, description, updatedAt: new Date().toISOString() },
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบประเภทคลาสนี้ในระบบ' };
    if (result.kind === 'STALE') {
      return { ok: false, conflict: true, error: 'ข้อมูลประเภทคลาสถูกแก้ไขแล้ว กรุณาโหลดใหม่' };
    }
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classTypes/${classTypeId}`);
  }
}

export async function setClassTypeStatus(
  actor: ActorContext,
  classTypeId: string,
  nextStatus: MasterStatus,
  reason = ''
): Promise<ServiceResult<ClassTypeRecord>> {
  const ref = doc(db, 'classTypes', classTypeId);
  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseClassType(snap.data(), snap.id);

      tx.update(ref, { status: nextStatus, updatedAt: serverTimestamp() });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CLASS_TYPE_STATUS_CHANGED',
        entityType: 'classType',
        targetId: classTypeId,
        summary: `${nextStatus === 'INACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}ประเภทคลาส "${existing.name}"`.slice(0, 300),
        reason: reason || (nextStatus === 'INACTIVE' ? 'ปิดไม่ให้ใช้สร้างแพ็กเกจ/รอบใหม่' : 'เปิดใช้งานอีกครั้ง'),
      });

      return {
        kind: 'OK' as const,
        record: { ...existing, status: nextStatus, updatedAt: new Date().toISOString() },
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบประเภทคลาสนี้ในระบบ' };
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classTypes/${classTypeId}`);
  }
}
