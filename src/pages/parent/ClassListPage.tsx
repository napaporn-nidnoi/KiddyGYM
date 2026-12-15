import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  Clock,
  Filter,
  MapPin,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressBar } from '../../components/common/ProgressBar';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton, Modal } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { listChildren } from '../../services/childService';
import { subscribeOpenClasses } from '../../services/classService';
import { listClassTypes } from '../../services/classTypeService';
import type { TimeOfDayFilter } from '../../types/domain';
import type { ChildRecord, ClassScheduleRecord, ClassTypeRecord } from '../../types/masterData';
import { calculateCompletedAgeYears } from '../../utils/ageCalculator';
import { hasClassStarted, isClassFull } from '../../utils/bookingValidation';
import {
  formatThaiDate,
  formatThaiTimeRange,
  getTimeOfDaySlot,
} from '../../utils/dateTime';
import { formatThaiYmdShortChip } from '../../utils/dateUtils';

export function ClassListPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const [classes, setClasses] = useState<ClassScheduleRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [timeFilter, setTimeFilter] = useState<TimeOfDayFilter>('all');
  const [classTypeFilter, setClassTypeFilter] = useState<string>('ALL');
  const [selectedChildId, setSelectedChildId] = useState<string>('ALL');
  const [weekendOnly, setWeekendOnly] = useState(false);
  const [onlyAvailableSeats, setOnlyAvailableSeats] = useState(false);
  const [search, setSearch] = useState('');
  const [detailClass, setDetailClass] = useState<ClassScheduleRecord | null>(null);

  const { bookings } = useBookings({ parentId, enabled: Boolean(parentId), limitCount: 250 });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    Promise.all([
      listClassTypes(100),
      parentId ? listChildren({ parentId, limitCount: 300 }) : Promise.resolve([]),
    ])
      .then(([types, kids]) => {
        if (!active) return;
        setClassTypes(types);
        setChildren(kids.filter((k) => k.status === 'ACTIVE'));
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลประกอบได้');
      });

    const unsubscribe = subscribeOpenClasses(
      (openList) => {
        if (!active) return;
        setClasses(openList);
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setLoadError(err.message);
        setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [parentId]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const bookedCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const bk of bookings) {
      if (bk.status !== 'BOOKED') continue;
      map.set(bk.classId, (map.get(bk.classId) ?? 0) + 1);
    }
    return map;
  }, [bookings]);

  // Show only classes that have not started yet (Rule 19 / Section 7)
  const upcomingOpenClasses = useMemo(() => {
    const now = new Date();
    return classes.filter((c) => !hasClassStarted(c, now));
  }, [classes]);

  const dayOptions = useMemo(() => {
    const map = new Map<string, { ymd: string; count: number }>();
    for (const c of upcomingOpenClasses) {
      const prev = map.get(c.classDate);
      if (prev) prev.count += 1;
      else map.set(c.classDate, { ymd: c.classDate, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.ymd.localeCompare(b.ymd));
  }, [upcomingOpenClasses]);

  const selectedChild = useMemo(
    () => children.find((c) => c.childId === selectedChildId) ?? null,
    [children, selectedChildId]
  );

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return upcomingOpenClasses.filter((c) => {
      if (selectedDay !== 'ALL' && c.classDate !== selectedDay) return false;
      if (timeFilter !== 'all' && getTimeOfDaySlot(c.startAt) !== timeFilter) return false;
      if (classTypeFilter !== 'ALL' && c.classTypeId !== classTypeFilter) return false;
      if (onlyAvailableSeats && isClassFull(c)) return false;
      if (weekendOnly) {
        const chip = formatThaiYmdShortChip(c.classDate);
        if (!chip.isWeekend) return false;
      }
      if (selectedChild) {
        const ageAtClass = calculateCompletedAgeYears(selectedChild.dateOfBirth, c.classDate);
        if (ageAtClass < c.minAge || ageAtClass > c.maxAge) return false;
      }
      if (!q) return true;
      const typeName = classTypeMap.get(c.classTypeId)?.name ?? '';
      return `${c.className} ${typeName} ${c.instructor} ${c.location}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    upcomingOpenClasses,
    selectedDay,
    timeFilter,
    classTypeFilter,
    onlyAvailableSeats,
    weekendOnly,
    selectedChild,
    search,
    classTypeMap,
  ]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดตารางคลาสเปิดรับไม่สำเร็จ"
        description={loadError}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              ค้นหาและจองคลาสยิมนาสติก
            </h2>
            <p className="text-[13px] text-[#64748B]">
              แสดงเฉพาะรอบคลาสที่เปิดรับและยังไม่ถึงเวลาเริ่มเรียน คำนวณอายุเต็มปี ณ วันที่เรียนจริง (Asia/Bangkok)
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D4EDE3] px-3.5 py-2 text-[13px] font-semibold text-[#24594B]">
            <Sparkles className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span className="tabular-nums">พบ {filteredClasses.length} รอบเปิดรับ</span>
          </div>
        </div>

        {/* 1. Horizontal Day Strip Picker */}
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#243B35]">
            <Calendar className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span>1. เลือกวันที่สะดวก</span>
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`flex min-h-[68px] min-w-[82px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center ${
                selectedDay === 'ALL'
                  ? 'clay-button-primary'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
              }`}
            >
              <span className="text-[12px] font-semibold">ทุกวัน</span>
              <span className="mt-0.5 font-display text-[17px] font-bold tabular-nums">
                {upcomingOpenClasses.length}
              </span>
              <span className="text-[11px] opacity-85">รอบเปิดรับ</span>
            </button>

            {dayOptions.map((d) => {
              const chip = formatThaiYmdShortChip(d.ymd);
              const active = selectedDay === d.ymd;
              return (
                <button
                  key={d.ymd}
                  type="button"
                  onClick={() => setSelectedDay(d.ymd)}
                  className={`flex min-h-[68px] min-w-[82px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center ${
                    active
                      ? 'clay-button-primary'
                      : chip.isWeekend
                        ? 'bg-[#FCE5D1]/65 text-[#243B35] ring-1 ring-[#F5C6A5]'
                        : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
                  }`}
                >
                  <span className="text-[12px] font-semibold">{chip.dayShort}</span>
                  <span className="font-display text-[19px] leading-tight font-bold tabular-nums">
                    {chip.dayNum}
                  </span>
                  <span className="text-[11px] opacity-85 tabular-nums">
                    {chip.monthShort} · {d.count} รอบ
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Time-of-day & Class Type & Child Filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F0F6F4] pt-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#243B35]">
              <Clock className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
              <span>2. ช่วงเวลาที่สะดวก</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'ทุกเวลา' },
                  { id: 'morning', label: 'เช้า (ก่อน 12:00)' },
                  { id: 'afternoon', label: 'บ่าย (12–16 น.)' },
                  { id: 'evening', label: 'เย็น (16:00+)' },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setTimeFilter(slot.id)}
                  className={`min-h-[40px] rounded-xl px-3 py-1.5 text-[13px] font-semibold ${
                    timeFilter === slot.id
                      ? 'bg-[#428D78] text-white'
                      : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
                  }`}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:col-span-7">
            <div>
              <label className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-[#243B35]">
                <Filter className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                <span>ประเภทคลาส</span>
              </label>
              <select
                value={classTypeFilter}
                onChange={(e) => setClassTypeFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
              >
                <option value="ALL">ทุกประเภท</option>
                {classTypes.map((ct) => (
                  <option key={ct.classTypeId} value={ct.classTypeId}>
                    {ct.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                กรองตามอายุน้อง
              </label>
              <select
                value={selectedChildId}
                onChange={(e) => setSelectedChildId(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
              >
                <option value="ALL">ทุกช่วงอายุ</option>
                {children.map((ch) => (
                  <option key={ch.childId} value={ch.childId}>
                    {ch.nickname} ({calculateCompletedAgeYears(ch.dateOfBirth)} ปี)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                ค้นหาชื่อคลาส/โค้ช
              </label>
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="ค้นหาคลาส โค้ช..."
                ariaLabel="ค้นหาคลาสเปิดรับ"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-[13px] font-medium text-[#243B35]">
            <input
              type="checkbox"
              checked={weekendOnly}
              onChange={(e) => setWeekendOnly(e.target.checked)}
              className="h-4 w-4 accent-[#428D78]"
            />
            <span>แสดงเฉพาะวันเสาร์–อาทิตย์</span>
          </label>
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-[13px] font-medium text-[#243B35]">
            <input
              type="checkbox"
              checked={onlyAvailableSeats}
              onChange={(e) => setOnlyAvailableSeats(e.target.checked)}
              className="h-4 w-4 accent-[#428D78]"
            />
            <span>แสดงเฉพาะคลาสที่ยังมีที่นั่งว่าง</span>
          </label>
        </div>
      </section>

      {filteredClasses.length === 0 ? (
        <EmptyState
          title="ยังไม่มีรอบคลาสที่เปิดรับในเงื่อนไขนี้"
          description="เมื่อแอดมินเปิดรอบคลาสใหม่ (สถานะ OPEN) หรือยังไม่ถึงเวลาเริ่มเรียน รายการจะแสดงที่นี่โดยอัตโนมัติ"
          actionLabel="ล้างตัวกรอง"
          onAction={() => {
            setSelectedDay('ALL');
            setTimeFilter('all');
            setClassTypeFilter('ALL');
            setSelectedChildId('ALL');
            setWeekendOnly(false);
            setOnlyAvailableSeats(false);
            setSearch('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredClasses.map((c) => {
            const seatsLeft = Math.max(0, c.maxCapacity - c.bookedCount);
            const isFull = seatsLeft <= 0;
            const eligibleCount = children.filter((ch) => {
              const age = calculateCompletedAgeYears(ch.dateOfBirth, c.classDate);
              return age >= 5 && age <= 15 && age >= c.minAge && age <= c.maxAge;
            }).length;
            const myBookedCount = bookedCountByClass.get(c.classId) ?? 0;

            return (
              <article
                key={c.classId}
                className="clay-card flex flex-col justify-between rounded-[24px] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-xl bg-[#D4EDE3] px-2.5 py-1 text-[12px] font-semibold text-[#24594B]">
                      {classTypeMap.get(c.classTypeId)?.name ?? 'คลาสยิมนาสติก'}
                    </span>
                    <StatusBadge
                      status={isFull ? 'Full' : 'Open'}
                      customLabel={isFull ? 'ที่นั่งเต็ม' : `ว่าง ${seatsLeft} ที่`}
                    />
                  </div>

                  <h3 className="mt-3 font-display text-[19px] font-bold text-[#243B35]">
                    {c.className}
                  </h3>
                  <p className="mt-1 text-[14px] font-semibold text-[#24594B] tabular-nums">
                    {formatThaiDate(c.startAt, eraFormat)} · {formatThaiTimeRange(c.startAt, c.endAt)}
                  </p>

                  <div className="mt-2.5 space-y-1 text-[13px] text-[#64748B]">
                    <p className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                      <span className="tabular-nums">ช่วงอายุ {c.minAge}–{c.maxAge} ปี</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                      <span>
                        {c.instructor} · {c.location}
                      </span>
                    </p>
                  </div>

                  <div className="mt-3">
                    <ProgressBar value={c.bookedCount} max={c.maxCapacity} />
                    <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                      จองแล้ว {c.bookedCount}/{c.maxCapacity} ที่นั่ง
                      {myBookedCount > 0 ? ` · คุณจองแล้ว ${myBookedCount} คน` : ''}
                    </p>
                  </div>

                  {children.length > 0 && (
                    <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#F5F9F8] px-3 py-2 text-[12px] font-semibold text-[#24594B]">
                      <UserCheck className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                      <span className="tabular-nums">
                        มีน้องเข้าเกณฑ์อายุ {eligibleCount} คนในบัญชีของท่าน
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailClass(c)}
                    className="min-h-[44px] flex-1 rounded-2xl bg-white px-3 py-2 text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8]"
                  >
                    รายละเอียด
                  </button>
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => navigate(`/parent/classes/${c.classId}`)}
                    className={`inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-[14px] font-semibold ${
                      isFull
                        ? 'cursor-not-allowed bg-[#E2E8F0] text-[#64748B]'
                        : 'clay-button-primary'
                    }`}
                  >
                    <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{isFull ? 'ที่นั่งเต็ม' : 'เลือกเด็ก & จอง'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(detailClass)}
        onClose={() => setDetailClass(null)}
        title={detailClass?.className ?? 'รายละเอียดคลาสเรียน'}
      >
        {detailClass && (
          <div className="space-y-4 text-[14px] text-[#243B35]">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
              <p className="font-semibold text-[#24594B]">
                {classTypeMap.get(detailClass.classTypeId)?.name}
              </p>
              <p className="mt-1 tabular-nums">
                วันและเวลา: {formatThaiDate(detailClass.startAt, eraFormat)} ·{' '}
                {formatThaiTimeRange(detailClass.startAt, detailClass.endAt)}
              </p>
              <p className="mt-1 tabular-nums">
                เกณฑ์อายุ: {detailClass.minAge}–{detailClass.maxAge} ปี · รับสูงสุด{' '}
                {detailClass.maxCapacity} ที่นั่ง (เหลือ{' '}
                {Math.max(0, detailClass.maxCapacity - detailClass.bookedCount)} ที่นั่ง)
              </p>
              <p className="mt-1">
                โค้ชผู้สอน: {detailClass.instructor} · สถานที่: {detailClass.location}
              </p>
              {detailClass.description && (
                <p className="mt-2 text-[13px] text-[#64748B]">{detailClass.description}</p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDetailClass(null)}
                className="min-h-[44px] rounded-2xl bg-white px-5 py-2 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1]"
              >
                ปิดหน้าต่าง
              </button>
              <button
                type="button"
                disabled={isClassFull(detailClass)}
                onClick={() => {
                  const targetId = detailClass.classId;
                  setDetailClass(null);
                  navigate(`/parent/classes/${targetId}`);
                }}
                className="clay-button-primary min-h-[44px] rounded-2xl px-5 py-2 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isClassFull(detailClass) ? 'คลาสเต็มแล้ว' : 'ไปหน้าเลือกเด็ก & จองคลาส'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
