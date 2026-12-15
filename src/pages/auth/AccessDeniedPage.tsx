import React from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function AccessDeniedPage() {
  const navigate = useNavigate();
  const { role, accessState, logout } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
      <div className="clay-card w-full max-w-md rounded-[28px] p-7 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#DC2626]">
          <ShieldAlert className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-[24px] font-bold text-[#243B35]">
          ไม่มีสิทธิ์เข้าถึงหน้านี้ (403)
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#64748B]">
          บัญชีของคุณยังไม่ได้รับอนุญาต กรุณาติดต่อแอดมิน
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {accessState === 'authorized' && role && (
            <button
              type="button"
              onClick={() => navigate(role === 'admin' ? '/admin' : '/parent', { replace: true })}
              className="clay-button-primary min-h-[44px] rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
            >
              กลับหน้าหลักตามสิทธิ์
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
