import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CreditCard, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { CreditLedgerTable } from '../../components/credits/CreditLedgerTable';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { listLedger } from '../../services/creditService';
import { listPayments } from '../../services/paymentService';
import type { CreditLedgerEntry, LedgerEventType } from '../../types/credit';
import type { PaymentRecord } from '../../types/payment';
import { formatThaiDateTime } from '../../utils/dateTime';
import { formatSatangToThb } from '../../utils/dateUtils';

const METHOD_LABELS: Record<PaymentRecord['paymentMethod'], string> = {
  TRANSFER: 'โอนเงิน / QR',
  CASH: 'เงินสด',
  OTHER: 'อื่นๆ',
};

export function TransactionsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<'ALL' | LedgerEventType>('ALL');

  const loadData = useCallback(async () => {
    if (!parentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [ldgRes, payRes] = await Promise.all([
        listLedger({ parentId, limitCount: 100 }),
        listPayments({ parentId, limitCount: 50 }),
      ]);
      setLedger(ldgRes.items);
      setPayments(payRes.items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดประวัติธุรกรรมได้');
    } finally {
      setLoading(false);
    }
  }, [parentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((entry) => {
      if (eventFilter !== 'ALL' && entry.eventType !== eventFilter) return false;
      if (!q) return true;
      return `${entry.basketId} ${entry.eventType} ${entry.note ?? ''} ${entry.reasonCode}`
        .toLowerCase()
        .includes(q);
    });
  }, [ledger, eventFilter, search]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="โหลดประวัติเครดิตไม่สำเร็จ"
        description={loadError}
        onRetry={() => void loadData()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Payment Receipts Summary */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              ประวัติการชำระเงินและเติมเครดิต
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              รายการรับชำระที่แอดมินยืนยันให้บัญชีของคุณ (ไม่สามารถแก้ไขหรือลบได้)
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#F5F9F8] px-4 py-2 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/parent/credits')}
              className="clay-button-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-semibold"
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>ดูตะกร้าเครดิต</span>
            </button>
          </div>
        </div>

        {payments.length === 0 ? (
          <EmptyState
            title="ยังไม่มีประวัติการชำระเงิน"
            description="เมื่อแอดมินบันทึกรับชำระค่าคอร์สเรียน รายการใบเสร็จจะปรากฏที่นี่"
          />
        ) : (
          <DataTable
            rowKey={(r) => r.paymentId}
            rows={payments}
            columns={[
              {
                key: 'date',
                header: 'วันที่ชำระ / บันทึก',
                render: (r) => (
                  <div className="tabular-nums">
                    <p className="font-medium text-[#243B35]">
                      {formatThaiDateTime(r.paidAt, eraFormat)}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">{r.paymentId}</p>
                  </div>
                ),
              },
              {
                key: 'course',
                header: 'แพ็กเกจคอร์ส',
                render: (r) => (
                  <div>
                    <p className="font-semibold text-[#243B35]">{r.courseSnapshot.courseName}</p>
                    <p className="text-[12px] text-[#64748B]">
                      +{r.courseSnapshot.creditAmount} ครั้ง · อายุ {r.courseSnapshot.validityDays} วัน
                    </p>
                  </div>
                ),
              },
              {
                key: 'amount',
                header: 'ยอดชำระ',
                align: 'right',
                render: (r) => (
                  <div className="tabular-nums">
                    <p className="font-bold text-[#243B35]">฿{formatSatangToThb(r.amountSatang)}</p>
                    <p className="text-[12px] text-[#64748B]">{METHOD_LABELS[r.paymentMethod]}</p>
                  </div>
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
        )}
      </section>

      {/* Credit Ledger Timeline */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[18px] font-bold text-[#243B35]">
              บัญชีแยกประเภทเครดิต (Credit Ledger)
            </h3>
            <p className="text-[12px] text-[#64748B]">
              แสดงทุกการเคลื่อนไหวของยอดพร้อมใช้ จองไว้ ใช้แล้ว หมดอายุ และเพิกถอน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-60">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="ค้นหาตะกร้าหรือหมายเหตุ..."
                ariaLabel="ค้นหาประวัติธุรกรรมเครดิต"
              />
            </div>
            <select
              aria-label="กรองประเภทธุรกรรม"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value as 'ALL' | LedgerEventType)}
              className="min-h-[42px] rounded-2xl bg-white px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ทุกประเภท</option>
              <option value="PURCHASE">เติมเครดิต (PURCHASE)</option>
              <option value="EXPIRE">หมดอายุ (EXPIRE)</option>
              <option value="REVERSE_UNUSED">ยกเลิกรายการ (REVERSE)</option>
            </select>
          </div>
        </div>

        <CreditLedgerTable entries={filteredLedger} />
      </section>
    </div>
  );
}
