import React, { useState } from 'react';
import { CalendarPlus, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ChildSelectorPanel } from '../../components/children/ChildSelectorPanel';
import { EmptyState } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { MOCK_NOW_ISO } from '../../mocks/fixtures';

export function ParentChildrenPage() {
  const navigate = useNavigate();
  const { childrenList, pushToast, uiState, setUiState } = usePrototypeApp();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  if (uiState === 'empty') {
    return (
      <EmptyState
        title="ยังไม่มีรายชื่อเด็กในความดูแล (จำลอง)"
        description="ผู้ปกครองสามารถเพิ่มข้อมูลเด็ก 1–30+ คน พร้อมวันเกิดเพื่อให้ระบบตรวจช่วงอายุที่เหมาะสมอัตโนมัติ"
        actionLabel="กลับสู่รายชื่อตัวอย่าง"
        onAction={() => setUiState('ready')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รายชื่อเด็กในความดูแล (ต้นแบบรองรับ 1 / 30 / 50 คน)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              ใช้รายชื่อสมมติและรหัส CHD-xxx เพื่อทดสอบการค้นหา กรองอายุ และเลือกหลายคนแบบไม่ซ้ำ ID
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                pushToast({
                  tone: 'info',
                  title: 'ฟีเจอร์เพิ่ม/แก้ไขข้อมูลเด็ก',
                  description:
                    'ปุ่มนี้แสดงตัวอย่างการใช้งานในโหมดต้นแบบ — การบันทึกจริงจะเปิดในโมดูลที่ 4 หลังเชื่อม Firestore',
                })
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#EBE3F6] px-4 py-2 text-[14px] font-semibold text-[#243B35] hover:bg-[#DFD2F2]"
            >
              <UserPlus className="h-4 w-4 text-[#5B3E96]" aria-hidden="true" />
              <span>เพิ่มรายชื่อเด็ก (ต้นแบบ)</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/parent/classes')}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>ไปหน้าเลือกเวลาเรียน</span>
            </button>
          </div>
        </div>

        <div className="mt-5">
          <ChildSelectorPanel
            childrenList={childrenList}
            targetDateIso={MOCK_NOW_ISO}
            minAge={5}
            maxAge={15}
            selectedIds={selectedIds}
            onChangeSelectedIds={setSelectedIds}
          />
        </div>
      </section>
    </div>
  );
}
