import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Info, Layers } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressBar } from '../../components/common/ProgressBar';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { CreditBasketCard } from '../../components/credits/CreditBasketCard';
import { CreditSummary } from '../../components/credits/CreditSummary';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useCreditBaskets } from '../../hooks/useCreditBaskets';
import { listClassTypes } from '../../services/classTypeService';
import type { ClassTypeRecord } from '../../types/masterData';
import { formatThaiDate } from '../../utils/dateTime';

export function CreditsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const { baskets, summary, groupedByCourse, loading, error, syncStatus } =
    useCreditBaskets(parentId || null);

  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [expandedCourses, setExpandedCourses] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void listClassTypes(100)
      .then(setClassTypes)
      .catch(() => {
        // Non-fatal fallback to IDs
      });
  }, []);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const toggleCourse = (courseId: string) => {
    setExpandedCourses((prev) => ({
      ...prev,
      [courseId]: prev[courseId] === undefined ? false : !prev[courseId],
    }));
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดตะกร้าเครดิตไม่สำเร็จ"
        description={error}
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <CreditSummary
          summary={summary}
          syncStatus={syncStatus}
          eraFormat={eraFormat}
          title="ตะกร้าเครดิตของฉัน"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#DCE8F8]/55 px-4 py-3 text-[13px] text-[#1E3A5F]">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              ใช้เครดิตรวมทุกเด็กในบัญชี (1 เครดิตต่อเด็ก 1 คนต่อคลาส) และเลือกตัดจากรอบที่ใกล้หมดอายุก่อน (FEFO) · หากต้องการซื้อแพ็กเกจเพิ่มเติมกรุณาติดต่อแอดมินของยิม
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/parent/transactions')}
            className="text-[13px] font-semibold text-[#24594B] hover:underline whitespace-nowrap shrink-0"
          >
            ดูประวัติเครดิตทั้งหมด
          </button>
        </div>
      </section>

      {baskets.length === 0 ? (
        <EmptyState
          title="ยังไม่มีตะกร้าเครดิตในบัญชีของคุณ"
          description="เมื่อแอดมินบันทึกรับชำระค่าแพ็กเกจคอร์สเรียน ยอดเครดิตพร้อมใช้และวันหมดอายุจะแสดงแบบเรียลไทม์ที่นี่"
          actionLabel="ดูตารางคลาสเปิดรับ"
          onAction={() => navigate('/parent/classes')}
        />
      ) : (
        <section className="space-y-4">
          <h3 className="font-display text-[19px] font-bold text-[#243B35]">
            เครดิตแยกตามคอร์ส ({groupedByCourse.length} คอร์ส · {baskets.length} รอบซื้อ)
          </h3>

          <div className="space-y-4">
            {groupedByCourse.map((group) => {
              const isExpanded = expandedCourses[group.courseId] ?? true;
              const allowedNames =
                group.accessType === 'ALL_CLASSES'
                  ? ['ใช้ได้ทุกประเภทคลาส']
                  : group.allowedClassTypeIds.map(
                      (id) => classTypeMap.get(id)?.name ?? id
                    );

              return (
                <article key={group.courseId} className="clay-card rounded-[24px] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EBE3F6] text-[#5B3E96]">
                        <Layers className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="font-display text-[18px] font-bold text-[#243B35]">
                          {group.courseName}
                        </h4>
                        <p className="text-[12px] text-[#64748B]">
                          {group.baskets.length} รอบซื้อ · {allowedNames.join(' / ')}
                          {group.earliestExpiryAt
                            ? ` · หมดอายุเร็วสุด ${formatThaiDate(group.earliestExpiryAt, eraFormat)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-[12px] text-[#64748B]">พร้อมใช้จริง</p>
                        <p className="font-display text-[22px] font-bold text-[#428D78] tabular-nums">
                          {group.summary.effectiveAvailable} / {group.summary.totalPurchased} ครั้ง
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCourse(group.courseId)}
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-2xl bg-[#F5F9F8] px-3 py-2 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            <span>ซ่อนรอบซื้อ</span>
                          </>
                        ) : (
                          <>
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            <span>ดู {group.baskets.length} รอบซื้อ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <ProgressBar
                      value={group.summary.effectiveAvailable}
                      max={group.summary.totalPurchased}
                    />
                  </div>

                  {isExpanded && (
                    <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#E6EFEA] pt-4 lg:grid-cols-2">
                      {group.baskets.map((basket) => (
                        <CreditBasketCard
                          key={basket.basketId}
                          basket={basket}
                          classTypeMap={classTypeMap}
                        />
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
