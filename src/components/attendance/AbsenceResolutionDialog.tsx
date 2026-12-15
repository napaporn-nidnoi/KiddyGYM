import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Modal } from '../common/UiStates';
import { createAttendanceOperationId, resolveAbsence } from '../../services/attendanceService';
import { db } from '../../services/firebase';
import { parseCreditBasketRecord } from '../../services/paymentService';
import type { AbsenceDecision, AttendanceTransitionResult } from '../../types/attendance';
import type { BookingRecord } from '../../types/booking';
import type { CreditBasketRecord } from '../../types/credit';
import type { ActorContext } from '../../types/masterData';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { isExpiredAt } from '../../utils/expiryCalculator';

export function AbsenceResolutionDialog({
  booking,
  parentLabel,
  actor,
  eraFormat = 'BE',
  onClose,
  onResolved,
}: {
  booking: BookingRecord | null;
  parentLabel: string;
  actor: ActorContext;
  eraFormat?: 'BE' | 'AD';
  onClose: () => void;
  onResolved: (result: AttendanceTransitionResult, decision: AbsenceDecision) => void;
}) {
  const [decision, setDecision] = useState<AbsenceDecision>('REFUND');
  const [reason, setReason] = useState('');
  const [operationId, setOperationId] = useState('');
  const [basket, setBasket] = useState<CreditBasketRecord | null>(null);
  const [loadingBasket, setLoadingBasket] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  useEffect(() => {
    if (!booking) {
      setBasket(null);
      setReason('');
      setError(null);
      setOperationId('');
      return;
    }

    setDecision('REFUND');
    setReason('');
    setError(null);
    setOperationId(createAttendanceOperationId('op_abs'));
    setLoadingBasket(true);

    void getDoc(doc(db, 'creditBaskets', booking.allocation.basketId))
      .then((snap) => {
        if (snap.exists()) {
          setBasket(parseCreditBasketRecord(snap.data(), snap.id));
        } else {
          setBasket(null);
        }
      })
      .catch(() => {
        setBasket(null);
      })
      .finally(() => {
        setLoadingBasket(false);
      });
  }, [booking]);

  if (!booking) return null;

  const basketExpiredNow = basket
    ? isExpiredAt(basket.expiresAt, new Date())
    : isExpiredAt(booking.allocation.expiresAt, new Date());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOffline) {
      setError('ขณะนี้ออฟไลน์อยู่ ไม่สามารถบันทึกรายการพิจารณาได้');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError('กรุณาระบุเหตุผลการพิจารณาขาดเรียนทุกครั้งก่อนบันทึก');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await resolveAbsence(
        actor,
        {
          bookingId: booking.bookingId,
          decision,
          reason: cleanReason,
        },
        operationId
      );

      if (!res.ok || !res.data) {
        setError(res.error ?? 'ไม่สามารถบันทึกผลการพิจารณาขาดเรียนได้');
        return;
      }

      onResolved(res.data, decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างบันทึก');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(booking)}
      onClose={() => !submitting && onClose()}
      title="พิจารณาเครดิตกรณีขาดเรียน (รายบุคคล)"
      subtitle={`${booking.childSnapshot.nickname} (${booking.childSnapshot.firstName}) · ${booking.classSnapshot.className}`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="rounded-2xl bg-white p-4 text-[13px] ring-1 ring-[#D4EDE3]">
          <p className="font-semibold text-[#243B35]">
            ผู้ปกครอง: {parentLabel}
          </p>
          <p className="mt-0.5 text-[#64748B] tabular-nums">
            รอบเรียน: {formatThaiDate(booking.classSnapshot.startAt, eraFormat)} ·{' '}
            {formatThaiTimeRange(booking.classSnapshot.startAt, booking.classSnapshot.endAt)}
          </p>
          <p className="mt-0.5 text-[#64748B]">
            ตะกร้าต้นทาง: <strong className="text-[#243B35]">{booking.allocation.courseName}</strong>{' '}
            (ID: {booking.allocation.basketId})
          </p>
          {loadingBasket ? (
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#64748B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#428D78]" />
              <span>กำลังโหลดยอดตะกร้าเครดิตล่าสุด...</span>
            </p>
          ) : (
            basket && (
              <div className="mt-2.5 grid grid-cols-4 gap-2 rounded-xl bg-[#F5F9F8] p-2.5 text-center text-[12px] tabular-nums">
                <div>
                  <span className="text-[#64748B]">พร้อมใช้</span>
                  <p className="font-bold text-[#16A34A]">{basket.availableCredits}</p>
                </div>
                <div>
                  <span className="text-[#64748B]">จองไว้</span>
                  <p className="font-bold text-[#24594B]">{basket.reservedCredits}</p>
                </div>
                <div>
                  <span className="text-[#64748B]">ใช้เรียน</span>
                  <p className="font-bold text-[#243B35]">{basket.consumedCredits}</p>
                </div>
                <div>
                  <span className="text-[#64748B]">หมดอายุ</span>
                  <p className="font-bold text-[#D97706]">{basket.expiredCredits}</p>
                </div>
              </div>
            )
          )}
        </div>

        <div className="space-y-2.5">
          <p className="text-[13px] font-semibold text-[#243B35]">เลือกผลการพิจารณา:</p>

          <label
            className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition-colors ${
              decision === 'REFUND'
                ? 'bg-[#DCFCE7]/50 ring-[#16A34A]'
                : 'bg-white ring-[#D4EDE3] hover:bg-[#F5F9F8]'
            }`}
          >
            <input
              type="radio"
              name="absenceDecision"
              value="REFUND"
              checked={decision === 'REFUND'}
              onChange={() => setDecision('REFUND')}
              className="mt-1 h-4 w-4 accent-[#16A34A]"
            />
            <div className="text-[13px]">
              <p className="flex items-center gap-1.5 font-semibold text-[#166534]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>คืนเครดิตกลับตะกร้าต้นทาง (ABSENT_REFUNDED)</span>
              </p>
              <p className="mt-0.5 text-[#475569]">
                {basketExpiredNow
                  ? 'ตะกร้าหมดอายุแล้ว: ระบบจะย้าย reserved -1 ไป expired +1 (ไม่เพิ่ม available และไม่เปิดที่นั่งย้อนหลัง)'
                  : 'ตะกร้ายังไม่หมดอายุ: ระบบจะย้าย reserved -1 กลับ available +1 (ไม่เปิดที่นั่งย้อนหลัง)'}
              </p>
            </div>
          </label>

          <label
            className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition-colors ${
              decision === 'FORFEIT'
                ? 'bg-[#FEE2E2]/55 ring-[#DC2626]'
                : 'bg-white ring-[#D4EDE3] hover:bg-[#F5F9F8]'
            }`}
          >
            <input
              type="radio"
              name="absenceDecision"
              value="FORFEIT"
              checked={decision === 'FORFEIT'}
              onChange={() => setDecision('FORFEIT')}
              className="mt-1 h-4 w-4 accent-[#DC2626]"
            />
            <div className="text-[13px]">
              <p className="flex items-center gap-1.5 font-semibold text-[#991B1B]">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>ไม่คืนเครดิต / ตัดสิทธิ์ (ABSENT_FORFEITED)</span>
              </p>
              <p className="mt-0.5 text-[#475569]">
                ระบบจะย้าย reserved -1 ไป consumed +1 (บันทึก Ledger เป็น NO_SHOW_FORFEIT แยกจาก CHECK_IN เพื่อไม่ให้นับเป็นจำนวนมาเรียน)
              </p>
            </div>
          </label>
        </div>

        {decision === 'REFUND' && basketExpiredNow && (
          <div className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] p-3 text-[12px] text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>
              หมายเหตุ: ตะกร้าเครดิตต้นทางเลยวันหมดอายุแล้ว การคืนสิทธิ์จะบันทึกเป็น RELEASE_EXPIRED (ย้ายไป expired) ตามกติกา Module 04
            </span>
          </div>
        )}

        <div>
          <label
            htmlFor="absence-resolution-reason"
            className="mb-1.5 block text-[13px] font-semibold text-[#243B35]"
          >
            เหตุผลการพิจารณา <span className="text-[#DC2626]">* (บังคับกรอก)</span>
          </label>
          <textarea
            id="absence-resolution-reason"
            rows={2}
            maxLength={200}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="เช่น ป่วยมีใบรับรองแพทย์ / ขาดเรียนโดยไม่แจ้งล่วงหน้า"
            className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-[14px] text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FEE2E2] p-3 text-[13px] font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-white px-5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1]"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={submitting || isOffline || !reason.trim()}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
              decision === 'REFUND'
                ? 'bg-[#16A34A] hover:bg-[#15803D]'
                : 'bg-[#DC2626] hover:bg-[#B91C1C]'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>กำลังบันทึก...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {decision === 'REFUND' ? 'ยืนยันคืนเครดิต' : 'ยืนยันไม่คืนเครดิต'}
                </span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
