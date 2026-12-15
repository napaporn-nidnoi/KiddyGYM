import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Phone, Save, ShieldCheck } from 'lucide-react';
import { ClayAvatar } from '../../components/common/ClayIllustrations';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { listChildren } from '../../services/childService';
import { getParent, updateContact } from '../../services/parentService';
import type { ParentDoc } from '../../types/auth';
import { formatGuardianTypeLabel } from '../../types/masterData';

export function ProfilePage() {
  const { profile } = useAuth();
  const { pushToast, eraFormat, setEraFormat } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const [parent, setParent] = useState<ParentDoc | null>(null);
  const [childCount, setChildCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (!parentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([getParent(parentId), listChildren({ parentId, limitCount: 500 })])
      .then(([pDoc, kids]) => {
        if (!active) return;
        setParent(pDoc);
        setChildCount(kids.length);
        if (pDoc) {
          setFullName(pDoc.fullName);
          setPhone(pDoc.phone);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลบัญชีได้');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [parentId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parent) return;
    setFieldErrors({});
    setSaving(true);
    try {
      const res = await updateContact(
        { uid: profile?.uid ?? '', role: 'parent', parentId },
        parent.parentId,
        { fullName, phone, expectedUpdatedAt: parent.updatedAt }
      );
      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        if (res.error) pushToast({ tone: 'error', title: 'บันทึกไม่สำเร็จ', description: res.error });
        return;
      }
      if (res.data) setParent(res.data);
      pushToast({
        tone: 'success',
        title: 'อัปเดตข้อมูลติดต่อแล้ว',
        description: 'ข้อมูลบัญชีผู้ปกครองถูกบันทึกลง Firestore เรียบร้อย',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดโปรไฟล์ผู้ปกครองไม่สำเร็จ"
        description={loadError}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <ClayAvatar role="parent" size={72} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[22px] font-bold text-[#243B35]">
                {parent?.fullName ?? profile?.displayName}
              </h2>
              <StatusBadge
                status={parent?.status === 'suspended' ? 'Absent' : 'Approved'}
                customLabel={parent?.status === 'suspended' ? 'ถูกระงับ' : 'ใช้งานปกติ'}
              />
            </div>
            <p className="mt-1 text-[13px] text-[#64748B] tabular-nums">
              รหัสผู้ปกครอง {parent?.parentId ?? parentId} · ประเภท{' '}
              {parent ? formatGuardianTypeLabel(parent.guardianType) : '-'} · เด็กในความดูแล{' '}
              {childCount} คน
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-[#F5F9F8] p-4">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B]">
                <Mail className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                <span>อีเมล Google ที่ได้รับอนุญาต (แก้ไขโดยแอดมินเท่านั้น)</span>
              </p>
              <p className="mt-1 font-mono text-[14px] font-medium text-[#243B35]">
                {parent?.email ?? profile?.email}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F9F8] p-4">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B]">
                <ShieldCheck className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                <span>บทบาทและสถานะ</span>
              </p>
              <p className="mt-1 font-mono text-[14px] font-medium text-[#243B35]">
                role: parent · status: {parent?.status ?? 'active'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                ชื่อ-นามสกุลผู้ปกครอง *
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-[12px] text-[#DC2626]">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="prof-phone" className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#243B35]">
                <Phone className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                <span>เบอร์โทรศัพท์ติดต่อ *</span>
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-[12px] text-[#DC2626]">{fieldErrors.phone}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !parent}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>บันทึกข้อมูลติดต่อ</span>
            </button>
          </div>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#D4EDE3]/50 p-4">
          <div className="flex items-center gap-2.5 text-[13px] text-[#24594B]">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>รูปแบบการแสดงวันที่ในแอป (เขตเวลา Asia/Bangkok)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEraFormat('BE')}
              className={`min-h-[38px] rounded-xl px-3.5 text-[13px] font-semibold ${
                eraFormat === 'BE' ? 'bg-[#428D78] text-white' : 'bg-white text-[#243B35]'
              }`}
            >
              พ.ศ. (2569)
            </button>
            <button
              type="button"
              onClick={() => setEraFormat('AD')}
              className={`min-h-[38px] rounded-xl px-3.5 text-[13px] font-semibold ${
                eraFormat === 'AD' ? 'bg-[#428D78] text-white' : 'bg-white text-[#243B35]'
              }`}
            >
              ค.ศ. (2026)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
