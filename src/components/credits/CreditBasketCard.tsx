import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { CreditBasketRecord } from '../../types/credit';
import type { ClassTypeRecord } from '../../types/masterData';
import { isCreditBasketBalanced } from '../../utils/creditMath';
import { formatThaiDate } from '../../utils/dateTime';
import { formatSatangToThb } from '../../utils/dateUtils';
import {
  getLastUsableBangkokDate,
  getRemainingUsableDaysBangkok,
  isExpiredAt,
  isExpiringSoon,
} from '../../utils/expiryCalculator';
import { formatThaiYmd } from '../../utils/dateUtils';
import { ProgressBar } from '../common/ProgressBar';

interface CreditBasketCardProps {
  basket: CreditBasketRecord;
  classTypeMap?: Map<string, ClassTypeRecord>;
  now?: Date;
  onReconcileExpiry?: (basket: CreditBasketRecord) => void;
  reconcilingId?: string | null;
}

export function CreditBasketCard({
  basket,
  classTypeMap,
  now = new Date(),
  onReconcileExpiry,
  reconcilingId,
}: CreditBasketCardProps) {
  const { eraFormat } = usePrototypeApp();
  const balanced = isCreditBasketBalanced(basket);
  const expiredNow = isExpiredAt(basket.expiresAt, now);
  const effectiveAvailable =
    basket.status === 'ACTIVE' && !expiredNow ? basket.availableCredits : 0;
  const pendingExpiryDerived =
    basket.status === 'ACTIVE' && expiredNow ? basket.availableCredits : 0;
  const daysLeft = getRemainingUsableDaysBangkok(basket.expiresAt, now);
  const expiringSoon = isExpiringSoon(basket, now, 7);
  const lastUsableYmd = getLastUsableBangkokDate(basket.expiresAt);

  const allowedNames =
    basket.courseSnapshot.accessType === 'ALL_CLASSES'
      ? ['ใช้ได้ทุกประเภทคลาส']
      : basket.courseSnapshot.allowedClassTypeIds.map(
          (id) => classTypeMap?.get(id)?.name ?? id
        );

  return (
    <article className="clay-card rounded-[22px] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="clay-icon-badge flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D4EDE3] text-[#24594B]">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h4 className="font-display text-[17px] font-bold text-[#243B35]">
              {basket.courseSnapshot.courseName}
            </h4>
            <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
              ซื้อเมื่อ {formatThaiDate(basket.createdAt, eraFormat)} · ฿
              {formatSatangToThb(basket.courseSnapshot.priceSatang)} ·{' '}
              {basket.courseSnapshot.validityDays} วัน
            </p>
            <p className="mt-1 text-[12px] font-medium text-[#24594B]">
              สิทธิ์คลาส: {allowedNames.join(' / ')}
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[12px] text-[#64748B]">
            {basket.status === 'REVERSED'
              ? 'ถูกยกเลิกรายการ'
              : expiredNow
                ? 'หมดอายุแล้ว'
                : 'พร้อมใช้จริง'}
          </p>
          <p
            className={`font-display text-[26px] leading-none font-bold tabular-nums ${
              basket.status === 'REVERSED' || expiredNow
                ? 'text-[#64748B]'
                : 'text-[#428D78]'
            }`}
          >
            {effectiveAvailable}
            <span className="ml-1 text-[13px] font-medium text-[#64748B]">ครั้ง</span>
          </p>
        </div>
      </div>

      {/* Warning states (explicit text + icon, never hue-only) */}
      {basket.status === 'REVERSED' && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FEE2E2] px-3 py-2 text-[13px] font-medium text-[#DC2626]">
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>รายการรับชำระถูกยกเลิกแล้ว (เพิกถอน {basket.revokedCredits} เครดิต)</span>
        </div>
      )}

      {basket.status === 'ACTIVE' && pendingExpiryDerived > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FEE2E2]/80 px-3 py-2 text-[13px] font-medium text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              หมดอายุแล้ว ({pendingExpiryDerived} เครดิตรอปรับยอดจากพร้อมใช้เป็นหมดอายุ)
            </span>
          </div>
          {onReconcileExpiry && (
            <button
              type="button"
              disabled={reconcilingId === basket.basketId}
              onClick={() => onReconcileExpiry(basket)}
              className="min-h-[34px] rounded-xl bg-white px-3 py-1 text-[12px] font-semibold text-[#B91C1C] ring-1 ring-[#FCA5A5] hover:bg-[#FEF2F2] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {reconcilingId === basket.basketId ? 'กำลังบันทึก...' : 'ปรับยอดหมดอายุ'}
            </button>
          )}
        </div>
      )}

      {basket.status === 'ACTIVE' && expiringSoon && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-[13px] font-medium text-[#92400E]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span>
            ใกล้หมดอายุในอีก {daysLeft} วัน (ใช้ได้ถึง {formatThaiYmd(lastUsableYmd, eraFormat)} · หมดอายุ{' '}
            {formatThaiDate(basket.expiresAt, eraFormat)} 00:00 น.)
          </span>
        </div>
      )}

      <div className="mt-4">
        <ProgressBar
          value={effectiveAvailable}
          max={basket.purchasedCredits}
          label={`คงเหลือพร้อมใช้ (ใช้ได้ถึง ${formatThaiYmd(lastUsableYmd, eraFormat)} · หมดอายุ ${formatThaiDate(basket.expiresAt, eraFormat)} 00:00 น.)`}
          tone={expiringSoon ? 'warning' : 'mint'}
        />
      </div>

      {/* Accounting breakdown */}
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#F5F9F8] p-3 text-[13px] sm:grid-cols-6">
        <div>
          <span className="text-[#64748B]">ซื้อทั้งหมด</span>
          <p className="font-bold text-[#243B35] tabular-nums">{basket.purchasedCredits}</p>
        </div>
        <div>
          <span className="text-[#64748B]">พร้อมใช้จริง</span>
          <p className="font-bold text-[#16A34A] tabular-nums">{effectiveAvailable}</p>
        </div>
        <div>
          <span className="text-[#64748B]">จองไว้</span>
          <p className="font-bold text-[#24594B] tabular-nums">{basket.reservedCredits}</p>
        </div>
        <div>
          <span className="text-[#64748B]">ใช้แล้ว</span>
          <p className="font-bold text-[#64748B] tabular-nums">{basket.consumedCredits}</p>
        </div>
        <div>
          <span className="text-[#64748B]">หมดอายุ</span>
          <p className="font-bold text-[#DC2626] tabular-nums">
            {basket.expiredCredits + pendingExpiryDerived}
          </p>
        </div>
        <div>
          <span className="text-[#64748B]">เพิกถอน</span>
          <p className="font-bold text-[#9333EA] tabular-nums">{basket.revokedCredits}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
        <span className="font-mono text-[11px]">
          {basket.basketId} · สัญญาณเงื่อนไขล็อกตามวันที่ซื้อ
        </span>
        <span
          className={`inline-flex items-center gap-1 font-semibold ${
            balanced ? 'text-[#16A34A]' : 'text-[#DC2626]'
          }`}
        >
          {balanced ? (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {balanced ? 'สมการสมดุลถูกต้อง' : 'พบความไม่สมดุลของยอด'}
        </span>
      </div>
    </article>
  );
}
