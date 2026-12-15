import React from 'react';
import { CalendarClock, ClipboardCheck } from 'lucide-react';
import { ClayCoachHero, ClayGymnastHero, ClayGymProp } from '../common/ClayIllustrations';

interface WelcomeBannerProps {
  role: 'parent' | 'admin';
  title: string;
  subtitle: string;
  ctaLabel: string;
  onCtaClick: () => void;
}

export function WelcomeBanner({
  role,
  title,
  subtitle,
  ctaLabel,
  onCtaClick,
}: WelcomeBannerProps) {
  const Icon = role === 'parent' ? CalendarClock : ClipboardCheck;

  return (
    <section
      aria-label="แบนเนอร์ต้อนรับ"
      className={`${
        role === 'parent' ? 'clay-banner' : 'clay-banner-admin'
      } relative overflow-hidden rounded-[26px] px-5 py-5 sm:px-7 sm:py-6`}
    >
      <div className="flex flex-col items-center gap-5 md:flex-row md:justify-between">
        {/* Left 3D Clay Character */}
        <div className="flex shrink-0 items-center justify-center">
          {role === 'parent' ? (
            <ClayGymnastHero className="h-32 w-40 sm:h-36 sm:w-44" />
          ) : (
            <ClayCoachHero className="h-32 w-40 sm:h-36 sm:w-44" />
          )}
        </div>

        {/* Center Greeting & Primary Action */}
        <div className="flex-1 text-center md:text-left">
          <h2 className="font-display text-[22px] leading-snug font-bold text-[#243B35] text-balance sm:text-[26px]">
            {title}
          </h2>
          <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-[#24594B] sm:text-[15px]">
            {subtitle}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 md:justify-start">
            <button
              type="button"
              onClick={onCtaClick}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold whitespace-nowrap"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{ctaLabel}</span>
            </button>
          </div>
        </div>

        {/* Right Decorative Clay Prop (desktop) */}
        <div className="hidden shrink-0 xl:block">
          <ClayGymProp className="h-24 w-24" />
        </div>
      </div>
    </section>
  );
}
