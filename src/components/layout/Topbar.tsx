import React, { useState } from 'react';
import { Bell, Calendar, LogOut, Menu, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { formatThaiWeekdayAndDate } from '../../utils/dateTime';
import { ClayAvatar } from '../common/ClayIllustrations';
import { SearchBar } from '../common/SearchBar';

interface TopbarProps {
  pageTitle: string;
  onOpenMenu: () => void;
}

export function Topbar({ pageTitle, onOpenMenu }: TopbarProps) {
  const navigate = useNavigate();
  const { role, profile, logout } = useAuth();
  const {
    eraFormat,
    setEraFormat,
    searchQuery,
    setSearchQuery,
  } = usePrototypeApp();
  const [notifOpen, setNotifOpen] = useState(false);

  const activeRole = role ?? 'parent';
  const todayIso = new Date().toISOString();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 pb-4">
      {/* Left: Hamburger (tablet/mobile) + Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="เปิดเมนู"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#243B35] shadow-sm ring-1 ring-[#D4EDE3] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-[22px] font-bold text-[#243B35] sm:text-[26px]">
            {pageTitle}
          </h1>
          <p className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#428D78]" aria-hidden="true" />
            <span className="truncate">
              KiddyGym · {formatThaiWeekdayAndDate(todayIso, eraFormat)} (Asia/Bangkok)
            </span>
          </p>
        </div>
      </div>

      {/* Center: Global Search on md+ */}
      <div className="hidden w-full max-w-xs md:block xl:max-w-sm">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={
            activeRole === 'parent'
              ? 'ค้นหาคลาสเรียน, ช่วงเวลา, ชื่อเด็ก...'
              : 'ค้นหาผู้ปกครอง, เด็ก, รอบคลาส...'
          }
          ariaLabel="ค้นหาข้อมูลในระบบ"
        />
      </div>

      {/* Right: Era Switcher, Logout, Notifications, Profile */}
      <div className="relative flex items-center gap-2">
        <button
          type="button"
          onClick={() => setEraFormat(eraFormat === 'BE' ? 'AD' : 'BE')}
          title="สลับรูปแบบปี พ.ศ. / ค.ศ."
          className="hidden min-h-[44px] items-center rounded-2xl bg-white px-3 text-[13px] font-semibold text-[#243B35] shadow-sm ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8] sm:inline-flex whitespace-nowrap shrink-0"
        >
          {eraFormat === 'BE' ? 'พ.ศ.' : 'ค.ศ.'}
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#EBE3F6] px-3.5 text-[13px] font-semibold text-[#243B35] shadow-sm transition-colors hover:bg-[#E0D3F2] whitespace-nowrap shrink-0"
          title={`ออกจากระบบ (${profile?.email ?? ''})`}
        >
          <LogOut className="h-3.5 w-3.5 text-[#5B3E96]" aria-hidden="true" />
          <span>ออกจากระบบ</span>
        </button>

        {/* Notifications Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="การแจ้งเตือน"
            aria-expanded={notifOpen}
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#243B35] shadow-sm ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8]"
          >
            <Bell className="h-5 w-5 text-[#428D78]" />
          </button>

          {notifOpen && (
            <div
              className="clay-card absolute right-0 z-40 mt-2 w-80 rounded-[22px] border border-[#D4EDE3] p-4"
              role="region"
              aria-label="รายการแจ้งเตือน"
            >
              <div className="flex items-center justify-between border-b border-[#F0F6F4] pb-2">
                <p className="font-display text-[15px] font-bold text-[#243B35]">
                  การแจ้งเตือน
                </p>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-[12px] font-semibold text-[#428D78]"
                >
                  ปิด
                </button>
              </div>
              <div className="mt-3 rounded-xl bg-[#F5F9F8] p-3 text-center text-[13px] text-[#64748B]">
                ยังไม่มีการแจ้งเตือนใหม่ในขณะนี้
              </div>
            </div>
          )}
        </div>

        {/* Profile shortcut */}
        <button
          type="button"
          onClick={() => navigate(activeRole === 'parent' ? '/parent/profile' : '/admin/parents')}
          aria-label="ข้อมูลบัญชีผู้ใช้งาน"
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white p-0.5 shadow-sm ring-1 ring-[#D4EDE3] hover:ring-[#428D78]"
        >
          {activeRole === 'parent' ? (
            <ClayAvatar role="parent" size={38} />
          ) : (
            <Shield className="h-5 w-5 text-[#428D78]" />
          )}
        </button>
      </div>
    </header>
  );
}
