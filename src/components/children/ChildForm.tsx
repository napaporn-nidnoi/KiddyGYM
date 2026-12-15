import React, { useMemo, useState } from 'react';
import { AlertTriangle, Baby, Loader2, Save } from 'lucide-react';
import type { AuthRole, ParentDoc } from '../../types/auth';
import type { ChildInput, ChildRecord, ServiceResult } from '../../types/masterData';
import { calculateCompletedAgeYears, isEligibleGymnasticsAge } from '../../utils/ageCalculator';
import { validateChildInput } from '../../utils/validators';

interface ChildFormProps {
  mode: 'create' | 'edit';
  actorRole: AuthRole;
  parents?: ParentDoc[];
  initialParentId?: string;
  initialChild?: ChildRecord;
  existingChildrenSameParent: ChildRecord[];
  submitting: boolean;
  onSubmit: (values: ChildInput) => Promise<ServiceResult<ChildRecord>>;
  onCancel: () => void;
}

export function ChildForm({
  mode,
  actorRole,
  parents = [],
  initialParentId = '',
  initialChild,
  existingChildrenSameParent,
  submitting,
  onSubmit,
  onCancel,
}: ChildFormProps) {
  const [parentId, setParentId] = useState(
    initialChild?.parentId ?? initialParentId ?? ''
  );
  const [firstName, setFirstName] = useState(initialChild?.firstName ?? '');
  const [lastName, setLastName] = useState(initialChild?.lastName ?? '');
  const [nickname, setNickname] = useState(initialChild?.nickname ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(initialChild?.dateOfBirth ?? '');
  const [notes, setNotes] = useState(initialChild?.notes ?? '');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const sameParentChildren = useMemo(
    () => existingChildrenSameParent.filter((c) => c.parentId === parentId),
    [existingChildrenSameParent, parentId]
  );

  const liveCheck = useMemo(() => {
    if (!dateOfBirth && !firstName && !lastName) {
      return { computedAge: null as number | null, warnings: [] as string[] };
    }
    const res = validateChildInput(
      { parentId: parentId || 'temp', firstName, lastName, nickname: nickname || 'tmp', dateOfBirth, notes },
      {
        existingChildrenSameParent: sameParentChildren,
        editingChildId: initialChild?.childId,
        isCreation: mode === 'create',
      }
    );
    return {
      computedAge: dateOfBirth ? calculateCompletedAgeYears(dateOfBirth) : null,
      warnings: res.warnings,
    };
  }, [parentId, firstName, lastName, nickname, dateOfBirth, notes, sameParentChildren, initialChild?.childId, mode]);

  const hasDuplicateWarning = liveCheck.warnings.some((w) => w.includes('พบข้อมูลเด็กชื่อ'));

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const payload: ChildInput = {
      parentId,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      nickname: nickname.trim(),
      dateOfBirth,
      notes: notes.trim(),
    };

    const clientCheck = validateChildInput(payload, {
      existingChildrenSameParent: sameParentChildren,
      editingChildId: initialChild?.childId,
      isCreation: mode === 'create',
    });

    if (!clientCheck.valid) {
      setFieldErrors(clientCheck.errors);
      return;
    }

    if (hasDuplicateWarning && !confirmDuplicate) {
      setSubmitError('กรุณาติ๊กยืนยันด้านล่างเพื่อบันทึกเมื่อพบชื่อและวันเกิดซ้ำในบัญชีเดียวกัน');
      return;
    }

    const res = await onSubmit(payload);
    if (!res.ok) {
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      if (res.error) setSubmitError(res.error);
    }
  };

  return (
    <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
      {actorRole === 'admin' && (
        <div>
          <label htmlFor="child-parent" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            บัญชีผู้ปกครองเจ้าของข้อมูล *
          </label>
          <select
            id="child-parent"
            value={parentId}
            disabled={mode === 'edit' || Boolean(initialParentId)}
            onChange={(e) => {
              setParentId(e.target.value);
              setConfirmDuplicate(false);
            }}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] disabled:bg-[#F0F6F4] disabled:text-[#64748B] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          >
            <option value="">-- เลือกผู้ปกครอง --</option>
            {parents.map((p) => (
              <option key={p.parentId} value={p.parentId}>
                {p.fullName} ({p.email})
              </option>
            ))}
          </select>
          {fieldErrors.parentId && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.parentId}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="child-firstname" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ชื่อจริง (First Name) *
          </label>
          <input
            id="child-firstname"
            type="text"
            maxLength={80}
            value={firstName}
            onChange={(e) => {
              setFirstName(e.target.value);
              setConfirmDuplicate(false);
            }}
            placeholder="เช่น พิมพ์ชนก"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.firstName && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.firstName}</p>
          )}
        </div>

        <div>
          <label htmlFor="child-lastname" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            นามสกุล (Last Name) *
          </label>
          <input
            id="child-lastname"
            type="text"
            maxLength={80}
            value={lastName}
            onChange={(e) => {
              setLastName(e.target.value);
              setConfirmDuplicate(false);
            }}
            placeholder="เช่น ใจดี"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.lastName && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.lastName}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="child-nickname" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ชื่อเล่น *
          </label>
          <input
            id="child-nickname"
            type="text"
            maxLength={60}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="เช่น น้องมะลิ"
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.nickname && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.nickname}</p>
          )}
        </div>

        <div>
          <label htmlFor="child-dob" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            วันเดือนปีเกิด (ค.ศ.) *
          </label>
          <input
            id="child-dob"
            type="date"
            value={dateOfBirth}
            onChange={(e) => {
              setDateOfBirth(e.target.value);
              setConfirmDuplicate(false);
            }}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.dateOfBirth && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.dateOfBirth}</p>
          )}
        </div>
      </div>

      {liveCheck.computedAge !== null && liveCheck.computedAge >= 0 && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-medium ${
            isEligibleGymnasticsAge(liveCheck.computedAge)
              ? 'bg-[#D4EDE3]/70 text-[#24594B]'
              : 'bg-[#FEF3C7] text-[#92400E]'
          }`}
        >
          <Baby className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">
            อายุเต็มปี ณ วันนี้ (เขตเวลาไทย): <strong>{liveCheck.computedAge} ปี</strong>{' '}
            {isEligibleGymnasticsAge(liveCheck.computedAge)
              ? '· อยู่ในเกณฑ์ 5–15 ปี'
              : '· นอกเกณฑ์ 5–15 ปี'}
          </span>
        </div>
      )}

      <div>
        <label htmlFor="child-notes" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
          หมายเหตุที่จำเป็นต่อการเรียน (ไม่บังคับ · สูงสุด 300 ตัวอักษร)
        </label>
        <textarea
          id="child-notes"
          rows={2}
          maxLength={300}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="ระบุข้อมูลเฉพาะที่จำเป็นต่อความปลอดภัยในการฝึกซ้อมเท่านั้น (ตามหลัก PDPA)"
          className="w-full rounded-2xl bg-white p-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
        />
        {fieldErrors.notes && (
          <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.notes}</p>
        )}
      </div>

      {liveCheck.warnings.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-[#FEF3C7] p-4 text-[13px] text-[#92400E] ring-1 ring-[#F59E0B]/40">
          {liveCheck.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>{w}</span>
            </p>
          ))}
          {hasDuplicateWarning && (
            <label className="mt-2 flex min-h-[36px] cursor-pointer items-center gap-2 font-semibold text-[#78350F]">
              <input
                type="checkbox"
                checked={confirmDuplicate}
                onChange={(e) => setConfirmDuplicate(e.target.checked)}
                className="h-4 w-4 accent-[#D97706]"
              />
              <span>ยืนยันว่าเป็นเด็กคนละคนกันและต้องการบันทึกข้อมูล</span>
            </label>
          )}
        </div>
      )}

      {submitError && (
        <p className="rounded-2xl bg-[#FEE2E2] px-4 py-3 text-[13px] font-semibold text-[#DC2626]">
          {submitError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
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
          <span>{submitting ? 'กำลังบันทึก...' : mode === 'create' ? 'บันทึกรายชื่อเด็ก' : 'บันทึกการแก้ไข'}</span>
        </button>
      </div>
    </form>
  );
}
