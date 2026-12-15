import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import type {
  AttendanceKpiSummary,
  CreditMovementSummary,
  PaymentReportSummary,
  ReportBundle,
  ReportFiltersState,
} from '../types/attendance';
import type { BookingRecord } from '../types/booking';
import type { CreditLedgerEntry } from '../types/credit';
import type { ClassScheduleRecord } from '../types/masterData';
import type { PaymentRecord } from '../types/payment';
import {
  buildAttendanceTrendSeries,
  buildCreditMovementSeries,
  buildPaymentTrendSeries,
  buildUtilizationSeries,
  isIsoInBangkokDateRange,
  isYmdInRange,
  summarizeAttendance,
  summarizeCreditMovements,
  summarizePayments,
} from '../utils/reportMath';
import { parseBookingRecord } from './bookingService';
import { parseClassSchedule } from './classService';
import { listClassTypes } from './classTypeService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parseLedgerEntry, parsePaymentRecord } from './paymentService';

const REPORT_QUERY_LIMIT = 500;

export async function getAttendanceReport(filters: ReportFiltersState): Promise<{
  classes: ClassScheduleRecord[];
  bookings: BookingRecord[];
  summary: AttendanceKpiSummary;
  truncated: boolean;
}> {
  try {
    const [clsSnap, bkgSnap] = await Promise.all([
      getDocs(query(collection(db, 'classes'), orderBy('startAt', 'asc'), limit(REPORT_QUERY_LIMIT))),
      getDocs(
        query(collection(db, 'bookings'), orderBy('bookedAt', 'desc'), limit(REPORT_QUERY_LIMIT))
      ),
    ]);

    const truncated =
      clsSnap.docs.length >= REPORT_QUERY_LIMIT || bkgSnap.docs.length >= REPORT_QUERY_LIMIT;

    let classes = clsSnap.docs.map((d) => parseClassSchedule(d.data(), d.id));
    classes = classes.filter((c) => {
      if (!isYmdInRange(c.classDate, filters.startDate, filters.endDate)) return false;
      if (filters.classTypeId !== 'ALL' && c.classTypeId !== filters.classTypeId) return false;
      if (filters.classId !== 'ALL' && c.classId !== filters.classId) return false;
      return true;
    });

    let bookings = bkgSnap.docs.map((d) => parseBookingRecord(d.data(), d.id));
    bookings = bookings.filter((b) => {
      if (!isYmdInRange(b.classSnapshot.classDate, filters.startDate, filters.endDate)) {
        return false;
      }
      if (filters.classTypeId !== 'ALL' && b.classSnapshot.classTypeId !== filters.classTypeId) {
        return false;
      }
      if (filters.classId !== 'ALL' && b.classId !== filters.classId) return false;
      if (filters.parentId !== 'ALL' && b.parentId !== filters.parentId) return false;
      return true;
    });

    const summary = summarizeAttendance(bookings, classes);
    const drillDownBookings =
      filters.status !== 'ALL' ? bookings.filter((b) => b.status === filters.status) : bookings;

    return { classes, bookings: drillDownBookings, summary, truncated };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function getCreditReport(filters: ReportFiltersState): Promise<{
  entries: CreditLedgerEntry[];
  summary: CreditMovementSummary;
  truncated: boolean;
}> {
  try {
    const snap = await getDocs(
      query(collection(db, 'creditLedger'), orderBy('createdAt', 'desc'), limit(REPORT_QUERY_LIMIT))
    );
    const truncated = snap.docs.length >= REPORT_QUERY_LIMIT;
    let entries = snap.docs.map((d) => parseLedgerEntry(d.data(), d.id));
    entries = entries.filter((e) => {
      if (!isIsoInBangkokDateRange(e.createdAt, filters.startDate, filters.endDate)) return false;
      if (filters.parentId !== 'ALL' && e.parentId !== filters.parentId) return false;
      return true;
    });

    return {
      entries,
      summary: summarizeCreditMovements(entries),
      truncated,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'creditLedger');
  }
}

export async function getPaymentReport(filters: ReportFiltersState): Promise<{
  payments: PaymentRecord[];
  summary: PaymentReportSummary;
  truncated: boolean;
}> {
  try {
    const snap = await getDocs(
      query(collection(db, 'payments'), orderBy('recordedAt', 'desc'), limit(REPORT_QUERY_LIMIT))
    );
    const truncated = snap.docs.length >= REPORT_QUERY_LIMIT;
    let payments = snap.docs.map((d) => parsePaymentRecord(d.data(), d.id));
    payments = payments.filter((p) => {
      if (!isIsoInBangkokDateRange(p.paidAt, filters.startDate, filters.endDate)) return false;
      if (filters.parentId !== 'ALL' && p.parentId !== filters.parentId) return false;
      return true;
    });

    return {
      payments,
      summary: summarizePayments(payments),
      truncated,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function loadReportBundle(filters: ReportFiltersState): Promise<ReportBundle> {
  const [classTypes, clsSnap, bkgSnap, ldgSnap, paySnap] = await Promise.all([
    listClassTypes(),
    getDocs(query(collection(db, 'classes'), orderBy('startAt', 'asc'), limit(REPORT_QUERY_LIMIT))),
    getDocs(
      query(collection(db, 'bookings'), orderBy('bookedAt', 'desc'), limit(REPORT_QUERY_LIMIT))
    ),
    getDocs(
      query(collection(db, 'creditLedger'), orderBy('createdAt', 'desc'), limit(REPORT_QUERY_LIMIT))
    ),
    getDocs(
      query(collection(db, 'payments'), orderBy('recordedAt', 'desc'), limit(REPORT_QUERY_LIMIT))
    ),
  ]);

  const truncatedSources: string[] = [];
  if (clsSnap.docs.length >= REPORT_QUERY_LIMIT) truncatedSources.push('classes');
  if (bkgSnap.docs.length >= REPORT_QUERY_LIMIT) truncatedSources.push('bookings');
  if (ldgSnap.docs.length >= REPORT_QUERY_LIMIT) truncatedSources.push('creditLedger');
  if (paySnap.docs.length >= REPORT_QUERY_LIMIT) truncatedSources.push('payments');

  const classes = clsSnap.docs
    .map((d) => parseClassSchedule(d.data(), d.id))
    .filter((c) => {
      if (!isYmdInRange(c.classDate, filters.startDate, filters.endDate)) return false;
      if (filters.classTypeId !== 'ALL' && c.classTypeId !== filters.classTypeId) return false;
      if (filters.classId !== 'ALL' && c.classId !== filters.classId) return false;
      return true;
    });

  const scopedBookings = bkgSnap.docs
    .map((d) => parseBookingRecord(d.data(), d.id))
    .filter((b) => {
      if (!isYmdInRange(b.classSnapshot.classDate, filters.startDate, filters.endDate)) {
        return false;
      }
      if (filters.classTypeId !== 'ALL' && b.classSnapshot.classTypeId !== filters.classTypeId) {
        return false;
      }
      if (filters.classId !== 'ALL' && b.classId !== filters.classId) return false;
      if (filters.parentId !== 'ALL' && b.parentId !== filters.parentId) return false;
      return true;
    });

  const drillDownBookings =
    filters.status !== 'ALL'
      ? scopedBookings.filter((b) => b.status === filters.status)
      : scopedBookings;

  const ledgerEntries = ldgSnap.docs
    .map((d) => parseLedgerEntry(d.data(), d.id))
    .filter((e) => {
      if (!isIsoInBangkokDateRange(e.createdAt, filters.startDate, filters.endDate)) return false;
      if (filters.parentId !== 'ALL' && e.parentId !== filters.parentId) return false;
      return true;
    });

  const payments = paySnap.docs
    .map((d) => parsePaymentRecord(d.data(), d.id))
    .filter((p) => {
      if (!isIsoInBangkokDateRange(p.paidAt, filters.startDate, filters.endDate)) return false;
      if (filters.parentId !== 'ALL' && p.parentId !== filters.parentId) return false;
      return true;
    });

  const attendanceKpi = summarizeAttendance(scopedBookings, classes);
  const creditSummary = summarizeCreditMovements(ledgerEntries);
  const paymentSummary = summarizePayments(payments);

  return {
    filters,
    classes,
    classTypes,
    bookings: drillDownBookings,
    ledgerEntries,
    payments,
    attendanceKpi,
    creditSummary,
    paymentSummary,
    attendanceTrend: buildAttendanceTrendSeries(scopedBookings),
    utilizationSeries: buildUtilizationSeries(classes, scopedBookings),
    creditMovementSeries: buildCreditMovementSeries(creditSummary),
    paymentTrend: buildPaymentTrendSeries(payments),
    hasPartialData: truncatedSources.length > 0,
    truncatedSources,
  };
}
