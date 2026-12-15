import React from 'react';
import { AlertCircle, Calendar, CheckCircle2, Info, Loader2 } from 'lucide-react';
import type { ReportDatePreset, ReportFiltersState } from '../../types/attendance';
import type { BookingStatus } from '../../types/booking';
import type { ParentDoc } from '../../types/auth';
import type { ClassScheduleRecord, ClassTypeRecord } from '../../types/masterData';
import { getBangkokPresetRange } from '../../utils/reportMath';

const PRESETS: Array<{ value: ReportDatePreset; label: string }> = [
  { value: 'TODAY', label: 'วันนี้' },
  { value: 'THIS_WEEK', label: 'สัปดาห์นี้' },
  { value: 'THIS_MONTH', label: 'เดือนนี้ (ค่าเริ่มต้น)' },
  { value: 'CUSTOM', label: 'กำหนดเอง' },
];

export function ReportFilters({
  filters,
  classTypes,
  classes,
  parents,
  onChange,
  onRefresh,
  loading,
}: {
  filters: ReportFiltersState;
  classTypes: ClassTypeRecord[];
  classes: ClassScheduleRecord[];
  parents: ParentDoc[];
  onChange: (next: ReportFiltersState) => void;
  onRefresh: () => void;
  loading?: boolean;
}) {
  const handlePresetSelect = (preset: ReportDatePreset) => {
    if (preset === 'CUSTOM') {
      onChange({ ...filters, preset: 'CUSTOM' });
      return;
    }
    const range = getBangkokPresetRange(preset);
    onChange({
      ...filters,
      preset,
      startDate: range.startDate,
      endDate: range.endDate,
    });
  };

  return (
    <section className="clay-card rounded-[24px] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[18px] font-bold text-[#243B35]">
            ตัวกรองรายงาน (เขตเวลา Asia/Bangkok)
          </h2>
          <p className="text-[12px] text-[#64748B]">
            รายงานเข้าเรียนอ้างอิงวันเรียน · รายรับอ้างอิง paidAt · รายการเครดิตอ้างอิง createdAt
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-[14px] font-semibold disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Calendar className="h-4 w-4" aria-hidden="true" />
          )}
          <span>อัปเดตรายงาน</span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => handlePresetSelect(p.value)}
            className={`min-h-[44px] rounded-2xl px-4 text-[13px] font-semibold transition-colors ${
              filters.preset === p.value
                ? 'bg-[#428D78] text-white'
                : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#E9F2EE]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div>
          <label
            htmlFor="report-start-date"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            ตั้งแต่วันที่ (ไทย)
          </label>
          <input
            id="report-start-date"
            type="date"
            value={filters.startDate}
            onChange={(e) =>
              onChange({ ...filters, preset: 'CUSTOM', startDate: e.target.value })
            }
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          />
        </div>

        <div>
          <label
            htmlFor="report-end-date"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            ถึงวันที่ (ไทย)
          </label>
          <input
            id="report-end-date"
            type="date"
            value={filters.endDate}
            onChange={(e) =>
              onChange({ ...filters, preset: 'CUSTOM', endDate: e.target.value })
            }
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          />
        </div>

        <div>
          <label
            htmlFor="report-classtype-filter"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            ประเภทคลาส
          </label>
          <select
            id="report-classtype-filter"
            value={filters.classTypeId}
            onChange={(e) =>
              onChange({ ...filters, classTypeId: e.target.value, classId: 'ALL' })
            }
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="ALL">ทุกประเภทคลาส</option>
            {classTypes.map((ct) => (
              <option key={ct.classTypeId} value={ct.classTypeId}>
                {ct.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="report-class-filter"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            รอบคลาส
          </label>
          <select
            id="report-class-filter"
            value={filters.classId}
            onChange={(e) => onChange({ ...filters, classId: e.target.value })}
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="ALL">ทุกรอบคลาส</option>
            {classes
              .filter(
                (c) => filters.classTypeId === 'ALL' || c.classTypeId === filters.classTypeId
              )
              .map((c) => (
                <option key={c.classId} value={c.classId}>
                  {c.className} ({c.classDate})
                </option>
              ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="report-parent-filter"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            ผู้ปกครอง / องค์กร
          </label>
          <select
            id="report-parent-filter"
            value={filters.parentId}
            onChange={(e) => onChange({ ...filters, parentId: e.target.value })}
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="ALL">ทุกบัญชี</option>
            {parents.map((p) => (
              <option key={p.parentId} value={p.parentId}>
                {p.fullName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="report-status-filter"
            className="mb-1 block text-[12px] font-semibold text-[#243B35]"
          >
            สถานะรายการ (Drill-down)
          </label>
          <select
            id="report-status-filter"
            value={filters.status}
            onChange={(e) =>
              onChange({ ...filters, status: e.target.value as BookingStatus | 'ALL' })
            }
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="ALL">ทุกสถานะ</option>
            <option value="COMPLETED">มาเรียนแล้ว (COMPLETED)</option>
            <option value="BOOKED">รอเช็คชื่อ (BOOKED)</option>
            <option value="ABSENT_PENDING">ขาดเรียน · รอพิจารณา</option>
            <option value="ABSENT_REFUNDED">ขาดเรียน · คืนเครดิตแล้ว</option>
            <option value="ABSENT_FORFEITED">ขาดเรียน · ไม่คืนเครดิต</option>
            <option value="CANCELLED">ยกเลิกจอง (CANCELLED)</option>
          </select>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-2xl bg-[#DCE8F8]/60 px-3.5 py-2.5 text-[12px] text-[#243B35]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#29528A]" aria-hidden="true" />
        <span>
          <strong>หมายเหตุ:</strong> รายงานนี้ใช้ติดตามการดำเนินงานภายในยิมเท่านั้น การยกเลิกรับเงิน (Reversal) เป็นการเพิกถอนเครดิตในระบบ ไม่เท่ากับการคืนเงินสด/โอนจริง และไม่ใช่งบการเงินหรือใบกำกับภาษี
        </span>
      </div>
    </section>
  );
}

export { AlertCircle, CheckCircle2 };
