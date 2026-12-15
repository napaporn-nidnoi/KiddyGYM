import React from 'react';
import { useNavigate } from 'react-router-dom';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
      <div className="clay-card w-full max-w-md rounded-[28px] p-7 text-center">
        <p className="font-display text-[42px] font-bold text-[#428D78] tabular-nums">404</p>
        <h1 className="mt-1 font-display text-[22px] font-bold text-[#243B35]">
          ไม่พบหน้าที่ต้องการ
        </h1>
        <p className="mt-2 text-[14px] text-[#64748B]">
          ลิงก์นี้อาจถูกย้ายหรือยังไม่เปิดใช้งาน
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="clay-button-primary mt-6 min-h-[44px] rounded-2xl px-6 py-2.5 text-[14px] font-semibold"
        >
          กลับหน้าเข้าสู่ระบบ
        </button>
      </div>
    </div>
  );
}
