import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, MapPin, Tag, Users, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ClayStarMascot } from '../../components/common/ClayIllustrations';
import { ProgressBar } from '../../components/common/ProgressBar';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { WelcomeBanner } from '../../components/dashboard/WelcomeBanner';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { useCreditBaskets } from '../../hooks/useCreditBaskets';
import { listChildren } from '../../services/childService';
import { subscribeOpenClasses } from '../../services/classService';
import { listClassTypes } from '../../services/classTypeService';
import type { TimeOfDayFilter } from '../../types/domain';
import type { ChildRecord, ClassScheduleRecord, ClassTypeRecord } from '../../types/masterData';
import { calculateCompletedAgeYears } from '../../utils/ageCalculator';
import { hasClassStarted } from '../../utils/bookingValidation';
import {
  formatThaiDate,
  formatThaiTimeRange,
  getTimeOfDaySlot,
} from '../../utils/dateTime';

export function ParentDashboard() {
  const navigate = useNavigate();
  const { profile, parentRecord } = useAuth();
  const { eraFormat, searchQuery } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';
  const { summary: creditSummary, loading: creditsLoading } = useCreditBaskets(parentId);
  const { bookings } = useBookings({ parentId, enabled: Boolean(parentId), limitCount: 200 });

  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [openClasses, setOpenClasses] = useState<ClassScheduleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quickTimeFilter, setQuickTimeFilter] = useState<TimeOfDayFilter>('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    Promise.all([
      parentId ? listChildren({ parentId, limitCount: 500 }) : Promise.resolve([]),
      listClassTypes(100),
    ])
      .then(([kids, types]) => {
        if (!active) return;
        setChildren(kids);
        setClassTypes(types);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลจาก Firestore ได้');
      });

    const unsub = subscribeOpenClasses(
      (list) => {
        if (!active) return;
        setOpenClasses(list);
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
      unsub();
    };
  }, [parentId]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const activeChildren = useMemo(
    () => children.filter((c) => c.status === 'ACTIVE'),
    [children]
  );

  const upcomingBookingsCount = useMemo(() => {
    const nowMs = Date.now();
    return bookings.filter(
      (b) => b.status === 'BOOKED' && new Date(b.classSnapshot.startAt).getTime() > nowMs
    ).length;
  }, [bookings]);

  const upcomingOpenClasses = useMemo(() => {
    const now = new Date();
    return openClasses.filter((c) => !hasClassStarted(c, now));
  }, [openClasses]);

  const filteredQuickClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return upcomingOpenClasses
      .filter((c) => {
        if (quickTimeFilter !== 'all' && getTimeOfDaySlot(c.startAt) !== quickTimeFilter) {
          return false;
        }
        if (!q) return true;
        const typeName = classTypeMap.get(c.classTypeId)?.name ?? '';
        return `${c.className} ${typeName} ${c.instructor} ${c.location}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 6);
  }, [upcomingOpenClasses, quickTimeFilter, searchQuery, classTypeMap]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลจาก Firestore ไม่สำเร็จ"
        description={loadError}
      />
    );
  }

  const firstName =
    parentRecord?.fullName?.split(' ')[0] ??
    profile?.displayName?.split(' ')[0] ??
    'ผู้ปกครอง';

  return (
    <div className="space-y-6">
      <WelcomeBanner
        role="parent"
        title={`สวัสดีค่ะ, ${firstName}!`}
        subtitle="เชื่อมต่อ Cloud Firestore แล้ว — จัดการรายชื่อเด็กในความดูแลและดูตารางคลาสที่เปิดรับสมัครแบบเรียลไทม์"
        ctaLabel="ดูตารางคลาสเปิดรับทั้งหมด"
        onCtaClick={() => navigate('/parent/classes')}
      />

      {/* 4 Pastel KPI Cards */}
      <section aria-label="สรุปข้อมูลผู้ปกครอง" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tone="mint"
          title="เด็กในความดูแล"
          value={activeChildren.length}
          subtitle={`ทั้งหมด ${children.length} รายชื่อ (ตรวจอายุ 5–15 ปี)`}
          icon={<Users className="h-5 w-5" />}
          onClick={() => navigate('/parent/children')}
        />
        <StatCard
          tone="blue"
          title="รอบคลาสที่เปิดรับ"
          value={upcomingOpenClasses.length}
          subtitle="เลือกวันเวลาและจองได้ทันที"
          icon={<CalendarClock className="h-5 w-5" />}
          onClick={() => navigate('/parent/classes')}
        />
        <StatCard
          tone="peach"
          title="การจองที่จะมาถึง"
          value={upcomingBookingsCount}
          subtitle="ดูรายละเอียดหรือยกเลิกก่อนเริ่ม"
          icon={<Tag className="h-5 w-5" />}
          onClick={() => navigate('/parent/bookings')}
        />
        <StatCard
          tone="lavender"
          title="เครดิตพร้อมใช้"
          value={creditsLoading ? '...' : creditSummary.effectiveAvailable}
          subtitle={
            creditSummary.expiringSoonCredits > 0
              ? `ใกล้หมดอายุใน 7 วัน ${creditSummary.expiringSoonCredits} ครั้ง · จองไว้ ${creditSummary.reserved}`
              : `จองไว้ ${creditSummary.reserved} · ใช้แล้ว ${creditSummary.consumed} ครั้ง`
          }
          icon={<Wallet className="h-5 w-5" />}
          onClick={() => navigate('/parent/credits')}
        />
      </section>

      {/* Quick Time-Slot Picker Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รอบคลาสที่เปิดรับ (ซิงก์เรียลไทม์จาก Firestore)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              เลือกช่วงเวลาที่สะดวกเพื่อตรวจสอบรอบที่เหมาะกับอายุน้องในความดูแล
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white p-1.5 ring-1 ring-[#D4EDE3]">
            {(
              [
                { id: 'all', label: 'ทุกช่วงเวลา' },
                { id: 'morning', label: 'ช่วงเช้า' },
                { id: 'afternoon', label: 'ช่วงบ่าย' },
                { id: 'evening', label: 'ช่วงเย็น' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickTimeFilter(tab.id)}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  quickTimeFilter === tab.id
                    ? 'bg-[#428D78] text-white'
                    : 'text-[#64748B] hover:bg-[#F5F9F8] hover:text-[#243B35]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredQuickClasses.length === 0 ? (
          <EmptyState
            title="ยังไม่มีรอบคลาสที่เปิดรับในขณะนี้"
            description="เมื่อแอดมินเปิดรับรอบคลาสใหม่ (สถานะ OPEN) รายการจะแสดงที่นี่ทันที"
            actionLabel="จัดการรายชื่อเด็กของฉัน"
            onAction={() => navigate('/parent/children')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredQuickClasses.map((c) => {
              const seatsLeft = Math.max(0, c.maxCapacity - c.bookedCount);
              const eligibleCount = activeChildren.filter((ch) => {
                const age = calculateCompletedAgeYears(ch.dateOfBirth, c.classDate);
                return age >= c.minAge && age <= c.maxAge;
              }).length;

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
                        status={seatsLeft <= 0 ? 'Full' : 'Open'}
                        customLabel={seatsLeft <= 0 ? 'เต็ม' : `ว่าง ${seatsLeft} ที่`}
                      />
                    </div>
                    <h3 className="mt-3 font-display text-[18px] font-bold text-[#243B35]">
                      {c.className}
                    </h3>
                    <p className="mt-1 text-[13px] font-semibold text-[#24594B] tabular-nums">
                      {formatThaiDate(c.startAt, eraFormat)} · {formatThaiTimeRange(c.startAt, c.endAt)}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[#64748B]">
                      <MapPin className="h-3.5 w-3.5 text-[#428D78]" aria-hidden="true" />
                      <span>
                        อายุ {c.minAge}–{c.maxAge} ปี · {c.instructor} · {c.location}
                      </span>
                    </p>
                    <div className="mt-3">
                      <ProgressBar value={c.bookedCount} max={c.maxCapacity} />
                    </div>
                    {activeChildren.length > 0 && (
                      <p className="mt-2 text-[12px] font-semibold text-[#24594B] tabular-nums">
                        น้องเข้าเกณฑ์อายุ {eligibleCount} คน
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={seatsLeft <= 0}
                    onClick={() => navigate(`/parent/classes/${c.classId}`)}
                    className={`mt-4 min-h-[42px] w-full rounded-2xl px-4 py-2 text-[13px] font-semibold ${
                      seatsLeft <= 0
                        ? 'cursor-not-allowed bg-[#E2E8F0] text-[#64748B]'
                        : 'bg-[#D4EDE3] text-[#24594B] hover:bg-[#BFE3D4]'
                    }`}
                  >
                    {seatsLeft <= 0 ? 'ที่นั่งเต็ม' : 'เลือกเด็ก & จองคลาสนี้'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Clay CTA Banner */}
      <section className="clay-card-soft flex flex-col items-center justify-between gap-4 rounded-[24px] bg-[#EBE3F6] px-6 py-4 sm:flex-row">
        <div className="flex items-center gap-3.5 text-center sm:text-left">
          <ClayStarMascot size={46} />
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#243B35]">
              เตรียมข้อมูลเด็กในความดูแลไว้ให้พร้อม
            </h3>
            <p className="text-[13px] text-[#5B3E96]">
              สามารถเพิ่มรายชื่อน้อง 1–30+ คน และตรวจสอบช่วงอายุที่ตรงกับแต่ละคลาสได้ทันที
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/parent/children')}
          className="clay-button-primary min-h-[44px] shrink-0 rounded-2xl px-5 py-2.5 text-[14px] font-semibold whitespace-nowrap"
        >
          จัดการรายชื่อเด็ก
        </button>
      </section>
    </div>
  );
}
