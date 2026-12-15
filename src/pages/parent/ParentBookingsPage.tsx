import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarX2,
  CheckSquare,
  Clock,
  RefreshCw,
  Square,
  WifiOff,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CancellationDialog } from '../../components/booking/CancellationDialog';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge, type StatusType } from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { cancelBookings, createBookingOperationId } from '../../services/bookingService';
import type { BookingRecord, BookingStatus } from '../../types/booking';
import { canParentCancelBooking } from '../../utils/bookingValidation';
import { formatThaiDate, formatThaiDateTime, formatThaiTimeRange } from '../../utils/dateTime';

function mapBookingStatusBadge(status: BookingStatus): { status: StatusType; label: string } {
  switch (status) {
    case 'BOOKED':
      return { status: 'Booked', label: 'จองแล้ว' };
    case 'COMPLETED':
      return { status: 'Completed', label: 'มาเรียนแล้ว' };
    case 'CANCELLED':
      return { status: 'Cancelled', label: 'ยกเลิกแล้ว' };
    case 'ABSENT_PENDING':
      return { status: 'PendingReview', label: 'ขาดเรียน (รอพิจารณา)' };
    case 'ABSENT_REFUNDED':
      return { status: 'Refunded', label: 'ขาดเรียน (คืนเครดิต)' };
    case 'ABSENT_FORFEITED':
      return { status: 'NoRefund', label: 'ขาดเรียน (ไม่คืนเครดิต)' };
  }
}

