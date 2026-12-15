import type { AttendanceAction } from '../types/attendance';
import type { BookingRecord, BookingStatus } from '../types/booking';
import type { ClassScheduleStatus } from '../types/masterData';

const TERMINAL_BOOKING_STATUSES = new Set<BookingStatus>([
  'COMPLETED',
  'CANCELLED',
  'ABSENT_REFUNDED',
  'ABSENT_FORFEITED',
]);

export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return TERMINAL_BOOKING_STATUSES.has(status);
}

export interface TransitionValidationResult {
  valid: boolean;
  nextStatus?: BookingStatus;
  errorCode?:
    | 'ALREADY_COMPLETED'
    | 'BOOKING_CANCELLED'
    | 'TERMINAL_LOCKED'
    | 'INVALID_STATE_TRANSITION'
    | 'CLASS_CANCELLED';
  error?: string;
}

export function validateAttendanceTransition(
  currentStatus: BookingStatus,
  action: AttendanceAction,
  classStatus?: ClassScheduleStatus
): TransitionValidationResult {
  if (classStatus === 'CANCELLED') {
    return {
      valid: false,
      errorCode: 'CLASS_CANCELLED',
      error: 'รอบคลาสนี้ถูกยกเลิกแล้ว ไม่สามารถบันทึกเข้าเรียนหรือขาดเรียนได้',
    };
  }

  if (currentStatus === 'CANCELLED') {
    return {
      valid: false,
      errorCode: 'BOOKING_CANCELLED',
      error: 'รายการจองนี้ถูกยกเลิกแล้ว ไม่สามารถเช็คชื่อหรือแก้ไขสถานะได้',
    };
  }

  if (currentStatus === 'COMPLETED' && action === 'CHECK_IN') {
    return {
      valid: false,
      errorCode: 'ALREADY_COMPLETED',
      error: 'เด็กคนนี้ถูกเช็คชื่อเข้าเรียนแล้ว ระบบไม่ตัดเครดิตซ้ำ',
    };
  }

  if (isTerminalBookingStatus(currentStatus)) {
    return {
      valid: false,
      errorCode: 'TERMINAL_LOCKED',
      error: `สถานะปัจจุบัน (${currentStatus}) เป็นสถานะสิ้นสุด ไม่สามารถแก้ไขโดยตรงได้`,
    };
  }

  switch (action) {
    case 'CHECK_IN':
      if (currentStatus !== 'BOOKED') {
        return {
          valid: false,
          errorCode: 'INVALID_STATE_TRANSITION',
          error: 'เช็คชื่อได้เฉพาะรายการที่อยู่ในสถานะ BOOKED เท่านั้น',
        };
      }
      return { valid: true, nextStatus: 'COMPLETED' };

    case 'MARK_ABSENT':
      if (currentStatus !== 'BOOKED') {
        return {
          valid: false,
          errorCode: 'INVALID_STATE_TRANSITION',
          error: 'ทำเครื่องหมายขาดเรียนได้เฉพาะรายการที่อยู่ในสถานะ BOOKED เท่านั้น',
        };
      }
      return { valid: true, nextStatus: 'ABSENT_PENDING' };

    case 'RESOLVE_REFUND':
      if (currentStatus !== 'ABSENT_PENDING') {
        return {
          valid: false,
          errorCode: 'INVALID_STATE_TRANSITION',
          error: 'พิจารณาคืนเครดิตได้เฉพาะรายการในสถานะ ABSENT_PENDING เท่านั้น',
        };
      }
      return { valid: true, nextStatus: 'ABSENT_REFUNDED' };

    case 'RESOLVE_FORFEIT':
      if (currentStatus !== 'ABSENT_PENDING') {
        return {
          valid: false,
          errorCode: 'INVALID_STATE_TRANSITION',
          error: 'พิจารณาไม่คืนเครดิตได้เฉพาะรายการในสถานะ ABSENT_PENDING เท่านั้น',
        };
      }
      return { valid: true, nextStatus: 'ABSENT_FORFEITED' };
  }
}

export function validateAbsenceResolutionReason(rawReason: string): {
  valid: boolean;
  cleanReason: string;
  error?: string;
} {
  const cleanReason = rawReason.trim().slice(0, 200);
  if (!cleanReason) {
    return {
      valid: false,
      cleanReason: '',
      error: 'กรุณาระบุเหตุผลการพิจารณาขาดเรียนทุกครั้งก่อนบันทึก',
    };
  }
  return { valid: true, cleanReason };
}

export interface ClassCloseReadinessResult {
  canClose: boolean;
  unclassifiedBookedCount: number;
  pendingAbsenceCount: number;
  error?: string;
}

/**
 * Policy proposal (AC33): Closing/completing a class should not leave unclassified BOOKED records,
 * while ABSENT_PENDING items may remain in the Admin absence resolution queue.
 */
export function validateClassCloseReadiness(
  bookings: Array<Pick<BookingRecord, 'status'>>
): ClassCloseReadinessResult {
  let unclassifiedBookedCount = 0;
  let pendingAbsenceCount = 0;
  for (const b of bookings) {
    if (b.status === 'BOOKED') unclassifiedBookedCount += 1;
    if (b.status === 'ABSENT_PENDING') pendingAbsenceCount += 1;
  }

  if (unclassifiedBookedCount > 0) {
    return {
      canClose: false,
      unclassifiedBookedCount,
      pendingAbsenceCount,
      error: `ยังมีรายการรอเช็คชื่อ (BOOKED) ค้างอยู่ ${unclassifiedBookedCount} รายการ กรุณาเช็คชื่อหรือบันทึกขาดเรียนให้ครบก่อนปิดคลาส`,
    };
  }

  return {
    canClose: true,
    unclassifiedBookedCount: 0,
    pendingAbsenceCount,
  };
}
