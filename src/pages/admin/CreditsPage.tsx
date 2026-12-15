import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { CreditBasketCard } from '../../components/credits/CreditBasketCard';
import { CreditLedgerTable } from '../../components/credits/CreditLedgerTable';
import { CreditSummary } from '../../components/credits/CreditSummary';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useCreditBaskets } from '../../hooks/useCreditBaskets';
import { listClassTypes } from '../../services/classTypeService';
import {
  listLedger,
  reconcileExpiry,
  verifyBalance,
  type ParentBalanceVerification,
} from '../../services/creditService';
import { listParents } from '../../services/parentService';
import { createOperationId } from '../../services/paymentService';
import type { ParentDoc } from '../../types/auth';
import type { CreditBasketRecord, CreditLedgerEntry } from '../../types/credit';
import type { ClassTypeRecord } from '../../types/masterData';

export function CreditsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat, pushToast } = usePrototypeApp();

  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [selectedParentId, setSelectedParentId] = useState('');
  const [parentSearch, setParentSearch] = useState('');
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [verification, setVerification] = useState<ParentBalanceVerification | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [loadingMaster, setLoadingMaster] = useState(true);
  const [masterError, setMasterError] = useState<string | null>(null);

  const loadMaster = useCallback(async () => {
    setLoadingMaster(true);
    setMasterError(null);
    try {
      const [pList, ctList] = await Promise.all([listParents(200), listClassTypes(100)]);
      setParents(pList);
      setClassTypes(ctList);
      if (pList.length > 0 && !selectedParentId) {
        setSelectedParentId(pList[0].parentId);
      }
    } catch (err) {
      setMasterError(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายชื่อผู้ปกครองได้');
    } finally {
      setLoadingMaster(false);
    }
  }, [selectedParentId]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const { baskets, summary, groupedByCourse, loading: loadingBaskets, error: basketError, syncStatus } =
    useCreditBaskets(selectedParentId || null);

  const loadSelectedLedger = useCallback(async () => {
    if (!selectedParentId) {
      setLedger([]);
      return;
    }
    try {
      const res = await listLedger({ parentId: selectedParentId, limitCount: 60 });
      setLedger(res.items);
    } catch {
      // Handled gracefully
    }
  }, [selectedParentId]);

  useEffect(() => {
    setVerification(null);
    void loadSelectedLedger();
  }, [loadSelectedLedger, baskets.length]);

  const classTypeMap = useMemo(() => {
    const map = new Map<string, ClassTypeRecord>();
    for (const ct of classTypes) map.set(ct.classTypeId, ct);
    return map;
  }, [classTypes]);

  const filteredParents = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    if (!q) return parents;
    return parents.filter((p) =>
      `${p.fullName} ${p.email} ${p.phone} ${p.parentId}`.toLowerCase().includes(q)
    );
  }, [parents, parentSearch]);

  const handleVerifyBalance = async () => {
    if (!selectedParentId) return;
    setVerifying(true);
    try {
      const result = await verifyBalance(selectedParentId);
      setVerification(result);
      pushToast({
        tone: result.balanced ? 'success' : 'error',
        title: result.balanced
          ? 'กระทบยอดสมดุลกับ Ledger ครบถ้วน'
          : `พบความคลาดเคลื่อน ${result.mismatchCount} ตะกร้า (ห้ามแก้ไขอัตโนมัติ)`,
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleReconcileExpiry = async (basket: CreditBasketRecord) => {
    setReconcilingId(basket.basketId);
    try {
      const opId = createOperationId('expop');
      const res = await reconcileExpiry(
        { uid: profile?.uid ?? '', role: 'admin' },
        basket.basketId,
        opId
      );
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'ปรับยอดหมดอายุไม่สำเร็จ', description: res.error });
        return;
      }
      await loadSelectedLedger();
      pushToast({
        tone: 'success',
        title: 'ปรับยอดหมดอายุลงฐานข้อมูลแล้ว',
        description: `ย้ายเครดิตหมดอายุของ ${basket.basketId} และบันทึก Ledger แล้ว`,
      });
    } finally {
      setReconcilingId(null);
    }
  };

  if (loadingMaster) return <LoadingSkeleton rows={4} />;
  if (masterError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดข้อมูลตะกร้าเครดิตไม่สำเร็จ"
        description={masterError}
        onRetry={() => void loadMaster()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              ตรวจสอบตะกร้าเครดิตและกระทบยอด (Admin)
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              เลือกบัญชีผู้ปกครองเพื่อตรวจสอบยอดแบบเรียลไทม์ กระทบยอดวันหมดอายุ และตรวจความสมดุลกับ Ledger
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!selectedParentId || verifying}
              onClick={() => void handleVerifyBalance()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#DCE8F8] px-4 py-2 text-[13px] font-semibold text-[#1E3A5F] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{verifying ? 'กำลังตรวจยอด...' : 'ตรวจสมดุล Ledger'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(selectedParentId ? `/admin/payments?parentId=${selectedParentId}` : '/admin/payments')
              }
              className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[13px] font-semibold whitespace-nowrap shrink-0"
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>รับชำระ / เติมเครดิต</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="search"
            value={parentSearch}
            onChange={(e) => setParentSearch(e.target.value)}
            placeholder="พิมพ์ชื่อ, อีเมล หรือเบอร์โทรผู้ปกครอง..."
            aria-label="ค้นหาผู้ปกครอง"
            className="min-h-[44px] rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          />
          <select
            aria-label="เลือกผู้ปกครองที่ต้องการดู"
            value={selectedParentId}
            onChange={(e) => setSelectedParentId(e.target.value)}
            className="min-h-[44px] rounded-2xl bg-white px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] sm:text-[14px]"
          >
            <option value="">-- เลือกบัญชีผู้ปกครอง ({filteredParents.length}) --</option>
            {filteredParents.map((p) => (
              <option key={p.parentId} value={p.parentId}>
                {p.fullName} ({p.email})
              </option>
            ))}
          </select>
        </div>
      </section>

      {verification && (
        <section
          role="status"
          className={`rounded-[22px] border p-4 text-[13px] ${
            verification.balanced
              ? 'border-[#16A34A]/30 bg-[#DCFCE7] text-[#166534]'
              : 'border-[#DC2626]/40 bg-[#FEE2E2] text-[#991B1B]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {verification.balanced ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <p className="font-bold">
                {verification.balanced
                  ? `ผลการตรวจสอบ: ยอดสมดุลทุกตะกร้า (${verification.reports.length} ตะกร้าตรงกับ Ledger 100%)`
                  : `คำเตือน Reconciliation: พบความไม่สมดุล ${verification.mismatchCount} ตะกร้า (หยุดการแก้ไขและตรวจสอบหลักฐานก่อน)`}
              </p>
              {verification.reports
                .filter((r) => r.discrepancies.length > 0)
                .map((r) => (
                  <p key={r.basketId}>
                    • {r.basketId}: {r.discrepancies.join(', ')}
                  </p>
                ))}
            </div>
          </div>
        </section>
      )}

      {!selectedParentId ? (
        <EmptyState
          title="กรุณาเลือกบัญชีผู้ปกครอง"
          description="เลือกผู้ปกครองจากเมนูด้านบนเพื่อตรวจสอบยอดเครดิตและประวัติ Ledger"
        />
      ) : loadingBaskets ? (
        <LoadingSkeleton rows={3} />
      ) : basketError ? (
        <ErrorState
          variant="error"
          title="ไม่สามารถโหลดตะกร้าเครดิตได้"
          description={basketError}
        />
      ) : (
        <>
          <section className="clay-card rounded-[24px] p-5 sm:p-6">
            <CreditSummary
              summary={summary}
              syncStatus={syncStatus}
              eraFormat={eraFormat}
            />
          </section>

          {baskets.length === 0 ? (
            <EmptyState
              title="บัญชีนี้ยังไม่มีตะกร้าเครดิต"
              description="กดปุ่ม รับชำระ / เติมเครดิต เพื่อสร้างตะกร้าเครดิตแรก"
              actionLabel="ไปหน้ารับชำระเงิน"
              onAction={() => navigate(`/admin/payments?parentId=${selectedParentId}`)}
            />
          ) : (
            <section className="space-y-4">
              <h3 className="font-display text-[18px] font-bold text-[#243B35]">
                ตะกร้าเครดิตแยกตามคอร์ส ({groupedByCourse.length} คอร์ส · {baskets.length} รอบซื้อ)
              </h3>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {baskets.map((basket) => (
                  <CreditBasketCard
                    key={basket.basketId}
                    basket={basket}
                    classTypeMap={classTypeMap}
                    onReconcileExpiry={(b) => void handleReconcileExpiry(b)}
                    reconcilingId={reconcilingId}
                  />
                ))}
              </div>
            </section>
          )}

          <section className="clay-card rounded-[24px] p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-[18px] font-bold text-[#243B35]">
                ประวัติธุรกรรมเครดิตล่าสุด (Credit Ledger)
              </h3>
              <button
                type="button"
                onClick={() => void loadSelectedLedger()}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#428D78] hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>รีเฟรช</span>
              </button>
            </div>
            <CreditLedgerTable entries={ledger} />
          </section>
        </>
      )}
    </div>
  );
}
