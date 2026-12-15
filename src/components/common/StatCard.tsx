import React from 'react';

export type StatCardTone = 'lavender' | 'peach' | 'mint' | 'blue';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ReactNode;
  tone: StatCardTone;
  onClick?: () => void;
}

const TONE_MAP: Record<StatCardTone, { cardBg: string; iconBg: string; iconText: string }> = {
  lavender: {
    cardBg: 'bg-[#EBE3F6]',
    iconBg: 'bg-[#8B7AE0]',
    iconText: 'text-white',
  },
  peach: {
    cardBg: 'bg-[#FCE5D1]',
    iconBg: 'bg-[#EC8862]',
    iconText: 'text-white',
  },
  mint: {
    cardBg: 'bg-[#D4EDE3]',
    iconBg: 'bg-[#428D78]',
    iconText: 'text-white',
  },
  blue: {
    cardBg: 'bg-[#DCE8F8]',
    iconBg: 'bg-[#5A96DF]',
    iconText: 'text-white',
  },
};

export function StatCard({ title, value, subtitle, icon, tone, onClick }: StatCardProps) {
  const styles = TONE_MAP[tone];
  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`clay-card-soft ${styles.cardBg} w-full rounded-[22px] p-5 text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#24594B] ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`clay-icon-badge ${styles.iconBg} ${styles.iconText} flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl`}
        >
          {icon}
        </div>
      </div>
      <div className="mt-4">
        <p className="text-[13px] font-medium text-[#243B35]/80">{title}</p>
        <p className="mt-1 font-display text-[30px] leading-tight font-bold text-[#243B35] tabular-nums sm:text-[32px]">
          {value}
        </p>
        <p className="mt-1 text-[13px] font-medium text-[#24594B]">{subtitle}</p>
      </div>
    </Comp>
  );
}
