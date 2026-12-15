import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  CreditCard,
  FileClock,
  HelpCircle,
  Home,
  Settings,
  ShieldAlert,
  Tag,
  UserCheck,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import type { NavMenuItem } from '../../constants/navigation';
import type { UserRole } from '../../types/domain';
import { ClayAvatar, ClayStarMascot } from '../common/ClayIllustrations';

const ICON_MAP: Record<NavMenuItem['iconName'], React.ComponentType<{ className?: string }>> = {
  Home,
  CalendarClock,
  Users,
  Wallet,
  ClipboardList,
  CheckSquare,
  UserCircle,
  BookOpen,
  CreditCard,
  UserCheck,
  BarChart3,
  FileClock,
  Settings,
  ShieldAlert,
  Tag,
  HelpCircle,
};

interface SidebarProps {
  role: UserRole;
  userName: string;
  menuItems: NavMenuItem[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
  summaryMetric: {
    title: string;
    valueText: string;
    ctaLabel: string;
    ctaPath: string;
  };
}

export function Sidebar({
  role,
  userName,
  menuItems,
  mobileOpen,
  onCloseMobile,
  summaryMetric,
}: SidebarProps) {
  const navigate = useNavigate();

  const content = (
    <aside
      aria-label="เมนูหลัก"
      className="clay-sidebar flex h-full w-[256px] flex-col justify-between rounded-[26px] p-4 text-white"
    >
      <div>
        {/* Profile Header matching reference image */}
        <div className="flex items-center justify-between lg:justify-center">
          <div className="flex flex-col items-center py-2 text-center lg:w-full">
            <ClayAvatar role={role} size={64} />
            <p className="mt-2.5 font-display text-[17px] font-semibold tracking-tight text-white">
              สวัสดีค่ะ, {userName}
            </p>
            <p className="mt-0.5 text-[12px] text-white/80">
              {role === 'parent' ? 'ผู้ปกครองที่ได้รับอนุญาต' : 'ผู้ดูแลยิม (Admin)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="ปิดเมนู"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-3 space-y-1">
          {menuItems.map((item) => {
            const Icon = ICON_MAP[item.iconName];
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/parent' || item.path === '/admin'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2 text-[14px] font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-white ${
                    isActive
                      ? 'clay-pill-active font-semibold text-[#24594B]'
                      : 'text-white/90 hover:bg-white/14 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          isActive ? 'text-[#428D78]' : 'text-white/90'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {!item.ready && (
                      <span
                        className={`shrink-0 text-[11px] ${
                          isActive ? 'text-[#64748B]' : 'text-white/70'
                        }`}
                      >
                        เร็วๆ นี้
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Pastel Highlight Card matching reference "Go Premium" card */}
      <div className="clay-card-soft mt-5 rounded-[22px] bg-[#FCE5D1] p-4 text-center text-[#243B35]">
        <div className="flex justify-center">
          <ClayStarMascot size={40} />
        </div>
        <p className="mt-1.5 text-[12px] font-medium text-[#64748B]">{summaryMetric.title}</p>
        <p className="mt-0.5 font-display text-[18px] font-bold text-[#243B35] tabular-nums">
          {summaryMetric.valueText}
        </p>
        <button
          type="button"
          onClick={() => {
            navigate(summaryMetric.ctaPath);
            onCloseMobile();
          }}
          className="clay-button-primary mt-3 min-h-[40px] w-full rounded-2xl px-3 py-2 text-[13px] font-semibold"
        >
          {summaryMetric.ctaLabel}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block lg:shrink-0">{content}</div>

      {/* Tablet / Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="เมนูนำทาง">
          <div
            className="fixed inset-0 bg-[#243B35]/35 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full p-2.5">{content}</div>
        </div>
      )}
    </>
  );
}
