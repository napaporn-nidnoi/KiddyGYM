import React from 'react';
import { Check, Lock } from 'lucide-react';
import type { ChildWithEligibility } from '../../utils/childFilter';

interface ChildSelectionCardProps {
  item: ChildWithEligibility;
  selected: boolean;
  onToggle: (childId: string) => void;
  minAge?: number;
  maxAge?: number;
}

export function ChildSelectionCard({
  item,
  selected,
  onToggle,
  minAge = 5,
  maxAge = 15,
}: ChildSelectionCardProps) {
  const { child, ageAtTargetDate, isAgeEligible, isAlreadyBooked, isEligible } = item;

  return (
    <button
      type="button"
      onClick={() => onToggle(child.id)}
      disabled={!isEligible}
      aria-pressed={selected}
      className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#24594B] ${
        selected
          ? 'bg-[#D4EDE3] ring-2 ring-[#428D78]'
          : isEligible
            ? 'bg-white ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8]'
            : 'cursor-not-allowed bg-[#F8FAFC] opacity-70 ring-1 ring-[#E2E8F0]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            selected
              ? 'border-[#428D78] bg-[#428D78] text-white'
              : isEligible
                ? 'border-[#94A3B8] bg-white'
                : 'border-[#CBD5E1] bg-[#E2E8F0] text-[#64748B]'
          }`}
        >
          {selected ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : !isEligible ? (
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          ) : null}
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-display text-[15px] font-bold text-[#243B35]">
              {child.nickname}
            </span>
            <span className="truncate text-[13px] text-[#64748B]">
              ({child.firstName} {child.lastName})
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
            {child.id} · อายุ ณ วันเรียน {ageAtTargetDate} ปี · {child.skillLevel}
          </p>
        </div>
      </div>

      <div className="shrink-0 text-right text-[12px] font-semibold">
        {isAlreadyBooked ? (
          <span className="text-[#24594B]">จองคลาสนี้แล้ว</span>
        ) : !isAgeEligible ? (
          <span className="text-[#D97706]">รับ {minAge}–{maxAge} ปี</span>
        ) : selected ? (
          <span className="text-[#24594B]">เลือกแล้ว</span>
        ) : (
          <span className="text-[#428D78]">เข้าเกณฑ์</span>
        )}
      </div>
    </button>
  );
}
