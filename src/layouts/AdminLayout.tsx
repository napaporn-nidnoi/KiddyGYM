import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AiAssistant } from '../components/ai/AiAssistant';
import { AppShell } from '../components/layout/AppShell';
import { ADMIN_NAV_ITEMS } from '../constants/navigation';
import { useAuth } from '../hooks/useAuth';

const ADMIN_PAGE_TITLES: Record<string, string> = {
  '/admin': 'แดชบอร์ดผู้ดูแลยิม',
  '/admin/classes': 'จัดการตารางคลาสเรียน',
  '/admin/class-types': 'จัดการประเภทคลาสเรียน',
  '/admin/attendance': 'เช็คชื่อหน้าคลาส',
  '/admin/parents': 'ผู้ปกครองและอีเมลที่อนุญาต',
  '/admin/children': 'รายชื่อเด็กทั้งหมด',
  '/admin/courses': 'คอร์สและแพ็กเกจเครดิต',
  '/admin/payments': 'รับชำระและเติมเครดิต',
  '/admin/credits': 'ตรวจสอบตะกร้าเครดิต',
  '/admin/bookings': 'รายการจองทั้งหมด',
  '/admin/absence': 'พิจารณาการขาดเรียน',
  '/admin/reports': 'รายงานและสมดุลเครดิต',
  '/admin/audit': 'บันทึกตรวจสอบ (Audit Log)',
  '/admin/help': 'คู่มือและถามตอบแอดมิน',
  '/admin/settings': 'ตั้งค่าระบบและตรวจสมดุล',
};

export function AdminLayout() {
  const location = useLocation();
  const { profile } = useAuth();
  const pageTitle = location.pathname.startsWith('/admin/parents/')
    ? 'รายละเอียดบัญชีผู้ปกครอง'
    : location.pathname.startsWith('/admin/attendance/')
      ? 'เช็คชื่อหน้าคลาส (Roster)'
      : ADMIN_PAGE_TITLES[location.pathname] ?? 'พอร์ทัลแอดมิน';

  const isHelpRoute = location.pathname === '/admin/help';

  return (
    <AppShell
      role="admin"
      userName={profile?.displayName ?? 'แอดมิน'}
      pageTitle={pageTitle}
      menuItems={ADMIN_NAV_ITEMS}
      summaryMetric={{
        title: 'ฐานข้อมูล Cloud Firestore',
        valueText: 'เชื่อมต่อแล้ว',
        ctaLabel: 'จัดการตารางคลาส',
        ctaPath: '/admin/classes',
      }}
    >
      <Outlet />
      {!isHelpRoute && <AiAssistant role="admin" />}
    </AppShell>
  );
}
