import React from 'react';

interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  tone?: 'mint' | 'warning' | 'danger' | 'lavender';
}

export function ProgressBar({ value, max, label, tone = 'mint' }: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  const fillClass =
    tone === 'danger'
      ? 'bg-[#DC2626]'
      : tone === 'warning'
        ? 'bg-[#D97706]'
        : tone === 'lavender'
          ? 'bg-[#8B7AE0]'
          : 'bg-[#428D78]';

  return (
    <div className="w-full">
      {label && (
        <div className="mb-1.5 flex items-center justify-between text-[13px] text-[#64748B]">
          <span>{label}</span>
          <span className="font-semibold text-[#243B35] tabular-nums">
            {value}/{max}
          </span>
        </div>
      )}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6EFEA]"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={safeMax}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${fillClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
