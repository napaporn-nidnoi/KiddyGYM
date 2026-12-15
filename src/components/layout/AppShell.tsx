import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { NavMenuItem } from '../../constants/navigation';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { UserRole } from '../../types/domain';
import { BookingPreviewModal } from '../booking/BookingPreviewModal';
import { ErrorState, LoadingSkeleton, ToastContainer } from '../common/UiStates';
import { BottomNavigation } from './BottomNavigation';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

interface AppShellProps {
  role: UserRole;
  userName: string;
  pageTitle: string;
  menuItems: NavMenuItem[];
  summaryMetric: {
    title: string;
    valueText: string;
    ctaLabel: string;
    ctaPath: string;
  };
  children: React.ReactNode;
}

export function AppShell({
  role,
  userName,
  pageTitle,
  menuItems,
  summaryMetric,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const { uiState, setUiState, toasts, dismissToast } = usePrototypeApp();

  useEffect(() => {
    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const renderMainContent = () => {
    if (uiState === 'loading') {
      return <LoadingSkeleton rows={4} />;
    }
    if (uiState === 'error') {
      return (
        <ErrorState
          variant="error"
          title="ไม่สามารถโหลดข้อมูลได้ชั่วคราว"
          description="กรุณาลองโหลดข้อมูลใหม่อีกครั้ง หากปัญหายังคงอยู่ให้ติดต่อผู้ดูแลระบบ"
          onRetry={() => setUiState('ready')}
        />
      );
    }
    if (uiState === 'offline') {
      return (
        <ErrorState
          variant="offline"
          title="อุปกรณ์ออฟไลน์"
          description="กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตก่อนทำรายการจองหรือเช็คชื่อ เพื่อป้องกันข้อมูลเครดิตคลาดเคลื่อน"
          onRetry={() => setUiState('ready')}
        />
      );
    }
    if (uiState === 'permission-denied') {
      return (
        <ErrorState
          variant="permission-denied"
          title="ไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ (403)"
          description="สิทธิ์การเข้าถึงถูกตรวจสอบและบังคับโดย Firestore Security Rules"
          onRetry={() => setUiState('ready')}
        />
      );
    }
    return children;
  };

  return (
    <div className="min-h-screen bg-[#E9F2EE] p-0 sm:p-3 lg:p-5">
      <div className="clay-shell mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-[1440px] flex-col gap-4 rounded-none p-3 sm:rounded-[30px] sm:p-5 lg:flex-row lg:gap-6">
        <Sidebar
          role={role}
          userName={userName}
          menuItems={menuItems}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          summaryMetric={summaryMetric}
        />

        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-2">
          <Topbar pageTitle={pageTitle} onOpenMenu={() => setMobileMenuOpen(true)} />

          {browserOffline && (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-2xl bg-[#FCE5D1] px-4 py-2.5 text-[13px] font-medium text-[#243B35] ring-1 ring-[#D97706]/30"
            >
              <WifiOff className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>
                อุปกรณ์กำลังออฟไลน์ — ข้อมูลที่แสดงอาจยังไม่อัปเดต และยังไม่สามารถยืนยันการจองหรือเช็คชื่อได้จนกว่าจะกลับมาออนไลน์
              </span>
            </div>
          )}

          <main className="min-w-0 flex-1">{renderMainContent()}</main>
        </div>
      </div>

      <BottomNavigation role={role} menuItems={menuItems} />
      <BookingPreviewModal />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
