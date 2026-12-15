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
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type {
  CreditBasketRecord,
  CreditLedgerEntry,
  ReconciliationReport,
  SnapshotSyncStatus,
} from '../types/credit';
import type { ActorContext, ServiceResult } from '../types/masterData';
import { sortEligibleBasketsFEFO } from '../utils/creditAllocation';
import { reconcileBasketWithLedger } from '../utils/creditMath';
import { isExpiredAt } from '../utils/expiryCalculator';
import { computePayloadFingerprint } from '../utils/validators';
import { appendAuditLogToTransaction } from './auditService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parseCreditBasketRecord, parseLedgerEntry } from './paymentService';

export function subscribeBaskets(
  parentId: string,
  onUpdate: (baskets: CreditBasketRecord[], syncStatus: SnapshotSyncStatus) => void,
  onError?: (err: Error) => void
): () => void {
  if (!parentId) {
    onUpdate([], {
      fromCache: false,
      hasPendingWrites: false,
      lastSyncedAt: null,
      isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
    });
    return () => undefined;
  }

  const q = query(
    collection(db, 'creditBaskets'),
    where('parentId', '==', parentId),
    limit(200)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const parsed = snap.docs.map((d) => parseCreditBasketRecord(d.data(), d.id));
      const sorted = sortEligibleBasketsFEFO(parsed);
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      onUpdate(sorted, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
        lastSyncedAt: snap.metadata.fromCache ? null : new Date().toISOString(),
        isOnline,
      });
    },
    (err) => {
      if (onError) {
        onError(err);
        return;
      }
      handleFirestoreError(err, OperationType.LIST, `creditBaskets?parentId=${parentId}`);
    }
  );
}

