import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccessResolutionResult,
  AccountStatus,
  AuthAuditRecord,
  AuthIdentity,
  CompatibilityMatrixRow,
  ParentDoc,
  PreapprovedEmailRecord,
  PreapproveParentInput,
  UserDoc,
} from '../types/auth';
import {
  computeEmailKey,
  normalizeEmailStrict,
  validatePreapprovalInput,
} from '../utils/validators';
import { db, handleFirestoreError, OperationType } from './firebase';

const BOOTSTRAP_ADMIN_EMAIL = 'napaporn.pu@bu.ac.th';

export const PHASE_0_COMPATIBILITY_MATRIX: CompatibilityMatrixRow[] = [
  {
    area: 'users/{uid} (อ่าน/สร้าง/อัปเดตข้อมูลสิทธิ์ตนเอง)',
    proposedPath: 'users/{uid}',
    status: 'Compatible',
    evidence: 'firestore.rules + eslint ผ่าน: อนุญาตเจ้าของอ่าน/สร้างผ่าน atomic activation หรือ Bootstrapped Admin',
  },
  {
    area: 'parents/{parentId} (ข้อมูลผู้ปกครองที่ผูก authUid)',
    proposedPath: 'parents/{parentId}',
    status: 'Compatible',
    evidence: 'firestore.rules: จำกัดเฉพาะ Admin และ Parent เจ้าของบัญชีที่มี status == "active"',
  },
  {
    area: 'emailAllowlist/{emailKey} (Single-use UID binding)',
    proposedPath: 'emailAllowlist/{emailKey}',
    status: 'Compatible',
    evidence: 'firestore.rules: ใช้ SHA-256 key และ getAfter() ล็อก atomic batch 3 เอกสาร ป้องกันการยึดบัญชี',
  },
  {
    area: 'Account Suspension (ระงับบัญชีระหว่าง Session)',
    proposedPath: 'users/{uid}.status == "suspended"',
    status: 'Compatible',
    evidence: 'firestore.rules + onSnapshot: ปฏิเสธการอ่าน/เขียนข้อมูลธุรกิจทันทีเมื่อ status เป็น suspended',
  },
  {
    area: 'First Admin Bootstrap',
    proposedPath: 'users/{adminUid}',
    status: 'Compatible',
    evidence: 'ตรวจสอบ email_verified == true สำหรับผู้ดูแลโครงการก่อนอนุญาตสร้างเอกสาร Admin แรก',
  },
  {
    area: 'children/{childId} (ข้อมูลเด็กในความดูแล 1–50+)',
    proposedPath: 'children/{childId}',
    status: 'Compatible',
    evidence: 'firestore.rules: แยกสิทธิ์ Parent เจ้าของ parentId และ Admin พร้อมคงประวัติด้วย INACTIVE',
  },
  {
    area: 'classTypes, courses, classes & auditLogs',
    proposedPath: 'classTypes / courses / classes / auditLogs',
    status: 'Compatible',
    evidence: 'firestore.rules: บังคับ bookedCount lock, priceSatang, age 5–15 และ immutable auditLogs',
  },
  {
    area: 'payments, creditBaskets, creditLedger & operations',
    proposedPath: 'payments / creditBaskets / creditLedger / operations',
    status: 'Compatible',
    evidence: 'firestore.rules: บังคับ Admin-only top-up/reversal, courseSnapshot, สมการสมดุลเครดิต และ append-only ledger',
  },
];

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function parseUserDoc(raw: Record<string, unknown>, uid: string): UserDoc {
  return {
    uid: String(raw.uid ?? uid),
    email: String(raw.email ?? ''),
    displayName: String(raw.displayName ?? ''),
    role: raw.role === 'admin' ? 'admin' : 'parent',
    status: raw.status === 'suspended' ? 'suspended' : 'active',
    parentId: typeof raw.parentId === 'string' ? raw.parentId : null,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function parseParentDoc(raw: Record<string, unknown>, parentId: string): ParentDoc {
  const allowedGuardianTypes = new Set([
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
  const rawType = typeof raw.guardianType === 'string' ? raw.guardianType : 'FAMILY';

  return {
    parentId: String(raw.parentId ?? parentId),
    authUid: typeof raw.authUid === 'string' ? raw.authUid : null,
    email: String(raw.email ?? ''),
    fullName: String(raw.fullName ?? ''),
    phone: String(raw.phone ?? ''),
    guardianType: allowedGuardianTypes.has(rawType)
      ? (rawType as ParentDoc['guardianType'])
      : 'FAMILY',
    organizationName:
      typeof raw.organizationName === 'string' ? raw.organizationName : undefined,
    status: raw.status === 'suspended' ? 'suspended' : 'active',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function resolveAccess(identity: AuthIdentity): Promise<AccessResolutionResult> {
  if (!identity.uid || !identity.email || !identity.emailVerified) {
    return {
      accessState: 'denied',
      profile: null,
      parentRecord: null,
      reasonMessage: 'บัญชี Google นี้ยังไม่ผ่านการยืนยันอีเมลหรือไม่พบตัวตนที่ถูกต้อง',
    };
  }

  const normalizedEmail = normalizeEmailStrict(identity.email);
  const userPath = `users/${identity.uid}`;

  try {
    const userSnap = await getDoc(doc(db, 'users', identity.uid));

    if (userSnap.exists()) {
      const userDoc = parseUserDoc(userSnap.data(), identity.uid);

      if (normalizeEmailStrict(userDoc.email) !== normalizedEmail) {
        return {
          accessState: 'denied',
          profile: null,
          parentRecord: null,
          reasonMessage: 'อีเมลไม่ตรงกับข้อมูลบัญชีที่ผูกไว้',
        };
      }

      if (userDoc.status === 'suspended') {
        return {
          accessState: 'suspended',
          profile: userDoc,
          parentRecord: null,
          reasonMessage: 'บัญชีถูกระงับการใช้งาน กรุณาติดต่อแอดมินของยิม',
        };
      }

      let parentRecord: ParentDoc | null = null;
      if (userDoc.parentId) {
        try {
          const parentSnap = await getDoc(doc(db, 'parents', userDoc.parentId));
          if (parentSnap.exists()) {
            parentRecord = parseParentDoc(parentSnap.data(), userDoc.parentId);
            if (parentRecord.status === 'suspended') {
              return {
                accessState: 'suspended',
                profile: { ...userDoc, status: 'suspended' },
                parentRecord,
                reasonMessage: 'บัญชีถูกระงับการใช้งาน กรุณาติดต่อแอดมินของยิม',
              };
            }
          }
        } catch (parentErr) {
          if (isPermissionDeniedError(parentErr)) {
            return {
              accessState: 'suspended',
              profile: { ...userDoc, status: 'suspended' },
              parentRecord: null,
              reasonMessage: 'บัญชีถูกระงับการใช้งานหรือไม่ได้รับอนุญาต',
            };
          }
          handleFirestoreError(parentErr, OperationType.GET, `parents/${userDoc.parentId}`);
        }
      }

      return {
        accessState: 'authorized',
        profile: userDoc,
        parentRecord,
      };
    }

    // Bootstrapped Admin first-login provisioning (only verified runtime owner email)
    if (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL) {
      const adminPayload = {
        uid: identity.uid,
        email: normalizedEmail,
        displayName: (identity.displayName || 'แอดมิน').slice(0, 120),
        role: 'admin',
        status: 'active',
        parentId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', identity.uid), adminPayload);
      const nowIso = new Date().toISOString();
      return {
        accessState: 'authorized',
        profile: {
          uid: identity.uid,
          email: normalizedEmail,
          displayName: adminPayload.displayName,
          role: 'admin',
          status: 'active',
          parentId: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        parentRecord: null,
      };
    }

    // First-login Parent flow: check emailAllowlist/{emailKey}
    return await activateApprovedAccount(identity);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {
        accessState: 'denied',
        profile: null,
        parentRecord: null,
        reasonMessage: 'บัญชีของคุณยังไม่ได้รับอนุญาต กรุณาติดต่อแอดมิน',
      };
    }
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export async function activateApprovedAccount(
  identity: AuthIdentity
): Promise<AccessResolutionResult> {
  if (!identity.emailVerified) {
    return {
      accessState: 'denied',
      profile: null,
      parentRecord: null,
      reasonMessage: 'อีเมลยังไม่ได้รับการยืนยันจากผู้ให้บริการ',
    };
  }

  const normalizedEmail = normalizeEmailStrict(identity.email);
  const emailKey = await computeEmailKey(normalizedEmail);
  const allowPath = `emailAllowlist/${emailKey}`;

  let allowSnap;
  try {
    allowSnap = await getDoc(doc(db, 'emailAllowlist', emailKey));
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {
        accessState: 'denied',
        profile: null,
        parentRecord: null,
        reasonMessage: 'บัญชีของคุณยังไม่ได้รับอนุญาต กรุณาติดต่อแอดมิน',
      };
    }
    handleFirestoreError(err, OperationType.GET, allowPath);
  }

  if (!allowSnap.exists()) {
    return {
      accessState: 'denied',
      profile: null,
      parentRecord: null,
      reasonMessage: 'บัญชีของคุณยังไม่ได้รับอนุญาต กรุณาติดต่อแอดมิน',
    };
  }

  const allowData = allowSnap.data();
  if (allowData.status === 'suspended') {
    return {
      accessState: 'suspended',
      profile: null,
      parentRecord: null,
      reasonMessage: 'บัญชีถูกระงับการใช้งาน กรุณาติดต่อแอดมิน',
    };
  }

  if (allowData.claimedUid && allowData.claimedUid !== identity.uid) {
    return {
      accessState: 'denied',
      profile: null,
      parentRecord: null,
      reasonMessage: 'อีเมลนี้ถูกผูกกับผู้ใช้งานอื่นแล้ว',
    };
  }

  const parentId = String(allowData.parentId ?? '');
  if (!parentId) {
    return {
      accessState: 'error',
      profile: null,
      parentRecord: null,
      reasonMessage: 'ข้อมูลบัญชีผู้ปกครองไม่สมบูรณ์ กรุณาติดต่อแอดมิน',
    };
  }

  const batch = writeBatch(db);
  const allowRef = doc(db, 'emailAllowlist', emailKey);
  const parentRef = doc(db, 'parents', parentId);
  const userRef = doc(db, 'users', identity.uid);
  const logId = `aud_act_${Date.now()}_${identity.uid.slice(0, 8)}`;
  const logRef = doc(db, 'auditLogs', logId);

  const safeDisplayName = (identity.displayName || normalizedEmail).slice(0, 120);

  batch.update(allowRef, {
    claimedUid: identity.uid,
    updatedAt: serverTimestamp(),
  });
  batch.update(parentRef, {
    authUid: identity.uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(userRef, {
    uid: identity.uid,
    email: normalizedEmail,
    displayName: safeDisplayName,
    role: 'parent',
    status: 'active',
    parentId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(logRef, {
    id: logId,
    actorUid: identity.uid,
    action: 'ACTIVATE_PARENT_UID',
    targetId: parentId,
    summary: `ผูก UID ${identity.uid} เข้ากับ ${parentId} สำเร็จ`.slice(0, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {
        accessState: 'denied',
        profile: null,
        parentRecord: null,
        reasonMessage: 'ไม่สามารถผูกบัญชีได้ อีเมลอาจถูกใช้งานแล้วหรือถูกระงับ',
      };
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${identity.uid}`);
  }

  const parentSnap = await getDoc(parentRef);
  const nowIso = new Date().toISOString();
  return {
    accessState: 'authorized',
    profile: {
      uid: identity.uid,
      email: normalizedEmail,
      displayName: safeDisplayName,
      role: 'parent',
      status: 'active',
      parentId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    parentRecord: parentSnap.exists() ? parseParentDoc(parentSnap.data(), parentId) : null,
  };
}

export function subscribeUserAccess(
  uid: string,
  onUpdate: (res: AccessResolutionResult) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate({
          accessState: 'denied',
          profile: null,
          parentRecord: null,
          reasonMessage: 'ไม่พบสิทธิ์ผู้ใช้งานในระบบ',
        });
        return;
      }
      const userDoc = parseUserDoc(snap.data(), uid);
      if (userDoc.status === 'suspended') {
        onUpdate({
          accessState: 'suspended',
          profile: userDoc,
          parentRecord: null,
          reasonMessage: 'บัญชีถูกระงับการใช้งาน กรุณาติดต่อแอดมินของยิม',
        });
        return;
      }
      onUpdate({
        accessState: 'authorized',
        profile: userDoc,
        parentRecord: null,
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function preapproveParent(
  actorUid: string,
  input: PreapproveParentInput
): Promise<{ ok: boolean; parent?: ParentDoc; errors?: Record<string, string> }> {
  if (!actorUid) {
    return { ok: false, errors: { auth: 'กรุณาเข้าสู่ระบบด้วยบัญชี Admin' } };
  }

  const existingParents = await listPreapprovedParents();
  const existingEmails = new Set(existingParents.map((p) => normalizeEmailStrict(p.email)));
  const validation = validatePreapprovalInput(input, existingEmails);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }

  const emailKey = await computeEmailKey(validation.normalizedEmail);
  const existingAllow = await getDoc(doc(db, 'emailAllowlist', emailKey));
  if (existingAllow.exists()) {
    return {
      ok: false,
      errors: { email: 'อีเมลนี้ถูกเพิ่มในรายชื่อผู้ปกครองแล้ว ไม่สามารถสร้างซ้ำได้' },
    };
  }

  const parentId = `parent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const logId = `aud_pre_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const parentPayload: Record<string, unknown> = {
    parentId,
    authUid: null,
    email: validation.normalizedEmail,
    emailKey,
    fullName: input.fullName.trim().slice(0, 100),
    phone: validation.normalizedPhone,
    guardianType: input.guardianType,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.organizationName?.trim()) {
    parentPayload.organizationName = input.organizationName.trim().slice(0, 120);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'parents', parentId), parentPayload);
  batch.set(doc(db, 'emailAllowlist', emailKey), {
    emailKey,
    email: validation.normalizedEmail,
    parentId,
    status: 'active',
    claimedUid: null,
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid,
    action: 'PREAPPROVE_PARENT',
    targetId: parentId,
    summary: `อนุญาตอีเมล ${validation.normalizedEmail} สำหรับ ${input.fullName.trim()}`.slice(0, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `parents/${parentId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    parent: {
      parentId,
      authUid: null,
      email: validation.normalizedEmail,
      fullName: input.fullName.trim(),
      phone: validation.normalizedPhone,
      guardianType: input.guardianType,
      organizationName: input.organizationName?.trim() || undefined,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function setParentStatus(
  actorUid: string,
  parentId: string,
  status: AccountStatus
): Promise<{ ok: boolean; error?: string; parent?: ParentDoc }> {
  if (!actorUid) {
    return { ok: false, error: 'กรุณาเข้าสู่ระบบด้วยบัญชี Admin' };
  }

  const parentRef = doc(db, 'parents', parentId);
  const parentSnap = await getDoc(parentRef);
  if (!parentSnap.exists()) {
    return { ok: false, error: 'ไม่พบข้อมูลบัญชีผู้ปกครอง' };
  }

  const data = parentSnap.data();
  const parsed = parseParentDoc(data, parentId);
  const emailKey =
    typeof data.emailKey === 'string'
      ? data.emailKey
      : await computeEmailKey(parsed.email);

  const batch = writeBatch(db);
  batch.update(parentRef, { status, updatedAt: serverTimestamp() });
  batch.update(doc(db, 'emailAllowlist', emailKey), {
    status,
    updatedAt: serverTimestamp(),
  });
  if (parsed.authUid) {
    batch.update(doc(db, 'users', parsed.authUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  }

  const logId = `aud_sts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid,
    action: status === 'suspended' ? 'SUSPEND_PARENT' : 'REACTIVATE_PARENT',
    targetId: parentId,
    summary: `${status === 'suspended' ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'} ${parsed.fullName}`.slice(0, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `parents/${parentId}`);
  }

  return {
    ok: true,
    parent: { ...parsed, status, updatedAt: new Date().toISOString() },
  };
}

export async function listPreapprovedParents(): Promise<ParentDoc[]> {
  try {
    const q = query(
      collection(db, 'parents'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseParentDoc(d.data(), d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parents');
  }
}

export async function listAuthAuditLogs(): Promise<AuthAuditRecord[]> {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        actorUid: String(data.actorUid ?? ''),
        action: (data.action as AuthAuditRecord['action']) ?? 'PREAPPROVE_PARENT',
        targetId: String(data.targetId ?? ''),
        summary: String(data.summary ?? ''),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

// Re-export pure in-memory store for deterministic Vitest unit testing
export class InMemoryAccountStore {
  users = new Map<string, UserDoc>();
  parents = new Map<string, ParentDoc>();
  allowlist = new Map<string, PreapprovedEmailRecord>();
  auditLogs: AuthAuditRecord[] = [];
  private activationLocks = new Set<string>();
  private subscribers = new Map<string, Set<(res: AccessResolutionResult) => void>>();

  constructor() {
    this.reset();
  }

  reset() {
    this.users.clear();
    this.parents.clear();
    this.allowlist.clear();
    this.activationLocks.clear();
    this.auditLogs = [];

    this.users.set('uid-admin-ploy', {
      uid: 'uid-admin-ploy',
      email: 'admin.ploy.demo@example.com',
      displayName: 'แอดมินพลอย (ตัวอย่าง)',
      role: 'admin',
      status: 'active',
      parentId: null,
      createdAt: '2026-12-01T08:00:00+07:00',
      updatedAt: '2026-12-01T08:00:00+07:00',
    });
    this.users.set('uid-parent-meena', {
      uid: 'uid-parent-meena',
      email: 'meena.demo@example.com',
      displayName: 'คุณมีนา วงศ์สุขสมมติ',
      role: 'parent',
      status: 'active',
      parentId: 'parent-001',
      createdAt: '2026-12-02T09:00:00+07:00',
      updatedAt: '2026-12-02T09:00:00+07:00',
    });

    this.parents.set('parent-001', {
      parentId: 'parent-001',
      authUid: 'uid-parent-meena',
      email: 'meena.demo@example.com',
      fullName: 'คุณมีนา วงศ์สุขสมมติ',
      phone: '0810000101',
      guardianType: 'parent',
      status: 'active',
      createdAt: '2026-12-02T09:00:00+07:00',
      updatedAt: '2026-12-02T09:00:00+07:00',
    });
    this.parents.set('parent-002', {
      parentId: 'parent-002',
      authUid: null,
      email: 'tana.club+gym@example.com',
      fullName: 'คุณธนา พัฒนาสมมติ',
      phone: '0810000202',
      guardianType: 'foundation',
      organizationName: 'มูลนิธิพัฒนาเยาวชนจำลอง',
      status: 'active',
      createdAt: '2026-12-12T11:30:00+07:00',
      updatedAt: '2026-12-12T11:30:00+07:00',
    });

    this.allowlist.set('meena.demo@example.com', {
      emailNormalized: 'meena.demo@example.com',
      parentId: 'parent-001',
      status: 'active',
      claimedUid: 'uid-parent-meena',
      createdByUid: 'uid-admin-ploy',
      createdAt: '2026-12-02T08:50:00+07:00',
    });
    this.allowlist.set('tana.club+gym@example.com', {
      emailNormalized: 'tana.club+gym@example.com',
      parentId: 'parent-002',
      status: 'active',
      claimedUid: null,
      createdByUid: 'uid-admin-ploy',
      createdAt: '2026-12-12T11:30:00+07:00',
    });
  }

  subscribeUid(uid: string, cb: (res: AccessResolutionResult) => void): () => void {
    const existing = this.subscribers.get(uid) ?? new Set();
    existing.add(cb);
    this.subscribers.set(uid, existing);
    return () => {
      existing.delete(cb);
      if (existing.size === 0) this.subscribers.delete(uid);
    };
  }

  async resolveOrActivate(identity: AuthIdentity): Promise<AccessResolutionResult> {
    if (!identity.uid || !identity.email || !identity.emailVerified) {
      return { accessState: 'denied', profile: null, parentRecord: null };
    }
    const normalizedEmail = normalizeEmailStrict(identity.email);
    const existingUser = this.users.get(identity.uid);
    if (existingUser) {
      const parentRecord = existingUser.parentId
        ? this.parents.get(existingUser.parentId) ?? null
        : null;
      if (
        existingUser.status === 'suspended' ||
        (parentRecord && parentRecord.status === 'suspended')
      ) {
        return { accessState: 'suspended', profile: existingUser, parentRecord };
      }
      return { accessState: 'authorized', profile: existingUser, parentRecord };
    }

    if (this.activationLocks.has(normalizedEmail)) {
      return { accessState: 'denied', profile: null, parentRecord: null };
    }
    this.activationLocks.add(normalizedEmail);
    try {
      const record = this.allowlist.get(normalizedEmail);
      if (!record || record.status === 'suspended') {
        return {
          accessState: record?.status === 'suspended' ? 'suspended' : 'denied',
          profile: null,
          parentRecord: null,
        };
      }
      if (record.claimedUid && record.claimedUid !== identity.uid) {
        return { accessState: 'denied', profile: null, parentRecord: null };
      }
      const parentRecord = this.parents.get(record.parentId);
      if (!parentRecord || (parentRecord.authUid && parentRecord.authUid !== identity.uid)) {
        return { accessState: 'denied', profile: null, parentRecord: null };
      }
      const now = new Date().toISOString();
      const updatedParent = { ...parentRecord, authUid: identity.uid, updatedAt: now };
      const newUser: UserDoc = {
        uid: identity.uid,
        email: normalizedEmail,
        displayName: identity.displayName || parentRecord.fullName,
        role: 'parent',
        status: 'active',
        parentId: parentRecord.parentId,
        createdAt: now,
        updatedAt: now,
      };
      this.allowlist.set(normalizedEmail, { ...record, claimedUid: identity.uid });
      this.parents.set(parentRecord.parentId, updatedParent);
      this.users.set(identity.uid, newUser);
      return { accessState: 'authorized', profile: newUser, parentRecord: updatedParent };
    } finally {
      this.activationLocks.delete(normalizedEmail);
    }
  }

  preapproveParent(actorUid: string, input: PreapproveParentInput) {
    const actor = this.users.get(actorUid);
    if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
      return { ok: false, errors: { auth: 'Admin only' } };
    }
    const validation = validatePreapprovalInput(input, new Set(this.allowlist.keys()));
    if (!validation.valid) return { ok: false, errors: validation.errors };
    const parentId = `parent-${this.parents.size + 1}`;
    const now = new Date().toISOString();
    const parent: ParentDoc = {
      parentId,
      authUid: null,
      email: validation.normalizedEmail,
      fullName: input.fullName.trim(),
      phone: validation.normalizedPhone,
      guardianType: input.guardianType,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.parents.set(parentId, parent);
    this.allowlist.set(validation.normalizedEmail, {
      emailNormalized: validation.normalizedEmail,
      parentId,
      status: 'active',
      claimedUid: null,
      createdByUid: actorUid,
      createdAt: now,
    });
    return { ok: true, parent };
  }

  setParentStatus(actorUid: string, parentId: string, status: AccountStatus) {
    const actor = this.users.get(actorUid);
    if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
      return { ok: false };
    }
    const parent = this.parents.get(parentId);
    if (!parent) return { ok: false };
    const updatedParent = { ...parent, status };
    this.parents.set(parentId, updatedParent);
    const allow = this.allowlist.get(normalizeEmailStrict(parent.email));
    if (allow) this.allowlist.set(normalizeEmailStrict(parent.email), { ...allow, status });
    if (parent.authUid) {
      const u = this.users.get(parent.authUid);
      if (u) {
        const updatedUser = { ...u, status };
        this.users.set(parent.authUid, updatedUser);
        const subs = this.subscribers.get(parent.authUid);
        if (subs) {
          for (const cb of subs) {
            cb({
              accessState: status === 'suspended' ? 'suspended' : 'authorized',
              profile: updatedUser,
              parentRecord: updatedParent,
            });
          }
        }
      }
    }
    return { ok: true, parent: updatedParent };
  }
}

export const devAccountStore = /*#__PURE__*/ new InMemoryAccountStore();
