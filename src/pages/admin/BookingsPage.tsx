import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarX2,
  ClipboardCheck,
  Eye,
  WifiOff,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CancellationDialog } from '../../components/booking/CancellationDialog';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge, type StatusType } from '../../components/common/StatusBadge';
import {
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingSkeleton,
  Modal,
  Pagination,
} from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { cancelBookings, createBookingOperationId } from '../../services/bookingService';
import { listClasses } from '../../services/classService';
import type { BookingRecord, BookingStatus } from '../../types/booking';
import type { ClassScheduleRecord } from '../../types/masterData';
import { canParentCancelBooking } from '../../utils/bookingValidation';
import { formatThaiDate, formatThaiDateTime, formatThaiTimeRange } from '../../utils/dateTime';

const PAGE_SIZE = 15;

function mapBookingBadge(status: BookingStatus): { status: StatusType; label: string } {
  switch (status) {
    case 'BOOKED':
      return { status: 'Booked', label: 'BOOKED' };
    case 'COMPLETED':
      return { status: 'Completed', label: 'COMPLETED' };
    case 'CANCELLED':
      return { status: 'Cancelled', label: 'CANCELLED' };
    case 'ABSENT_PENDING':
      return { status: 'PendingReview', label: 'ABSENT_PENDING' };
    case 'ABSENT_REFUNDED':
      return { status: 'Refunded', label: 'ABSENT_REFUNDED' };
    case 'ABSENT_FORFEITED':
      return { status: 'NoRefund', label: 'ABSENT_FORFEITED' };
  }
}

