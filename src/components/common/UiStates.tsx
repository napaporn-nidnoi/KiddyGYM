import React, { useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Info,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { ToastMessage } from '../../contexts/PrototypeAppContext';

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="clay-card h-36 animate-pulse rounded-[22px] p-5">
            <div className="h-10 w-10 rounded-2xl bg-[#D4EDE3]" />
            <div className="mt-4 h-3 w-24 rounded bg-[#E6EFEA]" />
            <div className="mt-2 h-7 w-16 rounded bg-[#D4EDE3]" />
          </div>
        ))}
      </div>
      <div className="clay-card space-y-3 rounded-[22px] p-6">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-[#F0F6F4]" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="clay-card flex flex-col items-center justify-center rounded-[24px] px-6 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#D4EDE3] text-[#24594B]">
        <Inbox className="h-8 w-8" />
      </div>
      <h3 className="mt-4 font-display text-[20px] font-semibold text-[#243B35]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[14px] text-[#64748B]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="clay-button-primary mt-5 min-h-[44px] rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  variant = 'error',
  title,
  description,
  onRetry,
}: {
  variant?: 'error' | 'offline' | 'permission-denied';
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  const Icon =
    variant === 'offline' ? WifiOff : variant === 'permission-denied' ? ShieldAlert : AlertCircle;
  const badgeStyle =
    variant === 'offline'
      ? 'bg-[#FEF3C7] text-[#D97706]'
      : 'bg-[#FEE2E2] text-[#DC2626]';

  return (
    <div className="clay-card flex flex-col items-center justify-center rounded-[24px] px-6 py-12 text-center">
      <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${badgeStyle}`}>
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="mt-4 font-display text-[20px] font-semibold text-[#243B35]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[14px] text-[#64748B]">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="clay-button-primary mt-5 min-h-[44px] rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
        >
          กลับสู่สถานะปกติ (โหมดจำลอง)
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#243B35]/40 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className={`relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[24px] bg-[#F5F9F8] shadow-2xl sm:rounded-[24px] ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D4EDE3] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 id="modal-title" className="font-display text-[20px] font-bold text-[#243B35]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-[#64748B]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5F9F8] text-[#243B35] hover:bg-[#D4EDE3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
      <p className="text-[15px] leading-relaxed text-[#243B35]">{description}</p>
      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-2xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#243B35] ring-1 ring-[#CBD5E1] hover:bg-[#F5F9F8]"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="clay-button-primary min-h-[44px] rounded-2xl px-5 py-2.5 text-[14px] font-semibold"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between gap-3 pt-3">
      <p className="text-[13px] text-[#64748B] tabular-nums">
        หน้า {page} จาก {totalPages}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label="หน้าก่อนหน้า"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl bg-white text-[#243B35] ring-1 ring-[#D4EDE3] disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          aria-label="หน้าถัดไป"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl bg-white text-[#243B35] ring-1 ring-[#D4EDE3] disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-24 z-50 flex w-full max-w-sm flex-col gap-2.5 lg:bottom-6"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error'
              ? AlertCircle
              : Info;
        const iconColor =
          t.tone === 'success'
            ? 'text-[#16A34A]'
            : t.tone === 'warning'
              ? 'text-[#D97706]'
              : t.tone === 'error'
                ? 'text-[#DC2626]'
                : 'text-[#428D78]';

        return (
          <div
            key={t.id}
            className="clay-card pointer-events-auto flex items-start gap-3 rounded-2xl border border-[#D4EDE3] p-4"
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[#243B35]">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[13px] text-[#64748B]">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="ปิดการแจ้งเตือน"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F5F9F8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
}: {
  columns: Array<{ key: string; header: string; align?: 'left' | 'right'; render: (row: T) => React.ReactNode }>;
  rows: T[];
  rowKey: (row: T) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] border-collapse text-left">
        <thead>
          <tr className="border-b border-[#E6EFEA] text-[13px] font-semibold text-[#64748B]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-3 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F0F6F4] text-[14px]">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-[#F5F9F8]/80">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3 py-3 ${col.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FilterPanel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-white/80 p-3 ring-1 ring-[#D4EDE3]">
      {children}
    </div>
  );
}
