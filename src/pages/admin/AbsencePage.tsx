import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { AbsenceResolutionDialog } from '../../components/attendance/AbsenceResolutionDialog';
import { AttendanceStatusBadge } from '../../components/attendance/AttendanceStatusBadge';
import { SearchBar } from '../../components/common/SearchBar';
import { EmptyState, ErrorState, FilterPanel, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { subscribePendingAbsences } from '../../services/attendanceService';
import { listBookings } from '../../services/bookingService';
import { listParents } from '../../services/parentService';
import type { AbsenceDecision, AttendanceTransitionResult } from '../../types/attendance';
import type { ParentDoc } from '../../types/auth';
import type { BookingRecord } from '../../types/booking';
import type { SnapshotSyncStatus } from '../../types/credit';
import { formatThaiDate, formatThaiDateTime, formatThaiTimeRange } from '../../utils/dateTime';

export function AbsencePage() {
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const [tab, setTab] = useState<'PENDING' | 'RESOLVED'>('PENDING');
  const [pendingList, setPendingList] = useState<BookingRecord[]>([]);
  const [resolvedList, setResolvedList] = useState<BookingRecord[]>([]);
  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [syncStatus, setSyncStatus] = useState<SnapshotSyncStatus>({
    fromCache: false,
    hasPendingWrites: false,
    lastSyncedAt: null,
    isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [parentFilter, setParentFilter] = useState<string>('ALL');
  const [resolveTarget, setResolveTarget] = useState<BookingRecord | null>(null);

  const loadResolvedAndParents = useCallback(async () => {
    try {
      const [parentDocs, refundedRes, forfeitedRes] = await Promise.all([
        listParents(250),
        listBookings({ status: 'ABSENT_REFUNDED', limitCount: 100 }),
        listBookings({ status: 'ABSENT_FORFEITED', limitCount: 100 }),
      ]);
      setParents(parentDocs);
      const merged = [...refundedRes.items, ...forfeitedRes.items].sort(
        (a, b) =>
          new Date(b.resolvedAt ?? b.updatedAt).getTime() -
          new Date(a.resolvedAt ?? a.updatedAt).getTime()
      );
      setResolvedList(merged);
    } catch {
      // Non-fatal fallback
    }
  }, []);

  useEffect(() => {
    void loadResolvedAndParents();
  }, [loadResolvedAndParents]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const unsub = subscribePendingAbsences(
      (items, status) => {
        setPendingList(items);
        setSyncStatus(status);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'ไม่สามารถโหลดคิวขาดเรียนได้');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const parentMap = useMemo(() => {
    const map = new Map<string, ParentDoc>();
    for (const p of parents) map.set(p.parentId, p);
    return map;
  }, [parents]);

  const activeSource = tab === 'PENDING' ? pendingList : resolvedList;

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    for (const b of activeSource) {
      if (b.classSnapshot.classDate) set.add(b.classSnapshot.classDate);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSource]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSource.filter((b) => {
      if (dateFilter !== 'ALL' && b.classSnapshot.classDate !== dateFilter) return false;
      if (parentFilter !== 'ALL' && b.parentId !== parentFilter) return false;
      if (!q) return true;
      const parentName = parentMap.get(b.parentId)?.fullName ?? '';
      return `${b.childSnapshot.nickname} ${b.childSnapshot.firstName} ${b.classSnapshot.className} ${parentName} ${b.resolutionReason ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeSource, dateFilter, parentFilter, search, parentMap]);

  const handleResolved = (result: AttendanceTransitionResult, decision: AbsenceDecision) => {
    setResolveTarget(null);
    void loadResolvedAndParents();
    pushToast({
      tone: 'success',
      title:
        decision === 'REFUND'
          ? `คืนเครดิตขาดเรียนให้ ${result.booking.childSnapshot.nickname} แล้ว`
          : `บันทึกไม่คืนเครดิต ${result.booking.childSnapshot.nickname} แล้ว`,
      description: `เหตุผล: ${result.booking.resolutionReason ?? ''} (ไม่เปิดที่นั่งย้อนหลัง)`,
    });
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลพิจารณาขาดเรียนไม่สำเร็จ"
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
              พิจารณาเครดิตกรณีขาดเรียน (Admin Absence Queue)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              ระบบไม่คืนเครดิตอัตโนมัติ · Admin พิจารณาคืนกลับตะกร้าต้นทาง (หรือหมดอายุไป expired) หรือตัดสิทธิ์เป็นรายบุคคลพร้อมเหตุผล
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

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('PENDING');
              setDateFilter('ALL');
            }}
            className={`min-h-[44px] rounded-2xl px-4 text-[13px] font-semibold ${
              tab === 'PENDING'
                ? 'bg-[#D97706] text-white'
                : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
            }`}
          >
            รอพิจารณา ({pendingList.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('RESOLVED');
              setDateFilter('ALL');
            }}
            className={`min-h-[44px] rounded-2xl px-4 text-[13px] font-semibold ${
              tab === 'RESOLVED'
                ? 'bg-[#428D78] text-white'
                : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
            }`}
          >
            ประวัติที่พิจารณาแล้ว ({resolvedList.length})
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อเด็ก ชื่อคลาส ผู้ปกครอง หรือเหตุผล..."
            ariaLabel="ค้นหารายการขาดเรียน"
          />

          <FilterPanel>
            <select
              aria-label="กรองตามวันเรียน"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ทุกวันเรียน</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามผู้ปกครอง"
              value={parentFilter}
              onChange={(e) => setParentFilter(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ผู้ปกครองทั้งหมด</option>
              {parents.map((p) => (
                <option key={p.parentId} value={p.parentId}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5 space-y-3">
          {filtered.length === 0 ? (
            <EmptyState
              title={
                tab === 'PENDING'
                  ? 'ไม่มีรายการขาดเรียนรอพิจารณา'
                  : 'ยังไม่มีประวัติการพิจารณาขาดเรียน'
              }
              description={
                tab === 'PENDING'
                  ? 'เมื่อ Admin บันทึกขาดเรียน (ABSENT_PENDING) จากหน้าเช็คชื่อ รายการจะมาปรากฏที่นี่'
                  : 'รายการที่คืนเครดิตหรือไม่คืนเครดิตแล้วจะแสดงที่นี่'
              }
            />
          ) : (
            filtered.map((item) => {
              const parent = parentMap.get(item.parentId);
              const parentLabel = parent?.fullName ?? item.parentId;
              return (
                <article
                  key={item.bookingId}
                  className="flex flex-col justify-between gap-4 rounded-[22px] bg-[#F5F9F8] p-4 ring-1 ring-[#D4EDE3] sm:p-5 md:flex-row md:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-[17px] font-bold text-[#243B35]">
                        {item.childSnapshot.nickname} ({item.childSnapshot.firstName}{' '}
                        {item.childSnapshot.lastName})
                      </h3>
                      <AttendanceStatusBadge status={item.status} />
                    </div>
                    <p className="text-[13px] text-[#475569] tabular-nums">
                      คลาส: <strong className="text-[#243B35]">{item.classSnapshot.className}</strong>{' '}
                      · {formatThaiDate(item.classSnapshot.startAt, eraFormat)}{' '}
                      {formatThaiTimeRange(item.classSnapshot.startAt, item.classSnapshot.endAt)}
                    </p>
                    <p className="text-[12px] text-[#64748B]">
                      ผู้ปกครอง: {parentLabel} · แพ็กเกจ: {item.allocation.courseName}
                    </p>
                    {item.resolutionReason && (
                      <p className="text-[12px] font-medium text-[#24594B]">
                        เหตุผล: {item.resolutionReason}
                        {item.resolvedAt &&
                          ` · พิจารณาเมื่อ ${formatThaiDateTime(item.resolvedAt, eraFormat)}`}
                      </p>
                    )}
                  </div>

                  {item.status === 'ABSENT_PENDING' && (
                    <button
                      type="button"
                      disabled={!syncStatus.isOnline}
                      onClick={() => setResolveTarget(item)}
                      className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#D97706] px-4 text-[14px] font-semibold text-white hover:bg-[#B45309] disabled:opacity-50"
                    >
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      <span>พิจารณาคืน/ตัดสิทธิ์</span>
                    </button>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>

      {profile && (
        <AbsenceResolutionDialog
          booking={resolveTarget}
          parentLabel={
            resolveTarget
              ? (parentMap.get(resolveTarget.parentId)?.fullName ?? resolveTarget.parentId)
              : ''
          }
          actor={{ uid: profile.uid, role: 'admin' }}
          eraFormat={eraFormat}
          onClose={() => setResolveTarget(null)}
          onResolved={handleResolved}
        />
      )}
    </div>
  );
}
