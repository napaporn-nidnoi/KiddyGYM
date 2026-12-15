import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Edit3,
  LayoutGrid,
  List,
  UserPlus,
} from 'lucide-react';
import { ChildForm } from '../../components/children/ChildForm';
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
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { createChild, listChildren, setChildStatus, updateChild } from '../../services/childService';
import { listParents } from '../../services/parentService';
import type { ParentDoc } from '../../types/auth';
import type { ChildInput, ChildRecord, MasterStatus } from '../../types/masterData';
import { calculateCompletedAgeYears, getAgeBandLabel } from '../../utils/ageCalculator';
import { formatThaiYmd } from '../../utils/dateUtils';

const PAGE_SIZE = 12;

export function ChildrenPage() {
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'list' | 'card'>('list');
  const [search, setSearch] = useState('');
  const [parentFilter, setParentFilter] = useState('ALL');
  const [ageBandFilter, setAgeBandFilter] = useState<'ALL' | '5-7' | '8-11' | '12-15' | 'other'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterStatus>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'ageAsc'>('newest');
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingChild, setEditingChild] = useState<ChildRecord | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [statusTarget, setStatusTarget] = useState<ChildRecord | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [childList, parentList] = await Promise.all([
        listChildren({ limitCount: 500 }),
        listParents(200),
      ]);
      setChildren(childList);
      setParents(parentList);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลเด็กจาก Firestore ได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const parentMap = useMemo(() => {
    const map = new Map<string, ParentDoc>();
    for (const p of parents) map.set(p.parentId, p);
    return map;
  }, [parents]);

  const filteredChildren = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = children.filter((ch) => {
      if (parentFilter !== 'ALL' && ch.parentId !== parentFilter) return false;
      if (statusFilter !== 'ALL' && ch.status !== statusFilter) return false;
      const age = calculateCompletedAgeYears(ch.dateOfBirth);
      if (ageBandFilter !== 'ALL' && getAgeBandLabel(age) !== ageBandFilter) return false;
      if (!q) return true;
      const pName = parentMap.get(ch.parentId)?.fullName ?? '';
      return `${ch.firstName} ${ch.lastName} ${ch.nickname} ${ch.childId} ${pName}`
        .toLowerCase()
        .includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'name') return a.nickname.localeCompare(b.nickname, 'th');
      if (sortBy === 'ageAsc') {
        return calculateCompletedAgeYears(a.dateOfBirth) - calculateCompletedAgeYears(b.dateOfBirth);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [children, parentFilter, statusFilter, ageBandFilter, search, sortBy, parentMap]);

  const totalPages = Math.max(1, Math.ceil(filteredChildren.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredChildren.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, parentFilter, ageBandFilter, statusFilter, sortBy]);

  if (loading) return <LoadingSkeleton rows={5} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดรายชื่อเด็กไม่สำเร็จ"
        description={loadError}
        onRetry={() => void refreshAll()}
      />
    );
  }

  const handleSubmit = async (values: ChildInput) => {
    setSubmitting(true);
    try {
      const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
      const sameParent = children.filter((c) => c.parentId === values.parentId);
      const res =
        modalMode === 'edit' && editingChild
          ? await updateChild(actor, editingChild.childId, values, {
              existingSameParent: sameParent,
              expectedUpdatedAt: editingChild.updatedAt,
            })
          : await createChild(actor, values, sameParent);

      if (res.ok) {
        setModalMode(null);
        setEditingChild(undefined);
        await refreshAll();
        pushToast({
          tone: 'success',
          title: modalMode === 'edit' ? 'แก้ไขข้อมูลเด็กแล้ว' : 'เพิ่มรายชื่อเด็กแล้ว',
          description: `${res.data?.nickname} (${res.data?.childId})`,
        });
      }
      return res;
    } finally {
      setSubmitting(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    const target = statusTarget;
    setStatusTarget(null);
    const nextStatus: MasterStatus = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await setChildStatus(
      { uid: profile?.uid ?? '', role: 'admin' },
      target.childId,
      nextStatus
    );
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await refreshAll();
    pushToast({
      tone: 'success',
      title: nextStatus === 'INACTIVE' ? 'ปิดใช้งานรายชื่อเด็กแล้ว' : 'เปิดใช้งานรายชื่อเด็กแล้ว',
      description: `${target.nickname} (${target.childId})`,
    });
  };

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รายชื่อเด็กทั้งหมด ({filteredChildren.length} จาก {children.length} คน)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              รองรับผู้ปกครองที่มีเด็ก 1, 30, 50+ คน ค้นหาตามชื่อ/ชื่อเล่น กรองช่วงอายุ 5–15 ปี และเปลี่ยนสถานะแบบไม่ลบประวัติ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-[#F5F9F8] p-1 ring-1 ring-[#D4EDE3]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="มุมมองตาราง"
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'list' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <List className="h-4 w-4" />
                <span>ตาราง</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('card')}
                aria-label="มุมมองการ์ด"
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                  viewMode === 'card' ? 'bg-[#428D78] text-white' : 'text-[#243B35]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                <span>การ์ด</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingChild(undefined);
                setModalMode('create');
              }}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>เพิ่มรายชื่อเด็ก</span>
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาชื่อจริง นามสกุล ชื่อเล่น รหัสเด็ก หรือชื่อผู้ปกครอง..."
            ariaLabel="ค้นหารายชื่อเด็ก"
          />
          <FilterPanel>
            <select
              aria-label="กรองตามผู้ปกครอง"
              value={parentFilter}
              onChange={(e) => setParentFilter(e.target.value)}
              className="min-h-[40px] max-w-xs rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ผู้ปกครอง: ทั้งหมด</option>
              {parents.map((p) => (
                <option key={p.parentId} value={p.parentId}>
                  {p.fullName}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามช่วงอายุ"
              value={ageBandFilter}
              onChange={(e) =>
                setAgeBandFilter(e.target.value as 'ALL' | '5-7' | '8-11' | '12-15' | 'other')
              }
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ช่วงอายุ: ทั้งหมด</option>
              <option value="5-7">5–7 ปี</option>
              <option value="8-11">8–11 ปี</option>
              <option value="12-15">12–15 ปี</option>
              <option value="other">นอกช่วง 5–15 ปี</option>
            </select>

            <select
              aria-label="กรองตามสถานะเด็ก"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MasterStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="ACTIVE">ใช้งานอยู่ (ACTIVE)</option>
              <option value="INACTIVE">ปิดใช้งาน (INACTIVE)</option>
            </select>

            <select
              aria-label="เรียงลำดับ"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'ageAsc')}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="newest">เรียง: เพิ่มล่าสุด</option>
              <option value="name">เรียง: ชื่อเล่น ก–ฮ</option>
              <option value="ageAsc">เรียง: อายุน้อย → มาก</option>
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5">
          {pageItems.length === 0 ? (
            <EmptyState
              title="ไม่พบรายชื่อเด็กที่ตรงกับเงื่อนไข"
              description="สามารถเพิ่มรายชื่อเด็กใหม่โดยเลือกบัญชีผู้ปกครองที่ต้องการ"
              actionLabel="เพิ่มรายชื่อเด็ก"
              onAction={() => {
                setEditingChild(undefined);
                setModalMode('create');
              }}
            />
          ) : viewMode === 'list' ? (
            <DataTable
              rowKey={(r) => r.childId}
              rows={pageItems}
              columns={[
                {
                  key: 'child',
                  header: 'ชื่อเล่น / ชื่อ–สกุล',
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-[#243B35]">
                        {r.nickname} · {r.firstName} {r.lastName}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">{r.childId}</p>
                    </div>
                  ),
                },
                {
                  key: 'parent',
                  header: 'ผู้ปกครอง',
                  render: (r) => (
                    <span className="text-[13px] text-[#243B35]">
                      {parentMap.get(r.parentId)?.fullName ?? r.parentId}
                    </span>
                  ),
                },
                {
                  key: 'age',
                  header: 'วันเกิด / อายุเต็มปี',
                  render: (r) => (
                    <div className="tabular-nums">
                      <p>{formatThaiYmd(r.dateOfBirth, eraFormat)}</p>
                      <p className="text-[12px] text-[#64748B]">
                        {calculateCompletedAgeYears(r.dateOfBirth)} ปี
                      </p>
                    </div>
                  ),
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
                          setEditingChild(r);
                          setModalMode('edit');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#D4EDE3] px-3 text-[13px] font-semibold text-[#24594B]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusTarget(r)}
                        className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
                          r.status === 'ACTIVE'
                            ? 'bg-[#FEE2E2] text-[#DC2626]'
                            : 'bg-[#DCFCE7] text-[#16A34A]'
                        }`}
                      >
                        {r.status === 'ACTIVE' ? (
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
                  ),
                },
              ]}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pageItems.map((ch) => {
                const age = calculateCompletedAgeYears(ch.dateOfBirth);
                return (
                  <article
                    key={ch.childId}
                    className="rounded-2xl bg-[#F5F9F8] p-4 ring-1 ring-[#D4EDE3]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-[17px] font-bold text-[#243B35]">
                          {ch.nickname}
                        </h3>
                        <p className="text-[13px] text-[#64748B]">
                          {ch.firstName} {ch.lastName}
                        </p>
                      </div>
                      <StatusBadge
                        status={ch.status === 'ACTIVE' ? 'Approved' : 'Closed'}
                        customLabel={ch.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'}
                      />
                    </div>
                    <div className="mt-3 space-y-1 text-[12px] text-[#64748B] tabular-nums">
                      <p>ผู้ปกครอง: {parentMap.get(ch.parentId)?.fullName ?? ch.parentId}</p>
                      <p>
                        วันเกิด: {formatThaiYmd(ch.dateOfBirth, eraFormat)} (อายุ {age} ปี)
                      </p>
                      {ch.notes && <p className="text-[#24594B]">หมายเหตุ: {ch.notes}</p>}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChild(ch);
                          setModalMode('edit');
                        }}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-white text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusTarget(ch)}
                        className={`flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl text-[13px] font-semibold ${
                          ch.status === 'ACTIVE'
                            ? 'bg-[#FEE2E2] text-[#DC2626]'
                            : 'bg-[#DCFCE7] text-[#16A34A]'
                        }`}
                      >
                        {ch.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </section>

      <Modal
        open={modalMode !== null}
        onClose={() => {
          setModalMode(null);
          setEditingChild(undefined);
        }}
        title={modalMode === 'edit' ? 'แก้ไขข้อมูลเด็ก' : 'เพิ่มรายชื่อเด็กใหม่'}
      >
        <ChildForm
          mode={modalMode === 'edit' ? 'edit' : 'create'}
          actorRole="admin"
          parents={parents}
          initialChild={editingChild}
          existingChildrenSameParent={children}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => {
            setModalMode(null);
            setEditingChild(undefined);
          }}
        />
      </Modal>

      <ConfirmationDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.status === 'ACTIVE'
            ? 'ยืนยันการปิดใช้งานรายชื่อเด็ก?'
            : 'ยืนยันการเปิดใช้งานรายชื่อเด็ก?'
        }
        description={
          statusTarget?.status === 'ACTIVE'
            ? `ระบบจะกำหนดสถานะของ ${statusTarget?.nickname} เป็น INACTIVE โดยไม่ลบข้อมูลหรือประวัติเดิม`
            : `เปิดใช้งาน ${statusTarget?.nickname} กลับเป็น ACTIVE`
        }
        confirmLabel={statusTarget?.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
        onConfirm={() => void confirmToggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
