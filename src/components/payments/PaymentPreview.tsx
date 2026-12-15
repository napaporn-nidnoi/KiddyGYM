import React from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { ParentDoc } from '../../types/auth';
import type { ClassTypeRecord, CoursePackageRecord } from '../../types/masterData';
import type { ConfirmPaymentInput } from '../../types/payment';
import { bangkokDateTimeToDate, formatSatangToThb, formatThaiYmd } from '../../utils/dateUtils';
import { calculateExpiry } from '../../utils/expiryCalculator';

interface PaymentPreviewProps {
  input: ConfirmPaymentInput;
  parent: ParentDoc;
  course: CoursePackageRecord;
  classTypes: ClassTypeRecord[];
  operationId: string;
  submitting: boolean;
  onConfirm: () => void;
  onBack: () => void;
}

const METHOD_LABELS: Record<ConfirmPaymentInput['paymentMethod'], string> = {
  TRANSFER: 'โอนเงิน / QR พร้อมเพย์',
  CASH: 'เงินสดหน้าเคาน์เตอร์',
  OTHER: 'วิธีอื่นที่ยิมรองรับ',
};

export function PaymentPreview({
  input,
  parent,
  course,
  classTypes,
  operationId,
  submitting,
  onConfirm,
  onBack,
}: PaymentPreviewProps) {
  const { eraFormat } = usePrototypeApp();
  const paidDateObj = bangkokDateTimeToDate(input.paidDate, '12:00') ?? new Date();
  const expiry = calculateExpiry(paidDateObj, course.validityDays);

  const classTypeMap = new Map(classTypes.map((ct) => [ct.classTypeId, ct.name]));
  const allowedLabel =
    course.accessType === 'ALL_CLASSES'
      ? 'ใช้ได้ทุกประเภทคลาส'
      : course.allowedClassTypeIds.map((id) => classTypeMap.get(id) ?? id).join(', ');

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#D4EDE3]/65 p-4">
        <p className="text-[12px] font-semibold text-[#24594B]">ตรวจสอบสรุปก่อนบันทึกลง Firestore</p>
        <h4 className="mt-1 font-display text-[20px] font-bold text-[#243B35]">
          เติม +{course.creditAmount} เครดิต · ฿{formatSatangToThb(input.amountSatang)}
        </h4>
        <p className="mt-0.5 text-[13px] text-[#24594B]">
          ผู้ปกครอง: {parent.fullName} ({parent.email})
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F5F9F8] p-4 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="text-[#64748B]">แพ็กเกจคอร์ส (Snapshot)</dt>
          <dd className="font-semibold text-[#243B35]">{course.courseName}</dd>
        </div>
        <div>
          <dt className="text-[#64748B]">สิทธิ์ประเภทคลาส</dt>
          <dd className="font-semibold text-[#243B35]">{allowedLabel}</dd>
        </div>
        <div>
          <dt className="text-[#64748B]">วันที่เริ่มใช้งานได้</dt>
          <dd className="font-semibold text-[#243B35] tabular-nums">
            {formatThaiYmd(expiry.validFromYmd, eraFormat)} (00:00 น.)
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">วันสุดท้ายที่ใช้ได้ / หมดอายุ</dt>
          <dd className="font-semibold text-[#DC2626] tabular-nums">
            ใช้ได้ถึง {formatThaiYmd(expiry.lastValidYmd, eraFormat)} · หมดอายุ{' '}
            {formatThaiYmd(expiry.expiresAtYmd, eraFormat)} 00:00 น.
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">วิธีชำระ &amp; อ้างอิง</dt>
          <dd className="font-semibold text-[#243B35]">
            {METHOD_LABELS[input.paymentMethod]}
            {input.paymentReference ? ` · ${input.paymentReference}` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">รหัสป้องกันซ้ำ (Idempotency)</dt>
          <dd className="font-mono text-[12px] text-[#64748B]">{operationId}</dd>
        </div>
      </dl>

      <div className="flex items-start gap-2 rounded-2xl bg-[#DCE8F8]/70 p-3 text-[12px] text-[#1E3A5F]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          ระบบจะบันทึก Payment, Credit Basket ใหม่, Ledger (PURCHASE) และ Audit Log ใน Atomic Transaction เดียวกันและจะไม่แก้สิทธิ์ย้อนหลังหากแก้แพ็กเกจในอนาคต
        </span>
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <button
          type="button"
          disabled={submitting}
          onClick={onBack}
          className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-4 py-2 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3] disabled:opacity-60"
        >
          กลับไปแก้ไข
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onConfirm}
          className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{submitting ? 'กำลังบันทึกธุรกรรม...' : 'ยืนยันรับชำระและเติมเครดิต'}</span>
        </button>
      </div>
    </div>
  );
}
