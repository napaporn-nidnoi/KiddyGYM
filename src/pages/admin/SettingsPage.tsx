import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { listBookings } from '../../services/bookingService';
import { listClasses } from '../../services/classService';
import { listAllBaskets, listLedger } from '../../services/creditService';
import { PHASE_0_RULES_VERIFIED } from '../../services/firebase';
import {
  reconcileSystemState,
  type SystemReconciliationSummary,
} from '../../utils/reconciliation';

export function SettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reconciliation, setReconciliation] =
    useState<SystemReconciliationSummary | null>(null);

  const runReconciliation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [baskets, ledgerRes, bookingsRes, classes] = await Promise.all([
        listAllBaskets(500),
        listLedger({ limitCount: 500 }),
        listBookings({ limitCount: 500 }),
        listClasses(),
      ]);

      const report = reconcileSystemState({
        baskets,
        ledgerEntries: ledgerRes.items,
        bookings: bookingsRes.items,
        classes,
      });
      setReconciliation(report);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถตรวจสอบสมดุลระบบได้ในขณะนี้'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runReconciliation();
  }, [runReconciliation]);

  return (
    <div className="space-y-6">
      {/* System Configuration Banner */}
      <div className="clay-banner-admin rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold text-[#24594B]">
              การตั้งค่า & ตรวจสมดุลระบบ (Module 07 Release Readiness)
            </p>
            <h1 className="font-display text-[22px] font-bold text-[#243B35] sm:text-[26px]">
              นโยบายระบบยิม & ตรวจสอบสมดุลเครดิต-ที่นั่ง
            </h1>
            <p className="max-w-2xl text-[14px] text-[#243B35]/85">
              ตรวจสอบความสอดคล้องของตะกร้าเครดิต บัญชีธุรกรรม การจอง และความจุคลาสแบบอ่านอย่างเดียว (ไม่มีการแก้ไขอัตโนมัติ)
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runReconciliation()}
              disabled={loading}
              className="clay-button-primary inline-flex min-h-[42px] items-center gap-2 rounded-2xl px-4 py-2 text-[13px] font-semibold disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>ตรวจสมดุลอีกครั้ง</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/help')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/50"
            >
              <span>คู่มือ & FAQ แอดมิน</span>
            </button>
          </div>
        </div>
      </div>

      {/* Policy Grid */}
      <section aria-label="นโยบายหลักของระบบ" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="clay-card rounded-[22px] p-4">
          <p className="text-[12px] text-[#64748B]">เขตเวลาระบบ</p>
          <p className="mt-1 font-display text-[17px] font-bold text-[#243B35]">Asia/Bangkok</p>
          <p className="mt-1 text-[12px] text-[#64748B]">ใช้คำนวณวันเรียน อายุ และรายงาน</p>
        </div>
        <div className="clay-card rounded-[22px] p-4">
          <p className="text-[12px] text-[#64748B]">ช่วงอายุที่รองรับ</p>
          <p className="mt-1 font-display text-[17px] font-bold text-[#243B35] tabular-nums">
            5 – 15 ปี
          </p>
          <p className="mt-1 text-[12px] text-[#64748B]">คำนวณเต็มปี ณ วันเรียนจริง</p>
        </div>
        <div className="clay-card rounded-[22px] p-4">
          <p className="text-[12px] text-[#64748B]">นโยบายจอง & ยกเลิก</p>
          <p className="mt-1 font-display text-[17px] font-bold text-[#243B35]">
            All-or-Nothing + FEFO
          </p>
          <p className="mt-1 text-[12px] text-[#64748B]">ผู้ปกครองยกเลิกได้ก่อนเริ่มเรียน</p>
        </div>
        <div className="clay-card rounded-[22px] p-4">
          <p className="text-[12px] text-[#64748B]">ความปลอดภัย Rules</p>
          <p className="mt-1 font-display text-[17px] font-bold text-[#243B35]">
            {PHASE_0_RULES_VERIFIED ? 'ตรวจรับ Module 06 แล้ว' : 'รอตรวจสอบ'}
          </p>
          <p className="mt-1 truncate font-mono text-[11px] text-[#64748B]">
            SHA-256: 9d4dac7e...
          </p>
        </div>
      </section>

      {/* Live Reconciliation Audit */}
      <section
        aria-label="ผลตรวจสอบสมดุลเครดิตและที่นั่ง"
        className="clay-card space-y-5 rounded-[26px] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-[18px] font-bold text-[#243B35]">
                Credit & Seat Reconciliation Report
              </h2>
              <p className="text-[12px] text-[#64748B]">
                ตรวจสอบ purchased = available + reserved + consumed + expired + revoked,
                CHECK_IN vs COMPLETED และ bookedCount รายคลาส
              </p>
            </div>
          </div>

          {reconciliation && (
            <div
              className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-[13px] font-semibold ${
                reconciliation.isFullyBalanced
                  ? 'bg-[#D4EDE3] text-[#24594B]'
                  : 'bg-[#FCE5D1] text-[#D97706]'
              }`}
            >
              {reconciliation.isFullyBalanced ? (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              )}
              <span>
                {reconciliation.isFullyBalanced ? 'สมดุล 100% ทุกบัญชี' : 'พบรายการที่ต้องตรวจสอบ'}
              </span>
            </div>
          )}
        </div>

        {loading && (
          <div className="flex items-center gap-2 py-8 text-[14px] text-[#64748B]">
            <Loader2 className="h-5 w-5 animate-spin text-[#428D78]" aria-hidden="true" />
            <span>กำลังตรวจสอบสมดุลข้อมูลจาก Cloud Firestore...</span>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-[#DC2626]/25 bg-[#DC2626]/5 p-4 text-[13px] text-[#DC2626]">
            {error}
          </div>
        )}

        {reconciliation && !loading && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E9F2EE] bg-[#F5F9F8] p-3.5">
                <p className="text-[12px] text-[#64748B]">ตะกร้าที่ตรวจ / ผิดสมดุล</p>
                <p className="mt-1 font-display text-[20px] font-bold text-[#243B35] tabular-nums">
                  {reconciliation.totalBasketsChecked} / {reconciliation.unbalancedBaskets.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E9F2EE] bg-[#F5F9F8] p-3.5">
                <p className="text-[12px] text-[#64748B]">Reserved Allocation ตรง</p>
                <p className="mt-1 font-display text-[20px] font-bold text-[#243B35] tabular-nums">
                  {reconciliation.reservationMismatchCount === 0
                    ? 'PASS'
                    : `Mismatch (${reconciliation.reservationMismatchCount})`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E9F2EE] bg-[#F5F9F8] p-3.5">
                <p className="text-[12px] text-[#64748B]">CHECK_IN / COMPLETED</p>
                <p className="mt-1 font-display text-[20px] font-bold text-[#243B35] tabular-nums">
                  {reconciliation.checkInLedgerTotal} / {reconciliation.completedBookingCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E9F2EE] bg-[#F5F9F8] p-3.5">
                <p className="text-[12px] text-[#64748B]">คลาสที่ตรวจ / ที่นั่งคลาดเคลื่อน</p>
                <p className="mt-1 font-display text-[20px] font-bold text-[#243B35] tabular-nums">
                  {reconciliation.totalClassesChecked} / {reconciliation.classSeatMismatchCount}
                </p>
              </div>
            </div>

            {reconciliation.unbalancedBaskets.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-[#D97706]/30 bg-[#FCE5D1]/45 p-4">
                <p className="text-[13px] font-bold text-[#243B35]">
                  รายการตะกร้าเครดิตที่ไม่สมดุล
                </p>
                {reconciliation.unbalancedBaskets.map((b) => (
                  <div key={b.basketId} className="text-[12px] text-[#243B35]">
                    <span className="font-mono font-semibold">{b.basketId}</span>:{' '}
                    {b.discrepancies.join(', ')}
                  </div>
                ))}
              </div>
            )}

            {reconciliation.classSeatMismatchCount > 0 && (
              <div className="space-y-2 rounded-2xl border border-[#D97706]/30 bg-[#FCE5D1]/45 p-4">
                <p className="text-[13px] font-bold text-[#243B35]">
                  รายการคลาสที่จำนวนที่นั่งคลาดเคลื่อน
                </p>
                {reconciliation.classSeatReports
                  .filter((c) => c.discrepancies.length > 0)
                  .map((c) => (
                    <div key={c.classId} className="text-[12px] text-[#243B35]">
                      <span className="font-semibold">{c.className}</span> ({c.classDate}):{' '}
                      {c.discrepancies.join(', ')}
                    </div>
                  ))}
              </div>
            )}

            <div className="flex items-start gap-2 rounded-2xl bg-[#D4EDE3]/45 p-3.5 text-[12px] text-[#243B35]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
              <p>
                NO_SHOW_FORFEIT Ledger: {reconciliation.noShowForfeitLedgerTotal} · ABSENT_FORFEITED:{' '}
                {reconciliation.forfeitedBookingCount} (แยกจากอัตราเข้าเรียนตาม KPI Dictionary) ·
                ตรวจล่าสุด: {reconciliation.checkedAt}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
