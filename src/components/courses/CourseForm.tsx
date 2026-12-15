import React, { useMemo, useState } from 'react';
import { Loader2, Save, Search } from 'lucide-react';
import type {
  ClassTypeRecord,
  CourseAccessType,
  CoursePackageInput,
  CoursePackageRecord,
  ServiceResult,
} from '../../types/masterData';
import { thbInputToSatang } from '../../utils/dateUtils';
import { validateCourseInput } from '../../utils/validators';

interface CourseFormProps {
  mode: 'create' | 'edit';
  initialCourse?: CoursePackageRecord;
  classTypes: ClassTypeRecord[];
  submitting: boolean;
  onSubmit: (values: CoursePackageInput) => Promise<ServiceResult<CoursePackageRecord>>;
  onCancel: () => void;
}

export function CourseForm({
  mode,
  initialCourse,
  classTypes,
  submitting,
  onSubmit,
  onCancel,
}: CourseFormProps) {
  const [courseName, setCourseName] = useState(initialCourse?.courseName ?? '');
  const [description, setDescription] = useState(initialCourse?.description ?? '');
  const [creditAmountText, setCreditAmountText] = useState(
    initialCourse ? String(initialCourse.creditAmount) : '10'
  );
  const [priceThbText, setPriceThbText] = useState(
    initialCourse ? String(initialCourse.priceSatang / 100) : '4500'
  );
  const [validityDaysText, setValidityDaysText] = useState(
    initialCourse ? String(initialCourse.validityDays) : '90'
  );
  const [accessType, setAccessType] = useState<CourseAccessType>(
    initialCourse?.accessType ?? 'ALL_CLASSES'
  );
  const [allowedIds, setAllowedIds] = useState<string[]>(
    initialCourse?.allowedClassTypeIds ?? []
  );
  const [typeSearch, setTypeSearch] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const activeClassTypes = useMemo(
    () => classTypes.filter((ct) => ct.status === 'ACTIVE'),
    [classTypes]
  );

  const activeClassTypeIdSet = useMemo(
    () => new Set(activeClassTypes.map((ct) => ct.classTypeId)),
    [activeClassTypes]
  );

  const filteredClassTypes = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    return classTypes.filter((ct) => {
      const isSelected = allowedIds.includes(ct.classTypeId);
      if (ct.status !== 'ACTIVE' && !isSelected) return false;
      if (!q) return true;
      return `${ct.name} ${ct.description}`.toLowerCase().includes(q);
    });
  }, [classTypes, allowedIds, typeSearch]);

  const toggleClassType = (id: string) => {
    setAllowedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsedCredits = Number(creditAmountText.trim());
    const parsedValidity = Number(validityDaysText.trim());
    const parsedSatang = thbInputToSatang(priceThbText);

    if (parsedSatang === null) {
      setFieldErrors({ priceSatang: 'กรุณากรอกราคาแพ็กเกจเป็นตัวเลขบาทที่ถูกต้อง (ไม่ติดลบ)' });
      return;
    }

    const payload: CoursePackageInput = {
      courseName: courseName.trim(),
      description: description.trim(),
      creditAmount: parsedCredits,
      priceSatang: parsedSatang,
      validityDays: parsedValidity,
      accessType,
      allowedClassTypeIds: accessType === 'ALL_CLASSES' ? [] : allowedIds,
    };

    const clientCheck = validateCourseInput(payload, activeClassTypeIdSet);
    if (!clientCheck.valid) {
      setFieldErrors(clientCheck.errors);
      return;
    }

    const res = await onSubmit({
      ...payload,
      allowedClassTypeIds: clientCheck.normalizedAllowedIds,
    });
    if (!res.ok) {
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      if (res.error) setSubmitError(res.error);
    }
  };

  return (
    <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
      <div>
        <label htmlFor="crs-name" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
          ชื่อแพ็กเกจคอร์ส *
        </label>
        <input
          id="crs-name"
          type="text"
          maxLength={100}
          value={courseName}
          onChange={(e) => setCourseName(e.target.value)}
          placeholder="เช่น แพ็กเกจ Basic 10 ครั้ง"
          className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
        />
        {fieldErrors.courseName && (
          <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.courseName}</p>
        )}
      </div>

      <div>
        <label htmlFor="crs-desc" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
          คำอธิบายแพ็กเกจ (ไม่บังคับ)
        </label>
        <textarea
          id="crs-desc"
          rows={2}
          maxLength={300}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="รายละเอียดสิทธิ์และเงื่อนไขการใช้งานแพ็กเกจ"
          className="w-full rounded-2xl bg-white p-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
        />
        {fieldErrors.description && (
          <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.description}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="crs-credits" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            จำนวนเครดิต (ครั้ง) *
          </label>
          <input
            id="crs-credits"
            type="number"
            min={1}
            step={1}
            value={creditAmountText}
            onChange={(e) => setCreditAmountText(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.creditAmount && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.creditAmount}</p>
          )}
        </div>

        <div>
          <label htmlFor="crs-price" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            ราคาแพ็กเกจ (บาท) *
          </label>
          <input
            id="crs-price"
            type="number"
            min={0}
            step="0.01"
            value={priceThbText}
            onChange={(e) => setPriceThbText(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.priceSatang && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.priceSatang}</p>
          )}
        </div>

        <div>
          <label htmlFor="crs-days" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
            อายุใช้งาน (วัน) *
          </label>
          <input
            id="crs-days"
            type="number"
            min={1}
            step={1}
            value={validityDaysText}
            onChange={(e) => setValidityDaysText(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] tabular-nums ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
          />
          {fieldErrors.validityDays && (
            <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{fieldErrors.validityDays}</p>
          )}
        </div>
      </div>

      {/* Access Type Radio */}
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
        <p className="text-[13px] font-semibold text-[#243B35]">สิทธิ์ประเภทคลาสที่ใช้แพ็กเกจนี้ได้ *</p>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label
            className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl p-3 text-[13px] font-semibold ring-1 transition-colors ${
              accessType === 'ALL_CLASSES'
                ? 'bg-[#D4EDE3] text-[#24594B] ring-[#428D78]'
                : 'bg-[#F5F9F8] text-[#243B35] ring-[#D4EDE3]'
            }`}
          >
            <input
              type="radio"
              name="accessType"
              checked={accessType === 'ALL_CLASSES'}
              onChange={() => setAccessType('ALL_CLASSES')}
              className="h-4 w-4 accent-[#428D78]"
            />
            <span>ALL_CLASSES · ใช้ได้ทุกประเภทคลาส</span>
          </label>

          <label
            className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl p-3 text-[13px] font-semibold ring-1 transition-colors ${
              accessType === 'SPECIFIC_CLASSES'
                ? 'bg-[#D4EDE3] text-[#24594B] ring-[#428D78]'
                : 'bg-[#F5F9F8] text-[#243B35] ring-[#D4EDE3]'
            }`}
          >
            <input
              type="radio"
              name="accessType"
              checked={accessType === 'SPECIFIC_CLASSES'}
              onChange={() => setAccessType('SPECIFIC_CLASSES')}
              className="h-4 w-4 accent-[#428D78]"
            />
            <span>SPECIFIC_CLASSES · เฉพาะประเภทที่เลือก</span>
          </label>
        </div>

        {accessType === 'SPECIFIC_CLASSES' && (
          <div className="mt-4 space-y-2.5 border-t border-[#F0F6F4] pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={typeSearch}
                onChange={(e) => setTypeSearch(e.target.value)}
                placeholder="ค้นหาประเภทคลาส..."
                className="min-h-[40px] w-full rounded-xl bg-[#F5F9F8] pr-3 pl-9 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none"
              />
            </div>

            {filteredClassTypes.length === 0 ? (
              <p className="rounded-xl bg-[#FEF3C7] p-3 text-[12px] text-[#92400E]">
                ยังไม่มีประเภทคลาสที่เปิดใช้งาน (ACTIVE) กรุณาสร้างประเภทคลาสก่อน
              </p>
            ) : (
              <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {filteredClassTypes.map((ct) => {
                  const checked = allowedIds.includes(ct.classTypeId);
                  const isInactive = ct.status === 'INACTIVE';
                  return (
                    <label
                      key={ct.classTypeId}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] ring-1 ${
                        checked
                          ? 'bg-[#D4EDE3]/70 font-semibold text-[#24594B] ring-[#428D78]'
                          : 'bg-[#F5F9F8] text-[#243B35] ring-[#D4EDE3]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isInactive && !checked}
                        onChange={() => toggleClassType(ct.classTypeId)}
                        className="h-4 w-4 accent-[#428D78]"
                      />
                      <span className="truncate">
                        {ct.name}
                        {isInactive ? ' (ปิดใช้งานแล้ว)' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            {fieldErrors.allowedClassTypeIds && (
              <p className="text-[12px] font-medium text-[#DC2626]">
                {fieldErrors.allowedClassTypeIds}
              </p>
            )}
          </div>
        )}
      </div>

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
          <span>{submitting ? 'กำลังบันทึก...' : mode === 'create' ? 'สร้างแพ็กเกจคอร์ส' : 'บันทึกการแก้ไข'}</span>
        </button>
      </div>
    </form>
  );
}