export function BookingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();
  const { eraFormat, pushToast } = usePrototypeApp();

  const initialClassId = searchParams.get('classId') ?? 'ALL';

  const { bookings, loading, error, syncStatus } = useBookings({ limitCount: 250 });
  const [classes, setClasses] = useState<ClassScheduleRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [classFilter, setClassFilter] = useState<string>(initialClassId);
  const [page, setPage] = useState(1);

  const [detailBooking, setDetailBooking] = useState<BookingRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelOpId, setCancelOpId] = useState<string>('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    listClasses({ limitCount: 200 })
      .then(setClasses)
      .catch(() => {
        // Non-fatal; bookings still render using classSnapshot
      });
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (classFilter !== 'ALL' && b.classId !== classFilter) return false;
      if (!q) return true;
      return `${b.bookingId} ${b.parentId} ${b.childSnapshot.nickname} ${b.childSnapshot.firstName} ${b.childSnapshot.lastName} ${b.classSnapshot.className} ${b.allocation.courseName}`
        .toLowerCase()
        .includes(q);
    });
  }, [bookings, statusFilter, classFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, classFilter]);

  const now = new Date();
  const bookedCount = bookings.filter((b) => b.status === 'BOOKED').length;
  const cancelledCount = bookings.filter((b) => b.status === 'CANCELLED').length;

  const openAdminCancel = (bk: BookingRecord) => {
    setCancelTarget(bk);
    setCancelOpId(createBookingOperationId('op_admcan'));
    setCancelError(null);
  };

  const handleConfirmAdminCancel = async (reason: string) => {
    if (!profile || !cancelTarget) return;
    setCancelSubmitting(true);
    setCancelError(null);
    try {
      const res = await cancelBookings(
        {
          uid: profile.uid,
          role: 'admin',
        },
        {
          parentId: cancelTarget.parentId,
          classId: cancelTarget.classId,
          bookingIds: [cancelTarget.bookingId],
          reason,
        },
        cancelOpId
      );

      if (!res.ok || !res.data) {
        setCancelError(res.error ?? 'ไม่สามารถยกเลิกรายการจองได้');
        return;
      }

      setCancelTarget(null);
      pushToast({
        tone: 'success',
        title: 'ยกเลิกรายการจองแล้ว',
        description: `คืนสิทธิ์เครดิตเข้าตะกร้าต้นทางเรียบร้อย`,
      });
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
    } finally {
      setCancelSubmitting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) {
    return (
      <ErrorState
        variant={!syncStatus.isOnline ? 'offline' : 'error'}
        title="โหลดรายการจองทั้งหมดไม่สำเร็จ"
        description={error}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รายการจองคลาสทั้งหมดในระบบ ({filtered.length})
            </h2>
            <p className="text-[13px] text-[#64748B] tabular-nums">
              ซิงก์เรียลไทม์จากคอลเลกชัน bookings · จองอยู่ (BOOKED): {bookedCount} · ยกเลิกแล้ว: {cancelledCount}
            </p>
          </div>
        </div>

        {!syncStatus.isOnline && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#FEF3C7] p-3 text-[13px] font-medium text-[#92400E]">
            <WifiOff className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>ขณะนี้ออฟไลน์อยู่ แสดงข้อมูลจากแคชล่าสุดและปิดการยกเลิกชั่วคราว</span>
          </div>
        )}

        <div className="mt-4 space-y-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหา bookingId, ชื่อเด็ก, parentId, ชื่อคลาส หรือแพ็กเกจ..."
            ariaLabel="ค้นหารายการจองทั้งหมด"
          />

          <FilterPanel>
            <select
              aria-label="กรองตามคลาสเรียน"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[40px] max-w-xs rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ทุกคลาสเรียน</option>
              {classes.map((c) => (
                <option key={c.classId} value={c.classId}>
                  {c.className} ({formatThaiDate(c.startAt, eraFormat)})
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามสถานะรายการจอง"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BookingStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ทุกสถานะ</option>
              <option value="BOOKED">BOOKED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="ABSENT_PENDING">ABSENT_PENDING</option>
              <option value="ABSENT_REFUNDED">ABSENT_REFUNDED</option>
              <option value="ABSENT_FORFEITED">ABSENT_FORFEITED</option>
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5">
          {pageItems.length === 0 ? (
            <EmptyState
              title="ไม่พบรายการจองในเงื่อนไขที่เลือก"
              description="เมื่อผู้ปกครองจองคลาสเรียน รายการทั้งหมดจะปรากฏที่นี่แบบเรียลไทม์"
              actionLabel="ล้างตัวกรอง"
              onAction={() => {
                setSearch('');
                setStatusFilter('ALL');
                setClassFilter('ALL');
              }}
            />
          ) : (
            <DataTable
              rowKey={(r) => r.bookingId}
              rows={pageItems}
              columns={[
                {
                  key: 'child',
                  header: 'ผู้เรียน / ผู้ปกครอง',
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-[#243B35]">
                        {r.childSnapshot.nickname} ({r.childSnapshot.firstName}{' '}
                        {r.childSnapshot.lastName})
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        parent: {r.parentId} · {r.bookingId}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'class',
                  header: 'รอบคลาส & เวลา',
                  render: (r) => (
                    <div className="tabular-nums">
                      <p className="font-medium text-[#243B35]">{r.classSnapshot.className}</p>
                      <p className="text-[12px] text-[#64748B]">
                        {formatThaiDate(r.classSnapshot.startAt, eraFormat)} ·{' '}
                        {formatThaiTimeRange(r.classSnapshot.startAt, r.classSnapshot.endAt)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'basket',
                  header: 'ตะกร้าเครดิต',
                  render: (r) => (
                    <div>
                      <p className="font-medium text-[#24594B]">{r.allocation.courseName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">{r.allocation.basketId}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'สถานะ',
                  render: (r) => {
                    const badge = mapBookingBadge(r.status);
                    return <StatusBadge status={badge.status} customLabel={badge.label} />;
                  },
                },
                {
                  key: 'actions',
                  header: 'จัดการ',
                  align: 'right',
                  render: (r) => (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailBooking(r)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F9F8] px-2.5 text-[12px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>รายละเอียด</span>
                      </button>

                      {canParentCancelBooking(r, now) && (
                        <button
                          type="button"
                          disabled={!syncStatus.isOnline}
                          onClick={() => openAdminCancel(r)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-2.5 text-[12px] font-semibold text-[#DC2626] disabled:opacity-50"
                        >
                          <CalendarX2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ยกเลิก</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => navigate(`/admin/attendance/${r.classId}`)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#DCE8F8] px-2.5 text-[12px] font-semibold text-[#29528A]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Roster</span>
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}

          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </section>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title="รายละเอียดรายการจองคลาส"
        subtitle={detailBooking?.bookingId}
        maxWidthClass="max-w-lg"
      >
        {detailBooking && (
          <div className="space-y-3 text-[13px] text-[#243B35]">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
              <p className="font-semibold text-[#24594B]">{detailBooking.classSnapshot.className}</p>
              <p className="mt-1 tabular-nums">
                เวลาเรียน: {formatThaiDate(detailBooking.classSnapshot.startAt, eraFormat)} ·{' '}
                {formatThaiTimeRange(
                  detailBooking.classSnapshot.startAt,
                  detailBooking.classSnapshot.endAt
                )}
              </p>
              <p className="mt-1">
                ผู้เรียน: {detailBooking.childSnapshot.nickname} ({detailBooking.childSnapshot.firstName}{' '}
                {detailBooking.childSnapshot.lastName})
              </p>
              <p className="mt-1">
                ตะกร้าเครดิต: {detailBooking.allocation.courseName} (หมดอายุ{' '}
                {formatThaiDate(detailBooking.allocation.expiresAt, eraFormat)})
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                groupId: {detailBooking.groupId}
              </p>
              <p className="font-mono text-[11px] text-[#64748B]">
                operationId: {detailBooking.operationId}
              </p>
              <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                จองเมื่อ: {formatThaiDateTime(detailBooking.bookedAt, eraFormat)}
              </p>
              {detailBooking.cancelledAt && (
                <p className="mt-1 text-[12px] text-[#DC2626] tabular-nums">
                  ยกเลิกเมื่อ: {formatThaiDateTime(detailBooking.cancelledAt, eraFormat)} ·{' '}
                  {detailBooking.cancellationReason}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {cancelTarget && (
        <CancellationDialog
          open={Boolean(cancelTarget)}
          onClose={() => !cancelSubmitting && setCancelTarget(null)}
          bookings={[cancelTarget]}
          classNameLabel={cancelTarget.classSnapshot.className}
          classStartAt={cancelTarget.classSnapshot.startAt}
          classEndAt={cancelTarget.classSnapshot.endAt}
          eraFormat={eraFormat}
          submitting={cancelSubmitting}
          errorMsg={cancelError}
          isOnline={syncStatus.isOnline}
          onConfirm={(reason) => void handleConfirmAdminCancel(reason)}
        />
      )}
    </div>
  );
}
