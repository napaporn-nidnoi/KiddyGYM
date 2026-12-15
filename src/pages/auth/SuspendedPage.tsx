import React from 'react';
import { Ban, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function SuspendedPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
      <div className="clay-card w-full max-w-md rounded-[28px] p-7 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
          <Ban className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-[24px] font-bold text-[#243B35]">
          บัญชีถูกระงับ
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#64748B]">
          บัญชีผู้ใช้งานนี้ถูกระงับการใช้งานชั่วคราว ระบบได้ยุติการแสดงข้อมูลและยกเลิกการเชื่อมต่อเรียบร้อยแล้ว กรุณาติดต่อแอดมินของยิม
        </p>

        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/login', { replace: true });
          }}
          className="clay-button-primary mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>ออกจากระบบและกลับหน้าเข้าสู่ระบบ</span>
        </button>
      </div>
    </div>
  );
}
