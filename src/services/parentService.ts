import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import type { ParentDoc } from '../types/auth';
import type {
  ActorContext,
  ServiceResult,
  UpdateParentContactInput,
} from '../types/masterData';
import { validateParentContactInput } from '../utils/validators';
import { appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseParent(raw: Record<string, unknown>, id: string): ParentDoc {
  const allowed = new Set([
    'FAMILY',
    'FRIEND_GROUP',
    'SCHOOL',
    'FOUNDATION',
    'OTHER',
    'parent',
    'relative',
    'foundation',
    'school',
  ]);
  const gType = typeof raw.guardianType === 'string' && allowed.has(raw.guardianType)
    ? (raw.guardianType as ParentDoc['guardianType'])
    : 'FAMILY';

  return {
    parentId: String(raw.parentId ?? id),
    authUid: typeof raw.authUid === 'string' ? raw.authUid : null,
    email: String(raw.email ?? ''),
    fullName: String(raw.fullName ?? ''),
    phone: String(raw.phone ?? ''),
    guardianType: gType,
    organizationName:
      typeof raw.organizationName === 'string' && raw.organizationName.trim()
        ? raw.organizationName
        : undefined,
    status: raw.status === 'suspended' ? 'suspended' : 'active',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function listParents(limitCount = 200): Promise<ParentDoc[]> {
  try {
    const q = query(collection(db, 'parents'), orderBy('createdAt', 'desc'), limit(limitCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseParent(d.data(), d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parents');
  }
}

export async function getParent(parentId: string): Promise<ParentDoc | null> {
  if (!parentId) return null;
  try {
    const snap = await getDoc(doc(db, 'parents', parentId));
    if (!snap.exists()) return null;
    return parseParent(snap.data(), snap.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `parents/${parentId}`);
  }
}

export async function updateContact(
  actor: ActorContext,
  parentId: string,
  input: UpdateParentContactInput
): Promise<ServiceResult<ParentDoc>> {
  const isAdmin = actor.role === 'admin';
  const validation = validateParentContactInput(input, isAdmin);
  if (!validation.valid) {
    return { ok: false, fieldErrors: validation.errors };
  }

  if (!isAdmin && actor.parentId !== parentId) {
    return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขข้อมูลบัญชีผู้ปกครองอื่น' };
  }

  const parentRef = doc(db, 'parents', parentId);

  try {
    const updated = await runTransaction(db, async (tx) => {
      const snap = await tx.get(parentRef);
      if (!snap.exists()) {
        throw new Error('NOT_FOUND');
      }
      const existing = parseParent(snap.data(), snap.id);
      if (input.expectedUpdatedAt && existing.updatedAt !== input.expectedUpdatedAt) {
        throw new Error('STALE_EDIT');
      }

      const updatePayload: Record<string, unknown> = {
        fullName: input.fullName.trim().slice(0, 100),
        phone: validation.normalizedPhone,
        updatedAt: serverTimestamp(),
      };

      if (isAdmin) {
        if (input.guardianType) {
          updatePayload.guardianType = input.guardianType;
        }
        updatePayload.organizationName = (input.organizationName ?? '').trim().slice(0, 120);
      }

      tx.update(parentRef, updatePayload);
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'PARENT_UPDATED',
        entityType: 'parent',
        targetId: parentId,
        summary: `อัปเดตข้อมูลติดต่อผู้ปกครอง ${input.fullName.trim()}`.slice(0, 300),
      });

      return {
        ...existing,
        fullName: input.fullName.trim().slice(0, 100),
        phone: validation.normalizedPhone,
        guardianType: isAdmin && input.guardianType ? input.guardianType : existing.guardianType,
        organizationName: isAdmin
          ? (input.organizationName ?? '').trim() || undefined
          : existing.organizationName,
        updatedAt: new Date().toISOString(),
      } satisfies ParentDoc;
    });

    return { ok: true, data: updated };
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      return { ok: false, error: 'ไม่พบบัญชีผู้ปกครองในระบบ' };
    }
    if (err instanceof Error && err.message === 'STALE_EDIT') {
      return {
        ok: false,
        conflict: true,
        error: 'ข้อมูลถูกแก้ไขโดยผู้ใช้อื่นแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกใหม่',
      };
    }
    handleFirestoreError(err, OperationType.UPDATE, `parents/${parentId}`);
  }
}
