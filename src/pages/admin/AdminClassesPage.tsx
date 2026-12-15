import React from 'react';
import { CalendarPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressBar } from '../../components/common/ProgressBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, EmptyState } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';

export function AdminClassesPage() {
  const navigate = useNavigate();
  const { classes, eraFormat, pushToast, uiState, setUiState } = usePrototypeApp();

  if (uiState === 'empty') {
    return (
      <EmptyState
        title="ยังไม่มีตารางคลาสเรียน (จำลอง)"
        description="แอดมินสามารถกำหนดประเภทคลาส ช่วงอายุ เวลาเริ่ม-จบ และความจุสูงสุดได้ที่นี่"
        actionLabel="กลับสู่ตารางตัวอย่าง"
        onAction={() => setUiState('ready')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              ตารางคลาสยิมนาสติกทั้งหมด (ข้อมูลจำลอง)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              กำหนดช่วงอายุ ความจุ และเส้นตายการยกเลิกคืนเครดิตของแต่ละรอบเรียน
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              pushToast({
                tone: 'info',
                title: 'สร้างรอบคลาสเรียน (โหมดต้นแบบ)',
                description:
                  'การบันทึกคลาสใหม่ลง Firestore จะเปิดใช้งานในโมดูลที่ 6',
              })
            }
            className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>เพิ่มรอบคลาส (ต้นแบบ)</span>
          </button>
        </div>

        <DataTable
          rowKey={(row) => row.id}
          rows={classes}
          columns={[
            {
              key: 'name',
              header: 'คลาส / คอร์ส',
              render: (row) => (
                <div>
                  <p className="font-semibold text-[#243B35]">{row.name}</p>
                  <p className="text-[12px] text-[#64748B]">
                    {row.courseName} · {row.coachName} · {row.studioRoom}
                  </p>
                </div>
              ),
            },
            {
              key: 'datetime',
              header: 'วันและเวลา',
              render: (row) => (
                <div className="tabular-nums">
                  <p className="font-medium text-[#243B35]">
                    {formatThaiDate(row.startAt, eraFormat)}
                  </p>
                  <p className="text-[12px] text-[#64748B]">
                    {formatThaiTimeRange(row.startAt, row.endAt)}
                  </p>
                </div>
              ),
            },
            {
              key: 'age',
              header: 'อายุ',
              render: (row) => (
                <span className="tabular-nums">
                  {row.minAge}–{row.maxAge} ปี
                </span>
              ),
            },
            {
              key: 'seats',
              header: 'ที่นั่ง',
              render: (row) => (
                <div className="w-32">
                  <ProgressBar value={row.bookedCount} max={row.capacity} />
                  <span className="mt-1 block text-[12px] text-[#64748B] tabular-nums">
                    {row.bookedCount}/{row.capacity}
                  </span>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'สถานะ',
              render: (row) => <StatusBadge status={row.status} />,
            },
            {
              key: 'roster',
              header: 'เช็คชื่อ',
              align: 'right',
              render: () => (
                <button
                  type="button"
                  onClick={() => navigate('/admin/attendance')}
                  className="min-h-[40px] rounded-xl bg-[#D4EDE3] px-3 py-1.5 text-[13px] font-semibold text-[#24594B] hover:bg-[#BFE3D4]"
                >
                  เช็คชื่อ
                </button>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}
