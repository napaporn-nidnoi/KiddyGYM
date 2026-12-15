export type BookingStatus =
  | 'BOOKED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'ABSENT_PENDING'
  | 'ABSENT_REFUNDED'
  | 'ABSENT_FORFEITED';

export type BookingErrorCode =
  | 'AGE_INELIGIBLE'
  | 'CHILD_INACTIVE'
  | 'DUPLICATE_BOOKING'
  | 'CLASS_CLOSED'
  | 'CLASS_STARTED'
  | 'CAPACITY_INSUFFICIENT'
  | 'CREDIT_INSUFFICIENT'
  | 'CREDIT_EXPIRED'
  | 'PERMISSION_DENIED'
  | 'CONFLICT'
  | 'OFFLINE'
  | 'TRANSACTION_LIMIT'
  | 'VALIDATION_ERROR';

export interface BookingAllocation {
  basketId: string;
  paymentId: string;
  courseId: string;
  courseName: string;
  expiresAt: string; // ISO string
  quantity: 1;
}

export interface BookingClassSnapshot {
  className: string;
  classTypeId: string;
  classDate: string; // YYYY-MM-DD in Asia/Bangkok
  startAt: string; // ISO string
  endAt: string; // ISO string
  instructor: string;
  location: string;
}

export interface BookingChildSnapshot {
  firstName: string;
  lastName: string;
  nickname: string;
  dateOfBirth: string; // YYYY-MM-DD
}

export interface BookingRecord {
  bookingId: string;
  parentId: string;
  childId: string;
  classId: string;
  groupId: string;
  allocation: BookingAllocation;
  classSnapshot: BookingClassSnapshot;
  childSnapshot: BookingChildSnapshot;
  status: BookingStatus;
  bookedAt: string;
  bookedBy: string;
  updatedAt: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  cancelOperationId?: string;
  checkedInAt?: string;
  checkedInBy?: string;
  absenceMarkedAt?: string;
  absenceMarkedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionReason?: string;
  attendanceOperationId?: string;
  resolutionOperationId?: string;
  lastOperationId?: string;
  operationId: string;
}

export interface BookingGroupRecord {
  groupId: string;
  parentId: string;
  classId: string;
  requestedCount: number;
  childIds: string[];
  bookingIds: string[];
  operationId: string;
  createdAt: string;
}

export interface ActiveBookingKeyRecord {
  key: string; // `${classId}__${childId}`
  parentId: string;
  classId: string;
  childId: string;
  bookingId: string;
  operationId: string;
  createdAt: string;
}

export interface EvaluatedChildForBooking {
  childId: string;
  firstName: string;
  lastName: string;
  nickname: string;
  dateOfBirth: string;
  ageAtClass: number;
  status: 'ACTIVE' | 'INACTIVE';
  eligible: boolean;
  reason?: string;
  errorCode?: BookingErrorCode;
  alreadyBooked: boolean;
  overlapWarning?: string;
}

export interface ChildAllocationPreview {
  childId: string;
  childLabel: string;
  ageAtClass: number;
  allocation: BookingAllocation;
}

export interface BasketDeltaSummary {
  basketId: string;
  courseName: string;
  expiresAt: string;
  quantity: number;
}

export interface BookingPreviewResult {
  ok: boolean;
  errorCode?: BookingErrorCode;
  error?: string;
  requestedCount: number;
  seatsLeft: number;
  eligibleCreditsTotal: number;
  estimatedRulesLookups: number;
  exceedsRulesLimit: boolean;
  childEvaluations: EvaluatedChildForBooking[];
  selectedAllocations: ChildAllocationPreview[];
  basketDeltas: BasketDeltaSummary[];
  warnings: string[];
}

export interface ConfirmBookingInput {
  parentId: string;
  classId: string;
  childIds: string[];
}

export interface ConfirmBookingResult {
  group: BookingGroupRecord;
  bookings: BookingRecord[];
  basketDeltas: BasketDeltaSummary[];
  idempotentReplay?: boolean;
}

export interface CancelBookingsInput {
  parentId: string;
  classId: string;
  bookingIds: string[];
  reason?: string;
}

export interface CancelBookingsResult {
  cancelledBookings: BookingRecord[];
  refundedValidCount: number;
  releasedExpiredCount: number;
  idempotentReplay?: boolean;
}

export interface ClassCancellationImpact {
  classId: string;
  className: string;
  bookedCount: number;
  activeBookings: BookingRecord[];
  refundValidCount: number;
  releaseExpiredCount: number;
  estimatedRulesLookups: number;
  exceedsRulesLimit: boolean;
}
