import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, RefreshCw, Users, Wallet, Wifi, WifiOff } from 'lucide-react';
import { AttendanceStatusBadge } from '../../components/attendance/AttendanceStatusBadge';
import { EmptyState, ErrorState, FilterPanel, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { listChildren } from '../../services/childService';
import type { ChildRecord } from '../../types/masterData';
import { formatThaiDate, formatThaiDateTime, formatThaiTimeRange } from '../../utils/dateTime';
import { isIsoInBangkokDateRange } from '../../utils/reportMath';

export function AttendancePage() {
  const { parentRecord } = useAuth();
  const { eraFormat } = usePrototypeApp();
  const parentId = parentRecord?.parentId;

  const { bookings, loading, error, syncStatus } = useBookings({
    parentId,
    enabled: Boolean(parentId),
    limitCount: 250,
  });

  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!parentId) return;
    void listChildren({ parentId })
      .then(setChildren)
      .catch(() => setChildren([]));
  }, [parentId]);

  const filtered = useMemo(() => {
    return bookings
      .filter((b) => {
        if (selectedChildId !== 'ALL' && b.childId !== selectedChildId) return false;
        if (startDate || endDate) {
          return isIsoInBangkokDateRange(b.classSnapshot.startAt, startDate, endDate);
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.classSnapshot.startAt).getTime() - new Date(a.classSnapshot.startAt).getTime()
      );
  }, [bookings, selectedChildId, startDate, endDate]);

  const summary = useMemo(() => {
    let completed = 0;
    let booked = 0;
    let absentPending = 0;
    let absentRefunded = 0;
    let absentForfeited = 0;
    for (const b of filtered) {
      if (b.status === 'COMPLETED') completed += 1;
      else if (b.status === 'BOOKED') booked += 1;
      else if (b.status === 'ABSENT_PENDING') absentPending += 1;
      else if (b.status === 'ABSENT_REFUNDED') absentRefunded += 1;
      else if (b.status === 'ABSENT_FORFEITED') absentForfeited += 1;
    }
    return { completed, booked, absentPending, absentRefunded, absentForfeited };
  }, [filtered]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดประวัติการเข้าเรียนไม่สำเร็จ"
        description={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              ประวัติการเข้าเรียนของเด็กในความดูแล
            </h2>
            <p className="text-[13px] text-[#64748B]">
              แสดงเฉพาะข้อมูลเด็กในบัญชีของคุณ · อัปเดตเรียลไทม์เมื่อแอดมินเช็คชื่อหรือพิจารณาคืนเครดิต
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold ${
              syncStatus.isOnline ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FEE2E2] text-[#991B1B]'
            }`}
          >
            {syncStatus.isOnline ? (
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{syncStatus.isOnline ? 'ซิงก์เรียลไทม์' : 'ออฟไลน์'}</span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-[#DCFCE7] p-3 text-center">
            <span className="text-[11px] font-semibold text-[#166534]">มาเรียนแล้ว</span>
            <p className="font-display text-[22px] font-bold text-[#16A34A] tabular-nums">
              {summary.completed}
            </p>
          </div>
          <div className="rounded-2xl bg-[#D4EDE3] p-3 text-center">
            <span className="text-[11px] font-semibold text-[#24594B]">รอเข้าเรียน</span>
            <p className="font-display text-[22px] font-bold text-[#24594B] tabular-nums">
              {summary.booked}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FEF3C7] p-3 text-center">
            <span className="text-[11px] font-semibold text-[#92400E]">ขาด · รอพิจารณา</span>
            <p className="font-display text-[22px] font-bold text-[#D97706] tabular-nums">
              {summary.absentPending}
            </p>
          </div>
          <div className="rounded-2xl bg-[#DCE8F8] p-3 text-center">
            <span className="text-[11px] font-semibold text-[#29528A]">ขาด · คืน / ไม่คืน</span>
            <p className="font-display text-[22px] font-bold text-[#29528A] tabular-nums">
              {summary.absentRefunded} / {summary.absentForfeited}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <FilterPanel>
            <select
              aria-label="เลือกดูตามชื่อเด็ก"
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">เด็กทุกคนในบัญชี ({children.length})</option>
              {children.map((c) => (
                <option key={c.childId} value={c.childId}>
                  {c.nickname} ({c.firstName})
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="ตั้งแต่วันเรียน"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            />

            <input
              type="date"
              aria-label="ถึงวันเรียน"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            />
          </FilterPanel>
        </div>

        <div className="mt-5 space-y-3">
          {filtered.length === 0 ? (
            <EmptyState
              title="ยังไม่มีประวัติการเข้าเรียนตามช่วงที่เลือก"
              description="เมื่อผู้ปกครองจองคลาสและเข้าเรียนหรือขาดเรียน ประวัติสถานะและเครดิตจะแสดงที่นี่"
            />
          ) : (
            filtered.map((item) => {
              const creditImpactText =
                item.status === 'COMPLETED'
                  ? 'ใช้ 1 เครดิตเข้าเรียนแล้ว (consumed +1)'
                  : item.status === 'BOOKED'
                    ? 'กันเครดิตไว้ 1 ครั้ง (reserved)'
                    : item.status === 'ABSENT_PENDING'
                      ? 'ขาดเรียน · รอแอดมินพิจารณาเครดิต'
                      : item.status === 'ABSENT_REFUNDED'
                        ? 'คืนเครดิตกลับตะกร้าต้นทางแล้ว'
                        : item.status === 'ABSENT_FORFEITED'
                          ? 'ขาดเรียน · ไม่คืนเครดิต (ตัดสิทธิ์)'
                          : 'ยกเลิกจองแล้ว';

              return (
                <article
                  key={item.bookingId}
                  className="rounded-[22px] bg-[#F5F9F8] p-4 ring-1 ring-[#D4EDE3] sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-[#EBE3F6] px-2.5 py-1 text-[12px] font-semibold text-[#4C1D95]">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {item.childSnapshot.nickname} ({item.childSnapshot.firstName})
                        </span>
                      </span>
                      <AttendanceStatusBadge status={item.status} />
                    </div>
                    <span className="flex items-center gap-1 text-[12px] font-semibold text-[#24594B]">
                      {item.status === 'COMPLETED' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                      ) : item.status === 'ABSENT_REFUNDED' ? (
                        <RefreshCw className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                      ) : (
                        <Wallet className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                      )}
                      <span>{creditImpactText}</span>
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-[17px] font-bold text-[#243B35]">
                    {item.classSnapshot.className}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#64748B] tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                    <span>
                      {formatThaiDate(item.classSnapshot.startAt, eraFormat)} ·{' '}
                      {formatThaiTimeRange(item.classSnapshot.startAt, item.classSnapshot.endAt)} ·
                      แพ็กเกจ {item.allocation.courseName}
                    </span>
                  </p>

                  {item.checkedInAt && (
                    <p className="mt-1 text-[12px] text-[#166534] tabular-nums">
                      เช็คชื่อเมื่อ {formatThaiDateTime(item.checkedInAt, eraFormat)}
                    </p>
                  )}
                  {item.resolutionReason && (
                    <p className="mt-1 text-[12px] text-[#24594B]">
                      เหตุผลพิจารณา: {item.resolutionReason}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
