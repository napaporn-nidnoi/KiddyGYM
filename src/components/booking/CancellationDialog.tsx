import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CalendarX2, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { EraFormat } from '../../types/domain';
import type { BookingRecord } from '../../types/booking';
import {
  estimateCancelRulesLookups,
  MAX_RULES_DOCUMENT_LOOKUPS_PER_TX,
} from '../../utils/bookingValidation';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { isExpiredAt } from '../../utils/expiryCalculator';
import { Modal } from '../common/UiStates';

export interface CancellationDialogProps {
  open: boolean;
  onClose: () => void;
  bookings: BookingRecord[];
  classNameLabel: string;
  classStartAt: string;
  classEndAt: string;
  eraFormat: EraFormat;
  submitting: boolean;
  errorMsg: string | null;
  isOnline: boolean;
  onConfirm: (reason: string) => void;
}

export function CancellationDialog({
  open,
  onClose,
  bookings,
  classNameLabel,
  classStartAt,
  classEndAt,
  eraFormat,
  submitting,
  errorMsg,
  isOnline,
  onConfirm,
}: CancellationDialogProps) {
  const [reason, setReason] = useState('');

  const summary = useMemo(() => {
    const now = new Date();
    let refundValid = 0;
    let releaseExpired = 0;
    const distinctBaskets = new Set<string>();

    const perItem = bookings.map((bk) => {
      distinctBaskets.add(bk.allocation.basketId);
      const expired = isExpiredAt(bk.allocation.expiresAt, now);
      if (expired) releaseExpired += 1;
      else refundValid += 1;
      return { booking: bk, expired };
    });

    const estimatedLookups = estimateCancelRulesLookups(
      bookings.length,
      distinctBaskets.size
    );

    return {
      perItem,
      refundValid,
      releaseExpired,
      estimatedLookups,
      exceedsLimit: estimatedLookups > MAX_RULES_DOCUMENT_LOOKUPS_PER_TX,
    };
  }, [bookings]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || submitting || bookings.length === 0 || summary.exceedsLimit) return;
    onConfirm(reason.trim() || 'ยกเลิกก่อนเริ่มคลาสเรียน');
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title="ยืนยันการยกเลิกการจองคลาส"
      subtitle={`${classNameLabel} · ${formatThaiDate(classStartAt, eraFormat)} ${formatThaiTimeRange(
        classStartAt,
        classEndAt
      )}`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl bg-[#DCE8F8]/75 p-3.5 text-[13px] text-[#243B35]">
          <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-[#29528A]" aria-hidden="true" />
          <p>
            การยกเลิกก่อนเวลาเริ่มคลาสจะเป็นการคืนสิทธิ์เครดิตเข้าตะกร้าต้นทางเท่านั้น
            ไม่มีการคืนเป็นเงินสด (ทำรายการแบบ All or Nothing ทั้งชุดที่เลือก)
          </p>
        </div>

        {!isOnline && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] p-3 text-[13px] font-medium text-[#92400E]"
          >
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>ขณะนี้ออฟไลน์อยู่ ไม่สามารถยกเลิกการจองได้</span>
          </div>
        )}

        {summary.exceedsLimit && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] p-3 text-[13px] font-medium text-[#991B1B]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <span>
              จำนวนเอกสารที่ต้องคืนสิทธิ์ในคำขอเดียว ({summary.estimatedLookups}) เกินขีดจำกัด Security Rules ของ Firestore (
              {MAX_RULES_DOCUMENT_LOOKUPS_PER_TX}) กรุณาเลือกยกเลิกทีละน้อยลง
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] p-3 text-[13px] font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* List of children & credit impact */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F6F4] pb-2.5 text-[13px]">
            <span className="font-semibold text-[#243B35] tabular-nums">
              รายการที่จะยกเลิก ({bookings.length} รายการ)
            </span>
            <span className="font-semibold text-[#24594B] tabular-nums">
              คืนพร้อมใช้ {summary.refundValid} · หมดอายุ {summary.releaseExpired}
            </span>
          </div>

          <ul className="mt-2.5 max-h-[220px] space-y-2 overflow-y-auto pr-1">
            {summary.perItem.map(({ booking, expired }) => (
              <li
                key={booking.bookingId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F9F8] px-3 py-2 text-[13px]"
              >
                <div>
                  <p className="font-semibold text-[#243B35]">
                    {booking.childSnapshot.nickname} ({booking.childSnapshot.firstName}{' '}
                    {booking.childSnapshot.lastName})
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {booking.allocation.courseName} · หมดอายุ{' '}
                    {formatThaiDate(booking.allocation.expiresAt, eraFormat)}
                  </p>
                </div>
                <span
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                    expired
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                  }`}
                >
                  {expired ? 'ตะกร้าหมดอายุ -> ย้ายไป expired' : 'คืน +1 พร้อมใช้'}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label
            htmlFor="cancel-booking-reason"
            className="mb-1.5 block text-[13px] font-semibold text-[#243B35]"
          >
            เหตุผลการยกเลิก (ไม่บังคับ)
          </label>
          <input
            id="cancel-booking-reason"
            type="text"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="เช่น น้องติดธุระครอบครัว / เปลี่ยนเวลาเรียน"
            className="min-h-[44px] w-full rounded-2xl bg-white px-4 text-[14px] text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8] disabled:opacity-50"
          >
            เก็บการจองไว้
          </button>
          <button
            type="submit"
            disabled={submitting || !isOnline || bookings.length === 0 || summary.exceedsLimit}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#DC2626] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>กำลังยกเลิกและคืนสิทธิ์...</span>
              </>
            ) : (
              <>
                <CalendarX2 className="h-4 w-4" aria-hidden="true" />
                <span>ยืนยันยกเลิก ({bookings.length} รายการ)</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
