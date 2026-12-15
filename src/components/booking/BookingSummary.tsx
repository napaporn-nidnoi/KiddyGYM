import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Wallet,
  WifiOff,
} from 'lucide-react';
import type { EraFormat } from '../../types/domain';
import type { BookingPreviewResult } from '../../types/booking';
import type { SnapshotSyncStatus } from '../../types/credit';
import type { ClassScheduleRecord } from '../../types/masterData';
import { MAX_RULES_DOCUMENT_LOOKUPS_PER_TX } from '../../utils/bookingValidation';
import { formatThaiDate } from '../../utils/dateTime';

export interface BookingSummaryProps {
  preview: BookingPreviewResult;
  gymClass: ClassScheduleRecord;
  seatsLeft: number;
  eraFormat: EraFormat;
  syncStatus: SnapshotSyncStatus;
  submitting?: boolean;
  onOpenConfirm: () => void;
  onGoBackToClasses?: () => void;
}

export function BookingSummary({
  preview,
  gymClass,
  seatsLeft,
  eraFormat,
  syncStatus,
  submitting = false,
  onOpenConfirm,
  onGoBackToClasses,
}: BookingSummaryProps) {
  const isOffline = !syncStatus.isOnline;
  const canConfirm = preview.ok && !isOffline && !submitting;

  return (
    <>
      {/* Desktop / Tablet Sticky Card */}
      <aside
        aria-label="สรุปการจองคลาส"
        className="clay-card rounded-[24px] p-5 lg:sticky lg:top-6"
      >
        <h2 className="font-display text-[19px] font-bold text-[#243B35]">
          สรุปรายการจอง (All or Nothing)
        </h2>
        <p className="mt-0.5 text-[12px] text-[#64748B]">
          ระบบตรวจสอบที่นั่งและเครดิตสำหรับทุกคนพร้อมกัน การจองจะล็อกสิทธิ์เมื่อยืนยันบนเซิร์ฟเวอร์แล้วเท่านั้น
        </p>

        {/* Offline / Cache Notice */}
        {(isOffline || syncStatus.fromCache || syncStatus.hasPendingWrites) && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl bg-[#FEF3C7] p-3 text-[12px] font-medium text-[#92400E]">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>
              {isOffline
                ? 'ขณะนี้ออฟไลน์อยู่ ปิดปุ่มยืนยันการจองชั่วคราว กรุณาเชื่อมต่ออินเทอร์เน็ต'
                : syncStatus.hasPendingWrites
                  ? 'กำลังซิงก์การเปลี่ยนแปลงล่าสุดกับเซิร์ฟเวอร์'
                  : 'กำลังแสดงข้อมูลจากแคชล่าสุด รอซิงก์ข้อมูลปัจจุบัน'}
            </span>
          </div>
        )}

        {/* Key Numbers */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#F5F9F8] p-3 ring-1 ring-[#D4EDE3]">
            <p className="text-[12px] text-[#64748B]">เด็กที่เลือก / เครดิตที่ใช้</p>
            <p className="mt-0.5 font-display text-[22px] font-bold text-[#243B35] tabular-nums">
              {preview.requestedCount} คน · {preview.requestedCount} ครั้ง
            </p>
          </div>

          <div className="rounded-2xl bg-[#F5F9F8] p-3 ring-1 ring-[#D4EDE3]">
            <p className="text-[12px] text-[#64748B]">ที่นั่งว่างในคลาส</p>
            <p
              className={`mt-0.5 font-display text-[22px] font-bold tabular-nums ${
                seatsLeft <= 0
                  ? 'text-[#DC2626]'
                  : preview.requestedCount > seatsLeft
                    ? 'text-[#D97706]'
                    : 'text-[#428D78]'
              }`}
            >
              {seatsLeft} ที่นั่ง
            </p>
          </div>

          <div className="col-span-2 rounded-2xl bg-[#D4EDE3]/45 p-3 ring-1 ring-[#D4EDE3]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#24594B]">
                เครดิตพร้อมใช้สำหรับคลาสนี้
              </span>
              <span className="font-display text-[18px] font-bold text-[#24594B] tabular-nums">
                {preview.eligibleCreditsTotal} ครั้ง
              </span>
            </div>
            {preview.requestedCount > 0 && preview.estimatedRulesLookups > 0 && (
              <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                ขนาดธุรกรรมตรวจสอบสิทธิ์: {preview.estimatedRulesLookups}/{MAX_RULES_DOCUMENT_LOOKUPS_PER_TX} เอกสาร
              </p>
            )}
          </div>
        </div>

        {/* FEFO Basket Preview */}
        {preview.basketDeltas.length > 0 && (
          <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-[#D4EDE3]">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#24594B]">
              <Wallet className="h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
              <span>ลำดับตัดเครดิต (FEFO — หมดอายุก่อนใช้ก่อน)</span>
            </p>
            <ul className="mt-2 space-y-1.5">
              {preview.basketDeltas.map((bd) => (
                <li
                  key={bd.basketId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F9F8] px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#243B35]">{bd.courseName}</p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      หมดอายุ {formatThaiDate(bd.expiresAt, eraFormat)}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-[#24594B] tabular-nums">
                    -{bd.quantity} เครดิต
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Overlap Warnings */}
        {preview.warnings.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[#FEF3C7]/75 p-3 text-[12px] text-[#92400E]">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>พบช่วงเวลาทับซ้อนกับคลาสที่จองไว้แล้ว</span>
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {preview.warnings.slice(0, 4).map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Validation / Block Error */}
        {!preview.ok && preview.requestedCount > 0 && preview.error && (
          <div
            role="alert"
            className="mt-3 rounded-2xl bg-[#FEE2E2] p-3.5 text-[13px] font-medium text-[#991B1B]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <div>
                <p className="font-semibold">ไม่สามารถยืนยันรายการนี้ได้</p>
                <p className="mt-0.5 text-[12px] leading-relaxed">{preview.error}</p>
                {onGoBackToClasses &&
                  (preview.errorCode === 'CLASS_CLOSED' ||
                    preview.errorCode === 'CLASS_STARTED' ||
                    preview.errorCode === 'CAPACITY_INSUFFICIENT') && (
                    <button
                      type="button"
                      onClick={onGoBackToClasses}
                      className="mt-2 inline-flex min-h-[36px] items-center rounded-xl bg-white px-3 py-1 text-[12px] font-semibold text-[#991B1B] ring-1 ring-[#FECACA]"
                    >
                      เลือกดูรอบคลาสอื่น
                    </button>
                  )}
              </div>
            </div>
          </div>
        )}

        {/* Ready Banner */}
        {preview.ok && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#DCFCE7] p-3 text-[13px] font-semibold text-[#166534]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <span className="tabular-nums">
              พร้อมยืนยันทั้ง {preview.requestedCount} คน (ใช้ {preview.requestedCount} เครดิต)
            </span>
          </div>
        )}

        {/* Desktop Confirm CTA */}
        <button
          type="button"
          disabled={!canConfirm}
          onClick={onOpenConfirm}
          className={`mt-4 hidden min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[15px] font-semibold lg:inline-flex ${
            canConfirm
              ? 'clay-button-primary'
              : 'cursor-not-allowed bg-[#CBD5E1] text-[#64748B]'
          }`}
        >
          <CalendarCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {isOffline
              ? 'ออฟไลน์ — จองไม่ได้ชั่วคราว'
              : preview.requestedCount > 0
                ? `ตรวจสอบและจอง (${preview.requestedCount} คน)`
                : `เลือกเด็กเพื่อจอง ${gymClass.className}`}
          </span>
        </button>
      </aside>

      {/* Compact Sticky Mobile Booking Bar (<= 15% viewport height) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D4EDE3] bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-[#64748B] tabular-nums">
              เลือก {preview.requestedCount} คน · ว่าง {seatsLeft} ที่
            </p>
            <p className="truncate font-display text-[15px] font-bold text-[#243B35] tabular-nums">
              ใช้ {preview.requestedCount} / {preview.eligibleCreditsTotal} เครดิต
            </p>
          </div>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={onOpenConfirm}
            className={`min-h-[44px] shrink-0 rounded-2xl px-4 py-2 text-[14px] font-semibold ${
              canConfirm
                ? 'clay-button-primary'
                : 'cursor-not-allowed bg-[#CBD5E1] text-[#64748B]'
            }`}
          >
            {isOffline ? 'ออฟไลน์' : `ยืนยันจอง (${preview.requestedCount})`}
          </button>
        </div>
      </div>
    </>
  );
}
