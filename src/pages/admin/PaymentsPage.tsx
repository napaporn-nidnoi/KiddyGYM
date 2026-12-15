import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
} from '../../components/common/UiStates';
import { PaymentForm } from '../../components/payments/PaymentForm';
import { PaymentPreview } from '../../components/payments/PaymentPreview';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { listClassTypes } from '../../services/classTypeService';
import { listCourses } from '../../services/courseService';
import { listParents } from '../../services/parentService';
import {
  confirmPayment,
  createOperationId,
  listPayments,
  reverseUnusedPayment,
} from '../../services/paymentService';
import type { ParentDoc } from '../../types/auth';
import type { ClassTypeRecord, CoursePackageRecord } from '../../types/masterData';
import type { ConfirmPaymentInput, PaymentRecord } from '../../types/payment';
import { formatThaiDateTime } from '../../utils/dateTime';
import { formatSatangToThb } from '../../utils/dateUtils';
import type { QueryDocumentSnapshot } from 'firebase/firestore';

const METHOD_LABELS: Record<PaymentRecord['paymentMethod'], string> = {
  TRANSFER: 'โอนเงิน / QR',
  CASH: 'เงินสด',
  OTHER: 'อื่นๆ',
};

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const preselectedParentId = searchParams.get('parentId') ?? '';
  const { profile } = useAuth();
  const { eraFormat, pushToast } = usePrototypeApp();

  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [courses, setCourses] = useState<CoursePackageRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'REVERSED'>('ALL');

  // Create Payment Flow
  const [formOpen, setFormOpen] = useState(Boolean(preselectedParentId));
  const [draftReview, setDraftReview] = useState<{
    input: ConfirmPaymentInput;
    parent: ParentDoc;
    course: CoursePackageRecord;
    operationId: string;
  } | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Receipt & Reversal Dialogs
  const [receiptTarget, setReceiptTarget] = useState<PaymentRecord | null>(null);
  const [reverseTarget, setReverseTarget] = useState<PaymentRecord | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseOpId, setReverseOpId] = useState('');
  const [reversing, setReversing] = useState(false);

  useEffect(() => {
    const updateNet = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
    return () => {
      window.removeEventListener('online', updateNet);
      window.removeEventListener('offline', updateNet);
    };
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pList, cList, ctList, payRes] = await Promise.all([
        listParents(200),
        listCourses({ limitCount: 100 }),
        listClassTypes(100),
        listPayments({ limitCount: 40 }),
      ]);
      setParents(pList);
      setCourses(cList);
      setClassTypes(ctList);
      setPayments(payRes.items);
      setLastDoc(payRes.lastDoc);
      setHasMore(payRes.hasMore);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลการรับชำระเงินได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const parentMap = useMemo(() => {
    const map = new Map<string, ParentDoc>();
    for (const p of parents) map.set(p.parentId, p);
    return map;
  }, [parents]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((pay) => {
      if (statusFilter !== 'ALL' && pay.status !== statusFilter) return false;
      if (!q) return true;
      const pName = parentMap.get(pay.parentId)?.fullName ?? '';
      const pEmail = parentMap.get(pay.parentId)?.email ?? '';
      return `${pay.paymentId} ${pay.basketId} ${pName} ${pEmail} ${pay.courseSnapshot.courseName} ${pay.paymentReference ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [payments, statusFilter, search, parentMap]);

  const handleLoadMore = async () => {
    if (!lastDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await listPayments({ limitCount: 40, cursorDoc: lastDoc });
      setPayments((prev) => [...prev, ...res.items]);
      setLastDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'โหลดรายการเพิ่มเติมไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ',
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleReviewPayment = (
    input: ConfirmPaymentInput,
    parent: ParentDoc,
    course: CoursePackageRecord
  ) => {
    // Generate one stable operationId for this payment intent (kept on retry)
    setDraftReview({
      input,
      parent,
      course,
      operationId: createOperationId('payop'),
    });
  };

  const handleConfirmPayment = async () => {
    if (!draftReview) return;
    if (!isOnline) {
      pushToast({
        tone: 'error',
        title: 'ไม่สามารถยืนยันขณะออฟไลน์',
        description: 'กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนบันทึกธุรกรรมลงฐานข้อมูล',
      });
      return;
    }
    setSubmittingPayment(true);
    try {
      const res = await confirmPayment(
        { uid: profile?.uid ?? '', role: 'admin' },
        draftReview.input,
        draftReview.operationId
      );
      if (!res.ok || !res.data) {
        pushToast({
          tone: 'error',
          title: 'บันทึกรับชำระเงินไม่สำเร็จ',
          description: res.error ?? 'กรุณาตรวจสอบข้อมูลอีกครั้ง (รหัส operationId เดิมยังพร้อมสำหรับ retry)',
        });
        return;
      }
      setDraftReview(null);
      setFormOpen(false);
      await loadInitial();
      pushToast({
        tone: 'success',
        title: res.data.idempotentReplay
          ? 'พบรายการที่บันทึกสำเร็จไว้ก่อนหน้าแล้ว'
          : 'รับชำระเงินและเติมเครดิตสำเร็จ',
        description: `${draftReview.parent.fullName} ได้รับ +${res.data.basket.purchasedCredits} เครดิต (${res.data.basket.basketId})`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'เกิดข้อผิดพลาดระหว่างบันทึก',
        description: err instanceof Error ? err.message : 'กรุณากดยืนยันซ้ำด้วยรหัสเดิมเพื่อป้องกันเติมเครดิตซ้ำ',
      });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const openReverseModal = (payment: PaymentRecord) => {
    setReverseTarget(payment);
    setReverseReason('');
    setReverseOpId(createOperationId('revop'));
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setReversing(true);
    try {
      const res = await reverseUnusedPayment(
        { uid: profile?.uid ?? '', role: 'admin' },
        { paymentId: reverseTarget.paymentId, reason: reverseReason },
        reverseOpId
      );
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'ยกเลิกรายการไม่สำเร็จ',
          description: res.error ?? res.fieldErrors?.reason,
        });
        return;
      }
      setReverseTarget(null);
      await loadInitial();
      pushToast({
        tone: 'warning',
        title: 'ยกเลิกรายการรับเงินและเพิกถอนเครดิตแล้ว',
        description: `${reverseTarget.paymentId} · ย้ายเครดิตคงเหลือไปยัง revoked และบันทึก Ledger แล้ว`,
      });
    } finally {
      setReversing(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดระบบรับชำระเงินไม่สำเร็จ"
        description={loadError}
        onRetry={() => void loadInitial()}
      />
    );
  }

  return (
    <div className="space-y-5">
      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-[#EF4444]/40 bg-[#FEE2E2] px-4 py-3 text-[13px] font-semibold text-[#B91C1C]"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>ขณะนี้อุปกรณ์ออฟไลน์ — ปิดการยืนยันรับชำระและยกเลิกรายการชั่วคราวจนกว่าจะกลับมาออนไลน์</span>
        </div>
      )}

      {/* Header + Toolbar */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              รับชำระเงินนอกระบบและเติมเครดิต (Admin)
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              สร้างตะกร้าเครดิตใหม่แยกตามรอบซื้อ พร้อมบันทึก Payment, Ledger และ Audit Log แบบ Atomic
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadInitial()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5F9F8] px-4 py-2 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftReview(null);
                setFormOpen((o) => !o);
              }}
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold whitespace-nowrap shrink-0"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>{formOpen ? 'ซ่อนฟอร์มรับชำระ' : 'บันทึกรับชำระ / เติมเครดิต'}</span>
            </button>
          </div>
        </div>

        {formOpen && (
          <div className="mt-5 border-t border-[#E6EFEA] pt-5">
            {draftReview ? (
              <PaymentPreview
                input={draftReview.input}
                parent={draftReview.parent}
                course={draftReview.course}
                classTypes={classTypes}
                operationId={draftReview.operationId}
                submitting={submittingPayment}
                onConfirm={() => void handleConfirmPayment()}
                onBack={() => setDraftReview(null)}
              />
            ) : (
              <PaymentForm
                parents={parents}
                courses={courses}
                classTypes={classTypes}
                initialParentId={preselectedParentId}
                isOnline={isOnline}
                onReview={handleReviewPayment}
              />
            )}
          </div>
        )}
      </section>

      {/* Payment History List */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-md">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาเลข Payment, ชื่อผู้ปกครอง, ชื่อคอร์ส, อ้างอิง..."
              ariaLabel="ค้นหาประวัติรับชำระเงิน"
            />
          </div>
          <div className="flex items-center gap-1.5 rounded-2xl bg-[#F5F9F8] p-1 ring-1 ring-[#D4EDE3]">
            {(
              [
                { id: 'ALL', label: 'ทั้งหมด' },
                { id: 'CONFIRMED', label: 'ยืนยันแล้ว' },
                { id: 'REVERSED', label: 'ยกเลิกแล้ว' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#428D78] text-white'
                    : 'text-[#64748B] hover:text-[#243B35]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredPayments.length === 0 ? (
          <EmptyState
            title="ยังไม่มีประวัติการรับชำระเงิน"
            description="กดปุ่ม บันทึกรับชำระ / เติมเครดิต ด้านบนเพื่อเติมเครดิตให้บัญชีผู้ปกครอง"
          />
        ) : (
          <div className="space-y-4">
            <DataTable
              rowKey={(r) => r.paymentId}
              rows={filteredPayments}
              columns={[
                {
                  key: 'date',
                  header: 'วันเวลาที่บันทึก',
                  render: (r) => (
                    <div className="tabular-nums">
                      <p className="font-medium text-[#243B35]">
                        {formatThaiDateTime(r.recordedAt, eraFormat)}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">{r.paymentId}</p>
                    </div>
                  ),
                },
                {
                  key: 'parent',
                  header: 'ผู้ปกครอง / แพ็กเกจ',
                  render: (r) => {
                    const p = parentMap.get(r.parentId);
                    return (
                      <div>
                        <p className="font-semibold text-[#243B35]">
                          {p?.fullName ?? r.parentId}
                        </p>
                        <p className="text-[12px] text-[#64748B]">
                          {r.courseSnapshot.courseName} · +{r.courseSnapshot.creditAmount} ครั้ง
                        </p>
                      </div>
                    );
                  },
                },
                {
                  key: 'amount',
                  header: 'ยอดชำระ',
                  align: 'right',
                  render: (r) => (
                    <div className="tabular-nums">
                      <p className="font-bold text-[#243B35]">
                        ฿{formatSatangToThb(r.amountSatang)}
                      </p>
                      <p className="text-[12px] text-[#64748B]">
                        {METHOD_LABELS[r.paymentMethod]}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'สถานะ',
                  render: (r) => (
                    <StatusBadge
                      status={r.status === 'CONFIRMED' ? 'Approved' : 'Absent'}
                      customLabel={r.status === 'CONFIRMED' ? 'ยืนยันแล้ว' : 'ยกเลิกแล้ว'}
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
                        onClick={() => setReceiptTarget(r)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#DCE8F8] px-3 text-[13px] font-semibold text-[#1E3A5F] whitespace-nowrap shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ใบสรุป</span>
                      </button>
                      {r.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => openReverseModal(r)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-3 text-[13px] font-semibold text-[#DC2626] disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ยกเลิกรายการ</span>
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-5 py-2 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/60 disabled:opacity-60"
                >
                  {loadingMore ? 'กำลังโหลด...' : 'โหลดรายการย้อนหลังเพิ่มเติม'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Receipt Detail Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="รายละเอียดใบรับชำระเงิน"
      >
        {receiptTarget && (
          <div className="space-y-4 text-[13px]">
            <div className="rounded-2xl bg-[#F5F9F8] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Payment ID</span>
                <span className="font-mono font-semibold text-[#243B35]">{receiptTarget.paymentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Basket ID</span>
                <span className="font-mono font-semibold text-[#243B35]">{receiptTarget.basketId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">ผู้ปกครอง</span>
                <span className="font-semibold text-[#243B35]">
                  {parentMap.get(receiptTarget.parentId)?.fullName ?? receiptTarget.parentId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">แพ็กเกจ (Snapshot)</span>
                <span className="font-semibold text-[#243B35]">
                  {receiptTarget.courseSnapshot.courseName} ({receiptTarget.courseSnapshot.creditAmount} ครั้ง)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">ยอดรับชำระ</span>
                <span className="font-bold text-[#428D78] tabular-nums">
                  ฿{formatSatangToThb(receiptTarget.amountSatang)} ({METHOD_LABELS[receiptTarget.paymentMethod]})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">วันที่ชำระ / บันทึก</span>
                <span className="tabular-nums">
                  {formatThaiDateTime(receiptTarget.paidAt, eraFormat)}
                </span>
              </div>
              {receiptTarget.paymentReference && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">เลขอ้างอิง</span>
                  <span>{receiptTarget.paymentReference}</span>
                </div>
              )}
              {receiptTarget.status === 'REVERSED' && (
                <div className="mt-2 rounded-xl bg-[#FEE2E2] p-3 text-[#B91C1C]">
                  <p className="font-semibold">รายการนี้ถูกยกเลิกแล้ว</p>
                  <p>เหตุผล: {receiptTarget.reversalReason}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Reversal Dialog */}
      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => !reversing && setReverseTarget(null)}
        title="ยืนยันการยกเลิกรายการรับเงินที่ผิดพลาด"
      >
        {reverseTarget && (
          <form onSubmit={(e) => void handleConfirmReverse(e)} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#FEF3C7] p-3.5 text-[13px] text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <div>
                <p className="font-semibold">เงื่อนไขการยกเลิก (Reversal Policy)</p>
                <p className="mt-0.5">
                  ยกเลิกได้เฉพาะตะกร้าที่ยังไม่เคยใช้ จอง หรือหมดอายุเท่านั้น และระบบจะไม่โอนเงินคืนจริง แอดมินต้องจัดการคืนเงินนอกระบบด้วยตนเอง
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F5F9F8] p-3.5 text-[13px]">
              <p className="font-semibold text-[#243B35]">
                {reverseTarget.courseSnapshot.courseName} · ฿
                {formatSatangToThb(reverseTarget.amountSatang)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                {reverseTarget.paymentId} · ตะกร้า {reverseTarget.basketId}
              </p>
            </div>

            <div>
              <label htmlFor="rev-reason" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
                เหตุผลการยกเลิก *
              </label>
              <textarea
                id="rev-reason"
                required
                maxLength={200}
                rows={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="เช่น บันทึกยอดผิดบัญชีผู้ปกครอง / เลือกแพ็กเกจผิด"
                className="w-full rounded-2xl bg-white p-3 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reversing}
                onClick={() => setReverseTarget(null)}
                className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-4 py-2 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
              >
                ปิด
              </button>
              <button
                type="submit"
                disabled={reversing || !reverseReason.trim() || !isOnline}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#DC2626] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>{reversing ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิกรายการ'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
