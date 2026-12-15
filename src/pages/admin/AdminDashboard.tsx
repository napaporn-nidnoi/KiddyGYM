import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  CreditCard,
  FileClock,
  Tag,
  UserCheck,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressBar } from '../../components/common/ProgressBar';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { WelcomeBanner } from '../../components/dashboard/WelcomeBanner';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { listAuditLogs } from '../../services/auditService';
import { listChildren } from '../../services/childService';
import { listClasses } from '../../services/classService';
import { listClassTypes } from '../../services/classTypeService';
import { listCourses } from '../../services/courseService';
import { listParents } from '../../services/parentService';
import type { ParentDoc } from '../../types/auth';
import type {
  AuditLogRecord,
  ChildRecord,
  ClassScheduleRecord,
  ClassTypeRecord,
  CoursePackageRecord,
} from '../../types/masterData';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';
import { formatSatangToThb } from '../../utils/dateUtils';

export function AdminDashboard() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat } = usePrototypeApp();

  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [courses, setCourses] = useState<CoursePackageRecord[]>([]);
  const [classes, setClasses] = useState<ClassScheduleRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pList, cList, ctList, crsList, clsList, logs] = await Promise.all([
        listParents(200),
        listChildren({ limitCount: 500 }),
        listClassTypes(100),
        listCourses({ limitCount: 100 }),
        listClasses({ limitCount: 200 }),
        listAuditLogs({ limitCount: 8 }),
      ]);
      setParents(pList);
      setChildren(cList);
      setClassTypes(ctList);
      setCourses(crsList);
      setClasses(clsList);
      setAuditLogs(logs);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดภาพรวมจาก Firestore ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลแดชบอร์ดจาก Firestore ไม่สำเร็จ"
        description={loadError}
        onRetry={() => void loadDashboard()}
      />
    );
  }

  const activeParentsCount = parents.filter((p) => p.status === 'active').length;
  const pendingBindCount = parents.filter((p) => !p.authUid).length;
  const activeChildrenCount = children.filter((c) => c.status === 'ACTIVE').length;
  const activeCoursesCount = courses.filter((c) => c.status === 'ACTIVE').length;
  const activeClassTypesCount = classTypes.filter((t) => t.status === 'ACTIVE').length;
  const openClasses = classes.filter((c) => c.status === 'OPEN');
  const displayClasses = classes.slice(0, 5);

  return (
    <div className="space-y-6">
      <WelcomeBanner
        role="admin"
        title={`สวัสดีค่ะ, ${profile?.displayName ?? 'แอดมิน'} · ศูนย์จัดการ KiddyGym`}
        subtitle="เชื่อมต่อ Cloud Firestore แล้ว — จัดการผู้ปกครอง เด็ก ประเภทคลาส แพ็กเกจคอร์ส และตารางคลาสได้จากข้อมูลจริง"
        ctaLabel="จัดการตารางคลาส"
        onCtaClick={() => navigate('/admin/classes')}
      />

      {/* Primary 4 Pastel KPI Cards */}
      <section aria-label="ตัวชี้วัดหลักแอดมิน" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tone="lavender"
          title="ผู้ปกครองที่ใช้งานอยู่"
          value={activeParentsCount}
          subtitle={`ทั้งหมด ${parents.length} · รอเข้าสู่ระบบครั้งแรก ${pendingBindCount}`}
          icon={<UserCheck className="h-5 w-5" />}
          onClick={() => navigate('/admin/parents')}
        />
        <StatCard
          tone="mint"
          title="เด็กในระบบ (ACTIVE)"
          value={activeChildrenCount}
          subtitle={`ทั้งหมด ${children.length} รายชื่อ (5–15 ปี)`}
          icon={<Users className="h-5 w-5" />}
          onClick={() => navigate('/admin/children')}
        />
        <StatCard
          tone="peach"
          title="แพ็กเกจคอร์สเปิดขาย"
          value={activeCoursesCount}
          subtitle={`ประเภทคลาส ${activeClassTypesCount} ประเภท`}
          icon={<BookOpen className="h-5 w-5" />}
          onClick={() => navigate('/admin/courses')}
        />
        <StatCard
          tone="blue"
          title="รอบคลาสเปิดรับ (OPEN)"
          value={openClasses.length}
          subtitle={`ทั้งหมด ${classes.length} รอบในตาราง`}
          icon={<CalendarCheck className="h-5 w-5" />}
          onClick={() => navigate('/admin/classes')}
        />
      </section>

      {/* Secondary Quick Links Strip */}
      <section className="clay-card grid grid-cols-2 gap-4 rounded-[22px] p-4 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate('/admin/parents')}
          className="flex items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F5F9F8]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBE3F6] text-[#5B3E96]">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[12px] text-[#64748B]">อนุญาตอีเมลผู้ปกครอง</p>
            <p className="font-display text-[15px] font-bold text-[#243B35]">จัดการสิทธิ์</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/class-types')}
          className="flex items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F5F9F8]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4EDE3] text-[#24594B]">
            <Tag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[12px] text-[#64748B]">ประเภทคลาสเรียน</p>
            <p className="font-display text-[15px] font-bold text-[#243B35] tabular-nums">
              {classTypes.length} ประเภท
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/courses')}
          className="flex items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F5F9F8]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE5D1] text-[#D97706]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[12px] text-[#64748B]">แพ็กเกจคอร์ส</p>
            <p className="font-display text-[15px] font-bold text-[#243B35] tabular-nums">
              {courses.length} แพ็กเกจ
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/payments')}
          className="flex items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F5F9F8]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE8F8] text-[#1D4ED8]">
            <CreditCard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[12px] text-[#64748B]">รับชำระเงิน & เติมเครดิต</p>
            <p className="font-display text-[15px] font-bold text-[#243B35]">บันทึกรับชำระ</p>
          </div>
        </button>
      </section>

      {/* Live Classes Schedule Table */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[19px] font-bold text-[#243B35]">
              ตารางคลาสเรียนใน Cloud Firestore ({classes.length} รอบ)
            </h3>
            <p className="text-[12px] text-[#64748B]">
              ข้อมูลจริงจากคอลเลกชัน classes · สามารถสร้าง แก้ไข และเปิด/ปิดรับจองได้ที่หน้าจัดการคลาส
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/classes')}
            className="text-[13px] font-semibold text-[#428D78] hover:underline"
          >
            ดูตารางทั้งหมด
          </button>
        </div>

        {displayClasses.length === 0 ? (
          <EmptyState
            title="ยังไม่มีรอบคลาสใน Firestore"
            description="เริ่มต้นสร้างประเภทคลาสและเปิดรอบคลาสเรียนแรกของยิมได้ทันที"
            actionLabel="ไปหน้าสร้างรอบคลาส"
            onAction={() => navigate('/admin/classes')}
          />
        ) : (
          <DataTable
            rowKey={(row) => row.classId}
            rows={displayClasses}
            columns={[
              {
                key: 'name',
                header: 'ชื่อคลาส / ประเภท',
                render: (row) => (
                  <div>
                    <p className="font-semibold text-[#243B35]">{row.className}</p>
                    <p className="text-[12px] text-[#64748B]">
                      {classTypeMap.get(row.classTypeId)?.name ?? row.classTypeId} · {row.location} ·{' '}
                      {row.instructor}
                    </p>
                  </div>
                ),
              },
              {
                key: 'time',
                header: 'วัน & เวลาเรียน',
                render: (row) => (
                  <div className="tabular-nums">
                    <p className="font-medium text-[#243B35]">
                      {formatThaiDate(row.startAt, eraFormat)}
                    </p>
                    <p className="text-[12px] text-[#64748B]">
                      {formatThaiTimeRange(row.startAt, row.endAt)}
                    </p>
                  </div>
                ),
              },
              {
                key: 'age',
                header: 'ช่วงอายุ',
                render: (row) => (
                  <span className="tabular-nums">
                    {row.minAge}–{row.maxAge} ปี
                  </span>
                ),
              },
              {
                key: 'capacity',
                header: 'จอง / ความจุ',
                render: (row) => (
                  <div className="w-36">
                    <ProgressBar value={row.bookedCount} max={row.maxCapacity} />
                    <span className="mt-1 block text-[12px] text-[#64748B] tabular-nums">
                      {row.bookedCount} / {row.maxCapacity} ที่นั่ง
                    </span>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'สถานะ',
                align: 'right',
                render: (row) => (
                  <StatusBadge
                    status={row.status === 'OPEN' ? 'Open' : row.status === 'DRAFT' ? 'Pending' : 'Closed'}
                    customLabel={row.status}
                  />
                ),
              },
            ]}
          />
        )}
      </section>

      {/* Bottom 2-column: Active Courses & Live Audit Logs */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="clay-card rounded-[24px] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[18px] font-bold text-[#243B35]">
              แพ็กเกจคอร์สในระบบ ({courses.length})
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/courses')}
              className="text-[13px] font-semibold text-[#428D78] hover:underline"
            >
              จัดการแพ็กเกจ
            </button>
          </div>
          {courses.length === 0 ? (
            <p className="mt-4 text-[13px] text-[#64748B]">
              ยังไม่มีแพ็กเกจคอร์สใน Firestore
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {courses.slice(0, 5).map((crs) => (
                <li
                  key={crs.courseId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F9F8] p-3.5"
                >
                  <div>
                    <p className="font-semibold text-[#243B35]">{crs.courseName}</p>
                    <p className="text-[12px] text-[#64748B] tabular-nums">
                      {crs.creditAmount} ครั้ง · ฿{formatSatangToThb(crs.priceSatang)} · {crs.validityDays} วัน
                    </p>
                  </div>
                  <StatusBadge
                    status={crs.status === 'ACTIVE' ? 'Approved' : 'Closed'}
                    customLabel={crs.status}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="clay-card rounded-[24px] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-[18px] font-bold text-[#243B35]">
              <FileClock className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
              <span>บันทึกตรวจสอบล่าสุด (Firestore Audit Logs)</span>
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/parents')}
              className="text-[13px] font-semibold text-[#428D78] hover:underline"
            >
              ดูเพิ่มเติม
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="mt-4 text-[13px] text-[#64748B]">
              ยังไม่มีบันทึก Audit Log ใน Firestore
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#F0F6F4]">
              {auditLogs.map((log) => (
                <li key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="text-[14px] font-semibold text-[#243B35]">{log.summary}</p>
                  <p className="font-mono text-[11px] text-[#64748B]">
                    {log.action} · target: {log.targetId}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
