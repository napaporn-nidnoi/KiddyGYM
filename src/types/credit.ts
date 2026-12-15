import type { CourseAccessType } from './masterData';

export type CreditBasketStatus = 'ACTIVE' | 'REVERSED';

export type LedgerEventType =
  | 'PURCHASE'
  | 'RESERVE'
  | 'CHECK_IN'
  | 'RELEASE_VALID'
  | 'RELEASE_EXPIRED'
  | 'NO_SHOW_FORFEIT'
  | 'EXPIRE'
  | 'REVERSE_UNUSED';

export interface CourseSnapshot {
  courseName: string;
  creditAmount: number;
  priceSatang: number;
  validityDays: number;
  accessType: CourseAccessType;
  allowedClassTypeIds: string[];
}

export interface CreditBasketRecord {
  basketId: string;
  parentId: string;
  paymentId: string;
  courseId: string;
  courseSnapshot: CourseSnapshot;
  purchasedCredits: number;
  availableCredits: number;
  reservedCredits: number;
  consumedCredits: number;
  expiredCredits: number;
  revokedCredits: number;
  validFrom: string; // ISO string
  expiresAt: string; // ISO string (exclusive end: 00:00 Bangkok of day after last valid day)
  status: CreditBasketStatus;
  operationId: string;
  lastOperationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreditLedgerEntry {
  entryId: string;
  operationId: string;
  parentId: string;
  basketId: string;
  paymentId?: string;
  bookingId?: string;
  childId?: string;
  eventType: LedgerEventType;
  quantity: number;
  deltaAvailable: number;
  deltaReserved: number;
  deltaConsumed: number;
  deltaExpired: number;
  deltaRevoked: number;
  actorUid: string;
  reasonCode: string;
  note?: string;
  createdAt: string;
}

export interface CreditSummary {
  totalPurchased: number;
  effectiveAvailable: number; // active & validFrom <= now < expiresAt
  persistedAvailable: number; // raw availableCredits across ACTIVE baskets
  reserved: number;
  consumed: number;
  persistedExpired: number;
  pendingExpiryDerived: number; // availableCredits on ACTIVE baskets where now >= expiresAt (not yet reconciled)
  totalExpiredEffective: number; // persistedExpired + pendingExpiryDerived
  revoked: number;
  expiringSoonCredits: number; // within 7 days
  expiringSoonBasketCount: number;
  activeBasketCount: number;
}

export interface CourseCreditGroup {
  courseId: string;
  courseName: string;
  accessType: CourseAccessType;
  allowedClassTypeIds: string[];
  baskets: CreditBasketRecord[];
  summary: CreditSummary;
  earliestExpiryAt: string | null;
}

export interface BasketEligibilityResult {
  eligible: boolean;
  reasons: string[];
}

export interface FefoAllocationItem {
  basketId: string;
  paymentId: string;
  courseId: string;
  courseName: string;
  expiresAt: string;
  creditsAllocated: number;
}

export interface FefoAllocationResult {
  ok: boolean;
  requestedQuantity: number;
  totalEligibleAvailable: number;
  allocations: FefoAllocationItem[];
  error?: string;
}

export interface ReconciliationReport {
  basketId: string;
  parentId: string;
  courseName: string;
  balancedInvariant: boolean;
  ledgerMatchesBuckets: boolean;
  purchaseLedgerMatchesPurchased: boolean;
  expectedFromLedger: {
    purchased: number;
    available: number;
    reserved: number;
    consumed: number;
    expired: number;
    revoked: number;
  };
  actualBuckets: {
    purchased: number;
    available: number;
    reserved: number;
    consumed: number;
    expired: number;
    revoked: number;
  };
  discrepancies: string[];
}

export interface SnapshotSyncStatus {
  fromCache: boolean;
  hasPendingWrites: boolean;
  lastSyncedAt: string | null;
  isOnline: boolean;
}
