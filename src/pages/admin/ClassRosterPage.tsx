import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { AbsenceResolutionDialog } from '../../components/attendance/AbsenceResolutionDialog';
import { RosterCard } from '../../components/attendance/RosterCard';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useClassRoster } from '../../hooks/useClassRoster';
import {
  checkIn,
  createAttendanceOperationId,
  markAbsent,
} from '../../services/attendanceService';
import { completeClass } from '../../services/classService';
import { listParents } from '../../services/parentService';
import type { AbsenceDecision, AttendanceTransitionResult } from '../../types/attendance';
import type { ParentDoc } from '../../types/auth';
import type { BookingRecord, BookingStatus } from '../../types/booking';
import { validateClassCloseReadiness } from '../../utils/attendanceValidation';
import { formatThaiDate, formatThaiDateTime, formatThaiTimeRange } from '../../utils/dateTime';

type RosterFilterStatus =
  | 'ALL'
  | 'BOOKED'
  | 'COMPLETED'
  | 'ABSENT_ALL'
  | 'CANCELLED';

export function ClassRosterPage() {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const { gymClass, roster, syncStatus, loading, error } = useClassRoster(classId);

  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RosterFilterStatus>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'STATUS'>('NAME');
  const [pendingBookingId, setPendingBookingId] = useState<string | null>(null);
  const [resolveTarget, setResolveTarget] = useState<BookingRecord | null>(null);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);

  // Stable operationId cache per (bookingId + action) until that specific action succeeds
  const pendingOpIdsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    void listParents(250)
      .then(setParents)
      .catch(() => setParents([]));
  }, []);

  const parentMap = useMemo(() => {
    const map = new Map<string, ParentDoc>();
    for (const p of parents) map.set(p.parentId, p);
    return map;
  }, [parents]);

  const counts = useMemo(() => {
    let booked = 0;
    let completed = 0;
    let absent = 0;
    let cancelled = 0;
    for (const b of roster) {
      if (b.status === 'BOOKED') booked += 1;
      else if (b.status === 'COMPLETED') completed += 1;
      else if (b.status === 'CANCELLED') cancelled += 1;
      else absent += 1;
    }
    return {
      total: roster.length,
      booked,
      completed,
      absent,
      cancelled,
    };
  }, [roster]);

  const closeReadiness = useMemo(() => validateClassCloseReadiness(roster), [roster]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roster.filter((b) => {
      if (statusFilter === 'BOOKED' && b.status !== 'BOOKED') return false;
      if (statusFilter === 'COMPLETED' && b.status !== 'COMPLETED') return false;
      if (statusFilter === 'CANCELLED' && b.status !== 'CANCELLED') return false;
      if (
        statusFilter === 'ABSENT_ALL' &&
        b.status !== 'ABSENT_PENDING' &&
        b.status !== 'ABSENT_REFUNDED' &&
        b.status !== 'ABSENT_FORFEITED'
      ) {
        return false;
      }

      if (!q) return true;
      const parentName = parentMap.get(b.parentId)?.fullName ?? '';
      return `${b.childSnapshot.nickname} ${b.childSnapshot.firstName} ${b.childSnapshot.lastName} ${parentName} ${b.bookingId}`
        .toLowerCase()
        .includes(q);
    });

    if (sortBy === 'STATUS') {
      const order: Record<BookingStatus, number> = {
        BOOKED: 0,
        ABSENT_PENDING: 1,
        COMPLETED: 2,
        ABSENT_REFUNDED: 3,
        ABSENT_FORFEITED: 4,
        CANCELLED: 5,
      };
      return [...list].sort((a, b) => order[a.status] - order[b.status]);
    }
    return list;
  }, [roster, statusFilter, search, parentMap, sortBy]);

  const getOrCreateOpId = (bookingId: string, action: 'CHECK_IN' | 'MARK_ABSENT') => {
    const key = `${bookingId}:${action}`;
    let opId = pendingOpIdsRef.current.get(key);
    if (!opId) {
      opId = createAttendanceOperationId(action === 'CHECK_IN' ? 'op_chk' : 'op_abs');
      pendingOpIdsRef.current.set(key, opId);
    }
    return { key, opId };
  };

  const handleCheckIn = async (booking: BookingRecord) => {
    if (!profile) return;
    if (syncStatus.isOnline === false) {
      pushToast({
        tone: 'error',
        title: 'ขณะนี้ออฟไลน์อยู่',
        description: 'ไม่สามารถเช็คชื่อและตัดเครดิตได้จนกว่าจะเชื่อมต่อเครือข่าย',
      });
      return;
    }

    const { key, opId } = getOrCreateOpId(booking.bookingId, 'CHECK_IN');
    setPendingBookingId(booking.bookingId);
    try {
      const res = await checkIn({ uid: profile.uid, role: 'admin' }, booking.bookingId, opId);
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'เช็คชื่อไม่สำเร็จ',
          description: res.error ?? 'กรุณาตรวจสอบสถานะล่าสุด',
        });
        if (res.conflict) pendingOpIdsRef.current.delete(key);
        return;
      }
      pendingOpIdsRef.current.delete(key);
      pushToast({
        tone: 'success',
        title: `เช็คชื่อ ${booking.childSnapshot.nickname} สำเร็จ`,
        description: res.data?.idempotentReplay
          ? 'รายการนี้ถูกบันทึกแล้ว (Idempotent — ไม่ตัดเครดิตซ้ำ)'
          : 'ย้ายเครดิต reserved -1 → consumed +1 เรียบร้อย',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'เกิดข้อผิดพลาดระหว่างเช็คชื่อ',
        description: err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setPendingBookingId(null);
    }
  };

  const handleMarkAbsent = async (booking: BookingRecord) => {
    if (!profile) return;
    if (syncStatus.isOnline === false) {
      pushToast({
        tone: 'error',
        title: 'ขณะนี้ออฟไลน์อยู่',
        description: 'ไม่สามารถบันทึกสถานะขาดเรียนได้จนกว่าจะเชื่อมต่อเครือข่าย',
      });
      return;
    }

    const { key, opId } = getOrCreateOpId(booking.bookingId, 'MARK_ABSENT');
    setPendingBookingId(booking.bookingId);
    try {
      const res = await markAbsent({ uid: profile.uid, role: 'admin' }, booking.bookingId, opId);
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'บันทึกขาดเรียนไม่สำเร็จ',
          description: res.error ?? 'กรุณาตรวจสอบสถานะล่าสุด',
        });
        if (res.conflict) pendingOpIdsRef.current.delete(key);
        return;
      }
      pendingOpIdsRef.current.delete(key);
      pushToast({
        tone: 'warning',
        title: `บันทึกขาดเรียน ${booking.childSnapshot.nickname} แล้ว`,
        description: 'สถานะเป็น ABSENT_PENDING (เครดิตยังไม่เปลี่ยน รอ Admin พิจารณาในหน้าขาดเรียน)',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'เกิดข้อผิดพลาดระหว่างบันทึกขาดเรียน',
        description: err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setPendingBookingId(null);
    }
  };

  const handleResolvedInModal = (result: AttendanceTransitionResult, decision: AbsenceDecision) => {
    setResolveTarget(null);
    pushToast({
      tone: 'success',
      title:
        decision === 'REFUND'
          ? `คืนเครดิตให้ ${result.booking.childSnapshot.nickname} แล้ว`
          : `บันทึกไม่คืนเครดิต ${result.booking.childSnapshot.nickname} แล้ว`,
      description:
        decision === 'REFUND'
          ? `เหตุผล: ${result.booking.resolutionReason ?? ''}`
          : 'บันทึก NO_SHOW_FORFEIT ใน Ledger แยกจาก CHECK_IN เรียบร้อย',
    });
  };

  const handleCompleteClass = async () => {
    if (!profile || !gymClass) return;
    setConfirmCompleteOpen(false);
    const res = await completeClass(
      { uid: profile.uid, role: 'admin' },
      gymClass.classId,
      'เช็คชื่อและจัดประเภทผู้เรียนครบทุกคนแล้ว'
    );
    if (!res.ok) {
      pushToast({
        tone: 'error',
        title: 'ยังไม่สามารถปิดคลาสได้',
        description: res.error,
      });
      return;
    }
    pushToast({
      tone: 'success',
      title: 'ปิดจบคลาส (COMPLETED) แล้ว',
      description:
        closeReadiness.pendingAbsenceCount > 0
          ? `ยังมี ${closeReadiness.pendingAbsenceCount} รายการในคิวพิจารณาขาดเรียน`
          : gymClass.className,
    });
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error || !gymClass) {
    return (
      <ErrorState
        variant="error"
        title="โหลด Roster คลาสไม่สำเร็จ"
        description={error ?? 'ไม่พบรอบคลาสที่ระบุ'}
        onRetry={() => navigate('/admin/attendance')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Sticky Class Header */}
      <section className="clay-card sticky top-2 z-20 rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => navigate('/admin/attendance')}
              className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#24594B] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>กลับหน้าเลือกคลาส</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[20px] font-bold text-[#243B35]">
                {gymClass.className}
              </h2>
              <StatusBadge
                status={
                  gymClass.status === 'CANCELLED'
                    ? 'Cancelled'
                    : gymClass.status === 'COMPLETED'
                      ? 'Completed'
                      : gymClass.status === 'CLOSED'
                        ? 'Closed'
                        : 'Open'
                }
                customLabel={gymClass.status}
              />
            </div>
            <p className="mt-1 text-[13px] text-[#64748B] tabular-nums">
              {formatThaiDate(gymClass.startAt, eraFormat)} ·{' '}
              {formatThaiTimeRange(gymClass.startAt, gymClass.endAt)} · โค้ช{' '}
              {gymClass.instructor} · {gymClass.location} · จอง {gymClass.bookedCount}/
              {gymClass.maxCapacity}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold ${
                !syncStatus.isOnline
                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                  : syncStatus.fromCache || syncStatus.hasPendingWrites
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#DCFCE7] text-[#166534]'
              }`}
            >
              {syncStatus.isOnline ? (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {!syncStatus.isOnline
                  ? 'ออฟไลน์ (งดเช็คชื่อ)'
                  : syncStatus.hasPendingWrites
                    ? 'กำลังบันทึก...'
                    : syncStatus.lastSyncedAt
                      ? `ซิงก์ล่าสุด ${formatThaiDateTime(syncStatus.lastSyncedAt, eraFormat)}`
                      : 'เชื่อมต่อแล้ว'}
              </span>
            </span>

            {gymClass.status !== 'COMPLETED' && gymClass.status !== 'CANCELLED' && (
              <button
                type="button"
                disabled={!closeReadiness.canClose}
                title={
                  closeReadiness.canClose
                    ? 'ปิดจบคลาสเมื่อจัดประเภท BOOKED ครบทุกคนแล้ว'
                    : closeReadiness.error
                }
                onClick={() => setConfirmCompleteOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#24594B] px-3.5 text-[13px] font-semibold text-white hover:bg-[#1C473C] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ปิดจบคลาส</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Counters */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-2xl bg-[#F5F9F8] px-3 py-2 text-center ring-1 ring-[#D4EDE3]">
            <span className="text-[11px] font-semibold text-[#64748B]">ทั้งหมด</span>
            <p className="font-display text-[18px] font-bold text-[#243B35] tabular-nums">
              {counts.total}
            </p>
          </div>
          <div className="rounded-2xl bg-[#D4EDE3]/60 px-3 py-2 text-center ring-1 ring-[#A7D7C5]">
            <span className="text-[11px] font-semibold text-[#24594B]">รอเช็คชื่อ</span>
            <p className="font-display text-[18px] font-bold text-[#24594B] tabular-nums">
              {counts.booked}
            </p>
          </div>
          <div className="rounded-2xl bg-[#DCFCE7] px-3 py-2 text-center ring-1 ring-[#BBF7D0]">
            <span className="text-[11px] font-semibold text-[#166534]">มาเรียน</span>
            <p className="font-display text-[18px] font-bold text-[#16A34A] tabular-nums">
              {counts.completed}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FEE2E2]/80 px-3 py-2 text-center ring-1 ring-[#FECACA]">
            <span className="text-[11px] font-semibold text-[#991B1B]">ขาดเรียน</span>
            <p className="font-display text-[18px] font-bold text-[#DC2626] tabular-nums">
              {counts.absent}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl bg-[#E2E8F0]/70 px-3 py-2 text-center ring-1 ring-[#CBD5E1] sm:col-span-1">
            <span className="text-[11px] font-semibold text-[#475569]">ยกเลิกจอง</span>
            <p className="font-display text-[18px] font-bold text-[#475569] tabular-nums">
              {counts.cancelled}
            </p>
          </div>
        </div>

        {!closeReadiness.canClose && gymClass.status !== 'CANCELLED' && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#FEF3C7] px-3.5 py-2 text-[12px] text-[#92400E]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>{closeReadiness.error}</span>
          </div>
        )}
      </section>

      {/* Search & Filter */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาชื่อเล่น ชื่อเด็ก ผู้ปกครอง หรือรหัสจอง..."
              ariaLabel="ค้นหารายชื่อเด็กใน Roster"
            />
          </div>

          <select
            aria-label="จัดเรียงรายชื่อ"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'NAME' | 'STATUS')}
            className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-3.5 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="NAME">เรียงตามชื่อเล่น</option>
            <option value="STATUS">เรียงตามสถานะ (รอเช็คชื่อขึ้นก่อน)</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              { value: 'ALL', label: `ทั้งหมด (${counts.total})` },
              { value: 'BOOKED', label: `รอเช็คชื่อ (${counts.booked})` },
              { value: 'COMPLETED', label: `มาเรียน (${counts.completed})` },
              { value: 'ABSENT_ALL', label: `ขาดเรียน (${counts.absent})` },
              { value: 'CANCELLED', label: `ยกเลิก (${counts.cancelled})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setStatusFilter(chip.value)}
              className={`min-h-[40px] rounded-2xl px-3.5 text-[13px] font-semibold transition-colors ${
                statusFilter === chip.value
                  ? 'bg-[#428D78] text-white'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#E9F2EE]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {gymClass.status === 'CANCELLED' && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#FEE2E2] p-3.5 text-[13px] font-medium text-[#991B1B]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>รอบคลาสนี้ถูกยกเลิกแล้ว ไม่สามารถเช็คชื่อหรือบันทึกขาดเรียนได้</span>
          </div>
        )}

        <div className="mt-5 space-y-3">
          {filteredRoster.length === 0 ? (
            <EmptyState
              title="ไม่พบรายชื่อเด็กใน Roster"
              description={
                roster.length === 0
                  ? 'หากมีเด็กมาหน้าคลาสโดยยังไม่มีรายการจอง กรุณาให้ผู้ปกครองจองผ่านระบบจองคลาสก่อน (ห้าม Walk-in ข้ามเครดิต/ความจุ)'
                  : 'ลองล้างตัวกรองสถานะหรือคำค้นหา'
              }
              actionLabel={roster.length === 0 ? 'ไปหน้ารายการจอง' : 'แสดงทั้งหมด'}
              onAction={() => {
                if (roster.length === 0) navigate('/admin/bookings');
                else {
                  setSearch('');
                  setStatusFilter('ALL');
                }
              }}
            />
          ) : (
            filteredRoster.map((booking) => {
              const parent = parentMap.get(booking.parentId);
              const parentLabel = parent
                ? `${parent.fullName}${parent.organizationName ? ` (${parent.organizationName})` : ''}`
                : booking.parentId;
              return (
                <RosterCard
                  key={booking.bookingId}
                  booking={booking}
                  parentLabel={parentLabel}
                  classStatus={gymClass.status}
                  pendingBookingId={pendingBookingId}
                  isOffline={!syncStatus.isOnline}
                  eraFormat={eraFormat}
                  onCheckIn={(b) => void handleCheckIn(b)}
                  onMarkAbsent={(b) => void handleMarkAbsent(b)}
                  onOpenResolve={(b) => setResolveTarget(b)}
                />
              );
            })
          )}
        </div>

        <div className="mt-5 flex items-start gap-2 rounded-2xl bg-[#DCE8F8]/60 p-3.5 text-[12px] text-[#243B35]">
          <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#29528A]" aria-hidden="true" />
          <span>
            <strong>การแก้ไขรายการที่บันทึกผิด:</strong> สถานะสิ้นสุด (มาเรียนแล้ว / คืนเครดิตแล้ว / ไม่คืนเครดิต / ยกเลิก) ถูกล็อกไม่ให้แก้ไขตรงผ่านฟอร์มทั่วไป เพื่อรักษาสมดุลเครดิตและ Ledger กรณีเช็คชื่อผิดกรุณานำเรื่องเข้าอนุมัติ Compensating Workflow กับผู้ดูแลระบบ
          </span>
        </div>
      </section>

      {profile && (
        <AbsenceResolutionDialog
          booking={resolveTarget}
          parentLabel={
            resolveTarget ? (parentMap.get(resolveTarget.parentId)?.fullName ?? resolveTarget.parentId) : ''
          }
          actor={{ uid: profile.uid, role: 'admin' }}
          eraFormat={eraFormat}
          onClose={() => setResolveTarget(null)}
          onResolved={handleResolvedInModal}
        />
      )}

      <ConfirmationDialog
        open={confirmCompleteOpen}
        title="ยืนยันปิดจบคลาสเรียน (COMPLETED)?"
        description={`รายการรอเช็คชื่อ (BOOKED) ทั้งหมดถูกจัดประเภทครบแล้ว${
          closeReadiness.pendingAbsenceCount > 0
            ? ` (ยังมี ${closeReadiness.pendingAbsenceCount} รายการในคิวพิจารณาขาดเรียนซึ่งสามารถพิจารณาภายหลังได้)`
            : ''
        } ต้องการเปลี่ยนสถานะคลาสเป็น COMPLETED ใช่หรือไม่?`}
        confirmLabel="ยืนยันปิดจบคลาส"
        onConfirm={() => void handleCompleteClass()}
        onCancel={() => setConfirmCompleteOpen(false)}
      />
    </div>
  );
}

export { CheckCircle2 };
