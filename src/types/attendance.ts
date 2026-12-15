import type { BookingRecord, BookingStatus } from './booking';
import type { CreditBasketRecord, CreditLedgerEntry } from './credit';
import type { ClassScheduleRecord, ClassTypeRecord } from './masterData';
import type { PaymentRecord } from './payment';

export type AbsenceDecision = 'REFUND' | 'FORFEIT';

export type AttendanceAction =
  | 'CHECK_IN'
  | 'MARK_ABSENT'
  | 'RESOLVE_REFUND'
  | 'RESOLVE_FORFEIT';

export interface AttendanceTransitionResult {
  booking: BookingRecord;
  basket?: CreditBasketRecord;
  ledgerEntry?: CreditLedgerEntry;
  idempotentReplay?: boolean;
}

export interface ResolveAbsenceInput {
  bookingId: string;
  decision: AbsenceDecision;
  reason: string;
}

export type ReportDatePreset = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM';

export interface ReportFiltersState {
  preset: ReportDatePreset;
  startDate: string; // YYYY-MM-DD (Asia/Bangkok)
  endDate: string; // YYYY-MM-DD (Asia/Bangkok)
  classTypeId: string; // 'ALL' or id
  classId: string; // 'ALL' or id
  parentId: string; // 'ALL' or id
  status: BookingStatus | 'ALL';
}

export interface AttendanceKpiSummary {
  uniqueClassCount: number;
  cancelledClassCount: number;
  activeBookingsCount: number;
  cancelledBookingsCount: number;
  completedCount: number;
  absentPendingCount: number;
  absentRefundedCount: number;
  absentForfeitedCount: number;
  absentTotalCount: number;
  pendingCheckInCount: number;
  attendanceRate: number | null;
  absenceRate: number | null;
}

export interface CreditMovementSummary {
  purchasedCredits: number;
  reservedCredits: number;
  checkInCredits: number;
  forfeitCredits: number;
  releasedValidCredits: number;
  releasedExpiredCredits: number;
  expiredCredits: number;
  reversedCredits: number;
}

export interface PaymentReportSummary {
  confirmedCount: number;
  confirmedSatang: number;
  reversedCount: number;
  reversedSatang: number;
}

export interface AttendanceTrendPoint {
  date: string;
  label: string;
  completed: number;
  absent: number;
  bookedPending: number;
}

export interface ClassUtilizationPoint {
  classId: string;
  className: string;
  classDate: string;
  bookedNonCancelled: number;
  maxCapacity: number;
  utilizationPct: number | null;
}

export interface CreditMovementChartPoint {
  eventType: string;
  label: string;
  quantity: number;
}

export interface PaymentTrendPoint {
  date: string;
  label: string;
  confirmedBaht: number;
  reversedBaht: number;
}

export interface ReportBundle {
  filters: ReportFiltersState;
  classes: ClassScheduleRecord[];
  classTypes: ClassTypeRecord[];
  bookings: BookingRecord[];
  ledgerEntries: CreditLedgerEntry[];
  payments: PaymentRecord[];
  attendanceKpi: AttendanceKpiSummary;
  creditSummary: CreditMovementSummary;
  paymentSummary: PaymentReportSummary;
  attendanceTrend: AttendanceTrendPoint[];
  utilizationSeries: ClassUtilizationPoint[];
  creditMovementSeries: CreditMovementChartPoint[];
  paymentTrend: PaymentTrendPoint[];
  hasPartialData: boolean;
  truncatedSources: string[];
}
