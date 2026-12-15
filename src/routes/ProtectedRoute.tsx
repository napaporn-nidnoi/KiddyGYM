import React from 'react';
import { Loader2, LogOut, RefreshCw, WifiOff } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { sanitizeInternalRedirect } from '../utils/validators';

export function ProtectedRoute() {
  const { accessState, error, logout } = useAuth();
  const location = useLocation();

  if (accessState === 'initializing' || accessState === 'resolvingAccess') {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4"
        role="status"
        aria-live="polite"
      >
        <div className="clay-card flex w-full max-w-sm flex-col items-center rounded-[28px] p-8 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-[#428D78]" aria-hidden="true" />
          <h2 className="mt-4 font-display text-[20px] font-bold text-[#243B35]">
            กำลังตรวจสอบสิทธิ์
          </h2>
          <p className="mt-1 text-[13px] text-[#64748B]">
            กรุณารอสักครู่ ระบบกำลังยืนยันบัญชีและสิทธิ์การใช้งานของคุณ
          </p>
        </div>
      </div>
    );
  }

  if (accessState === 'signedOut') {
    const safeTarget = sanitizeInternalRedirect(`${location.pathname}${location.search}`, '/');
    return <Navigate to="/login" state={{ from: safeTarget }} replace />;
  }

  if (accessState === 'denied') {
    return <Navigate to="/403" replace />;
  }

  if (accessState === 'suspended') {
    return <Navigate to="/account-suspended" replace />;
  }

  if (accessState === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
        <div className="clay-card w-full max-w-md rounded-[28px] p-7 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
            <WifiOff className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[22px] font-bold text-[#243B35]">
            ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่
          </h1>
          <p className="mt-2 text-[14px] text-[#64748B]">
            {error ?? 'ระบบปฏิเสธการเข้าถึงชั่วคราวเนื่องจากไม่สามารถยืนยันสิทธิ์จากฐานข้อมูลได้'}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="clay-button-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>ลองตรวจสอบใหม่</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
