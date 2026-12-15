import type { CourseSnapshot, CreditBasketRecord, CreditLedgerEntry } from './credit';

export type PaymentMethod = 'CASH' | 'TRANSFER' | 'OTHER';

export type PaymentStatus = 'CONFIRMED' | 'REVERSED';

export type OperationTypeCode =
  | 'PAYMENT_TOPUP'
  | 'PAYMENT_REVERSE'
  | 'RECONCILE_EXPIRY'
  | 'BOOKING_CREATE'
  | 'BOOKING_CANCEL'
  | 'CLASS_CANCEL_WITH_BOOKINGS';

export interface PaymentRecord {
  paymentId: string;
  parentId: string;
  courseId: string;
  basketId: string;
  courseSnapshot: CourseSnapshot;
  amountSatang: number;
  currency: 'THB';
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  paidAt: string; // ISO string
  recordedAt: string;
  recordedBy: string;
  status: PaymentStatus;
  operationId: string;
  reversalReason?: string;
  reversedAt?: string;
  reversedBy?: string;
}

export interface ConfirmPaymentInput {
  parentId: string;
  courseId: string;
  paidDate: string; // YYYY-MM-DD in Asia/Bangkok
  paymentMethod: PaymentMethod;
  amountSatang: number;
  paymentReference?: string;
}

export interface ConfirmPaymentResult {
  payment: PaymentRecord;
  basket: CreditBasketRecord;
  ledgerEntry: CreditLedgerEntry;
  idempotentReplay?: boolean;
}

export interface ReversePaymentInput {
  paymentId: string;
  reason: string;
}

export interface ReversePaymentResult {
  payment: PaymentRecord;
  basket: CreditBasketRecord;
  ledgerEntry: CreditLedgerEntry;
  idempotentReplay?: boolean;
}

export interface OperationRecord {
  operationId: string;
  actorUid: string;
  parentId: string;
  operationType: OperationTypeCode;
  classId?: string;
  seatDelta?: number;
  payloadFingerprint: string;
  resultIds: string[];
  createdAt: string;
}
