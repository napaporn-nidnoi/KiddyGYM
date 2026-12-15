import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp,
  type QueryDocumentSnapshot,
  type Transaction,
  type WriteBatch,
} from 'firebase/firestore';
import type { AuthRole } from '../types/auth';
import type { AuditAction, AuditLogRecord } from '../types/masterData';
import { isIsoInBangkokDateRange } from '../utils/reportMath';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface CreateAuditParams {
  actorUid: string;
  actorRole?: AuthRole;
  action: AuditAction;
  entityType: string;
  targetId: string;
  operationId?: string;
  summary: string;
  reason?: string;
}

export function generateAuditLogId(prefix = 'aud'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 128);
}

export function buildAuditLogPayload(logId: string, params: CreateAuditParams): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: logId,
    actorUid: params.actorUid,
    action: params.action,
    entityType: params.entityType.slice(0, 40),
    targetId: params.targetId,
    summary: params.summary.trim().slice(0, 300) || params.action,
    createdAt: serverTimestamp(),
  };
  if (params.actorRole) {
    payload.actorRole = params.actorRole;
  }
  if (params.operationId) {
    payload.operationId = params.operationId.slice(0, 128);
  }
  const cleanReason = params.reason?.trim();
  if (cleanReason) {
    payload.reason = cleanReason.slice(0, 200);
  }
  return payload;
}

export function appendAuditLogToBatch(batch: WriteBatch, params: CreateAuditParams): string {
  const logId = generateAuditLogId();
  batch.set(doc(db, 'auditLogs', logId), buildAuditLogPayload(logId, params));
  return logId;
}

export function appendAuditLogToTransaction(tx: Transaction, params: CreateAuditParams): string {
  const logId = generateAuditLogId();
  tx.set(doc(db, 'auditLogs', logId), buildAuditLogPayload(logId, params));
  return logId;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseAuditRecord(raw: Record<string, unknown>, id: string): AuditLogRecord {
  return {
    id: String(raw.id ?? id),
    actorUid: String(raw.actorUid ?? ''),
    actorRole: raw.actorRole === 'admin' || raw.actorRole === 'parent' ? raw.actorRole : undefined,
    action: String(raw.action ?? 'PARENT_UPDATED') as AuditAction,
    entityType: typeof raw.entityType === 'string' ? raw.entityType : undefined,
    targetId: String(raw.targetId ?? ''),
    operationId: typeof raw.operationId === 'string' ? raw.operationId : undefined,
    summary: String(raw.summary ?? ''),
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
    createdAt: timestampToIso(raw.createdAt),
  };
}

export interface AuditLogFilters {
  action?: AuditAction | 'ALL';
  entityType?: string;
  targetId?: string;
  actorUid?: string;
  operationId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export interface ListAuditLogsPageResult {
  items: AuditLogRecord[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function listAuditLogsPage(options?: {
  limitCount?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
  filters?: AuditLogFilters;
}): Promise<ListAuditLogsPageResult> {
  const pageSize = options?.limitCount ?? 50;
  try {
    const q = options?.cursorDoc
      ? query(
          collection(db, 'auditLogs'),
          orderBy('createdAt', 'desc'),
          startAfter(options.cursorDoc),
          limit(pageSize + 1)
        )
      : query(
          collection(db, 'auditLogs'),
          orderBy('createdAt', 'desc'),
          limit(pageSize + 1)
        );

    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    let items = docs.map((d) => parseAuditRecord(d.data(), d.id));

    const f = options?.filters;
    if (f) {
      if (f.action && f.action !== 'ALL') {
        items = items.filter((item) => item.action === f.action);
      }
      if (f.entityType && f.entityType !== 'ALL') {
        items = items.filter((item) => item.entityType === f.entityType);
      }
      if (f.targetId) {
        items = items.filter((item) => item.targetId === f.targetId);
      }
      if (f.actorUid) {
        items = items.filter((item) => item.actorUid === f.actorUid);
      }
      if (f.operationId) {
        const opQ = f.operationId.trim().toLowerCase();
        items = items.filter((item) => (item.operationId ?? '').toLowerCase().includes(opQ));
      }
      if (f.startDate || f.endDate) {
        items = items.filter((item) =>
          isIsoInBangkokDateRange(item.createdAt, f.startDate ?? '', f.endDate ?? '')
        );
      }
      if (f.search?.trim()) {
        const sq = f.search.trim().toLowerCase();
        items = items.filter((item) =>
          `${item.summary} ${item.action} ${item.targetId} ${item.actorUid} ${item.operationId ?? ''} ${item.reason ?? ''}`
            .toLowerCase()
            .includes(sq)
        );
      }
    }

    return {
      items,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export async function listAuditLogs(options?: {
  limitCount?: number;
  targetId?: string;
  entityType?: string;
}): Promise<AuditLogRecord[]> {
  const res = await listAuditLogsPage({
    limitCount: options?.limitCount ?? 100,
    filters: {
      targetId: options?.targetId,
      entityType: options?.entityType,
    },
  });
  return res.items;
}
