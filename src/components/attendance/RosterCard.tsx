import React from 'react';
import { CheckCircle2, Loader2, Lock, ShieldAlert, User, Wallet, XCircle } from 'lucide-react';
import type { BookingRecord } from '../../types/booking';
import type { ClassScheduleStatus } from '../../types/masterData';
import { calculateCompletedAgeYears } from '../../utils/ageCalculator';
import { isTerminalBookingStatus } from '../../utils/attendanceValidation';
import { formatThaiDateTime } from '../../utils/dateTime';
import { formatThaiYmd } from '../../utils/dateUtils';
import { AttendanceStatusBadge } from './AttendanceStatusBadge';

export function RosterCard({
  booking,
  parentLabel,
  classStatus,
  pendingBookingId,
  isOffline,
  eraFormat = 'BE',
  onCheckIn,
  onMarkAbsent,
  onOpenResolve,
}: {
  booking: BookingRecord;
  parentLabel: string;
  classStatus?: ClassScheduleStatus;
  pendingBookingId: string | null;
  isOffline: boolean;
  eraFormat?: 'BE' | 'AD';
  onCheckIn: (booking: BookingRecord) => void;
  onMarkAbsent: (booking: BookingRecord) => void;
  onOpenResolve?: (booking: BookingRecord) => void;
}) {
  const isBusy = pendingBookingId === booking.bookingId;
  const anyBusy = pendingBookingId !== null;
  const ageAtClass = calculateCompletedAgeYears(
    booking.childSnapshot.dateOfBirth,
    booking.classSnapshot.classDate
  );
  const terminal = isTerminalBookingStatus(booking.status);
  const canTakeAttendance =
    booking.status === 'BOOKED' && classStatus !== 'CANCELLED' && !isOffline && !anyBusy;

  return (
    <article
      className={`rounded-[22px] p-4 sm:p-5 transition-colors ring-1 ${
        booking.status === 'COMPLETED'
          ? 'bg-[#DCFCE7]/35 ring-[#BBF7D0]'
          : booking.status === 'ABSENT_PENDING'
            ? 'bg-[#FEF3C7]/40 ring-[#FDE68A]'
            : booking.status === 'ABSENT_FORFEITED'
              ? 'bg-[#FEE2E2]/35 ring-[#FECACA]'
              : 'bg-[#F5F9F8] ring-[#D4EDE3]'
      }`}
    >
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[17px] font-bold text-[#243B35]">
              {booking.childSnapshot.nickname} ({booking.childSnapshot.firstName}{' '}
              {booking.childSnapshot.lastName})
            </h3>
            <AttendanceStatusBadge status={booking.status} />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#475569]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <User className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
              <span>
                อายุ ณ วันเรียน {ageAtClass >= 0 ? `${ageAtClass} ปี` : '—'} · ผู้ปกครอง:{' '}
                <strong className="font-semibold text-[#243B35]">{parentLabel}</strong>
              </span>
            </span>

            <span className="inline-flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
              <span>
                แพ็กเกจ {booking.allocation.courseName} (หมดอายุ{' '}
                {formatThaiYmd(booking.allocation.expiresAt.slice(0, 10), eraFormat)})
              </span>
            </span>
          </div>

          <p className="text-[11px] text-[#64748B] tabular-nums">
            Booking: {booking.bookingId}
            {booking.checkedInAt &&
              ` · เช็คชื่อเมื่อ ${formatThaiDateTime(booking.checkedInAt, eraFormat)}`}
            {booking.absenceMarkedAt &&
              ` · บันทึกขาดเรียนเมื่อ ${formatThaiDateTime(booking.absenceMarkedAt, eraFormat)}`}
            {booking.resolvedAt &&
              ` · พิจารณาเมื่อ ${formatThaiDateTime(booking.resolvedAt, eraFormat)}`}
            {booking.resolutionReason && ` (${booking.resolutionReason})`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {booking.status === 'BOOKED' && (
            <>
              <button
                type="button"
                disabled={!canTakeAttendance}
                onClick={() => onCheckIn(booking)}
                aria-label={`เช็คชื่อมาเรียน ${booking.childSnapshot.nickname}`}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#16A34A] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>เช็คชื่อมาเรียน</span>
              </button>

              <button
                type="button"
                disabled={!canTakeAttendance}
                onClick={() => onMarkAbsent(booking)}
                aria-label={`บันทึกขาดเรียน ${booking.childSnapshot.nickname}`}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-[14px] font-semibold text-[#DC2626] ring-1 ring-[#FECACA] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                )}
                <span>ขาดเรียน</span>
              </button>
            </>
          )}

          {booking.status === 'ABSENT_PENDING' && onOpenResolve && (
            <button
              type="button"
              disabled={isOffline || anyBusy}
              onClick={() => onOpenResolve(booking)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#FEF3C7] px-4 text-[13px] font-semibold text-[#92400E] ring-1 ring-[#FDE68A] hover:bg-[#FDE68A]/70 disabled:opacity-50"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>พิจารณาเครดิต</span>
            </button>
          )}

          {terminal && (
            <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/80 px-3 text-[12px] font-semibold text-[#64748B] ring-1 ring-[#CBD5E1]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>สถานะสิ้นสุด (ห้ามแก้ไขตรง)</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
