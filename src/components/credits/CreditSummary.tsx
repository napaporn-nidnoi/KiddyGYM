import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Layers,
  Wallet,
  WifiOff,
} from 'lucide-react';
import type { CreditSummary as CreditSummaryData, SnapshotSyncStatus } from '../../types/credit';
import { formatThaiDateTime } from '../../utils/dateTime';
import { StatCard } from '../common/StatCard';

interface CreditSummaryProps {
  summary: CreditSummaryData;
  syncStatus?: SnapshotSyncStatus;
  eraFormat?: 'BE' | 'AD';
  title?: string;
}

export function CreditSummary({
  summary,
  syncStatus,
  eraFormat = 'BE',
  title = 'สรุปสมดุลเครดิตของบัญชี',
}: CreditSummaryProps) {
  const isOfflineOrCached = syncStatus && (!syncStatus.isOnline || syncStatus.fromCache);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[19px] font-bold text-[#243B35]">{title}</h2>
        {syncStatus && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#64748B]">
            {!syncStatus.isOnline ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#DC2626]">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ออฟไลน์ — แสดงข้อมูลแคชล่าสุด (ไม่สามารถทำรายการใหม่)</span>
              </span>
            ) : syncStatus.fromCache ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#D97706]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ข้อมูลจากแคช (อาจไม่ล่าสุด กำลังซิงก์)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#24594B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                <span>
                  {syncStatus.hasPendingWrites
                    ? 'กำลังรอเซิร์ฟเวอร์ยืนยัน'
                    : syncStatus.lastSyncedAt
                      ? `ซิงก์ล่าสุด ${formatThaiDateTime(syncStatus.lastSyncedAt, eraFormat)}`
                      : 'ซิงก์กับ Cloud Firestore แล้ว'}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {isOfflineOrCached && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-[#F59E0B]/40 bg-[#FEF3C7] px-4 py-2.5 text-[13px] font-medium text-[#92400E]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span>
            ยอดเครดิตที่แสดงอาจยังไม่อัปเดตล่าสุดเนื่องจากอยู่ระหว่างรอเชื่อมต่อเซิร์ฟเวอร์
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tone="mint"
          title="พร้อมใช้จริง"
          value={summary.effectiveAvailable}
          subtitle={`จากทั้งหมด ${summary.totalPurchased} ครั้ง · ${summary.activeBasketCount} ตะกร้า`}
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          tone="blue"
          title="จองไว้ (Reserved)"
          value={summary.reserved}
          subtitle="เครดิตที่ผูกกับคลาสที่จองแล้ว"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          tone="lavender"
          title="ใช้แล้ว (Consumed)"
          value={summary.consumed}
          subtitle="เช็คชื่อเข้าเรียนเรียบร้อย"
          icon={<Layers className="h-5 w-5" />}
        />
        <StatCard
          tone="peach"
          title="หมดอายุรวม"
          value={summary.totalExpiredEffective}
          subtitle={
            summary.pendingExpiryDerived > 0
              ? `รอปรับยอด ${summary.pendingExpiryDerived} · บันทึกแล้ว ${summary.persistedExpired}`
              : `ถูกยกเลิก ${summary.revoked} ครั้ง`
          }
          icon={<Clock className="h-5 w-5" />}
        />
      </div>

      {summary.expiringSoonCredits > 0 && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-[#FEF3C7]/85 px-4 py-3 text-[13px] font-medium text-[#92400E]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span>
            มีเครดิตใกล้หมดอายุภายใน 7 วัน จำนวน{' '}
            <strong className="tabular-nums">{summary.expiringSoonCredits}</strong> ครั้ง (
            {summary.expiringSoonBasketCount} ตะกร้า) — ระบบจะเลือกตัดจากรอบที่หมดอายุก่อน (FEFO)
          </span>
        </div>
      )}

      <div className="rounded-2xl bg-[#F5F9F8] px-4 py-3 text-[13px] text-[#243B35]">
        <span className="font-semibold">สมการบัญชีเครดิต: </span>
        <span className="tabular-nums">
          ซื้อทั้งหมด ({summary.totalPurchased}) = พร้อมใช้ ({summary.persistedAvailable}) + จองไว้ (
          {summary.reserved}) + ใช้แล้ว ({summary.consumed}) + หมดอายุบันทึกแล้ว (
          {summary.persistedExpired}) + เพิกถอน ({summary.revoked})
        </span>
      </div>
    </div>
  );
}
