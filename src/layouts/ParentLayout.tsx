import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AiAssistant } from '../components/ai/AiAssistant';
import { AppShell } from '../components/layout/AppShell';
import { PARENT_NAV_ITEMS } from '../constants/navigation';
import { useAuth } from '../hooks/useAuth';

const PAGE_TITLES: Record<string, string> = {
  '/parent': 'แดชบอร์ดผู้ปกครอง',
  '/parent/classes': 'ตารางคลาสเรียนที่เปิดรับ',
  '/parent/children': 'เด็กในความดูแล',
  '/parent/credits': 'ตะกร้าเครดิตคอร์สเรียน',
  '/parent/bookings': 'การจองของฉัน',
  '/parent/attendance': 'ประวัติเข้าเรียน',
  '/parent/transactions': 'ประวัติเครดิต',
  '/parent/help': 'คู่มือและถามตอบผู้ปกครอง',
  '/parent/profile': 'บัญชีผู้ปกครอง',
};

export function ParentLayout() {
  const location = useLocation();
  const { profile, parentRecord } = useAuth();

  const pageTitle = location.pathname.startsWith('/parent/classes/')
    ? 'เลือกเด็กและจองคลาสเรียน'
    : PAGE_TITLES[location.pathname] ?? 'พอร์ทัลผู้ปกครอง';
  const displayName =
    parentRecord?.fullName?.split(' ')[0] ?? profile?.displayName?.split(' ')[0] ?? 'ผู้ปกครอง';
  const isHelpRoute = location.pathname === '/parent/help';

  return (
    <AppShell
      role="parent"
      userName={displayName}
      pageTitle={pageTitle}
      menuItems={PARENT_NAV_ITEMS}
      summaryMetric={{
        title: 'ระบบข้อมูลผู้ปกครอง',
        valueText: 'ซิงก์ Firestore',
        ctaLabel: 'ดูตารางคลาสเปิดรับ',
        ctaPath: '/parent/classes',
      }}
    >
      <Outlet />
      {!isHelpRoute && <AiAssistant role="parent" />}
    </AppShell>
  );
}
