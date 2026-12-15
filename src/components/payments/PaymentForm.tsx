import React, { useMemo, useState } from 'react';
import { Banknote, Calendar, CreditCard, Search, UserCheck } from 'lucide-react';
import type { ParentDoc } from '../../types/auth';
import type { ClassTypeRecord, CoursePackageRecord } from '../../types/masterData';
import type { ConfirmPaymentInput, PaymentMethod } from '../../types/payment';
import {
  dateToBangkokDateString,
  formatSatangToThb,
  thbInputToSatang,
} from '../../utils/dateUtils';
import { validatePaymentInput } from '../../utils/validators';

interface PaymentFormProps {
  parents: ParentDoc[];
  courses: CoursePackageRecord[];
  classTypes: ClassTypeRecord[];
  initialParentId?: string;
  isOnline: boolean;
  onReview: (input: ConfirmPaymentInput, parent: ParentDoc, course: CoursePackageRecord) => void;
}

export function PaymentForm({
  parents,
  courses,
  classTypes,
  initialParentId = '',
  isOnline,
  onReview,
}: PaymentFormProps) {
  const activeParents = useMemo(
    () => parents.filter((p) => p.status === 'active'),
    [parents]
  );
  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'ACTIVE'),
    [courses]
  );
  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const [parentSearch, setParentSearch] = useState('');
  const [parentId, setParentId] = useState(initialParentId);
  const [courseId, setCourseId] = useState('');
  const [paidDate, setPaidDate] = useState(() => dateToBangkokDateString(new Date()));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('TRANSFER');
  const [amountBahtInput, setAmountBahtInput] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filteredParents = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    if (!q) return activeParents;
    return activeParents.filter((p) =>
      `${p.fullName} ${p.email} ${p.phone} ${p.organizationName ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeParents, parentSearch]);

  const selectedParent = useMemo(
    () => activeParents.find((p) => p.parentId === parentId) ?? null,
    [activeParents, parentId]
  );
  const selectedCourse = useMemo(
    () => activeCourses.find((c) => c.courseId === courseId) ?? null,
    [activeCourses, courseId]
  );

  const handleSelectCourse = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const found = activeCourses.find((c) => c.courseId === nextCourseId);
    if (found) {
      setAmountBahtInput(String(found.priceSatang / 100));
    }
    setErrors((prev) => ({ ...prev, courseId: '', amountSatang: '' }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const satang = thbInputToSatang(amountBahtInput);
    const candidate: ConfirmPaymentInput = {
      parentId,
      courseId,
      paidDate,
      paymentMethod,
      amountSatang: satang ?? -1,
      paymentReference: paymentReference.trim() || undefined,
    };

    const validation = validatePaymentInput(candidate, selectedCourse?.priceSatang);
    if (!validation.valid || !selectedParent || !selectedCourse) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    onReview(candidate, selectedParent, selectedCourse);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* 1. Parent selector */}
      <div className="space-y-2.5">
        <label className="block text-[13px] font-semibold text-[#243B35]">
          1. เลือกบัญชีผู้ปกครอง (ที่ใช้งานปกติ) *
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={parentSearch}
            onChange={(e) => setParentSearch(e.target.value)}
            placeholder="ค้นหาชื่อผู้ปกครอง, อีเมล หรือเบอร์โทร..."
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] py-2 pr-3.5 pl-10 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
        </div>
        <select
          aria-label="บัญชีผู้ปกครอง"
          value={parentId}
          onChange={(e) => {
            setParentId(e.target.value);
            setErrors((prev) => ({ ...prev, parentId: '' }));
          }}
          className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
        >
          <option value="">-- เลือกผู้ปกครอง ({filteredParents.length} บัญชี) --</option>
          {filteredParents.map((p) => (
            <option key={p.parentId} value={p.parentId}>
              {p.fullName} ({p.email} · {p.phone})
            </option>
          ))}
        </select>
        {errors.parentId && <p className="text-[12px] text-[#DC2626]">{errors.parentId}</p>}
        {selectedParent && (
          <div className="flex items-center gap-2 rounded-2xl bg-[#D4EDE3]/60 px-3.5 py-2 text-[13px] text-[#24594B]">
            <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {selectedParent.fullName} · {selectedParent.email} · รหัส {selectedParent.parentId}
            </span>
          </div>
        )}
      </div>

      {/* 2. Course selector */}
      <div className="space-y-2.5">
        <label htmlFor="pay-course" className="block text-[13px] font-semibold text-[#243B35]">
          2. เลือกแพ็กเกจคอร์สเรียน (ACTIVE) *
        </label>
        <select
          id="pay-course"
          value={courseId}
          onChange={(e) => handleSelectCourse(e.target.value)}
          className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
        >
          <option value="">-- เลือกแพ็กเกจคอร์ส --</option>
          {activeCourses.map((c) => (
            <option key={c.courseId} value={c.courseId}>
              {c.courseName} · {c.creditAmount} ครั้ง · ฿{formatSatangToThb(c.priceSatang)} · อายุ{' '}
              {c.validityDays} วัน
            </option>
          ))}
        </select>
        {errors.courseId && <p className="text-[12px] text-[#DC2626]">{errors.courseId}</p>}

        {selectedCourse && (
          <div className="rounded-2xl bg-[#F5F9F8] p-4 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-[16px] font-bold text-[#243B35]">
                {selectedCourse.courseName}
              </p>
              <span className="font-bold text-[#428D78] tabular-nums">
                {selectedCourse.creditAmount} เครดิต · ฿{formatSatangToThb(selectedCourse.priceSatang)}
              </span>
            </div>
            <p className="mt-1 text-[#64748B]">
              ระยะเวลาใช้งาน: {selectedCourse.validityDays} วัน ·{' '}
              {selectedCourse.accessType === 'ALL_CLASSES'
                ? 'ใช้ได้ทุกประเภทคลาส'
                : `เฉพาะคลาส: ${selectedCourse.allowedClassTypeIds
                    .map((id) => classTypeMap.get(id)?.name ?? id)
                    .join(', ')}`}
            </p>
          </div>
        )}
      </div>

      {/* 3. Payment details */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pay-date" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            วันที่ชำระเงินจริง (เวลาไทย) *
          </label>
          <div className="relative">
            <Calendar
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="pay-date"
              type="date"
              value={paidDate}
              onChange={(e) => {
                setPaidDate(e.target.value);
                setErrors((prev) => ({ ...prev, paidDate: '' }));
              }}
              className="min-h-[44px] w-full rounded-2xl bg-white py-2 pr-3.5 pl-10 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
            />
          </div>
          {errors.paidDate && <p className="mt-1 text-[12px] text-[#DC2626]">{errors.paidDate}</p>}
        </div>

        <div>
          <label htmlFor="pay-method" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            วิธีรับชำระเงิน *
          </label>
          <select
            id="pay-method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          >
            <option value="TRANSFER">โอนเงิน / QR พร้อมเพย์</option>
            <option value="CASH">เงินสดหน้าเคาน์เตอร์</option>
            <option value="OTHER">วิธีอื่นที่ยิมรองรับ</option>
          </select>
        </div>

        <div>
          <label htmlFor="pay-amount" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ยอดรับชำระจริง (บาท) *
          </label>
          <div className="relative">
            <Banknote
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="pay-amount"
              type="text"
              inputMode="decimal"
              value={amountBahtInput}
              onChange={(e) => {
                setAmountBahtInput(e.target.value);
                setErrors((prev) => ({ ...prev, amountSatang: '' }));
              }}
              placeholder={selectedCourse ? String(selectedCourse.priceSatang / 100) : '0.00'}
              className="min-h-[44px] w-full rounded-2xl bg-white py-2 pr-3.5 pl-10 text-base text-[#243B35] ring-1 ring-[#D4EDE3] tabular-nums sm:text-[14px]"
            />
          </div>
          {errors.amountSatang && (
            <p className="mt-1 text-[12px] text-[#DC2626]">{errors.amountSatang}</p>
          )}
        </div>

        <div>
          <label htmlFor="pay-ref" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            เลขอ้างอิง / หมายเหตุสั้น (ไม่บังคับ)
          </label>
          <input
            id="pay-ref"
            type="text"
            maxLength={120}
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder="เช่น สลิป 14:32 / ใบเสร็จ #102 (ห้ามกรอกเลขบัตร/บัญชี)"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
          {errors.paymentReference && (
            <p className="mt-1 text-[12px] text-[#DC2626]">{errors.paymentReference}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <p className="text-[12px] text-[#64748B]">
          ระบบจะสร้างตะกร้าเครดิตใหม่แยกตามรอบซื้อ พร้อมล็อกสิทธิ์แพ็กเกจ (Snapshot) ณ วันที่ซื้อ
        </p>
        <button
          type="submit"
          disabled={!isOnline}
          className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <CreditCard className="h-4 w-4" aria-hidden="true" />
          <span>ตรวจสอบก่อนยืนยัน</span>
        </button>
      </div>
    </form>
  );
}
