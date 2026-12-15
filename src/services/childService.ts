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
  ChildInput,
  ChildRecord,
  MasterStatus,
  ServiceResult,
} from '../types/masterData';
import { validateChildInput } from '../utils/validators';
import { appendAuditLogToBatch, appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseChild(raw: Record<string, unknown>, id: string): ChildRecord {
  return {
    childId: String(raw.childId ?? id),
    parentId: String(raw.parentId ?? ''),
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    nickname: String(raw.nickname ?? ''),
    dateOfBirth: String(raw.dateOfBirth ?? ''),
    status: raw.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function listChildren(options?: {
  parentId?: string;
  limitCount?: number;
}): Promise<ChildRecord[]> {
  const maxItems = options?.limitCount ?? 300;
  try {
    const q = options?.parentId
      ? query(collection(db, 'children'), where('parentId', '==', options.parentId), limit(maxItems))
      : query(collection(db, 'children'), orderBy('createdAt', 'desc'), limit(maxItems));

    const snap = await getDocs(q);
    const items = snap.docs.map((d) => parseChild(d.data(), d.id));
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'children');
  }
}

export async function createChild(
  actor: ActorContext,
  input: ChildInput,
  existingSameParent?: ChildRecord[]
): Promise<ServiceResult<ChildRecord>> {
  const effectiveParentId = actor.role === 'parent' ? actor.parentId ?? '' : input.parentId.trim();
  const normalizedInput: ChildInput = {
    ...input,
    parentId: effectiveParentId,
  };

  const validation = validateChildInput(normalizedInput, {
    existingChildrenSameParent: existingSameParent,
    isCreation: true,
  });
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  const childId = `chd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const childRef = doc(db, 'children', childId);
  const firstName = normalizedInput.firstName.trim().slice(0, 80);
  const lastName = normalizedInput.lastName.trim().slice(0, 80);
  const nickname = normalizedInput.nickname.trim().slice(0, 60);
  const notes = (normalizedInput.notes ?? '').trim().slice(0, 300);

  const batch = writeBatch(db);
  batch.set(childRef, {
    childId,
    parentId: effectiveParentId,
    firstName,
    lastName,
    nickname,
    dateOfBirth: normalizedInput.dateOfBirth,
    status: 'ACTIVE',
    notes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAuditLogToBatch(batch, {
    actorUid: actor.uid,
    actorRole: actor.role,
    action: 'CHILD_CREATED',
    entityType: 'child',
    targetId: childId,
    summary: `เพิ่มรายชื่อเด็ก ${nickname} (${childId}) ภายใต้ ${effectiveParentId}`.slice(0, 300),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `children/${childId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    warnings: validation.warnings,
    data: {
      childId,
      parentId: effectiveParentId,
      firstName,
      lastName,
      nickname,
      dateOfBirth: normalizedInput.dateOfBirth,
      status: 'ACTIVE',
      notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function updateChild(
  actor: ActorContext,
  childId: string,
  input: Omit<ChildInput, 'parentId'>,
  options?: {
    existingSameParent?: ChildRecord[];
    expectedUpdatedAt?: string;
  }
): Promise<ServiceResult<ChildRecord>> {
  const childRef = doc(db, 'children', childId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(childRef);
      if (!snap.exists()) {
        return { kind: 'NOT_FOUND' as const };
      }
      const existing = parseChild(snap.data(), snap.id);

      if (actor.role === 'parent' && existing.parentId !== actor.parentId) {
        return { kind: 'FORBIDDEN' as const };
      }
      if (options?.expectedUpdatedAt && existing.updatedAt !== options.expectedUpdatedAt) {
        return { kind: 'STALE' as const };
      }

      const validation = validateChildInput(
        { ...input, parentId: existing.parentId },
        {
          existingChildrenSameParent: options?.existingSameParent,
          editingChildId: childId,
          isCreation: false,
        }
      );
      if (!validation.valid) {
        return { kind: 'INVALID' as const, fieldErrors: validation.errors };
      }

      const firstName = input.firstName.trim().slice(0, 80);
      const lastName = input.lastName.trim().slice(0, 80);
      const nickname = input.nickname.trim().slice(0, 60);
      const notes = (input.notes ?? '').trim().slice(0, 300);

      tx.update(childRef, {
        firstName,
        lastName,
        nickname,
        dateOfBirth: input.dateOfBirth,
        notes,
        updatedAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CHILD_UPDATED',
        entityType: 'child',
        targetId: childId,
        summary: `แก้ไขข้อมูลเด็ก ${nickname} (${childId})`.slice(0, 300),
      });

      return {
        kind: 'OK' as const,
        warnings: validation.warnings,
        record: {
          ...existing,
          firstName,
          lastName,
          nickname,
          dateOfBirth: input.dateOfBirth,
          notes,
          updatedAt: new Date().toISOString(),
        } satisfies ChildRecord,
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบข้อมูลเด็กในระบบ' };
    if (result.kind === 'FORBIDDEN') return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขข้อมูลเด็กของบัญชีอื่น' };
    if (result.kind === 'STALE') {
      return {
        ok: false,
        conflict: true,
        error: 'ข้อมูลเด็กถูกแก้ไขจากหน้าจออื่นแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก',
      };
    }
    if (result.kind === 'INVALID') return { ok: false, fieldErrors: result.fieldErrors };

    return { ok: true, data: result.record, warnings: result.warnings };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `children/${childId}`);
  }
}

export async function setChildStatus(
  actor: ActorContext,
  childId: string,
  nextStatus: MasterStatus,
  reason = ''
): Promise<ServiceResult<ChildRecord>> {
  const childRef = doc(db, 'children', childId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(childRef);
      if (!snap.exists()) return { kind: 'NOT_FOUND' as const };

      const existing = parseChild(snap.data(), snap.id);
      if (actor.role === 'parent' && existing.parentId !== actor.parentId) {
        return { kind: 'FORBIDDEN' as const };
      }

      // Note: Active booking check will be integrated here once Module 05 bookings collection is active.
      tx.update(childRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CHILD_STATUS_CHANGED',
        entityType: 'child',
        targetId: childId,
        summary: `${nextStatus === 'INACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}รายชื่อเด็ก ${existing.nickname} (${childId})`.slice(
          0,
          300
        ),
        reason: reason || (nextStatus === 'INACTIVE' ? 'ปิดใช้งานโดยผู้ดูแล/ผู้ปกครอง' : 'เปิดใช้งานอีกครั้ง'),
      });

      return {
        kind: 'OK' as const,
        record: {
          ...existing,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        } satisfies ChildRecord,
      };
    });

    if (result.kind === 'NOT_FOUND') return { ok: false, error: 'ไม่พบข้อมูลเด็กในระบบ' };
    if (result.kind === 'FORBIDDEN') return { ok: false, error: 'ไม่มีสิทธิ์เปลี่ยนสถานะเด็กของบัญชีอื่น' };
    return { ok: true, data: result.record };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `children/${childId}`);
  }
}
