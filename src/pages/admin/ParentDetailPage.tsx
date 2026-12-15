import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CreditCard,
  Edit3,
  FileClock,
  Hammer,
  Loader2,
  Save,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChildForm } from '../../components/children/ChildForm';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
} from '../../components/common/UiStates';
import { CreditBasketCard } from '../../components/credits/CreditBasketCard';
import { CreditLedgerTable } from '../../components/credits/CreditLedgerTable';
import { CreditSummary } from '../../components/credits/CreditSummary';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useCreditBaskets } from '../../hooks/useCreditBaskets';
import { setParentStatus } from '../../services/accountService';
import { listAuditLogs } from '../../services/auditService';
import { createChild, listChildren, setChildStatus, updateChild } from '../../services/childService';
import { listClassTypes } from '../../services/classTypeService';
import {
  listLedger,
  reconcileExpiry,
  verifyBalance,
  type ParentBalanceVerification,
} from '../../services/creditService';
import { getParent, updateContact } from '../../services/parentService';
import { createOperationId, listPayments } from '../../services/paymentService';
import type { GuardianType, ParentDoc } from '../../types/auth';
import type { CreditBasketRecord, CreditLedgerEntry } from '../../types/credit';
import {
  type AuditLogRecord,
  type ChildInput,
  type ChildRecord,
  type ClassTypeRecord,
  formatGuardianTypeLabel,
  GUARDIAN_TYPE_OPTIONS,
  normalizeGuardianType,
} from '../../types/masterData';
import type { PaymentRecord } from '../../types/payment';
import { calculateCompletedAgeYears } from '../../utils/ageCalculator';
import { formatThaiDateTime } from '../../utils/dateTime';
import { formatSatangToThb, formatThaiYmd } from '../../utils/dateUtils';

type DetailTab = 'account' | 'children' | 'credits' | 'bookings' | 'history';

