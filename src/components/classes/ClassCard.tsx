import React from 'react';
import { Calendar, Clock, MapPin, UserCheck, Users } from 'lucide-react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { GymClass } from '../../types/domain';
import {
  formatThaiDate,
  formatThaiTime,
  formatThaiTimeRange,
  getTimeOfDayLabel,
  getTimeOfDaySlot,
} from '../../utils/dateTime';
import { ProgressBar } from '../common/ProgressBar';
import { StatusBadge } from '../common/StatusBadge';

interface ClassCardProps {
  gymClass: GymClass;
  onSelectClass: (gymClass: GymClass) => void;
  eligibleChildCount?: number;
}

export function ClassCard({
  gymClass,
  onSelectClass,
  eligibleChildCount,
}: ClassCardProps) {
  const { eraFormat } = usePrototypeApp();
  const remainingSeats = Math.max(0, gymClass.capacity - gymClass.bookedCount);
  const isFull = gymClass.status !== 'Open' || remainingSeats === 0;
  const timeSlot = getTimeOfDaySlot(gymClass.startAt);

  return (
    <article className="clay-card flex flex-col justify-between rounded-[24px] p-5 transition-transform duration-150 hover:-translate-y-0.5">
      <div>
        {/* Top row: Prominent Time Slot + Status */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="rounded-2xl bg-[#D4EDE3]/80 px-3.5 py-2 text-[#24594B]">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{getTimeOfDayLabel(timeSlot)}</span>
            </div>
            <p className="mt-0.5 font-display text-[19px] font-bold text-[#243B35] tabular-nums">
              {formatThaiTimeRange(gymClass.startAt, gymClass.endAt)}
            </p>
          </div>
          <StatusBadge status={isFull ? 'Full' : gymClass.status} />
        </div>

        {/* Title & Course metadata without pill clutter */}
        <h3 className="mt-4 font-display text-[18px] leading-snug font-bold text-[#243B35]">
          {gymClass.name}
        </h3>
        <p className="mt-1 text-[13px] font-medium text-[#64748B]">
          {gymClass.courseName} · อายุ {gymClass.minAge}–{gymClass.maxAge} ปี · {gymClass.coachName}
        </p>

        {/* Date & Room */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[#243B35]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span>{formatThaiDate(gymClass.startAt, eraFormat)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span>{gymClass.studioRoom}</span>
          </span>
          {typeof eligibleChildCount === 'number' && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#24594B]">
              <UserCheck className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
              <span className="tabular-nums">น้องเข้าเกณฑ์ {eligibleChildCount} คน</span>
            </span>
          )}
        </div>

        {/* Capacity bar */}
        <div className="mt-4">
          <ProgressBar
            value={gymClass.bookedCount}
            max={gymClass.capacity}
            label={`ที่นั่งว่างเหลือ ${remainingSeats} ที่นั่ง`}
            tone={remainingSeats <= 3 ? 'warning' : 'mint'}
          />
        </div>

        <p className="mt-2.5 text-[12px] text-[#64748B]">
          ยกเลิกและคืนเครดิตได้ถึง {formatThaiDate(gymClass.cancellationDeadlineAt, eraFormat)} เวลา{' '}
          {formatThaiTime(gymClass.cancellationDeadlineAt)} น.
        </p>
      </div>

      <button
        type="button"
        disabled={isFull}
        onClick={() => onSelectClass(gymClass)}
        className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-[14px] font-semibold transition-all ${
          isFull
            ? 'cursor-not-allowed bg-[#E2E8F0] text-[#64748B]'
            : 'clay-button-primary'
        }`}
      >
        <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{isFull ? 'ที่นั่งเต็มแล้ว' : 'เลือกเด็ก & จองเวลานี้'}</span>
      </button>
    </article>
  );
}
