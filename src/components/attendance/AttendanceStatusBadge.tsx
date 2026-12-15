import React from 'react';
import { StatusBadge, type StatusType } from '../common/StatusBadge';
import type { BookingStatus } from '../../types/booking';

const BOOKING_STATUS_CONFIG: Record<BookingStatus, { badge: StatusType; label: string }> = {
  BOOKED: { badge: 'Booked', label: 'รอเช็คชื่อ (BOOKED)' },
  COMPLETED: { badge: 'Completed', label: 'มาเรียนแล้ว (COMPLETED)' },
  ABSENT_PENDING: { badge: 'PendingReview', label: 'ขาดเรียน · รอพิจารณา' },
  ABSENT_REFUNDED: { badge: 'Refunded', label: 'ขาดเรียน · คืนเครดิตแล้ว' },
  ABSENT_FORFEITED: { badge: 'NoRefund', label: 'ขาดเรียน · ไม่คืนเครดิต' },
  CANCELLED: { badge: 'Cancelled', label: 'ยกเลิกจอง (CANCELLED)' },
};

export function formatBookingStatusThai(status: BookingStatus): string {
  return BOOKING_STATUS_CONFIG[status]?.label ?? status;
}

export function AttendanceStatusBadge({
  status,
  compact = false,
}: {
  status: BookingStatus;
  compact?: boolean;
}) {
  const cfg = BOOKING_STATUS_CONFIG[status] ?? { badge: 'Booked' as StatusType, label: status };
  const label = compact ? cfg.label.replace(/\s*\([^)]+\)/, '') : cfg.label;
  return <StatusBadge status={cfg.badge} customLabel={label} />;
}