export function ParentDetailPage() {
  const { parentId = '' } = useParams<{ parentId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const [parent, setParent] = useState<ParentDoc | null>(null);
  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [verification, setVerification] = useState<ParentBalanceVerification | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('account');

  const {
    baskets,
    summary: creditSummary,
    syncStatus,
  } = useCreditBaskets(parentId || null);

  // Contact edit state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [guardianType, setGuardianType] = useState<GuardianType>('FAMILY');
  const [organizationName, setOrganizationName] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});

  // Child modal & status dialog state
  const [childModalMode, setChildModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingChild, setEditingChild] = useState<ChildRecord | undefined>(undefined);
  const [submittingChild, setSubmittingChild] = useState(false);
  const [childStatusTarget, setChildStatusTarget] = useState<ChildRecord | null>(null);
  const [confirmParentStatus, setConfirmParentStatus] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!parentId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [parentDoc, childList, logs, ctList, payRes, ldgRes] = await Promise.all([
        getParent(parentId),
        listChildren({ parentId, limitCount: 500 }),
        listAuditLogs({ limitCount: 100 }),
        listClassTypes(100),
        listPayments({ parentId, limitCount: 50 }),
        listLedger({ parentId, limitCount: 60 }),
      ]);
      setParent(parentDoc);
      setChildren(childList);
      setClassTypes(ctList);
      setPayments(payRes.items);
      setLedger(ldgRes.items);
      if (parentDoc) {
        setFullName(parentDoc.fullName);
        setPhone(parentDoc.phone);
        setGuardianType(normalizeGuardianType(parentDoc.guardianType));
        setOrganizationName(parentDoc.organizationName ?? '');
      }
      const childIds = new Set(childList.map((c) => c.childId));
      const paymentIds = new Set(payRes.items.map((p) => p.paymentId));
      setAuditLogs(
        logs.filter(
          (l) =>
            l.targetId === parentId ||
            childIds.has(l.targetId) ||
            paymentIds.has(l.targetId)
        )
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายละเอียดผู้ปกครองได้');
    } finally {
      setLoading(false);
    }
  }, [parentId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลผู้ปกครองไม่สำเร็จ"
        description={loadError}
        onRetry={() => void loadDetail()}
      />
    );
  }
  if (!parent) {
    return (
      <EmptyState
        title="ไม่พบบัญชีผู้ปกครอง"
        description={`ไม่พบข้อมูลรหัส ${parentId} ในระบบ`}
        actionLabel="กลับหน้ารายชื่อผู้ปกครอง"
        onAction={() => navigate('/admin/parents')}
      />
    );
  }

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactErrors({});
    setSavingContact(true);
    try {
      const res = await updateContact(
        { uid: profile?.uid ?? '', role: 'admin' },
        parent.parentId,
        {
          fullName,
          phone,
          guardianType,
          organizationName,
          expectedUpdatedAt: parent.updatedAt,
        }
      );
      if (!res.ok) {
        if (res.fieldErrors) setContactErrors(res.fieldErrors);
        if (res.error) {
          pushToast({ tone: 'error', title: 'บันทึกข้อมูลไม่สำเร็จ', description: res.error });
        }
        return;
      }
      await loadDetail();
      pushToast({
        tone: 'success',
        title: 'อัปเดตข้อมูลติดต่อแล้ว',
        description: `บันทึกข้อมูล ${res.data?.fullName} และลง Audit Log แล้ว`,
      });
    } finally {
      setSavingContact(false);
    }
  };

  const handleConfirmParentStatus = async () => {
    setConfirmParentStatus(false);
    const nextStatus = parent.status === 'active' ? 'suspended' : 'active';
    const res = await setParentStatus(profile?.uid ?? '', parent.parentId, nextStatus);
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await loadDetail();
    pushToast({
      tone: nextStatus === 'suspended' ? 'warning' : 'success',
      title: nextStatus === 'suspended' ? 'ระงับบัญชีแล้ว' : 'เปิดใช้งานบัญชีแล้ว',
    });
  };

  const handleChildSubmit = async (values: ChildInput) => {
    setSubmittingChild(true);
    try {
      const actor = { uid: profile?.uid ?? '', role: 'admin' as const };
      const res =
        childModalMode === 'edit' && editingChild
          ? await updateChild(actor, editingChild.childId, values, {
              existingSameParent: children,
              expectedUpdatedAt: editingChild.updatedAt,
            })
          : await createChild(actor, { ...values, parentId: parent.parentId }, children);

      if (res.ok) {
        setChildModalMode(null);
        setEditingChild(undefined);
        await loadDetail();
        pushToast({
          tone: 'success',
          title: childModalMode === 'edit' ? 'แก้ไขข้อมูลเด็กแล้ว' : 'เพิ่มรายชื่อเด็กแล้ว',
          description: `${res.data?.nickname} (${res.data?.childId})`,
        });
      }
      return res;
    } finally {
      setSubmittingChild(false);
    }
  };

  const handleConfirmChildStatus = async () => {
    if (!childStatusTarget) return;
    const target = childStatusTarget;
    setChildStatusTarget(null);
    const nextStatus = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await setChildStatus(
      { uid: profile?.uid ?? '', role: 'admin' },
      target.childId,
      nextStatus
    );
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', description: res.error });
      return;
    }
    await loadDetail();
    pushToast({
      tone: 'success',
      title: nextStatus === 'INACTIVE' ? 'ปิดใช้งานรายชื่อเด็กแล้ว' : 'เปิดใช้งานรายชื่อเด็กแล้ว',
      description: `${target.nickname} · เก็บประวัติเดิมไว้ครบถ้วน`,
    });
  };

  const handleVerifyParentBalance = async () => {
    const res = await verifyBalance(parent.parentId);
    setVerification(res);
    pushToast({
      tone: res.balanced ? 'success' : 'error',
      title: res.balanced ? 'ยอดเครดิตสมดุลกับ Ledger ครบถ้วน' : 'พบความไม่สมดุลของยอดเครดิต',
    });
  };

  const handleReconcileBasket = async (basket: CreditBasketRecord) => {
    setReconcilingId(basket.basketId);
    try {
      const res = await reconcileExpiry(
        { uid: profile?.uid ?? '', role: 'admin' },
        basket.basketId,
        createOperationId('expop')
      );
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'ปรับยอดหมดอายุไม่สำเร็จ', description: res.error });
        return;
      }
      await loadDetail();
      pushToast({ tone: 'success', title: 'บันทึกยอดหมดอายุเรียบร้อยแล้ว' });
    } finally {
      setReconcilingId(null);
    }
  };

  const classTypeMap = new Map(classTypes.map((ct) => [ct.classTypeId, ct]));

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'account', label: 'ข้อมูลบัญชี' },
    { id: 'children', label: `เด็กในความดูแล (${children.length})` },
    { id: 'credits', label: `คอร์ส / เครดิต (${baskets.length})` },
    { id: 'bookings', label: 'การจอง' },
    { id: 'history', label: `ประวัติ (${auditLogs.length})` },
  ];

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin/parents')}
              aria-label="กลับหน้ารายชื่อผู้ปกครอง"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[22px] font-bold text-[#243B35]">
                  {parent.fullName}
                </h2>
                <StatusBadge
                  status={parent.status === 'active' ? 'Approved' : 'Absent'}
                  customLabel={parent.status === 'active' ? 'ใช้งานปกติ' : 'ถูกระงับ'}
                />
              </div>
              <p className="mt-0.5 font-mono text-[12px] text-[#64748B]">
                {parent.parentId} · {parent.email} · {formatGuardianTypeLabel(parent.guardianType)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmParentStatus(true)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold ${
              parent.status === 'active'
                ? 'bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA]'
                : 'bg-[#DCFCE7] text-[#16A34A] hover:bg-[#BBF7D0]'
            }`}
          >
            {parent.status === 'active' ? (
              <>
                <Ban className="h-4 w-4" aria-hidden="true" />
                <span>ระงับบัญชี</span>
              </>
            ) : (
              <>
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>เปิดใช้งานบัญชี</span>
              </>
            )}
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex gap-2 overflow-x-auto border-b border-[#E6EFEA] pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] shrink-0 rounded-2xl px-4 py-2 text-[13px] font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'clay-button-primary'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'account' && (
          <form onSubmit={(e) => void handleSaveContact(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#64748B]">
                  อีเมล Google (ล็อกตามสิทธิ์ Module 02)
                </label>
                <input
                  type="text"
                  disabled
                  value={parent.email}
                  className="min-h-[44px] w-full rounded-2xl bg-[#F0F6F4] px-3.5 font-mono text-[14px] text-[#64748B]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#64748B]">
                  Auth UID ที่ผูกไว้
                </label>
                <input
                  type="text"
                  disabled
                  value={parent.authUid ?? 'รอเข้าสู่ระบบครั้งแรก'}
                  className="min-h-[44px] w-full rounded-2xl bg-[#F0F6F4] px-3.5 font-mono text-[14px] text-[#64748B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="det-fullname" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                  ชื่อ-นามสกุลผู้ดูแล *
                </label>
                <input
                  id="det-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
                />
                {contactErrors.fullName && (
                  <p className="mt-1 text-[12px] text-[#DC2626]">{contactErrors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="det-phone" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                  เบอร์โทรศัพท์ติดต่อ *
                </label>
                <input
                  id="det-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
                />
                {contactErrors.phone && (
                  <p className="mt-1 text-[12px] text-[#DC2626]">{contactErrors.phone}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="det-type" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                  ประเภทผู้ดูแล *
                </label>
                <select
                  id="det-type"
                  value={guardianType}
                  onChange={(e) => setGuardianType(e.target.value as GuardianType)}
                  className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
                >
                  {GUARDIAN_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="det-org" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                  ชื่อองค์กร / โรงเรียน / มูลนิธิ
                </label>
                <input
                  id="det-org"
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
                />
                {contactErrors.organizationName && (
                  <p className="mt-1 text-[12px] text-[#DC2626]">{contactErrors.organizationName}</p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingContact}
                className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60"
              >
                {savingContact ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>บันทึกข้อมูลติดต่อ</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === 'children' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[#64748B]">
                รองรับไม่จำกัดจำนวนเด็ก (1–50+ คน) โดยไม่ใช้เพดาน 30 คน
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingChild(undefined);
                  setChildModalMode('create');
                }}
                className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>เพิ่มเด็กให้ผู้ปกครองนี้</span>
              </button>
            </div>

            {children.length === 0 ? (
              <EmptyState
                title="ยังไม่มีรายชื่อเด็กในบัญชีนี้"
                description="กดปุ่มเพิ่มเด็กเพื่อบันทึกชื่อจริง ชื่อเล่น และวันเดือนปีเกิด"
              />
            ) : (
              <DataTable
                rowKey={(r) => r.childId}
                rows={children}
                columns={[
                  {
                    key: 'name',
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
                    key: 'dob',
                    header: 'วันเกิด / อายุเต็มปี',
                    render: (r) => (
                      <div className="tabular-nums">
                        <p>{formatThaiYmd(r.dateOfBirth, eraFormat)}</p>
                        <p className="text-[12px] text-[#64748B]">
                          อายุ {calculateCompletedAgeYears(r.dateOfBirth)} ปี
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
                        customLabel={r.status === 'ACTIVE' ? 'ใช้งานอยู่' : 'ปิดใช้งาน'}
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
                            setChildModalMode('edit');
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#D4EDE3] px-3 text-[13px] font-semibold text-[#24594B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setChildStatusTarget(r)}
                          className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${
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
          </div>
        )}

        {activeTab === 'credits' && (
          <div className="mt-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[#64748B]">
                ยอดเครดิตแสดงสดจากฐานข้อมูลเดียวกับหน้าจอผู้ปกครอง
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleVerifyParentBalance()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#DCE8F8] px-4 py-2 text-[13px] font-semibold text-[#1E3A5F]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>ตรวจสมดุล Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/payments?parentId=${parent.parentId}`)}
                  className="clay-button-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-semibold"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>รับชำระ / เติมเครดิตให้บัญชีนี้</span>
                </button>
              </div>
            </div>

            {verification && (
              <div
                role="status"
                className={`rounded-2xl p-3.5 text-[13px] font-medium ${
                  verification.balanced
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#FEE2E2] text-[#991B1B]'
                }`}
              >
                {verification.balanced
                  ? `สมดุล 100%: ตรวจสอบ ${verification.reports.length} ตะกร้าตรงกับ Credit Ledger แล้ว`
                  : `พบความไม่สมดุล ${verification.mismatchCount} ตะกร้า — กรุณาตรวจสอบ Ledger`}
              </div>
            )}

            <CreditSummary summary={creditSummary} syncStatus={syncStatus} eraFormat={eraFormat} />

            {baskets.length === 0 ? (
              <EmptyState
                title="ผู้ปกครองนี้ยังไม่มีตะกร้าเครดิต"
                description="กดปุ่ม รับชำระ / เติมเครดิต เพื่อบันทึกการซื้อแพ็กเกจคอร์ส"
                actionLabel="ไปหน้ารับชำระเงิน"
                onAction={() => navigate(`/admin/payments?parentId=${parent.parentId}`)}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {baskets.map((basket) => (
                  <CreditBasketCard
                    key={basket.basketId}
                    basket={basket}
                    classTypeMap={classTypeMap}
                    onReconcileExpiry={(b) => void handleReconcileBasket(b)}
                    reconcilingId={reconcilingId}
                  />
                ))}
              </div>
            )}

            {payments.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-[17px] font-bold text-[#243B35]">
                  ประวัติการรับชำระเงิน ({payments.length})
                </h3>
                <DataTable
                  rowKey={(r) => r.paymentId}
                  rows={payments}
                  columns={[
                    {
                      key: 'date',
                      header: 'วันเวลา',
                      render: (r) => (
                        <span className="tabular-nums">
                          {formatThaiDateTime(r.recordedAt, eraFormat)}
                        </span>
                      ),
                    },
                    {
                      key: 'course',
                      header: 'แพ็กเกจ',
                      render: (r) =>
                        `${r.courseSnapshot.courseName} (+${r.courseSnapshot.creditAmount} ครั้ง)`,
                    },
                    {
                      key: 'amount',
                      header: 'ยอดชำระ',
                      align: 'right',
                      render: (r) => (
                        <span className="font-semibold tabular-nums">
                          ฿{formatSatangToThb(r.amountSatang)}
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'สถานะ',
                      align: 'right',
                      render: (r) => (
                        <StatusBadge
                          status={r.status === 'CONFIRMED' ? 'Approved' : 'Absent'}
                          customLabel={r.status === 'CONFIRMED' ? 'ยืนยันแล้ว' : 'ยกเลิกแล้ว'}
                        />
                      ),
                    },
                  ]}
                />
              </div>
            )}

            <div className="space-y-3">
              <h3 className="font-display text-[17px] font-bold text-[#243B35]">
                ประวัติธุรกรรมเครดิต (Credit Ledger)
              </h3>
              <CreditLedgerTable entries={ledger} />
            </div>
          </div>
        )}

        {activeTab === 'bookings' && (
          <div className="mt-6 flex flex-col items-center rounded-2xl bg-[#F5F9F8] px-6 py-12 text-center">
            <Hammer className="h-8 w-8 text-[#5B3E96]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-[18px] font-bold text-[#243B35]">
              ประวัติการจองคลาส · Coming Soon (Module 05)
            </h3>
            <p className="mt-1 max-w-md text-[13px] text-[#64748B]">
              ระบบจองคลาสรายคน/กลุ่ม (All or Nothing) และหักเครดิตจริงจะเชื่อมต่อใน Module 05
            </p>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="mt-5">
            {auditLogs.length === 0 ? (
              <EmptyState
                title="ยังไม่มีประวัติ Audit Log ของบัญชีนี้"
                description="ทุกการแก้ไขข้อมูลผู้ปกครองและการจัดการเด็กจะถูกบันทึกที่นี่โดยอัตโนมัติ"
              />
            ) : (
              <ul className="divide-y divide-[#F0F6F4] text-[13px]">
                {auditLogs.map((log) => (
                  <li key={log.id} className="flex items-start gap-3 py-3">
                    <FileClock className="mt-0.5 h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#243B35]">{log.summary}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {log.action} · target: {log.targetId} · actor: {log.actorUid}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <Modal
        open={childModalMode !== null}
        onClose={() => {
          setChildModalMode(null);
          setEditingChild(undefined);
        }}
        title={childModalMode === 'edit' ? 'แก้ไขข้อมูลเด็ก' : `เพิ่มรายชื่อเด็กให้ ${parent.fullName}`}
      >
        <ChildForm
          mode={childModalMode === 'edit' ? 'edit' : 'create'}
          actorRole="admin"
          parents={[parent]}
          initialParentId={parent.parentId}
          initialChild={editingChild}
          existingChildrenSameParent={children}
          submitting={submittingChild}
          onSubmit={handleChildSubmit}
          onCancel={() => {
            setChildModalMode(null);
            setEditingChild(undefined);
          }}
        />
      </Modal>

      <ConfirmationDialog
        open={Boolean(childStatusTarget)}
        title={
          childStatusTarget?.status === 'ACTIVE'
            ? 'ยืนยันการปิดใช้งานรายชื่อเด็ก?'
            : 'ยืนยันการเปิดใช้งานรายชื่อเด็ก?'
        }
        description={
          childStatusTarget?.status === 'ACTIVE'
            ? `ระบบจะเปลี่ยนสถานะของ ${childStatusTarget?.nickname} เป็น INACTIVE โดยไม่ลบข้อมูลหรือประวัติเดิม`
            : `เปิดใช้งาน ${childStatusTarget?.nickname} กลับเป็น ACTIVE`
        }
        confirmLabel={childStatusTarget?.status === 'ACTIVE' ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
        onConfirm={() => void handleConfirmChildStatus()}
        onCancel={() => setChildStatusTarget(null)}
      />

      <ConfirmationDialog
        open={confirmParentStatus}
        title={parent.status === 'active' ? 'ยืนยันการระงับบัญชีผู้ปกครอง?' : 'ยืนยันการเปิดใช้งานบัญชี?'}
        description={
          parent.status === 'active'
            ? `บัญชี ${parent.fullName} จะไม่สามารถใช้งานระบบได้ทันที แต่ข้อมูลเด็กและประวัติจะไม่ถูกลบ`
            : `เปิดใช้งานสิทธิ์สำหรับ ${parent.fullName} อีกครั้ง`
        }
        confirmLabel={parent.status === 'active' ? 'ระงับบัญชี' : 'เปิดใช้งาน'}
        onConfirm={() => void handleConfirmParentStatus()}
        onCancel={() => setConfirmParentStatus(false)}
      />
    </div>
  );
}
