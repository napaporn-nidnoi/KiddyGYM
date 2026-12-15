import React, { useMemo, useState } from 'react';
import { CheckSquare, RotateCcw, Users } from 'lucide-react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { Child, ChildDatasetSize } from '../../types/domain';
import {
  evaluateChildrenForClass,
  filterEvaluatedChildren,
  mergeUniqueChildIds,
} from '../../utils/childFilter';
import { SearchBar } from '../common/SearchBar';
import { ChildSelectionCard } from './ChildSelectionCard';
import { EmptyState } from '../common/UiStates';

interface ChildSelectorPanelProps {
  childrenList: Child[];
  targetDateIso: string;
  minAge?: number;
  maxAge?: number;
  bookedChildIds?: Set<string>;
  selectedIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
}

const DATASET_SIZES: ChildDatasetSize[] = [1, 30, 50];

export function ChildSelectorPanel({
  childrenList,
  targetDateIso,
  minAge = 5,
  maxAge = 15,
  bookedChildIds = new Set(),
  selectedIds,
  onChangeSelectedIds,
}: ChildSelectorPanelProps) {
  const { childDatasetSize, setChildDatasetSize } = usePrototypeApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [ageFilter, setAgeFilter] = useState<'all' | '5-7' | '8-10' | '11-15'>('all');
  const [eligibilityOnly, setEligibilityOnly] = useState(false);

  const evaluatedAll = useMemo(
    () =>
      evaluateChildrenForClass({
        children: childrenList,
        targetDateIso,
        minAge,
        maxAge,
        bookedChildIds,
      }),
    [childrenList, targetDateIso, minAge, maxAge, bookedChildIds]
  );

  const filteredItems = useMemo(
    () =>
      filterEvaluatedChildren(evaluatedAll, {
        searchQuery,
        ageFilter,
        eligibilityOnly,
      }),
    [evaluatedAll, searchQuery, ageFilter, eligibilityOnly]
  );

  const allEligibleIds = useMemo(
    () => evaluatedAll.filter((i) => i.isEligible).map((i) => i.child.id),
    [evaluatedAll]
  );

  const filteredEligibleIds = useMemo(
    () => filteredItems.filter((i) => i.isEligible).map((i) => i.child.id),
    [filteredItems]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const handleToggle = (childId: string) => {
    if (selectedSet.has(childId)) {
      onChangeSelectedIds(selectedIds.filter((id) => id !== childId));
    } else {
      onChangeSelectedIds(mergeUniqueChildIds(selectedIds, [childId]));
    }
  };

  return (
    <div className="space-y-3">
      {/* Dataset Size Switcher for Module 01 AC04 verification (1 / 30 / 50 children) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#EBE3F6]/65 px-3.5 py-2.5 text-[12px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#243B35]">
          <Users className="h-4 w-4 text-[#5B3E96]" aria-hidden="true" />
          <span>ขนาดชุดข้อมูลเด็กจำลอง:</span>
        </span>
        <div className="flex items-center gap-1.5">
          {DATASET_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => {
                setChildDatasetSize(sz);
                onChangeSelectedIds([]);
              }}
              className={`min-h-[34px] rounded-xl px-3 py-1 font-semibold tabular-nums transition-colors ${
                childDatasetSize === sz
                  ? 'bg-[#428D78] text-white'
                  : 'bg-white text-[#243B35] hover:bg-[#D4EDE3]'
              }`}
            >
              {sz} คน
            </button>
          ))}
        </div>
      </div>

      {/* Search + Age Filter */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="ค้นหาชื่อเล่น, ชื่อจริง, รหัส CHD-..."
          ariaLabel="ค้นหารายชื่อเด็ก"
          className="flex-1"
        />
        <select
          aria-label="กรองช่วงอายุ"
          value={ageFilter}
          onChange={(e) => setAgeFilter(e.target.value as 'all' | '5-7' | '8-10' | '11-15')}
          className="min-h-[44px] rounded-2xl bg-white px-3.5 text-base font-medium text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
        >
          <option value="all">ทุกช่วงอายุ</option>
          <option value="5-7">อายุ 5–7 ปี</option>
          <option value="8-10">อายุ 8–10 ปี</option>
          <option value="11-15">อายุ 11–15 ปี</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#D4EDE3]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeSelectedIds(mergeUniqueChildIds([], allEligibleIds))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D4EDE3] px-3 py-1.5 text-[13px] font-semibold text-[#24594B] hover:bg-[#C1E4D6]"
          >
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
            <span>เลือกทั้งหมดที่มีสิทธิ์ ({allEligibleIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSelectedIds(mergeUniqueChildIds(selectedIds, filteredEligibleIds))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#DCE8F8] px-3 py-1.5 text-[13px] font-semibold text-[#29528A] hover:bg-[#C8DCF6]"
          >
            <span>เลือกเฉพาะผลค้นหา ({filteredEligibleIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSelectedIds([])}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F9F8] px-3 py-1.5 text-[13px] font-semibold text-[#64748B] hover:text-[#243B35]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ล้างการเลือก</span>
          </button>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#243B35]">
          <input
            type="checkbox"
            checked={eligibilityOnly}
            onChange={(e) => setEligibilityOnly(e.target.checked)}
            className="h-4 w-4 accent-[#428D78]"
          />
          <span>แสดงเฉพาะผู้เข้าเกณฑ์</span>
        </label>
      </div>

      {/* Summary counter */}
      <div className="flex items-center justify-between px-1 text-[13px] text-[#64748B] tabular-nums">
        <span>
          แสดง {filteredItems.length} จาก {evaluatedAll.length} คน (เข้าเกณฑ์ {allEligibleIds.length} คน)
        </span>
        <span className="font-bold text-[#24594B]">
          เลือกแล้ว {selectedIds.length} คน
        </span>
      </div>

      {/* Scrollable list */}
      {filteredItems.length === 0 ? (
        <EmptyState
          title="ไม่พบรายชื่อเด็กที่ตรงเงื่อนไข"
          description="ลองปรับคำค้นหาหรือช่วงอายุใหม่"
          actionLabel="ล้างตัวกรอง"
          onAction={() => {
            setSearchQuery('');
            setAgeFilter('all');
            setEligibilityOnly(false);
          }}
        />
      ) : (
        <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
          {filteredItems.map((item) => (
            <ChildSelectionCard
              key={item.child.id}
              item={item}
              selected={selectedSet.has(item.child.id)}
              onToggle={handleToggle}
              minAge={minAge}
              maxAge={maxAge}
            />
          ))}
        </div>
      )}
    </div>
  );
}
