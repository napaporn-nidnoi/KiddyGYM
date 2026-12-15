import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Filter,
  RotateCcw,
  Square,
  Users,
} from 'lucide-react';
import type { EvaluatedChildForBooking } from '../../types/booking';
import { SearchBar } from '../common/SearchBar';
import { EmptyState, Pagination } from '../common/UiStates';

const PAGE_SIZE = 15;

export interface ChildSelectorProps {
  evaluations: EvaluatedChildForBooking[];
  selectedChildIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  minAge: number;
  maxAge: number;
  disabled?: boolean;
}

export function ChildSelector({
  evaluations,
  selectedChildIds,
  onChangeSelectedIds,
  minAge,
  maxAge,
  disabled = false,
}: ChildSelectorProps) {
  const [search, setSearch] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE'>('ALL');
  const [ageBucket, setAgeBucket] = useState<'ALL' | '5-7' | '8-11' | '12-15'>('ALL');
  const [page, setPage] = useState(1);

  const selectedSet = useMemo(() => new Set(selectedChildIds), [selectedChildIds]);

  const allEligibleIds = useMemo(
    () => evaluations.filter((e) => e.eligible).map((e) => e.childId),
    [evaluations]
  );

  const filteredEvaluations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluations.filter((ev) => {
      if (eligibilityFilter === 'ELIGIBLE' && !ev.eligible) return false;
      if (eligibilityFilter === 'INELIGIBLE' && ev.eligible) return false;
      if (ageBucket === '5-7' && (ev.ageAtClass < 5 || ev.ageAtClass > 7)) return false;
      if (ageBucket === '8-11' && (ev.ageAtClass < 8 || ev.ageAtClass > 11)) return false;
      if (ageBucket === '12-15' && (ev.ageAtClass < 12 || ev.ageAtClass > 15)) return false;
      if (!q) return true;
      return `${ev.nickname} ${ev.firstName} ${ev.lastName} ${ev.childId}`
        .toLowerCase()
        .includes(q);
    });
  }, [evaluations, eligibilityFilter, ageBucket, search]);

  const filteredEligibleIds = useMemo(
    () => filteredEvaluations.filter((e) => e.eligible).map((e) => e.childId),
    [filteredEvaluations]
  );

  const totalPages = Math.max(1, Math.ceil(filteredEvaluations.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredEvaluations.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [search, eligibilityFilter, ageBucket]);

  const toggleChild = (ev: EvaluatedChildForBooking) => {
    if (disabled || !ev.eligible) return;
    const next = new Set(selectedSet);
    if (next.has(ev.childId)) {
      next.delete(ev.childId);
    } else {
      next.add(ev.childId);
    }
    onChangeSelectedIds(Array.from(next));
  };

  const handleSelectAllEligible = () => {
    if (disabled) return;
    onChangeSelectedIds(Array.from(new Set(allEligibleIds)));
  };

  const handleSelectFilteredEligible = () => {
    if (disabled) return;
    const next = new Set(selectedSet);
    for (const cid of filteredEligibleIds) {
      next.add(cid);
    }
    onChangeSelectedIds(Array.from(next));
  };

  const handleClear = () => {
    if (disabled) return;
    onChangeSelectedIds([]);
  };

  return (
    <section className="clay-card rounded-[24px] p-5" aria-label="เลือกเด็กเข้าเรียน">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-[19px] font-bold text-[#243B35]">
            <Users className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
            <span>เลือกรายชื่อเด็กเข้าเรียน</span>
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B] tabular-nums">
            คลาสนี้รับช่วงอายุ {minAge}–{maxAge} ปี (คำนวณอายุเต็มปี ณ วันเรียน) · เด็กทั้งหมด{' '}
            {evaluations.length} คน · เข้าเกณฑ์ {allEligibleIds.length} คน
          </p>
        </div>

        <div className="rounded-2xl bg-[#D4EDE3] px-3.5 py-2 text-[13px] font-bold text-[#24594B] tabular-nums">
          เลือกแล้ว {selectedChildIds.length} คน
        </div>
      </div>

      {/* Search & Filter Row */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อเล่น, ชื่อจริง หรือรหัสเด็ก..."
            ariaLabel="ค้นหารายชื่อเด็กในบัญชี"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="sr-only" htmlFor="child-eligibility-filter">
            กรองตามสิทธิ์การจอง
          </label>
          <select
            id="child-eligibility-filter"
            value={eligibilityFilter}
            onChange={(e) =>
              setEligibilityFilter(e.target.value as 'ALL' | 'ELIGIBLE' | 'INELIGIBLE')
            }
            className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
          >
            <option value="ALL">สถานะสิทธิ์: ทั้งหมด ({evaluations.length})</option>
            <option value="ELIGIBLE">เข้าเกณฑ์ ({allEligibleIds.length})</option>
            <option value="INELIGIBLE">
              ไม่เข้าเกณฑ์ ({evaluations.length - allEligibleIds.length})
            </option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="sr-only" htmlFor="child-age-filter">
            กรองตามช่วงอายุ
          </label>
          <div className="relative">
            <select
              id="child-age-filter"
              value={ageBucket}
              onChange={(e) => setAgeBucket(e.target.value as 'ALL' | '5-7' | '8-11' | '12-15')}
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ช่วงอายุ: ทั้งหมด</option>
              <option value="5-7">อายุ 5–7 ปี</option>
              <option value="8-11">อายุ 8–11 ปี</option>
              <option value="12-15">อายุ 12–15 ปี</option>
            </select>
          </div>
        </div>
      </div>

      {/* Explicit Bulk Selection Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F9F8] p-3 ring-1 ring-[#D4EDE3]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || allEligibleIds.length === 0}
            onClick={handleSelectAllEligible}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D4EDE3] px-3.5 py-2 text-[13px] font-semibold text-[#24594B] hover:bg-[#BFE3D4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              เลือกเด็กที่มีสิทธิ์ทั้งหมด ({allEligibleIds.length})
            </span>
          </button>

          <button
            type="button"
            disabled={disabled || filteredEligibleIds.length === 0}
            onClick={handleSelectFilteredEligible}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#DCE8F8] px-3.5 py-2 text-[13px] font-semibold text-[#29528A] hover:bg-[#C8DCF6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Filter className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              เลือกเฉพาะที่กรอง ({filteredEligibleIds.length})
            </span>
          </button>

          <button
            type="button"
            disabled={disabled || selectedChildIds.length === 0}
            onClick={handleClear}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[13px] font-semibold text-[#64748B] ring-1 ring-[#CBD5E1] hover:text-[#243B35] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>ล้างการเลือก</span>
          </button>
        </div>

        <span className="text-[12px] text-[#64748B] tabular-nums">
          แสดง {pageItems.length} จาก {filteredEvaluations.length} รายชื่อ
        </span>
      </div>

      {/* Children Cards List */}
      <div className="mt-4">
        {evaluations.length === 0 ? (
          <EmptyState
            title="ยังไม่มีรายชื่อเด็กในบัญชี"
            description="กรุณาเพิ่มรายชื่อเด็กในหน้า 'เด็กในความดูแล' ก่อนทำการจองคลาส"
          />
        ) : pageItems.length === 0 ? (
          <EmptyState
            title="ไม่พบรายชื่อเด็กที่ตรงกับคำค้นหา"
            description="ลองปรับคำค้นหาหรือล้างตัวกรองเพื่อดูรายชื่อทั้งหมด"
            actionLabel="ล้างตัวกรอง"
            onAction={() => {
              setSearch('');
              setEligibilityFilter('ALL');
              setAgeBucket('ALL');
            }}
          />
        ) : (
          <div className="space-y-2.5">
            {pageItems.map((ev) => {
              const isSelected = selectedSet.has(ev.childId);
              const isIneligible = !ev.eligible;

              return (
                <button
                  key={ev.childId}
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  aria-disabled={disabled || isIneligible}
                  disabled={disabled || isIneligible}
                  onClick={() => toggleChild(ev)}
                  className={`flex min-h-[56px] w-full items-start justify-between gap-3 rounded-2xl p-3.5 text-left transition-all ${
                    isIneligible
                      ? 'cursor-not-allowed bg-[#F8FAFC] opacity-75 ring-1 ring-[#E2E8F0]'
                      : isSelected
                        ? 'bg-[#D4EDE3]/55 ring-2 ring-[#428D78]'
                        : 'bg-white ring-1 ring-[#D4EDE3] hover:bg-[#F5F9F8]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center">
                      {isSelected ? (
                        <CheckSquare className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
                      ) : (
                        <Square
                          className={`h-5 w-5 ${isIneligible ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}
                          aria-hidden="true"
                        />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[16px] font-bold text-[#243B35]">
                          {ev.nickname}
                        </span>
                        <span className="text-[13px] text-[#64748B]">
                          {ev.firstName} {ev.lastName}
                        </span>
                        <span className="rounded-lg bg-[#F5F9F8] px-2 py-0.5 text-[12px] font-semibold text-[#24594B] tabular-nums ring-1 ring-[#D4EDE3]">
                          อายุ {ev.ageAtClass} ปี
                        </span>
                      </div>

                      {isIneligible && ev.reason ? (
                        <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{ev.reason}</p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[12px] font-medium text-[#16A34A]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>พร้อมจองเข้าคลาสนี้ (ใช้ 1 เครดิต)</span>
                        </p>
                      )}

                      {ev.overlapWarning && (
                        <p className="mt-1 flex items-center gap-1 text-[12px] font-medium text-[#D97706]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>คำเตือนเวลาซ้อน: {ev.overlapWarning}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-xl px-2.5 py-1 text-[12px] font-semibold ${
                      ev.alreadyBooked
                        ? 'bg-[#DCE8F8] text-[#29528A]'
                        : isIneligible
                          ? 'bg-[#FEE2E2] text-[#DC2626]'
                          : isSelected
                            ? 'bg-[#428D78] text-white'
                            : 'bg-[#F5F9F8] text-[#24594B]'
                    }`}
                  >
                    {ev.alreadyBooked
                      ? 'จองแล้ว'
                      : isIneligible
                        ? 'ไม่เข้าเกณฑ์'
                        : isSelected
                          ? 'เลือกแล้ว'
                          : 'เลือกได้'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
      </div>
    </section>
  );
}