export async function listBasketsForParent(parentId: string): Promise<CreditBasketRecord[]> {
  if (!parentId) return [];
  try {
    const q = query(
      collection(db, 'creditBaskets'),
      where('parentId', '==', parentId),
      limit(200)
    );
    const snap = await getDocs(q);
    return sortEligibleBasketsFEFO(snap.docs.map((d) => parseCreditBasketRecord(d.data(), d.id)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'creditBaskets');
  }
}

export async function listAllBaskets(limitCount = 200): Promise<CreditBasketRecord[]> {
  try {
    const q = query(
      collection(db, 'creditBaskets'),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseCreditBasketRecord(d.data(), d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'creditBaskets');
  }
}

export interface ListLedgerResponse {
  items: CreditLedgerEntry[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function listLedger(options?: {
  parentId?: string;
  basketId?: string;
  limitCount?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
}): Promise<ListLedgerResponse> {
  const pageSize = options?.limitCount ?? 40;
  try {
    let q;
    if (options?.parentId) {
      q = query(
        collection(db, 'creditLedger'),
        where('parentId', '==', options.parentId),
        limit(200)
      );
    } else if (options?.cursorDoc) {
      q = query(
        collection(db, 'creditLedger'),
        orderBy('createdAt', 'desc'),
        startAfter(options.cursorDoc),
        limit(pageSize + 1)
      );
    } else {
      q = query(
        collection(db, 'creditLedger'),
        orderBy('createdAt', 'desc'),
        limit(pageSize + 1)
      );
    }

    const snap = await getDocs(q);
    if (options?.parentId) {
      let items = snap.docs.map((d) => parseLedgerEntry(d.data(), d.id));
      if (options.basketId) {
        items = items.filter((e) => e.basketId === options.basketId);
      }
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const sliced = items.slice(0, pageSize);
      return {
        items: sliced,
        lastDoc: null,
        hasMore: items.length > pageSize,
      };
    }

    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    let items = docs.map((d) => parseLedgerEntry(d.data(), d.id));
    if (options?.basketId) {
      items = items.filter((e) => e.basketId === options.basketId);
    }
    return {
      items,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'creditLedger');
  }
}

export async function reconcileExpiry(
  actor: ActorContext,
  basketId: string,
  operationId: string
): Promise<ServiceResult<CreditBasketRecord>> {
  if (actor.role !== 'admin' || !actor.uid) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้นที่สั่งกระทบยอดวันหมดอายุได้' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'ขณะนี้ออฟไลน์อยู่ ไม่สามารถบันทึกหมดอายุลงฐานข้อมูลได้' };
  }
  if (!operationId || !/^[a-zA-Z0-9_-]{4,100}$/.test(operationId)) {
    return { ok: false, error: 'รหัส operationId ไม่ถูกต้อง' };
  }

  const payloadFingerprint = await computePayloadFingerprint({
    action: 'RECONCILE_EXPIRY',
    basketId,
  });

  const opRef = doc(db, 'operations', operationId);
  const basketRef = doc(db, 'creditBaskets', basketId);
  const entryId = `ldg_exp_${operationId.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 128);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [opSnap, bskSnap] = await Promise.all([tx.get(opRef), tx.get(basketRef)]);

      if (opSnap.exists()) {
        const opData = opSnap.data();
        if (
          opData.operationType !== 'RECONCILE_EXPIRY' ||
          opData.payloadFingerprint !== payloadFingerprint
        ) {
          return { kind: 'CONFLICT' as const };
        }
        if (!bskSnap.exists()) return { kind: 'NOT_FOUND' as const };
        return {
          kind: 'REPLAY' as const,
          basket: parseCreditBasketRecord(bskSnap.data(), bskSnap.id),
        };
      }

      if (!bskSnap.exists()) return { kind: 'NOT_FOUND' as const };
      const existing = parseCreditBasketRecord(bskSnap.data(), bskSnap.id);

      if (existing.status !== 'ACTIVE') return { kind: 'NOT_ACTIVE' as const };
      if (!isExpiredAt(existing.expiresAt, new Date())) return { kind: 'NOT_EXPIRED_YET' as const };
      if (existing.availableCredits <= 0) return { kind: 'NO_AVAILABLE' as const, basket: existing };

      const qty = existing.availableCredits;
      const ledgerRef = doc(db, 'creditLedger', entryId);

      tx.update(basketRef, {
        availableCredits: 0,
        expiredCredits: existing.expiredCredits + qty,
        updatedAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        entryId,
        operationId,
        parentId: existing.parentId,
        basketId: existing.basketId,
        paymentId: existing.paymentId,
        eventType: 'EXPIRE',
        quantity: qty,
        deltaAvailable: -qty,
        deltaReserved: 0,
        deltaConsumed: 0,
        deltaExpired: qty,
        deltaRevoked: 0,
        actorUid: actor.uid,
        reasonCode: 'EXPIRY_RECONCILED',
        note: `ปรับยอดหมดอายุ ${qty} เครดิต (เลยวันหมดอายุ ${existing.expiresAt})`.slice(0, 200),
        createdAt: serverTimestamp(),
      });
      tx.set(opRef, {
        operationId,
        actorUid: actor.uid,
        parentId: existing.parentId,
        operationType: 'RECONCILE_EXPIRY',
        payloadFingerprint,
        resultIds: [existing.basketId, entryId],
        createdAt: serverTimestamp(),
      });
      appendAuditLogToTransaction(tx, {
        actorUid: actor.uid,
        actorRole: actor.role,
        action: 'CREDIT_EXPIRY_RECONCILED',
        entityType: 'creditBasket',
        targetId: existing.basketId,
        operationId,
        summary: `กระทบยอดหมดอายุตะกร้า ${existing.basketId} จำนวน ${qty} เครดิต`.slice(0, 300),
      });

      return {
        kind: 'RECONCILED' as const,
        basket: {
          ...existing,
          availableCredits: 0,
          expiredCredits: existing.expiredCredits + qty,
          updatedAt: new Date().toISOString(),
        },
      };
    });

    switch (txResult.kind) {
      case 'CONFLICT':
        return { ok: false, conflict: true, error: 'รหัสรายการ (operationId) ซ้ำกับรายการอื่น' };
      case 'NOT_FOUND':
        return { ok: false, error: 'ไม่พบตะกร้าเครดิตที่ระบุ' };
      case 'NOT_ACTIVE':
        return { ok: false, error: 'ตะกร้านี้ไม่อยู่ในสถานะ ACTIVE' };
      case 'NOT_EXPIRED_YET':
        return { ok: false, error: 'ตะกร้านี้ยังไม่ถึงวันหมดอายุ' };
      case 'NO_AVAILABLE':
      case 'REPLAY':
      case 'RECONCILED':
        return { ok: true, data: txResult.basket };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `creditBaskets/${basketId}`);
  }
}

export interface ParentBalanceVerification {
  parentId: string;
  balanced: boolean;
  mismatchCount: number;
  reports: ReconciliationReport[];
}

export async function verifyBalance(parentId: string): Promise<ParentBalanceVerification> {
  const [baskets, ledgerRes] = await Promise.all([
    listBasketsForParent(parentId),
    listLedger({ parentId, limitCount: 500 }),
  ]);

  const reports = baskets.map((basket) =>
    reconcileBasketWithLedger(basket, ledgerRes.items)
  );
  const mismatchCount = reports.filter(
    (r) => !r.balancedInvariant || !r.ledgerMatchesBuckets || !r.purchaseLedgerMatchesPurchased
  ).length;

  return {
    parentId,
    balanced: mismatchCount === 0,
    mismatchCount,
    reports,
  };
}
