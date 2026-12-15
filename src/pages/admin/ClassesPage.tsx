import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  List,
  Loader2,
  Lock,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ClassForm } from '../../components/classes/ClassForm';
import { ProgressBar } from '../../components/common/ProgressBar';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge, type StatusType } from '../../components/common/StatusBadge';
import {
  ConfirmationDialog,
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
import {
  cancelClassWithBookings,
  createBookingOperationId,
  getClassCancellationImpact,
} from '../../services/bookingService';
import {
  cancelEmptyClass,
  closeClass,
  createClass,
  listClasses,
  publishClass,
  updateClass,
} from '../../services/classService';
import { listClassTypes } from '../../services/classTypeService';
import type { ClassCancellationImpact } from '../../types/booking';
import type {
  ClassScheduleInput,
  ClassScheduleRecord,
  ClassScheduleStatus,
  ClassTypeRecord,
} from '../../types/masterData';
import { hasClassStarted, MAX_RULES_DOCUMENT_LOOKUPS_PER_TX } from '../../utils/bookingValidation';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { formatThaiYmdShortChip } from '../../utils/dateUtils';

const PAGE_SIZE = 10;

function mapScheduleStatusToBadge(c: ClassScheduleRecord): {
  status: StatusType;
  label: string;
} {
  if (c.status === 'OPEN' && c.bookedCount >= c.maxCapacity) {
    return { status: 'Full', label: 'OPEN (เต็ม)' };
  }
  switch (c.status) {
    case 'DRAFT':
      return { status: 'Pending', label: 'DRAFT (ร่าง)' };
    case 'OPEN':
      return { status: 'Open', label: 'OPEN' };
    case 'CLOSED':
      return { status: 'Closed', label: 'CLOSED' };
    case 'IN_PROGRESS':
      return { status: 'Booked', label: 'IN_PROGRESS' };
    case 'COMPLETED':
      return { status: 'Completed', label: 'COMPLETED' };
    case 'CANCELLED':
    default:
      return { status: 'Cancelled', label: 'CANCELLED' };
  }
}

export function ClassesPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const [classes, setClasses] = useState<ClassScheduleRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [classTypeFilter, setClassTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClassScheduleStatus>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | '5-7' | '8-11' | '12-15'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingClass, setEditingClass] = useState<ClassScheduleRecord | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<ClassScheduleRecord | null>(null);

  const [impactClass, setImpactClass] = useState<ClassScheduleRecord | null>(null);
  const [impactData, setImpactData] = useState<ClassCancellationImpact | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState<string | null>(null);
  const [impactReason, setImpactReason] = useState('');
  const [impactOpId, setImpactOpId] = useState('');
  const [impactSubmitting, setImpactSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [clsList, typeList] = await Promise.all([listClasses(), listClassTypes()]);
      setClasses(clsList);
      setClassTypes(typeList);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดตารางคลาสเรียนได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const activeClassTypeIdSet = useMemo(
    () => new Set(classTypes.filter((ct) => ct.status === 'ACTIVE').map((ct) => ct.classTypeId)),
    [classTypes]
  );

  const dayOptions = useMemo(() => {
    const map = new Map<string, { ymd: string; count: number }>();
    for (const c of classes) {
      const existing = map.get(c.classDate);
      if (existing) existing.count += 1;
      else map.set(c.classDate, { ymd: c.classDate, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.ymd.localeCompare(b.ymd));
  }, [classes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => {
      if (selectedDay !== 'ALL' && c.classDate !== selectedDay) return false;
      if (classTypeFilter !== 'ALL' && c.classTypeId !== classTypeFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (ageFilter === '5-7' && (c.maxAge < 5 || c.minAge > 7)) return false;
      if (ageFilter === '8-11' && (c.maxAge < 8 || c.minAge > 11)) return false;
      if (ageFilter === '12-15' && (c.maxAge < 12 || c.minAge > 15)) return false;
      if (!q) return true;
      const ctName = classTypeMap.get(c.classTypeId)?.name ?? '';
      return `${c.className} ${ctName} ${c.instructor} ${c.location} ${c.classId}`
        .toLowerCase()
        .includes(q);
    });
  }, [classes, selectedDay, classTypeFilter, statusFilter, ageFilter, search, classTypeMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [selectedDay, classTypeFilter, statusFilter, ageFilter, search]);

  const handleFormSubmit = async (values: ClassScheduleInput) => {
    setSubmitting(true);
    try {
      const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
      const res =
        modalMode === 'edit' && editingClass
          ? await updateClass(
              actor,
              editingClass.classId,
              values,
              activeClassTypeIdSet,
              editingClass.updatedAt
            )
          : await createClass(actor, values, activeClassTypeIdSet);

      if (res.ok) {
        setModalMode(null);
        setEditingClass(undefined);
        await loadData();
        pushToast({
          tone: 'success',
          title: modalMode === 'edit' ? 'แก้ไขรอบคลาสแล้ว' : 'สร้างรอบคลาสใหม่แล้ว',
          description: `${res.data?.className} (${res.data?.status})`,
        });
      }
      return res;
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishOrClose = async (item: ClassScheduleRecord) => {
    const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
    const res =
      item.status === 'OPEN'
        ? await closeClass(actor, item.classId)
        : await publishClass(actor, item.classId);

    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await loadData();
    pushToast({
      tone: 'success',
      title: item.status === 'OPEN' ? 'ปิดรับจองรอบคลาสแล้ว' : 'เปิดรับจองรอบคลาสแล้ว',
      description: item.className,
    });
  };

  const confirmCancelEmpty = async () => {
    if (!cancelTarget) return;
    const item = cancelTarget;
    setCancelTarget(null);
    const res = await cancelEmptyClass(
      { uid: profile?.uid ?? '', role: 'admin' },
      item.classId
    );
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'ยกเลิกคลาสไม่สำเร็จ', description: res.error });
      return;
    }
    await loadData();
    pushToast({
      tone: 'warning',
      title: 'ยกเลิกรอบคลาสที่ยังไม่มีผู้จองแล้ว',
      description: item.className,
    });
  };

  const openCancelWithBookingsModal = async (cls: ClassScheduleRecord) => {
    setImpactClass(cls);
    setImpactData(null);
    setImpactError(null);
    setImpactReason('');
    setImpactOpId(createBookingOperationId('op_cls_can'));
    setImpactLoading(true);
    try {
      const impact = await getClassCancellationImpact(cls.classId);
      setImpactData(impact);
    } catch (err) {
      setImpactError(err instanceof Error ? err.message : 'ไม่สามารถคำนวณผลกระทบการยกเลิกคลาสได้');
    } finally {
      setImpactLoading(false);
    }
  };

  const handleConfirmCancelWithBookings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impactClass || !impactData || impactData.exceedsRulesLimit || !profile) return;
    setImpactSubmitting(true);
    setImpactError(null);
    try {
      const res = await cancelClassWithBookings(
        { uid: profile.uid, role: 'admin' },
        {
          classId: impactClass.classId,
          reason: impactReason.trim() || 'แอดมินยกเลิกรอบคลาสก่อนเริ่มเรียน',
        },
        impactOpId
      );

      if (!res.ok || !res.data) {
        setImpactError(res.error ?? 'ไม่สามารถยกเลิกคลาสและคืนสิทธิ์ได้');
        return;
      }

      setImpactClass(null);
      await loadData();
      pushToast({
        tone: 'success',
        title: 'ยกเลิกคลาสและคืนสิทธิ์ครบแล้ว',
        description: `คืนสิทธิ์ ${res.data.cancelledCount} รายการ (พร้อมใช้ ${res.data.refundValidCount}, หมดอายุ ${res.data.releaseExpiredCount})`,
      });
    } catch (err) {
      setImpactError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างยกเลิกคลาส');
    } finally {
      setImpactSubmitting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดตารางคลาสเรียนไม่สำเร็จ"
        description={loadError}
        onRetry={() => void loadData()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              จัดการตารางคลาสเรียน ({filtered.length} รอบ)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              กำหนดประเภทคลาส ช่วงอายุ 5–15 ปี วันเวลา (Asia/Bangkok) ความจุ และสถานะ DRAFT / OPEN / CLOSED
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-[#F5F9F8] p-1 ring-1 ring-[#D4EDE3]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'list' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <List className="h-4 w-4" />
                <span>รายการ</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'calendar' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>ปฏิทิน</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingClass(undefined);
                setModalMode('create');
              }}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>สร้างรอบคลาสใหม่</span>
            </button>
          </div>
        </div>

        {/* Day strip for calendar mode */}
        {dayOptions.length > 0 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`flex min-h-[62px] min-w-[78px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-1.5 text-center ${
                selectedDay === 'ALL'
                  ? 'clay-button-primary'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
              }`}
            >
              <span className="text-[11px] font-semibold">ทุกวัน</span>
              <span className="font-display text-[16px] font-bold tabular-nums">
                {classes.length}
              </span>
            </button>
            {dayOptions.map((d) => {
              const chip = formatThaiYmdShortChip(d.ymd);
              const active = selectedDay === d.ymd;
              return (
                <button
                  key={d.ymd}
                  type="button"
                  onClick={() => setSelectedDay(d.ymd)}
                  className={`flex min-h-[62px] min-w-[78px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-1.5 text-center ${
                    active
                      ? 'clay-button-primary'
                      : chip.isWeekend
                        ? 'bg-[#FCE5D1]/65 text-[#243B35] ring-1 ring-[#F5C6A5]'
                        : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
                  }`}
                >
                  <span className="text-[11px] font-semibold">{chip.dayShort}</span>
                  <span className="font-display text-[17px] leading-tight font-bold tabular-nums">
                    {chip.dayNum}
                  </span>
                  <span className="text-[10px] opacity-85 tabular-nums">
                    {chip.monthShort} · {d.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 space-y-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อคลาส โค้ช หรือสถานที่..."
            ariaLabel="ค้นหาตารางคลาส"
          />
          <FilterPanel>
            <select
              aria-label="กรองตามประเภทคลาส"
              value={classTypeFilter}
              onChange={(e) => setClassTypeFilter(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ประเภทคลาส: ทั้งหมด</option>
              {classTypes.map((ct) => (
                <option key={ct.classTypeId} value={ct.classTypeId}>
                  {ct.name}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามช่วงอายุ"
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value as 'ALL' | '5-7' | '8-11' | '12-15')}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ช่วงอายุ: ทั้งหมด</option>
              <option value="5-7">5–7 ปี</option>
              <option value="8-11">8–11 ปี</option>
              <option value="12-15">12–15 ปี</option>
            </select>

            <select
              aria-label="กรองตามสถานะคลาส"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ClassScheduleStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="DRAFT">DRAFT (ร่าง)</option>
              <option value="OPEN">OPEN (เปิดรับ)</option>
              <option value="CLOSED">CLOSED (ปิดรับ)</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5">
          {pageItems.length === 0 ? (
            <EmptyState
              title="ยังไม่มีรอบคลาสที่ตรงกับเงื่อนไข"
              description="สามารถสร้างรอบคลาสใหม่และตั้งค่าเป็น DRAFT เพื่อตรวจสอบก่อนเปิดรับจองจริง"
              actionLabel="สร้างรอบคลาสใหม่"
              onAction={() => {
                setEditingClass(undefined);
                setModalMode('create');
              }}
            />
          ) : viewMode === 'calendar' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pageItems.map((c) => {
                const badge = mapScheduleStatusToBadge(c);
                const seatsLeft = Math.max(0, c.maxCapacity - c.bookedCount);
                return (
                  <article
                    key={c.classId}
                    className="flex flex-col justify-between rounded-[22px] bg-[#F5F9F8] p-5 ring-1 ring-[#D4EDE3]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-xl bg-[#DCE8F8] px-2.5 py-1 text-[12px] font-semibold text-[#243B35]">
                          {classTypeMap.get(c.classTypeId)?.name ?? c.classTypeId}
                        </span>
                        <StatusBadge status={badge.status} customLabel={badge.label} />
                      </div>
                      <h3 className="mt-2.5 font-display text-[17px] font-bold text-[#243B35]">
                        {c.className}
                      </h3>
                      <p className="mt-1 text-[13px] text-[#64748B] tabular-nums">
                        {formatThaiDate(c.startAt, eraFormat)} ·{' '}
                        {formatThaiTimeRange(c.startAt, c.endAt)}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
                        อายุ {c.minAge}–{c.maxAge} ปี · {c.instructor} · {c.location}
                      </p>

                      <div className="mt-3">
                        <ProgressBar value={c.bookedCount} max={c.maxCapacity} />
                        <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                          จองแล้ว {c.bookedCount}/{c.maxCapacity} · ว่าง {seatsLeft} ที่นั่ง
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E6EFEA] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClass(c);
                          setModalMode('edit');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-white px-3 text-[12px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>แก้ไข</span>
                      </button>

                      {(c.status === 'DRAFT' || c.status === 'CLOSED' || c.status === 'OPEN') && (
                        <button
                          type="button"
                          onClick={() => void handlePublishOrClose(c)}
                          className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[12px] font-semibold ${
                            c.status === 'OPEN'
                              ? 'bg-[#E2E8F0] text-[#475569]'
                              : 'bg-[#DCFCE7] text-[#16A34A]'
                          }`}
                        >
                          {c.status === 'OPEN' ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>ปิดรับ</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>เปิดรับ</span>
                            </>
                          )}
                        </button>
                      )}

                      {c.bookedCount === 0 &&
                        c.status !== 'CANCELLED' &&
                        c.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(c)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-3 text-[12px] font-semibold text-[#DC2626]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>ยกเลิกคลาส</span>
                          </button>
                        )}

                      {c.bookedCount > 0 &&
                        (c.status === 'OPEN' || c.status === 'CLOSED') &&
                        !hasClassStarted(c) && (
                          <button
                            type="button"
                            onClick={() => void openCancelWithBookingsModal(c)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-3 text-[12px] font-semibold text-[#DC2626]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>ยกเลิก &amp; คืนสิทธิ์</span>
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => navigate(`/admin/bookings?classId=${c.classId}`)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#D4EDE3] px-3 text-[12px] font-semibold text-[#24594B]"
                      >
                        <ClipboardList className="h-3.5 w-3.5" />
                        <span>รายการจอง</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(`/admin/attendance/${c.classId}`)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#DCE8F8] px-3 text-[12px] font-semibold text-[#29528A]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>Roster</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <DataTable
              rowKey={(r) => r.classId}
              rows={pageItems}
              columns={[
                {
                  key: 'class',
                  header: 'รอบคลาส / ประเภท',
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-[#243B35]">{r.className}</p>
                      <p className="text-[12px] text-[#64748B]">
                        {classTypeMap.get(r.classTypeId)?.name ?? r.classTypeId} · {r.instructor} ·{' '}
                        {r.location}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'time',
                  header: 'วัน & เวลา (ไทย)',
                  render: (r) => (
                    <div className="tabular-nums">
                      <p className="font-medium text-[#243B35]">
                        {formatThaiDate(r.startAt, eraFormat)}
                      </p>
                      <p className="text-[12px] text-[#64748B]">
                        {formatThaiTimeRange(r.startAt, r.endAt)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'age',
                  header: 'อายุ',
                  render: (r) => (
                    <span className="tabular-nums">
                      {r.minAge}–{r.maxAge} ปี
                    </span>
                  ),
                },
                {
                  key: 'seats',
                  header: 'ที่นั่ง (จอง/รับ)',
                  render: (r) => (
                    <div className="w-32">
                      <ProgressBar value={r.bookedCount} max={r.maxCapacity} />
                      <span className="mt-1 block text-[12px] text-[#64748B] tabular-nums">
                        {r.bookedCount}/{r.maxCapacity} · ว่าง {Math.max(0, r.maxCapacity - r.bookedCount)}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'สถานะ',
                  render: (r) => {
                    const badge = mapScheduleStatusToBadge(r);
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
                        onClick={() => {
                          setEditingClass(r);
                          setModalMode('edit');
                        }}
                        className="min-h-[38px] rounded-xl bg-[#D4EDE3] px-2.5 text-[12px] font-semibold text-[#24594B]"
                      >
                        แก้ไข
                      </button>
                      {(r.status === 'DRAFT' || r.status === 'CLOSED' || r.status === 'OPEN') && (
                        <button
                          type="button"
                          onClick={() => void handlePublishOrClose(r)}
                          className={`min-h-[38px] rounded-xl px-2.5 text-[12px] font-semibold ${
                            r.status === 'OPEN'
                              ? 'bg-[#E2E8F0] text-[#475569]'
                              : 'bg-[#DCFCE7] text-[#16A34A]'
                          }`}
                        >
                          {r.status === 'OPEN' ? 'ปิดรับ' : 'เปิดรับ'}
                        </button>
                      )}
                      {r.bookedCount === 0 &&
                        r.status !== 'CANCELLED' &&
                        r.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(r)}
                            className="min-h-[38px] rounded-xl bg-[#FEE2E2] px-2.5 text-[12px] font-semibold text-[#DC2626]"
                          >
                            ยกเลิก
                          </button>
                        )}
                      {r.bookedCount > 0 &&
                        (r.status === 'OPEN' || r.status === 'CLOSED') &&
                        !hasClassStarted(r) && (
                          <button
                            type="button"
                            onClick={() => void openCancelWithBookingsModal(r)}
                            className="min-h-[38px] rounded-xl bg-[#FEE2E2] px-2.5 text-[12px] font-semibold text-[#DC2626]"
                          >
                            ยกเลิก &amp; คืนสิทธิ์
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/bookings?classId=${r.classId}`)}
                        className="min-h-[38px] rounded-xl bg-[#D4EDE3] px-2.5 text-[12px] font-semibold text-[#24594B]"
                      >
                        รายการจอง
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/attendance/${r.classId}`)}
                        className="min-h-[38px] rounded-xl bg-[#DCE8F8] px-2.5 text-[12px] font-semibold text-[#243B35]"
                      >
                        Roster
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

      <Modal
        open={modalMode !== null}
        onClose={() => {
          setModalMode(null);
          setEditingClass(undefined);
        }}
        title={modalMode === 'edit' ? 'แก้ไขรอบคลาสเรียน' : 'สร้างรอบคลาสเรียนใหม่'}
        maxWidthClass="max-w-3xl"
      >
        <ClassForm
          mode={modalMode === 'edit' ? 'edit' : 'create'}
          initialClass={editingClass}
          classTypes={classTypes}
          existingClasses={classes}
          submitting={submitting}
          onSubmit={handleFormSubmit}
          onCancel={() => {
            setModalMode(null);
            setEditingClass(undefined);
          }}
        />
      </Modal>

      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        title="ยืนยันการยกเลิกรอบคลาสว่าง?"
        description={`ต้องการเปลี่ยนสถานะคลาส "${cancelTarget?.className}" เป็น CANCELLED ใช่หรือไม่? (อนุญาตเฉพาะคลาสที่ยังไม่มีผู้จองเท่านั้น)`}
        confirmLabel="ยืนยันยกเลิกคลาส"
        onConfirm={() => void confirmCancelEmpty()}
        onCancel={() => setCancelTarget(null)}
      />

      <Modal
        open={Boolean(impactClass)}
        onClose={() => !impactSubmitting && setImpactClass(null)}
        title="ยกเลิกรอบคลาสที่มีผู้จองและคืนสิทธิ์ทั้งหมด"
        subtitle={impactClass?.className}
        maxWidthClass="max-w-lg"
      >
        {impactLoading ? (
          <div className="flex items-center justify-center py-8 text-[14px] text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#428D78]" />
            <span>กำลังคำนวณผลกระทบต่อรายการจองและตะกร้าเครดิต...</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleConfirmCancelWithBookings(e)} className="space-y-4">
            {impactError && (
              <div className="rounded-2xl bg-[#FEE2E2] p-3 text-[13px] font-medium text-[#991B1B]">
                {impactError}
              </div>
            )}

            {impactData && (
              <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3] text-[13px]">
                <p className="font-semibold text-[#243B35] tabular-nums">
                  รายการจองที่ยังใช้งานอยู่ (BOOKED): {impactData.activeBookings.length} รายการ
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#DCFCE7] p-3 text-[#166534]">
                    <span className="text-[12px]">คืนเข้าพร้อมใช้</span>
                    <p className="font-display text-[20px] font-bold tabular-nums">
                      {impactData.refundValidCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FEF3C7] p-3 text-[#92400E]">
                    <span className="text-[12px]">ตะกร้าหมดอายุ (ไป expired)</span>
                    <p className="font-display text-[20px] font-bold tabular-nums">
                      {impactData.releaseExpiredCount}
                    </p>
                  </div>
                </div>
                <p className="text-[12px] text-[#64748B] tabular-nums">
                  ตรวจสอบสิทธิ์ใน transaction เดียว: {impactData.estimatedRulesLookups}/
                  {MAX_RULES_DOCUMENT_LOOKUPS_PER_TX} เอกสาร
                </p>

                {impactData.exceedsRulesLimit && (
                  <div className="flex items-start gap-2 rounded-xl bg-[#FEE2E2] p-3 text-[12px] font-medium text-[#991B1B]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                    <span>
                      จำนวนรายการเกินขีดจำกัด atomic transaction ({MAX_RULES_DOCUMENT_LOOKUPS_PER_TX}{' '}
                      เอกสารใน Security Rules) ระบบจึงบล็อกเพื่อป้องกันการคืนเครดิตเพียงบางส่วน
                    </span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-cancel-class-reason"
                className="mb-1.5 block text-[13px] font-semibold text-[#243B35]"
              >
                เหตุผลการยกเลิกคลาส
              </label>
              <input
                id="admin-cancel-class-reason"
                type="text"
                maxLength={200}
                value={impactReason}
                onChange={(e) => setImpactReason(e.target.value)}
                placeholder="เช่น โค้ชติดภารกิจฉุกเฉิน / ปิดปรับปรุงสนาม"
                className="min-h-[44px] w-full rounded-2xl bg-white px-4 text-[14px] text-[#243B35] ring-1 ring-[#D4EDE3]"
              />
            </div>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={impactSubmitting}
                onClick={() => setImpactClass(null)}
                className="min-h-[44px] rounded-2xl bg-white px-5 py-2 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1]"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={
                  impactSubmitting || !impactData || impactData.exceedsRulesLimit
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#DC2626] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {impactSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังคืนสิทธิ์ทั้งคลาส...</span>
                  </>
                ) : (
                  <span>ยืนยันยกเลิกคลาส &amp; คืนสิทธิ์ครบ</span>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