export function ParentBookingsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat, pushToast } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const { bookings, loading, error, syncStatus } = useBookings({
    parentId,
    enabled: Boolean(parentId),
    limitCount: 250,
  });

  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [search, setSearch] = useState('');

  // Multi-child selection for cancellation within same class
  const [selectedCancelIds, setSelectedCancelIds] = useState<string[]>([]);
  const [cancelDialogBookings, setCancelDialogBookings] = useState<BookingRecord[]>([]);
  const [cancelOperationId, setCancelOperationId] = useState<string>('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const now = new Date();

  const selectedClassLockId = useMemo(() => {
    if (selectedCancelIds.length === 0) return null;
    const first = bookings.find((b) => b.bookingId === selectedCancelIds[0]);
    return first?.classId ?? null;
  }, [bookings, selectedCancelIds]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((bk) => {
      const startMs = new Date(bk.classSnapshot.startAt).getTime();
      const isUpcoming = bk.status === 'BOOKED' && startMs > now.getTime();
      if (tab === 'upcoming' && !isUpcoming) return false;
      if (tab === 'history' && isUpcoming) return false;
      if (statusFilter !== 'ALL' && bk.status !== statusFilter) return false;
      if (!q) return true;
      return `${bk.classSnapshot.className} ${bk.childSnapshot.nickname} ${bk.childSnapshot.firstName} ${bk.childSnapshot.lastName} ${bk.bookingId} ${bk.allocation.courseName}`
        .toLowerCase()
        .includes(q);
    });
  }, [bookings, tab, statusFilter, search, now]);

  const toggleSelectForCancel = (bk: BookingRecord) => {
    if (!canParentCancelBooking(bk, new Date())) return;
    setSelectedCancelIds((prev) => {
      if (prev.includes(bk.bookingId)) {
        return prev.filter((id) => id !== bk.bookingId);
      }
      // If user picks a booking from another class, switch selection cleanly to that class
      if (selectedClassLockId && selectedClassLockId !== bk.classId) {
        return [bk.bookingId];
      }
      return [...prev, bk.bookingId];
    });
  };

  const openCancelDialog = (targets: BookingRecord[]) => {
    if (targets.length === 0) return;
    setCancelDialogBookings(targets);
    setCancelOperationId(createBookingOperationId('op_can'));
    setCancelError(null);
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!profile || !parentId || cancelDialogBookings.length === 0) return;
    setCancelSubmitting(true);
    setCancelError(null);
    try {
      const targetClassId = cancelDialogBookings[0].classId;
      const res = await cancelBookings(
        {
          uid: profile.uid,
          role: 'parent',
          parentId,
        },
        {
          parentId,
          classId: targetClassId,
          bookingIds: cancelDialogBookings.map((b) => b.bookingId),
          reason,
        },
        cancelOperationId
      );

      if (!res.ok || !res.data) {
        setCancelError(res.error ?? 'ไม่สามารถยกเลิกการจองได้');
        return;
      }

      setCancelDialogBookings([]);
      setSelectedCancelIds([]);
      pushToast({
        tone: 'success',
        title: `ยกเลิกการจอง ${res.data.cancelledBookings.length} รายการแล้ว`,
        description:
          res.data.releasedExpiredCount > 0
            ? `คืนเข้าพร้อมใช้ ${res.data.refundedValidCount} · ตะกร้าหมดอายุ ${res.data.releasedExpiredCount} เครดิต`
            : `คืนเครดิตเข้าตะกร้าพร้อมใช้ ${res.data.refundedValidCount} ครั้งเรียบร้อย`,
      });
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setCancelSubmitting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <ErrorState
        variant={!syncStatus.isOnline ? 'offline' : 'error'}
        title="โหลดรายการจองของคุณไม่สำเร็จ"
        description={error}
      />
    );
  }

  const upcomingCount = bookings.filter(
    (b) => b.status === 'BOOKED' && new Date(b.classSnapshot.startAt).getTime() > now.getTime()
  ).length;

  const selectedTargets = bookings.filter((b) => selectedCancelIds.includes(b.bookingId));

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รายการจองคลาสของฉัน
            </h2>
            <p className="text-[13px] text-[#64748B]">
              ยกเลิกได้ฟรีก่อนเวลาเริ่มคลาสเรียน เพื่อรับเครดิตคืนเข้าตะกร้าเดิม (หรือเลือกหลายคนในคลาสเดียวกันเพื่อยกเลิกพร้อมกัน)
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/parent/classes')}
            className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            <span>จองคลาสเรียนเพิ่มเติม</span>
          </button>
        </div>

        {!syncStatus.isOnline && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#FEF3C7] p-3 text-[13px] font-medium text-[#92400E]">
            <WifiOff className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>ขณะนี้ออฟไลน์อยู่ แสดงข้อมูลล่าสุดจากแคช และปิดการยกเลิกชั่วคราว</span>
          </div>
        )}

        {/* Tabs & Filters */}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F5F9F8] p-1.5 ring-1 ring-[#D4EDE3]">
            <button
              type="button"
              onClick={() => {
                setTab('upcoming');
                setStatusFilter('ALL');
              }}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-[13px] font-semibold tabular-nums ${
                tab === 'upcoming' ? 'bg-[#428D78] text-white' : 'text-[#64748B] hover:text-[#243B35]'
              }`}
            >
              คลาสที่จะมาถึง ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('history');
                setSelectedCancelIds([]);
              }}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-[13px] font-semibold tabular-nums ${
                tab === 'history' ? 'bg-[#428D78] text-white' : 'text-[#64748B] hover:text-[#243B35]'
              }`}
            >
              ประวัติ & ยกเลิกแล้ว ({bookings.length - upcomingCount})
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {tab === 'history' && (
              <select
                aria-label="กรองตามสถานะรายการจอง"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BookingStatus)}
                className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
              >
                <option value="ALL">ทุกสถานะ</option>
                <option value="BOOKED">เลยเวลาเริ่ม (BOOKED)</option>
                <option value="CANCELLED">ยกเลิกแล้ว</option>
                <option value="COMPLETED">มาเรียนแล้ว</option>
                <option value="ABSENT_PENDING">ขาดเรียนรอพิจารณา</option>
                <option value="ABSENT_REFUNDED">ขาดเรียนคืนเครดิต</option>
                <option value="ABSENT_FORFEITED">ขาดเรียนไม่คืนเครดิต</option>
              </select>
            )}

            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาชื่อคลาส ชื่อเล่นเด็ก..."
              ariaLabel="ค้นหารายการจอง"
            />
          </div>
        </div>

        {/* Multi-child Cancellation Bar */}
        {selectedTargets.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FEE2E2]/70 p-3.5 ring-1 ring-[#FECACA]">
            <p className="text-[13px] font-semibold text-[#991B1B] tabular-nums">
              เลือกยกเลิก {selectedTargets.length} รายการในคลาส "{selectedTargets[0].classSnapshot.className}"
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCancelIds([])}
                className="min-h-[40px] rounded-xl bg-white px-3.5 text-[13px] font-semibold text-[#64748B] ring-1 ring-[#CBD5E1]"
              >
                ล้างการเลือก
              </button>
              <button
                type="button"
                disabled={!syncStatus.isOnline}
                onClick={() => openCancelDialog(selectedTargets)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 text-[13px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                <CalendarX2 className="h-4 w-4" aria-hidden="true" />
                <span>ยกเลิกกลุ่ม ({selectedTargets.length} คน)</span>
              </button>
            </div>
          </div>
        )}

        {/* Booking Cards */}
        <div className="mt-5 space-y-3">
          {filteredBookings.length === 0 ? (
            <EmptyState
              title={
                tab === 'upcoming'
                  ? 'ยังไม่มีคลาสที่กำลังจะมาถึง'
                  : 'ยังไม่มีประวัติการจองในเงื่อนไขนี้'
              }
              description={
                tab === 'upcoming'
                  ? 'เลือกดูตารางคลาสเปิดรับเพื่อจองให้เด็กในความดูแลของคุณได้ทันที'
                  : 'เมื่อมีการเข้าเรียนหรือยกเลิกคลาส ประวัติจะแสดงที่นี่และไม่ถูกเขียนทับเมื่อจองซ้ำ'
              }
              actionLabel="ไปหน้าตารางคลาสเปิดรับ"
              onAction={() => navigate('/parent/classes')}
            />
          ) : (
            filteredBookings.map((bk) => {
              const badge = mapBookingStatusBadge(bk.status);
              const cancellable = canParentCancelBooking(bk, now);
              const isChecked = selectedCancelIds.includes(bk.bookingId);

              return (
                <article
                  key={bk.bookingId}
                  className={`flex flex-col justify-between gap-4 rounded-2xl p-4 ring-1 transition-colors sm:flex-row sm:items-center ${
                    isChecked
                      ? 'bg-[#FEF2F2] ring-[#FECACA]'
                      : 'bg-[#F5F9F8] ring-[#D4EDE3]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {cancellable ? (
                      <button
                        type="button"
                        aria-label={`เลือกรายการ ${bk.childSnapshot.nickname} เพื่อยกเลิกกลุ่ม`}
                        aria-pressed={isChecked}
                        onClick={() => toggleSelectForCancel(bk)}
                        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#428D78] shadow-xs ring-1 ring-[#D4EDE3]"
                      >
                        {isChecked ? (
                          <CheckSquare className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
                        ) : (
                          <Square className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#428D78] shadow-xs">
                        <Clock className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-[17px] font-bold text-[#243B35]">
                          {bk.classSnapshot.className}
                        </h3>
                        <StatusBadge status={badge.status} customLabel={badge.label} />
                      </div>

                      <p className="mt-1 text-[14px] text-[#243B35]">
                        ผู้เรียน: <strong>{bk.childSnapshot.nickname}</strong> ({bk.childSnapshot.firstName}{' '}
                        {bk.childSnapshot.lastName}) · ตะกร้า {bk.allocation.courseName}
                      </p>

                      <p className="mt-0.5 text-[13px] text-[#64748B] tabular-nums">
                        {formatThaiDate(bk.classSnapshot.startAt, eraFormat)} ·{' '}
                        {formatThaiTimeRange(bk.classSnapshot.startAt, bk.classSnapshot.endAt)} ·{' '}
                        {bk.classSnapshot.instructor} ({bk.classSnapshot.location})
                      </p>

                      <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                        bookingId: {bk.bookingId}
                        {bk.cancelledAt
                          ? ` · ยกเลิกเมื่อ ${formatThaiDateTime(bk.cancelledAt, eraFormat)}`
                          : ''}
                        {bk.cancellationReason ? ` · เหตุผล: ${bk.cancellationReason}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {cancellable ? (
                      <button
                        type="button"
                        disabled={!syncStatus.isOnline}
                        onClick={() => openCancelDialog([bk])}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-[13px] font-semibold text-[#DC2626] ring-1 ring-[#FECACA] hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CalendarX2 className="h-4 w-4" aria-hidden="true" />
                        <span>ยกเลิกก่อนเริ่ม</span>
                      </button>
                    ) : bk.status === 'CANCELLED' ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/parent/classes/${bk.classId}`)}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]"
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>จองรอบนี้ใหม่</span>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {cancelDialogBookings.length > 0 && (
        <CancellationDialog
          open={cancelDialogBookings.length > 0}
          onClose={() => !cancelSubmitting && setCancelDialogBookings([])}
          bookings={cancelDialogBookings}
          classNameLabel={cancelDialogBookings[0].classSnapshot.className}
          classStartAt={cancelDialogBookings[0].classSnapshot.startAt}
          classEndAt={cancelDialogBookings[0].classSnapshot.endAt}
          eraFormat={eraFormat}
          submitting={cancelSubmitting}
          errorMsg={cancelError}
          isOnline={syncStatus.isOnline}
          onConfirm={(reason) => void handleConfirmCancel(reason)}
        />
      )}
    </div>
  );
}
