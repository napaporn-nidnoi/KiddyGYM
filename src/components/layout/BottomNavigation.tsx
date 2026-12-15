import React, { useState } from 'react';
import {
  CalendarClock,
  CheckSquare,
  Home,
  MoreHorizontal,
  UserCheck,
  UserCircle,
  Users,
  Wallet,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import type { NavMenuItem } from '../../constants/navigation';
import type { UserRole } from '../../types/domain';
import { Modal } from '../common/UiStates';

const MOBILE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Home,
  CalendarClock,
  Users,
  Wallet,
  UserCircle,
  CheckSquare,
  UserCheck,
};

export function BottomNavigation({
  role,
  menuItems,
}: {
  role: UserRole;
  menuItems: NavMenuItem[];
}) {
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryItems = menuItems.filter((i) => i.mobilePrimary).slice(0, role === 'parent' ? 5 : 4);
  const extraItems = menuItems.filter((i) => !primaryItems.some((p) => p.id === i.id));

  return (
    <>
      <nav
        aria-label="เมนูนำทางมือถือ"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#D4EDE3] bg-white/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around">
          {primaryItems.map((item) => {
            const Icon = MOBILE_ICON_MAP[item.iconName] ?? Home;
            const shortLabel =
              item.id === 'parent-classes'
                ? 'จองคลาส'
                : item.id === 'parent-children'
                  ? 'เด็ก'
                  : item.id === 'parent-credits'
                    ? 'เครดิต'
                    : item.id === 'parent-profile'
                      ? 'บัญชี'
                      : item.id === 'admin-home'
                        ? 'หน้าหลัก'
                        : item.id === 'admin-classes'
                          ? 'คลาส'
                          : item.id === 'admin-attendance'
                            ? 'เช็คชื่อ'
                            : item.id === 'admin-parents'
                              ? 'ผู้ปกครอง'
                              : 'หน้าหลัก';

            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/parent' || item.path === '/admin'}
                className={({ isActive }) =>
                  `flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#D4EDE3] text-[#24594B]'
                      : 'text-[#64748B] hover:text-[#243B35]'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">{shortLabel}</span>
              </NavLink>
            );
          })}

          {role === 'admin' && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#243B35]"
            >
              <MoreHorizontal className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap">เพิ่มเติม</span>
            </button>
          )}
        </div>
      </nav>

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="เมนูจัดการเพิ่มเติม (แอดมิน)"
        subtitle="เมนูที่ระบุว่า 'เร็วๆ นี้' อยู่ในแผนพัฒนาโมดูลถัดไป"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {extraItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                navigate(item.path);
              }}
              className="flex min-h-[48px] items-center justify-between rounded-2xl bg-white px-4 py-3 text-left text-[14px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8]"
            >
              <span>{item.label}</span>
              {!item.ready && <span className="text-[12px] text-[#64748B]">เร็วๆ นี้</span>}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
