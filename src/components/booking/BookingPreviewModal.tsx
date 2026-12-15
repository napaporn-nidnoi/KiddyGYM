import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Info, Wallet } from 'lucide-react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { validateGroupBookingAllOrNothing } from '../../utils/creditMath';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { ChildSelectorPanel } from '../children/ChildSelectorPanel';
import { Modal } from '../common/UiStates';

export function BookingPreviewModal() {
  const {
    selectedClassForBooking,
    closeBookingModal,
    childrenList,
    baskets,
    bookings,
    eraFormat,
    pushToast,
  } = usePrototypeApp();

  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedChildIds([]);
  }, [selectedClassForBooking?.id]);

  const bookedChildIds = useMemo(() => {
    if (!selectedClassForBooking) return new Set<string>();
    return new Set(
      bookings
        .filter((b) => b.classId === selectedClassForBooking.id && b.status === 'Booked')
        .map((b) => b.childId)
    );
  }, [bookings, selectedClassForBooking]);

  const validation = useMemo(() => {
    if (!selectedClassForBooking) return null;
    return validateGroupBookingAllOrNothing({
      selectedChildIds,
      gymClass: selectedClassForBooking,
      children: childrenList,
      baskets,
      existingBookings: bookings,
    });
  }, [selectedClassForBooking, selectedChildIds, childrenList, baskets, bookings]);

  if (!selectedClassForBooking || !validation) return null;

  const handleConfirmPrototype = () => {
    if (!validation.isValid) {
      pushToast({
        tone: 'warning',
        title: 'ยังไม่สามารถจำลองการจองได้',
        description: validation.reasons[0],
      });
      return;
    }

    pushToast({
      tone: 'info',
      title: `ตัวอย่างหน้าจอการจอง (${selectedChildIds.length} คน)`,
      description:
        'ในโหมดต้นแบบ Module 01 จะยังไม่ตัดเครดิตหรือเขียนฐานข้อมูลจริง (พร้อมเชื่อม Firestore Transaction ในโมดูลถัดไป)',
    });
    closeBookingModal();
  };

  return (
    <Modal
      open={Boolean(selectedClassForBooking)}
      onClose={closeBookingModal}
      title={`เลือกเด็กเข้าเรียน · ${selectedClassForBooking.name}`}
      subtitle={`${formatThaiDate(selectedClassForBooking.startAt, eraFormat)} · ${formatThaiTimeRange(
        selectedClassForBooking.startAt,
        selectedClassForBooking.endAt
      )} · รับอายุ ${selectedClassForBooking.minAge}–${selectedClassForBooking.maxAge} ปี`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Prototype Banner */}
        <div className="flex items-start gap-2.5 rounded-2xl bg-[#DCE8F8]/75 p-3.5 text-[13px] text-[#243B35]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#29528A]" aria-hidden="true" />
          <p>
            <strong>โหมดจำลอง UI (Module 01):</strong> แสดงการตรวจสอบสิทธิ์แบบ{' '}
            <em>All or Nothing</em> และลำดับตัดเครดิตแบบ <em>FEFO</em> โดยยังไม่บันทึกลงฐานข้อมูลจริง
          </p>
        </div>

        {/* Child Selector (1, 30, 50) */}
        <ChildSelectorPanel
          childrenList={childrenList}
          targetDateIso={selectedClassForBooking.startAt}
          minAge={selectedClassForBooking.minAge}
          maxAge={selectedClassForBooking.maxAge}
          bookedChildIds={bookedChildIds}
          selectedIds={selectedChildIds}
          onChangeSelectedIds={setSelectedChildIds}
        />

        {/* All-or-Nothing & FEFO Summary Box */}
        <div className="rounded-[20px] bg-white p-4 ring-1 ring-[#D4EDE3]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#F5F9F8] p-3">
              <span className="text-[12px] text-[#64748B]">จำนวนเด็กที่เลือก</span>
              <p className="font-display text-[22px] font-bold text-[#243B35] tabular-nums">
                {validation.requiredCredits} คน
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F9F8] p-3">
              <span className="text-[12px] text-[#64748B]">ที่นั่งว่างในคลาส</span>
              <p className="font-display text-[22px] font-bold text-[#428D78] tabular-nums">
                {validation.remainingSeats} ที่นั่ง
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F9F8] p-3">
              <span className="text-[12px] text-[#64748B]">
                เครดิตพร้อมใช้ ({selectedClassForBooking.courseName})
              </span>
              <p className="font-display text-[22px] font-bold text-[#24594B] tabular-nums">
                {validation.availableCreditsForCourse} ครั้ง
              </p>
            </div>
          </div>

          {validation.fefoAllocationPreview.length > 0 && (
            <div className="mt-3 rounded-xl bg-[#D4EDE3]/45 p-3 text-[13px] text-[#24594B]">
              <p className="flex items-center gap-1.5 font-semibold">
                <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ลำดับตะกร้าเครดิตที่จะใช้ตามหลัก FEFO (หมดอายุก่อนใช้ก่อน):</span>
              </p>
              <ul className="mt-1 space-y-0.5 pl-5 text-[12px]">
                {validation.fefoAllocationPreview.map((item) => (
                  <li key={item.basketId} className="list-disc tabular-nums">
                    {item.batchLabel} — ใช้ {item.willConsume} เครดิต
                  </li>
                ))}
              </ul>
            </div>
          )}

          {validation.reasons.length > 0 && selectedChildIds.length > 0 && (
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FEE2E2] p-3 text-[13px] font-medium text-[#991B1B]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <ul className="space-y-0.5">
                {validation.reasons.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {validation.isValid && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#DCFCE7] p-3 text-[13px] font-semibold text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
              <span>
                ผ่านเงื่อนไข All or Nothing: ใช้ {validation.requiredCredits} เครดิตสำหรับ{' '}
                {validation.requiredCredits} คน
              </span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={closeBookingModal}
            className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
          >
            ปิดหน้าต่าง
          </button>
          <button
            type="button"
            onClick={handleConfirmPrototype}
            disabled={selectedChildIds.length === 0}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-[14px] font-semibold ${
              selectedChildIds.length === 0
                ? 'cursor-not-allowed bg-[#CBD5E1] text-[#64748B]'
                : 'clay-button-primary'
            }`}
          >
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {selectedChildIds.length > 0
                ? `สรุปตัวอย่างการจอง (${selectedChildIds.length} คน)`
                : 'กรุณาเลือกเด็กอย่างน้อย 1 คน'}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
