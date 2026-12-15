import React from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { EraFormat } from '../../types/domain';
import type { BookingPreviewResult, ConfirmBookingResult } from '../../types/booking';
import type { ClassScheduleRecord } from '../../types/masterData';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { Modal } from '../common/UiStates';

export interface BookingConfirmationProps {
  open: boolean;
  onClose: () => void;
  gymClass: ClassScheduleRecord;
  preview: BookingPreviewResult;
  eraFormat: EraFormat;
  operationId: string;
  submitting: boolean;
  errorMsg: string | null;
  result: ConfirmBookingResult | null;
  isOnline: boolean;
  onConfirm: () => void;
  onGoToBookings: () => void;
}

export function BookingConfirmation({
  open,
  onClose,
  gymClass,
  preview,
  eraFormat,
  operationId,
  submitting,
  errorMsg,
  result,
  isOnline,
  onConfirm,
  onGoToBookings,
}: BookingConfirmationProps) {
  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title={result ? 'จองคลาสเรียนสำเร็จ' : 'ตรวจสอบและยืนยันการจองคลาส'}
      subtitle={`${gymClass.className} · ${formatThaiDate(gymClass.startAt, eraFormat)} ${formatThaiTimeRange(
        gymClass.startAt,
        gymClass.endAt
      )}`}
      maxWidthClass="max-w-2xl"
    >
      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl bg-[#DCFCE7] p-4 text-[#166534]">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <div>
              <h3 className="font-display text-[17px] font-bold">
                ยืนยันการจองเรียบร้อยแล้ว ({result.bookings.length} คน)
              </h3>
              <p className="mt-1 text-[13px]">
                ระบบได้บันทึกสิทธิ์การจองและย้ายเครดิตเข้าสถานะจองไว้บน Cloud Firestore แล้ว
                {result.idempotentReplay ? ' (กู้คืนผลลัพธ์เดิมจาก operationId)' : ''}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
            <p className="text-[13px] font-semibold text-[#24594B]">
              รหัสกลุ่มคำขอ: <span className="font-mono text-[12px]">{result.group.groupId}</span>
            </p>
            <ul className="mt-2.5 divide-y divide-[#F0F6F4]">
              {result.bookings.map((bk) => (
                <li
                  key={bk.bookingId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-[13px]"
                >
                  <div>
                    <p className="font-semibold text-[#243B35]">
                      {bk.childSnapshot.nickname} ({bk.childSnapshot.firstName}{' '}
                      {bk.childSnapshot.lastName})
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">{bk.bookingId}</p>
                  </div>
                  <div className="text-right">
                    <span className="rounded-xl bg-[#D4EDE3] px-2.5 py-1 text-[12px] font-semibold text-[#24594B]">
                      {bk.allocation.courseName}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
            >
              อยู่หน้าคลาสนี้ต่อ
            </button>
            <button
              type="button"
              onClick={onGoToBookings}
              className="clay-button-primary min-h-[44px] rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
            >
              ดูรายการจองของฉัน
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Disclaimer: preview does not lock seats */}
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#DCE8F8]/75 p-3.5 text-[13px] text-[#243B35]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#29528A]" aria-hidden="true" />
            <p>
              หน้าจอนี้เป็นการตรวจสอบสิทธิ์ล่วงหน้า ยังไม่ได้ล็อกที่นั่งหรือหักเครดิต
              สิทธิ์จะถูกบันทึกแบบ <strong>All or Nothing</strong> เมื่อกดยืนยันและเซิร์ฟเวอร์ตอบรับสำเร็จเท่านั้น
            </p>
          </div>

          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] p-3.5 text-[13px] font-medium text-[#92400E]"
            >
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>ขณะนี้ออฟไลน์อยู่ ไม่สามารถส่งคำขอยืนยันได้ กรุณาเชื่อมต่ออินเทอร์เน็ต</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] p-3.5 text-[13px] font-medium text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <div>
                <p className="font-semibold">ไม่สามารถทำรายการจองได้</p>
                <p className="mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Per-child FEFO Allocation Table */}
          <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F6F4] pb-3">
              <p className="font-display text-[16px] font-bold text-[#243B35] tabular-nums">
                รายชื่อผู้เรียนและตะกร้าเครดิตที่จะใช้ ({preview.selectedAllocations.length} คน)
              </p>
              <span className="text-[12px] font-semibold text-[#24594B] tabular-nums">
                รวม {preview.selectedAllocations.length} เครดิต
              </span>
            </div>

            <div className="mt-3 max-h-[260px] space-y-2 overflow-y-auto pr-1">
              {preview.selectedAllocations.map((item, idx) => (
                <div
                  key={item.childId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F9F8] px-3 py-2.5 text-[13px]"
                >
                  <div>
                    <p className="font-semibold text-[#243B35] tabular-nums">
                      {idx + 1}. {item.childLabel} · อายุ {item.ageAtClass} ปี
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      ตะกร้า: {item.allocation.courseName} (หมดอายุ{' '}
                      {formatThaiDate(item.allocation.expiresAt, eraFormat)})
                    </p>
                  </div>
                  <span className="rounded-lg bg-[#D4EDE3] px-2 py-0.5 text-[12px] font-semibold text-[#24594B] tabular-nums">
                    1 เครดิต
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Cancellation policy & idempotency key */}
          <div className="space-y-2 rounded-2xl bg-[#F5F9F8] p-3.5 text-[12px] text-[#64748B] ring-1 ring-[#D4EDE3]">
            <p className="flex items-center gap-1.5 text-[#243B35]">
              <Clock className="h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
              <span>
                สามารถยกเลิกได้ฟรีและรับเครดิตคืนเข้าตะกร้าเดิมก่อนเวลาเริ่มคลาสเรียน
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
              <span className="font-mono text-[11px]">
                operationId: {operationId}
              </span>
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8] disabled:opacity-50"
            >
              กลับไปแก้ไข
            </button>
            <button
              type="button"
              disabled={submitting || !isOnline || !preview.ok}
              onClick={onConfirm}
              className="clay-button-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>กำลังบันทึกคำขอจอง...</span>
                </>
              ) : (
                <>
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  <span>ยืนยันการจอง ({preview.requestedCount} คน)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
