import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckSquare, ClipboardList, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressBar } from '../../components/common/ProgressBar';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { listClasses } from '../../services/classService';
import { listClassTypes } from '../../services/classTypeService';
import type { ClassScheduleRecord, ClassTypeRecord } from '../../types/masterData';
import { getBangkokTodayDateString } from '../../utils/ageCalculator';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { formatThaiYmdShortChip } from '../../utils/dateUtils';

export function AttendancePage() {
  const navigate = useNavigate();
  const { eraFormat } = usePrototypeApp();

  const [classes, setClasses] = useState<ClassScheduleRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayYmd = getBangkokTodayDateString();
  const [selectedDay, setSelectedDay] = useState<string>('TODAY_OR_ALL');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, cts] = await Promise.all([listClasses({ limitCount: 250 }), listClassTypes()]);
      setClasses(cls);
      setClassTypes(cts);
      const hasToday = cls.some((c) => c.classDate === todayYmd && c.status !== 'CANCELLED');
      setSelectedDay(hasToday ? todayYmd : 'ALL');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายการคลาสเรียนได้');
    } finally {
      setLoading(false);
    }
  }, [todayYmd]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct.name);
    return map;
  }, [classTypes]);

  const dayChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of classes) {
      if (c.status === 'DRAFT' || c.status === 'CANCELLED') continue;
      counts.set(c.classDate, (counts.get(c.classDate) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([ymd, count]) => ({ ymd, count }))
      .sort((a, b) => a.ymd.localeCompare(b.ymd));
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes
      .filter((c) => c.status !== 'DRAFT')
      .filter((c) => {
        if (selectedDay !== 'ALL' && selectedDay !== 'TODAY_OR_ALL' && c.classDate !== selectedDay) {
          return false;
        }
        if (!q) return true;
        const ctName = classTypeMap.get(c.classTypeId) ?? '';
        return `${c.className} ${ctName} ${c.instructor} ${c.location}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }, [classes, selectedDay, search, classTypeMap]);

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดตารางคลาสสำหรับเช็คชื่อไม่สำเร็จ"
        description={error}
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
              เช็คชื่อหน้าคลาส (เลือกคลาสเพื่อเปิด Roster)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              เลือกคลาสจากรายการวันนี้หรือตามวันเรียน · เช็คชื่อและบันทึกขาดเรียนรายบุคคลแบบ Atomic Transaction
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/absence')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#FEF3C7] px-4 text-[13px] font-semibold text-[#92400E] ring-1 ring-[#FDE68A] hover:bg-[#FDE68A]/70"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>ไปคิวพิจารณาขาดเรียน</span>
          </button>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedDay('ALL')}
            className={`flex min-h-[60px] min-w-[78px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-1.5 ${
              selectedDay === 'ALL'
                ? 'clay-button-primary'
                : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
            }`}
          >
            <span className="text-[11px] font-semibold">ทุกวัน</span>
            <span className="font-display text-[16px] font-bold tabular-nums">
              {classes.filter((c) => c.status !== 'DRAFT').length}
            </span>
          </button>

          {dayChips.map((d) => {
            const chip = formatThaiYmdShortChip(d.ymd);
            const isToday = d.ymd === todayYmd;
            const active = selectedDay === d.ymd;
            return (
              <button
                key={d.ymd}
                type="button"
                onClick={() => setSelectedDay(d.ymd)}
                className={`flex min-h-[60px] min-w-[82px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-1.5 ${
                  active
                    ? 'clay-button-primary'
                    : isToday
                      ? 'bg-[#D4EDE3] text-[#24594B] ring-1 ring-[#428D78]'
                      : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
                }`}
              >
                <span className="text-[11px] font-semibold">
                  {isToday ? 'วันนี้' : chip.dayShort}
                </span>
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

        <div className="mt-4">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อคลาส โค้ช หรือสนาม..."
            ariaLabel="ค้นหาคลาสสำหรับเช็คชื่อ"
          />
        </div>

        <div className="mt-5">
          {filteredClasses.length === 0 ? (
            <EmptyState
              title="ไม่พบรอบคลาสในช่วงวันที่เลือก"
              description="ลองเลือกดูวันอื่น หรือสร้าง/เปิดรอบคลาสใหม่ในเมนูตารางคลาสเรียน"
              actionLabel="แสดงทุกวัน"
              onAction={() => setSelectedDay('ALL')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredClasses.map((cls) => (
                <article
                  key={cls.classId}
                  className="flex flex-col justify-between rounded-[22px] bg-[#F5F9F8] p-5 ring-1 ring-[#D4EDE3]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-xl bg-[#DCE8F8] px-2.5 py-1 text-[12px] font-semibold text-[#243B35]">
                        {classTypeMap.get(cls.classTypeId) ?? cls.classTypeId}
                      </span>
                      <StatusBadge
                        status={
                          cls.status === 'CANCELLED'
                            ? 'Cancelled'
                            : cls.status === 'COMPLETED'
                              ? 'Completed'
                              : cls.status === 'CLOSED'
                                ? 'Closed'
                                : 'Open'
                        }
                        customLabel={cls.status}
                      />
                    </div>

                    <h3 className="mt-2.5 font-display text-[17px] font-bold text-[#243B35]">
                      {cls.className}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#64748B] tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                      <span>
                        {formatThaiDate(cls.startAt, eraFormat)} ·{' '}
                        {formatThaiTimeRange(cls.startAt, cls.endAt)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      โค้ช {cls.instructor} · {cls.location}
                    </p>

                    <div className="mt-3">
                      <ProgressBar value={cls.bookedCount} max={cls.maxCapacity} />
                      <p className="mt-1 flex items-center gap-1 text-[12px] text-[#475569] tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                        <span>
                          ผู้จองในคลาส {cls.bookedCount}/{cls.maxCapacity} คน
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/admin/attendance/${cls.classId}`)}
                    className="clay-button-primary mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-semibold"
                  >
                    <CheckSquare className="h-4 w-4" aria-hidden="true" />
                    <span>เปิด Roster เช็คชื่อ</span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
