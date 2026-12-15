import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Edit3,
  LayoutGrid,
  List,
  Plus,
} from 'lucide-react';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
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
import { CourseForm } from '../../components/courses/CourseForm';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { listClassTypes } from '../../services/classTypeService';
import {
  createCourse,
  listCourses,
  setCourseStatus,
  updateCourse,
} from '../../services/courseService';
import type {
  ClassTypeRecord,
  CourseAccessType,
  CoursePackageInput,
  CoursePackageRecord,
  MasterStatus,
} from '../../types/masterData';
import { formatSatangToThb } from '../../utils/dateUtils';

const PAGE_SIZE = 9;

export function CoursesPage() {
  const { profile } = useAuth();
  const { pushToast } = usePrototypeApp();

  const [courses, setCourses] = useState<CoursePackageRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterStatus>('ALL');
  const [accessFilter, setAccessFilter] = useState<'ALL' | CourseAccessType>('ALL');
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCourse, setEditingCourse] = useState<CoursePackageRecord | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [statusTarget, setStatusTarget] = useState<CoursePackageRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [courseList, typeList] = await Promise.all([listCourses(), listClassTypes()]);
      setCourses(courseList);
      setClassTypes(typeList);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดแพ็กเกจคอร์สได้');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (accessFilter !== 'ALL' && c.accessType !== accessFilter) return false;
      if (!q) return true;
      return `${c.courseName} ${c.description} ${c.courseId}`.toLowerCase().includes(q);
    });
  }, [courses, search, statusFilter, accessFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, accessFilter]);

  const handleSubmit = async (values: CoursePackageInput) => {
    setSubmitting(true);
    try {
      const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
      const res =
        modalMode === 'edit' && editingCourse
          ? await updateCourse(
              actor,
              editingCourse.courseId,
              values,
              activeClassTypeIdSet,
              editingCourse.updatedAt
            )
          : await createCourse(actor, values, activeClassTypeIdSet);

      if (res.ok) {
        setModalMode(null);
        setEditingCourse(undefined);
        await loadData();
        pushToast({
          tone: 'success',
          title: modalMode === 'edit' ? 'แก้ไขแพ็กเกจคอร์สแล้ว' : 'สร้างแพ็กเกจคอร์สแล้ว',
          description: `${res.data?.courseName} · ${res.data?.creditAmount} ครั้ง`,
        });
      }
      return res;
    } finally {
      setSubmitting(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    const item = statusTarget;
    setStatusTarget(null);
    const nextStatus: MasterStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await setCourseStatus(
      { uid: profile?.uid ?? '', role: 'admin' },
      item.courseId,
      nextStatus
    );
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await loadData();
    pushToast({
      tone: 'success',
      title: nextStatus === 'INACTIVE' ? 'ปิดใช้งานแพ็กเกจแล้ว' : 'เปิดใช้งานแพ็กเกจแล้ว',
      description: `${item.courseName} · ไม่กระทบเครดิตที่ผู้ปกครองซื้อไปแล้ว`,
    });
  };

  const formatAccessLabel = (course: CoursePackageRecord) => {
    if (course.accessType === 'ALL_CLASSES') return 'ใช้ได้ทุกประเภทคลาส';
    const names = course.allowedClassTypeIds.map(
      (id) => classTypeMap.get(id)?.name ?? id
    );
    return names.join(', ');
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดแพ็กเกจคอร์สไม่สำเร็จ"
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
              คอร์ส & แพ็กเกจเครดิต ({filtered.length} แพ็กเกจ)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              กำหนดจำนวนครั้ง ราคา (เก็บหน่วยสตางค์) วันหมดอายุ และสิทธิ์ประเภทคลาส — การแก้ไขแพ็กเกจไม่ย้อนเปลี่ยนสิทธิ์ที่ซื้อแล้ว
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-[#F5F9F8] p-1 ring-1 ring-[#D4EDE3]">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'card' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                <span>การ์ด</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'table' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <List className="h-4 w-4" />
                <span>ตาราง</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCourse(undefined);
                setModalMode('create');
              }}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>สร้างแพ็กเกจใหม่</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-sm">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาชื่อแพ็กเกจ..."
              ariaLabel="ค้นหาแพ็กเกจคอร์ส"
            />
          </div>
          <FilterPanel>
            <select
              aria-label="กรองประเภทสิทธิ์คอร์ส"
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value as 'ALL' | CourseAccessType)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สิทธิ์คลาส: ทั้งหมด</option>
              <option value="ALL_CLASSES">ALL_CLASSES (ทุกคลาส)</option>
              <option value="SPECIFIC_CLASSES">SPECIFIC_CLASSES (เฉพาะประเภท)</option>
            </select>
            <select
              aria-label="กรองสถานะคอร์ส"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MasterStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="ACTIVE">เปิดขาย (ACTIVE)</option>
              <option value="INACTIVE">ปิดใช้งาน (INACTIVE)</option>
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5">
          {pageItems.length === 0 ? (
            <EmptyState
              title="ยังไม่มีแพ็กเกจคอร์สเรียน"
              description="สร้างแพ็กเกจคอร์สแรกเพื่อกำหนดจำนวนเครดิต ราคา และระยะเวลาการใช้งาน"
              actionLabel="สร้างแพ็กเกจแรก"
              onAction={() => {
                setEditingCourse(undefined);
                setModalMode('create');
              }}
            />
          ) : viewMode === 'card' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pageItems.map((course) => (
                <article
                  key={course.courseId}
                  className="flex flex-col justify-between rounded-[22px] bg-[#F5F9F8] p-5 ring-1 ring-[#D4EDE3]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D4EDE3] text-[#24594B]">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <StatusBadge
                        status={course.status === 'ACTIVE' ? 'Approved' : 'Closed'}
                        customLabel={course.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'}
                      />
                    </div>
                    <h3 className="mt-3 font-display text-[18px] font-bold text-[#243B35]">
                      {course.courseName}
                    </h3>
                    {course.description && (
                      <p className="mt-1 text-[13px] text-[#64748B]">{course.description}</p>
                    )}

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white p-3 text-center tabular-nums">
                      <div>
                        <p className="text-[11px] text-[#64748B]">เครดิต</p>
                        <p className="font-display text-[16px] font-bold text-[#24594B]">
                          {course.creditAmount} ครั้ง
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#64748B]">ราคา</p>
                        <p className="font-display text-[16px] font-bold text-[#243B35]">
                          ฿{formatSatangToThb(course.priceSatang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#64748B]">อายุ</p>
                        <p className="font-display text-[16px] font-bold text-[#243B35]">
                          {course.validityDays} วัน
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-[12px] text-[#64748B]">
                      <strong className="text-[#243B35]">ประเภทคลาส:</strong>{' '}
                      {formatAccessLabel(course)}
                    </p>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-[#E6EFEA] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourse(course);
                        setModalMode('edit');
                      }}
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-white text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>แก้ไข</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTarget(course)}
                      className={`flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl text-[13px] font-semibold ${
                        course.status === 'ACTIVE'
                          ? 'bg-[#FEE2E2] text-[#DC2626]'
                          : 'bg-[#DCFCE7] text-[#16A34A]'
                      }`}
                    >
                      {course.status === 'ACTIVE' ? (
                        <>
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ปิดใช้งาน</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>เปิดใช้งาน</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <DataTable
              rowKey={(r) => r.courseId}
              rows={pageItems}
              columns={[
                {
                  key: 'name',
                  header: 'ชื่อแพ็กเกจ',
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-[#243B35]">{r.courseName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">{r.courseId}</p>
                    </div>
                  ),
                },
                {
                  key: 'credits',
                  header: 'เครดิต / อายุ',
                  render: (r) => (
                    <span className="tabular-nums">
                      {r.creditAmount} ครั้ง · {r.validityDays} วัน
                    </span>
                  ),
                },
                {
                  key: 'price',
                  header: 'ราคา',
                  render: (r) => (
                    <span className="font-semibold tabular-nums">
                      ฿{formatSatangToThb(r.priceSatang)}
                    </span>
                  ),
                },
                {
                  key: 'access',
                  header: 'ประเภทคลาสที่ใช้ได้',
                  render: (r) => <span className="text-[12px]">{formatAccessLabel(r)}</span>,
                },
                {
                  key: 'status',
                  header: 'สถานะ',
                  render: (r) => (
                    <StatusBadge
                      status={r.status === 'ACTIVE' ? 'Approved' : 'Closed'}
                      customLabel={r.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'}
                    />
                  ),
                },
                {
                  key: 'actions',
                  header: 'จัดการ',
                  align: 'right',
                  render: (r) => (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourse(r);
                          setModalMode('edit');
                        }}
                        className="min-h-[38px] rounded-xl bg-[#D4EDE3] px-3 text-[13px] font-semibold text-[#24594B]"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusTarget(r)}
                        className={`min-h-[38px] rounded-xl px-3 text-[13px] font-semibold ${
                          r.status === 'ACTIVE'
                            ? 'bg-[#FEE2E2] text-[#DC2626]'
                            : 'bg-[#DCFCE7] text-[#16A34A]'
                        }`}
                      >
                        {r.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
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
          setEditingCourse(undefined);
        }}
        title={modalMode === 'edit' ? 'แก้ไขแพ็กเกจคอร์ส' : 'สร้างแพ็กเกจคอร์สใหม่'}
      >
        <CourseForm
          mode={modalMode === 'edit' ? 'edit' : 'create'}
          initialCourse={editingCourse}
          classTypes={classTypes}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => {
            setModalMode(null);
            setEditingCourse(undefined);
          }}
        />
      </Modal>

      <ConfirmationDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.status === 'ACTIVE'
            ? 'ยืนยันการปิดใช้งานแพ็กเกจคอร์ส?'
            : 'ยืนยันการเปิดใช้งานแพ็กเกจคอร์ส?'
        }
        description={
          statusTarget?.status === 'ACTIVE'
            ? `ปิดการขายแพ็กเกจ "${statusTarget?.courseName}" ชั่วคราว โดยไม่ยกเลิกเครดิตที่ผู้ปกครองซื้อไปแล้วในระบบ`
            : `เปิดใช้งานแพ็กเกจ "${statusTarget?.courseName}" อีกครั้ง`
        }
        confirmLabel={statusTarget?.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
        onConfirm={() => void confirmToggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
