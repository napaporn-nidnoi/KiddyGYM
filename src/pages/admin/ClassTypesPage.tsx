import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Edit3, Loader2, Plus, Save, Tag } from 'lucide-react';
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
} from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import {
  createClassType,
  listClassTypes,
  setClassTypeStatus,
  updateClassType,
} from '../../services/classTypeService';
import type { ClassTypeRecord, MasterStatus } from '../../types/masterData';
import { validateClassTypeInput } from '../../utils/validators';

export function ClassTypesPage() {
  const { profile } = useAuth();
  const { pushToast } = usePrototypeApp();

  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterStatus>('ALL');

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<ClassTypeRecord | undefined>(undefined);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [statusTarget, setStatusTarget] = useState<ClassTypeRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await listClassTypes(100);
      setClassTypes(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดประเภทคลาสได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classTypes.filter((ct) => {
      if (statusFilter !== 'ALL' && ct.status !== statusFilter) return false;
      if (!q) return true;
      return `${ct.name} ${ct.description} ${ct.classTypeId}`.toLowerCase().includes(q);
    });
  }, [classTypes, search, statusFilter]);

  const openModal = (mode: 'create' | 'edit', item?: ClassTypeRecord) => {
    setFieldErrors({});
    setEditing(item);
    setName(item?.name ?? '');
    setDescription(item?.description ?? '');
    setModalMode(mode);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const validation = validateClassTypeInput(
      { name, description },
      classTypes,
      editing?.classTypeId
    );
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    try {
      const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
      const res =
        modalMode === 'edit' && editing
          ? await updateClassType(
              actor,
              editing.classTypeId,
              { name, description },
              classTypes,
              editing.updatedAt
            )
          : await createClassType(actor, { name, description }, classTypes);

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        if (res.error) pushToast({ tone: 'error', title: 'บันทึกไม่สำเร็จ', description: res.error });
        return;
      }

      setModalMode(null);
      await loadData();
      pushToast({
        tone: 'success',
        title: modalMode === 'edit' ? 'แก้ไขประเภทคลาสแล้ว' : 'สร้างประเภทคลาสแล้ว',
        description: res.data?.name,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    const item = statusTarget;
    setStatusTarget(null);
    const nextStatus: MasterStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await setClassTypeStatus(
      { uid: profile?.uid ?? '', role: 'admin' },
      item.classTypeId,
      nextStatus
    );
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await loadData();
    pushToast({
      tone: 'success',
      title: nextStatus === 'INACTIVE' ? 'ปิดใช้งานประเภทคลาสแล้ว' : 'เปิดใช้งานประเภทคลาสแล้ว',
      description: `${item.name} · ยังคงอ้างอิงในคลาส/คอร์สเดิมไว้ครบถ้วน`,
    });
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลประเภทคลาสไม่สำเร็จ"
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
              จัดการประเภทคลาสเรียน ({filtered.length} ประเภท)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              แยกประเภทคลาสเป็นข้อมูลหลัก (เช่น Little Gymnast, Junior Gymnast) เพื่อใช้กำหนดสิทธิ์แพ็กเกจใน Module 04/05
            </p>
          </div>
          <button
            type="button"
            onClick={() => openModal('create')}
            className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>เพิ่มประเภทคลาส</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-sm">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาชื่อประเภทคลาส..."
              ariaLabel="ค้นหาประเภทคลาส"
            />
          </div>
          <FilterPanel>
            <select
              aria-label="กรองสถานะประเภทคลาส"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MasterStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="ACTIVE">ใช้งานอยู่ (ACTIVE)</option>
              <option value="INACTIVE">ปิดใช้งาน (INACTIVE)</option>
            </select>
          </FilterPanel>
        </div>

        <div className="mt-5">
          {filtered.length === 0 ? (
            <EmptyState
              title="ยังไม่มีประเภทคลาสเรียน"
              description="เริ่มต้นสร้างประเภทคลาสแรก เพื่อนำไปเปิดตารางคลาสและกำหนดสิทธิ์แพ็กเกจ"
              actionLabel="เพิ่มประเภทคลาสแรก"
              onAction={() => openModal('create')}
            />
          ) : (
            <DataTable
              rowKey={(r) => r.classTypeId}
              rows={filtered}
              columns={[
                {
                  key: 'name',
                  header: 'ชื่อประเภทคลาส',
                  render: (r) => (
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D4EDE3] text-[#24594B]">
                        <Tag className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="font-semibold text-[#243B35]">{r.name}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{r.classTypeId}</p>
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'description',
                  header: 'คำอธิบาย',
                  render: (r) => (
                    <span className="text-[13px] text-[#64748B]">{r.description || '-'}</span>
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
                        onClick={() => openModal('edit', r)}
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
          )}
        </div>
      </section>

      <Modal
        open={modalMode !== null}
        onClose={() => setModalMode(null)}
        title={modalMode === 'edit' ? 'แก้ไขประเภทคลาส' : 'สร้างประเภทคลาสใหม่'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label htmlFor="ct-name" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              ชื่อประเภทคลาส *
            </label>
            <input
              id="ct-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น Little Gymnast, Junior Gymnast"
              className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="ct-desc" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              คำอธิบาย (ไม่บังคับ)
            </label>
            <textarea
              id="ct-desc"
              rows={3}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="อธิบายทักษะหลักหรืออุปกรณ์ที่ใช้ (ช่วงอายุกำหนดที่รอบคลาส)"
              className="w-full rounded-2xl bg-white p-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.description}</p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="clay-button-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'กำลังบันทึก...' : 'บันทึกประเภทคลาส'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.status === 'ACTIVE'
            ? 'ยืนยันการปิดใช้งานประเภทคลาส?'
            : 'ยืนยันการเปิดใช้งานประเภทคลาส?'
        }
        description={
          statusTarget?.status === 'ACTIVE'
            ? `ปิดใช้งาน "${statusTarget?.name}" เพื่อไม่ให้เลือกสร้างแพ็กเกจหรือรอบคลาสใหม่ โดยไม่ลบข้อมูลหรือสิทธิ์แพ็กเกจที่ซื้อไปแล้ว`
            : `เปิดใช้งาน "${statusTarget?.name}" อีกครั้ง`
        }
        confirmLabel={statusTarget?.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
        onConfirm={() => void confirmToggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
