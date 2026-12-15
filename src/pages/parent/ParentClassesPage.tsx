import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Filter, Sparkles } from 'lucide-react';
import { ClassCard } from '../../components/classes/ClassCard';
import { SearchBar } from '../../components/common/SearchBar';
import { EmptyState } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { MOCK_COURSE_TYPES } from '../../mocks/fixtures';
import type { TimeOfDayFilter } from '../../types/domain';
import {
  calculateAgeAtDate,
  formatThaiDayChip,
  getBangkokDateKey,
  getTimeOfDaySlot,
} from '../../utils/dateTime';

export function ParentClassesPage() {
  const { classes, childrenList, openBookingModal, uiState, setUiState } = usePrototypeApp();

  const [selectedDayKey, setSelectedDayKey] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<TimeOfDayFilter>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [selectedChildId, setSelectedChildId] = useState<string>('all');
  const [weekendOnly, setWeekendOnly] = useState<boolean>(false);
  const [localSearch, setLocalSearch] = useState<string>('');

  // Unique days available in schedule
  const dayOptions = useMemo(() => {
    const map = new Map<string, { key: string; iso: string; count: number }>();
    for (const c of classes) {
      const key = getBangkokDateKey(c.startAt);
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { key, iso: c.startAt, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [classes]);

  const selectedChild = useMemo(
    () => childrenList.find((c) => c.id === selectedChildId) ?? null,
    [childrenList, selectedChildId]
  );

  const filteredClasses = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return classes.filter((c) => {
      if (selectedDayKey !== 'all' && getBangkokDateKey(c.startAt) !== selectedDayKey) {
        return false;
      }
      if (timeFilter !== 'all' && getTimeOfDaySlot(c.startAt) !== timeFilter) {
        return false;
      }
      if (courseFilter !== 'all' && c.courseTypeId !== courseFilter) {
        return false;
      }
      if (weekendOnly) {
        const chip = formatThaiDayChip(c.startAt);
        if (!chip.isWeekend) return false;
      }
      if (selectedChild) {
        const ageAtClass = calculateAgeAtDate(selectedChild.dateOfBirth, c.startAt);
        if (ageAtClass < c.minAge || ageAtClass > c.maxAge) {
          return false;
        }
      }
      if (q) {
        const text = `${c.name} ${c.courseName} ${c.coachName} ${c.studioRoom}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [classes, selectedDayKey, timeFilter, courseFilter, weekendOnly, selectedChild, localSearch]);

  if (uiState === 'empty') {
    return (
      <EmptyState
        title="ไม่มีรอบคลาสเปิดจองในช่วงเวลานี้ (จำลอง)"
        description="เมื่อแอดมินเปิดรอบคลาสใหม่ ตารางเวลาจะแสดงที่นี่"
        actionLabel="กลับสู่ตารางคลาสตัวอย่าง"
        onAction={() => setUiState('ready')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header convenience intro */}
      <section className="clay-card rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              เลือกวันและเวลาที่สะดวกสำหรับครอบครัว
            </h2>
            <p className="text-[13px] text-[#64748B]">
              ระบบคำนวณอายุน้อง ณ วันที่เรียนจริงตามเวลาประเทศไทย (Asia/Bangkok) เพื่อแสดงเฉพาะคลาสที่เข้าเกณฑ์
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D4EDE3] px-3.5 py-2 text-[13px] font-semibold text-[#24594B]">
            <Sparkles className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span className="tabular-nums">พบ {filteredClasses.length} รอบเวลา</span>
          </div>
        </div>

        {/* 1. Horizontal Day Strip Picker */}
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#243B35]">
            <Calendar className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span>1. เลือกวันที่ต้องการเรียน</span>
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDayKey('all')}
              className={`flex min-h-[68px] min-w-[82px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center transition-all ${
                selectedDayKey === 'all'
                  ? 'clay-button-primary'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/50'
              }`}
            >
              <span className="text-[12px] font-semibold">ทุกวัน</span>
              <span className="mt-0.5 font-display text-[17px] font-bold tabular-nums">
                {classes.length}
              </span>
              <span className="text-[11px] opacity-85">รอบทั้งหมด</span>
            </button>

            {dayOptions.map((d) => {
              const chip = formatThaiDayChip(d.iso);
              const active = selectedDayKey === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDayKey(d.key)}
                  className={`flex min-h-[68px] min-w-[82px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center transition-all ${
                    active
                      ? 'clay-button-primary'
                      : chip.isWeekend
                        ? 'bg-[#FCE5D1]/65 text-[#243B35] ring-1 ring-[#F5C6A5] hover:bg-[#FCE5D1]'
                        : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/50'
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

        {/* 2. Time-of-day & Course & Child Age Filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F0F6F4] pt-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#243B35]">
              <Clock className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
              <span>2. เลือกช่วงเวลาที่สะดวก</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'ทุกเวลา' },
                  { id: 'morning', label: 'เช้า (09–12 น.)' },
                  { id: 'afternoon', label: 'บ่าย (13–16 น.)' },
                  { id: 'evening', label: 'เย็น (16:30+)' },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setTimeFilter(slot.id)}
                  className={`min-h-[40px] rounded-xl px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    timeFilter === slot.id
                      ? 'bg-[#428D78] text-white'
                      : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/60'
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
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
              >
                <option value="all">ทุกคอร์ส</option>
                {MOCK_COURSE_TYPES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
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
                className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
              >
                <option value="all">แสดงทุกช่วงอายุ</option>
                {childrenList.slice(0, 15).map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.nickname} ({ch.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                ค้นหาชื่อคลาส/โค้ช
              </label>
              <SearchBar
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="เช่น ริบบิ้น, โค้ชเมย์..."
                ariaLabel="ค้นหาคลาสเรียน"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-[13px] font-medium text-[#243B35]">
            <input
              type="checkbox"
              checked={weekendOnly}
              onChange={(e) => setWeekendOnly(e.target.checked)}
              className="h-4 w-4 accent-[#428D78]"
            />
            <span>แสดงเฉพาะวันเสาร์–อาทิตย์</span>
          </label>

          {(selectedDayKey !== 'all' ||
            timeFilter !== 'all' ||
            courseFilter !== 'all' ||
            selectedChildId !== 'all' ||
            weekendOnly ||
            localSearch) && (
            <button
              type="button"
              onClick={() => {
                setSelectedDayKey('all');
                setTimeFilter('all');
                setCourseFilter('all');
                setSelectedChildId('all');
                setWeekendOnly(false);
                setLocalSearch('');
              }}
              className="text-[13px] font-semibold text-[#428D78] hover:underline"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          )}
        </div>
      </section>

      {/* Class Grid */}
      {filteredClasses.length === 0 ? (
        <EmptyState
          title="ไม่พบคลาสเรียนที่ตรงกับตัวกรอง"
          description="ลองเลือกวันอื่นหรือล้างตัวกรองช่วงเวลาเพื่อดูรอบเรียนทั้งหมด"
          actionLabel="แสดงคลาสทั้งหมด"
          onAction={() => {
            setSelectedDayKey('all');
            setTimeFilter('all');
            setCourseFilter('all');
            setSelectedChildId('all');
            setWeekendOnly(false);
            setLocalSearch('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredClasses.map((gymClass) => {
            const eligibleCount = childrenList.filter((ch) => {
              const age = calculateAgeAtDate(ch.dateOfBirth, gymClass.startAt);
              return age >= gymClass.minAge && age <= gymClass.maxAge;
            }).length;

            return (
              <ClassCard
                key={gymClass.id}
                gymClass={gymClass}
                eligibleChildCount={eligibleCount}
                onSelectClass={openBookingModal}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
