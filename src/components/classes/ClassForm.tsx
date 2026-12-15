import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarCheck2, Eye, Loader2, Lock, Save } from 'lucide-react';
import type {
  ClassScheduleInput,
  ClassScheduleRecord,
  ClassTypeRecord,
  ServiceResult,
} from '../../types/masterData';
import { getBangkokTodayDateString } from '../../utils/ageCalculator';
import {
  bangkokDateTimeToDate,
  dateToBangkokTimeString,
  formatThaiYmd,
} from '../../utils/dateUtils';
import {
  detectClassScheduleConflicts,
  validateClassScheduleInput,
} from '../../utils/validators';

interface ClassFormProps {
  mode: 'create' | 'edit';
  initialClass?: ClassScheduleRecord;
  classTypes: ClassTypeRecord[];
  existingClasses: ClassScheduleRecord[];
  submitting: boolean;
  onSubmit: (values: ClassScheduleInput) => Promise<ServiceResult<ClassScheduleRecord>>;
  onCancel: () => void;
}

export function ClassForm({
  mode,
  initialClass,
  classTypes,
  existingClasses,
  submitting,
  onSubmit,
  onCancel,
}: ClassFormProps) {
  const hasBookings = Boolean(initialClass && initialClass.bookedCount > 0);
  const activeClassTypes = useMemo(
    () => classTypes.filter((ct) => ct.status === 'ACTIVE'),
    [classTypes]
  );
  const activeClassTypeIdSet = useMemo(
    () => new Set(activeClassTypes.map((ct) => ct.classTypeId)),
    [activeClassTypes]
  );

  const [classTypeId, setClassTypeId] = useState(
    initialClass?.classTypeId ?? activeClassTypes[0]?.classTypeId ?? ''
  );
  const [className, setClassName] = useState(initialClass?.className ?? '');
  const [description, setDescription] = useState(initialClass?.description ?? '');
  const [minAge, setMinAge] = useState(initialClass?.minAge ?? 5);
  const [maxAge, setMaxAge] = useState(initialClass?.maxAge ?? 8);
  const [classDate, setClassDate] = useState(
    initialClass?.classDate ?? getBangkokTodayDateString()
  );
  const [startTime, setStartTime] = useState(
    initialClass ? dateToBangkokTimeString(initialClass.startAt) : '09:30'
  );
  const [endTime, setEndTime] = useState(
    initialClass ? dateToBangkokTimeString(initialClass.endAt) : '10:30'
  );
  const [maxCapacity, setMaxCapacity] = useState(initialClass?.maxCapacity ?? 10);
  const [instructor, setInstructor] = useState(initialClass?.instructor ?? '');
  const [location, setLocation] = useState(initialClass?.location ?? 'โซน A (Floor Exercise)');
  const [status, setStatus] = useState<'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED'>(
    initialClass &&
      (initialClass.status === 'OPEN' ||
        initialClass.status === 'CLOSED' ||
        initialClass.status === 'CANCELLED')
      ? initialClass.status
      : 'OPEN'
  );
  const [showPreview, setShowPreview] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const conflictWarnings = useMemo(() => {
    const startDt = bangkokDateTimeToDate(classDate, startTime);
    const endDt = bangkokDateTimeToDate(classDate, endTime);
    if (!startDt || !endDt || endDt <= startDt) return [];
    return detectClassScheduleConflicts(
      {
        classId: initialClass?.classId,
        classDate,
        startAtMs: startDt.getTime(),
        endAtMs: endDt.getTime(),
        instructor,
        location,
      },
      existingClasses
    );
  }, [initialClass?.classId, classDate, startTime, endTime, instructor, location, existingClasses]);

  const selectedTypeName =
    classTypes.find((ct) => ct.classTypeId === classTypeId)?.name ?? 'ยังไม่ระบุประเภท';

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const payload: ClassScheduleInput = {
      classTypeId,
      className: className.trim(),
      description: description.trim(),
      minAge: Number(minAge),
      maxAge: Number(maxAge),
      classDate,
      startTime,
      endTime,
      maxCapacity: Number(maxCapacity),
      instructor: instructor.trim(),
      location: location.trim(),
      status,
    };

    const clientCheck = validateClassScheduleInput(payload, {
      activeClassTypeIds: activeClassTypeIdSet,
      originalClass: initialClass,
    });

    if (!clientCheck.valid) {
      setFieldErrors(clientCheck.errors);
      return;
    }

    const res = await onSubmit(payload);
    if (!res.ok) {
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      if (res.error) setSubmitError(res.error);
    }
  };

  return (
    <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
      {hasBookings && initialClass && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-[#FEF3C7] p-4 text-[13px] text-[#92400E] ring-1 ring-[#F59E0B]/40">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              คลาสนี้มีผู้จองแล้ว {initialClass.bookedCount} ที่นั่ง
            </p>
            <p className="mt-0.5 text-[12px]">
              ระบบล็อกการแก้ประเภทคลาส ช่วงอายุ วันเวลา และการยกเลิกโดยตรง (สามารถปรับชื่อ คำอธิบาย โค้ช สถานที่ เปิด/ปิดรับ หรือเพิ่มความจุไม่ต่ำกว่า {initialClass.bookedCount} ที่นั่งได้)
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cls-type" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ประเภทคลาส *
          </label>
          <select
            id="cls-type"
            value={classTypeId}
            disabled={hasBookings}
            onChange={(e) => setClassTypeId(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] disabled:bg-[#F0F6F4] disabled:text-[#64748B] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          >
            <option value="">-- เลือกประเภทคลาส --</option>
            {classTypes
              .filter((ct) => ct.status === 'ACTIVE' || ct.classTypeId === initialClass?.classTypeId)
              .map((ct) => (
                <option key={ct.classTypeId} value={ct.classTypeId}>
                  {ct.name}
                  {ct.status === 'INACTIVE' ? ' (ปิดใช้งาน)' : ''}
                </option>
              ))}
          </select>
          {fieldErrors.classTypeId && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.classTypeId}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-name" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ชื่อรอบคลาสเรียน *
          </label>
          <input
            id="cls-name"
            type="text"
            maxLength={120}
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="เช่น ยิมนาสติกพื้นฐาน รอบเช้าวันเสาร์"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.className && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.className}</p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="cls-desc" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
          รายละเอียดรอบเรียน (ไม่บังคับ)
        </label>
        <textarea
          id="cls-desc"
          rows={2}
          maxLength={300}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="เช่น ฝึกการทรงตัว ท่าพื้นฐาน และความยืดหยุ่น"
          className="w-full rounded-2xl bg-white p-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
        />
      </div>

      {/* Age Range + Suggested presets */}
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-[#243B35]">
            ช่วงอายุที่รับสมัคร (5–15 ปี) *
          </p>
          {!hasBookings && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '5–7 ปี', min: 5, max: 7 },
                { label: '8–11 ปี', min: 8, max: 11 },
                { label: '12–15 ปี', min: 12, max: 15 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMinAge(preset.min);
                    setMaxAge(preset.max);
                  }}
                  className="rounded-xl bg-[#F5F9F8] px-2.5 py-1 text-[12px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cls-min-age" className="mb-1 block text-[12px] text-[#64748B]">
              อายุต่ำสุด (ปี)
            </label>
            <input
              id="cls-min-age"
              type="number"
              min={5}
              max={15}
              step={1}
              disabled={hasBookings}
              value={minAge}
              onChange={(e) => setMinAge(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] disabled:opacity-60 sm:text-[14px]"
            />
          </div>
          <div>
            <label htmlFor="cls-max-age" className="mb-1 block text-[12px] text-[#64748B]">
              อายุสูงสุด (ปี)
            </label>
            <input
              id="cls-max-age"
              type="number"
              min={5}
              max={15}
              step={1}
              disabled={hasBookings}
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] disabled:opacity-60 sm:text-[14px]"
            />
          </div>
        </div>
        {fieldErrors.ageRange && (
          <p className="mt-1.5 text-[12px] font-medium text-[#DC2626]">{fieldErrors.ageRange}</p>
        )}
      </div>

      {/* Date, Start/End Time (Asia/Bangkok), Capacity */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="cls-date" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            วันที่เรียน (ค.ศ.) *
          </label>
          <input
            id="cls-date"
            type="date"
            disabled={hasBookings}
            value={classDate}
            onChange={(e) => setClassDate(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] disabled:bg-[#F0F6F4] sm:text-[14px]"
          />
          {fieldErrors.classDate && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.classDate}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-start" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            เวลาเริ่ม (ไทย) *
          </label>
          <input
            id="cls-start"
            type="time"
            disabled={hasBookings}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] disabled:bg-[#F0F6F4] sm:text-[14px]"
          />
          {fieldErrors.startTime && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.startTime}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-end" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            เวลาสิ้นสุด (ไทย) *
          </label>
          <input
            id="cls-end"
            type="time"
            disabled={hasBookings}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] disabled:bg-[#F0F6F4] sm:text-[14px]"
          />
          {fieldErrors.endTime && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.endTime}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-cap" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            รับสูงสุด (ที่นั่ง) *
          </label>
          <input
            id="cls-cap"
            type="number"
            min={initialClass ? Math.max(1, initialClass.bookedCount) : 1}
            max={500}
            step={1}
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(Number(e.target.value))}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
          {fieldErrors.maxCapacity && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.maxCapacity}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="cls-instructor" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            โค้ชผู้สอน *
          </label>
          <input
            id="cls-instructor"
            type="text"
            maxLength={80}
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="เช่น โค้ชเมย์"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
          {fieldErrors.instructor && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.instructor}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-location" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            สถานที่ / โซนฝึก *
          </label>
          <input
            id="cls-location"
            type="text"
            maxLength={80}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="เช่น โซน A (Floor Exercise)"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
          {fieldErrors.location && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.location}</p>
          )}
        </div>

        <div>
          <label htmlFor="cls-status" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            สถานะรอบคลาส
          </label>
          <select
            id="cls-status"
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as 'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED')
            }
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          >
            <option value="DRAFT">DRAFT (ร่าง · ยังไม่แสดงผู้ปกครอง)</option>
            <option value="OPEN">OPEN (เปิดรับจองทันที)</option>
            {mode === 'edit' && <option value="CLOSED">CLOSED (ปิดรับจองชั่วคราว)</option>}
            {mode === 'edit' && !hasBookings && (
              <option value="CANCELLED">CANCELLED (ยกเลิกคลาสว่าง)</option>
            )}
          </select>
          {fieldErrors.status && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.status}</p>
          )}
        </div>
      </div>

      {/* Overlap Warning */}
      {conflictWarnings.length > 0 && (
        <div className="space-y-1.5 rounded-2xl bg-[#FEF3C7] p-4 text-[13px] text-[#92400E] ring-1 ring-[#F59E0B]/40">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>คำเตือน: พบตารางคลาสทับซ้อนเวลา</span>
          </p>
          <ul className="list-disc space-y-0.5 pl-6 text-[12px]">
            {conflictWarnings.map((w) => (
              <li key={`${w.conflictingClassId}-${w.reason}`}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Preview Box */}
      <div className="rounded-2xl bg-[#D4EDE3]/45 p-4 ring-1 ring-[#D4EDE3]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#24594B]">
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>ตรวจสอบตัวอย่างคลาสก่อนบันทึก</span>
          </span>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1 text-[12px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showPreview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่าง'}</span>
          </button>
        </div>

        {showPreview && (
          <div className="mt-3 rounded-2xl bg-white p-4 text-[13px] text-[#243B35]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-xl bg-[#D4EDE3] px-2.5 py-0.5 text-[12px] font-semibold text-[#24594B]">
                {selectedTypeName}
              </span>
              <span className="font-mono text-[12px] font-semibold text-[#64748B]">
                สถานะ: {status}
              </span>
            </div>
            <p className="mt-2 font-display text-[17px] font-bold">
              {className.trim() || 'ชื่อรอบคลาส...'}
            </p>
            <p className="mt-1 text-[#64748B] tabular-nums">
              {formatThaiYmd(classDate)} · {startTime} – {endTime} น. · อายุ {minAge}–{maxAge} ปี · รับ{' '}
              {maxCapacity} ที่นั่ง
            </p>
            <p className="mt-0.5 text-[#64748B]">
              โค้ช: {instructor.trim() || '-'} · สถานที่: {location.trim() || '-'}
            </p>
          </div>
        )}
      </div>

      {submitError && (
        <p className="rounded-2xl bg-[#FEE2E2] px-4 py-3 text-[13px] font-semibold text-[#DC2626]">
          {submitError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
        >
          ยกเลิก
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="clay-button-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{submitting ? 'กำลังบันทึก...' : mode === 'create' ? 'สร้างรอบคลาสเรียน' : 'บันทึกการแก้ไข'}</span>
        </button>
      </div>
    </form>
  );
}
