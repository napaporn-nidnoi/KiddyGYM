import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { THAI_STATUS_LABELS } from '../../constants/designTokens';

export type StatusType = keyof typeof THAI_STATUS_LABELS;

const STATUS_STYLE_MAP: Record<
  StatusType,
  { colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  Booked: { colorClass: 'text-[#24594B] bg-[#D4EDE3]', Icon: Clock },
  Completed: { colorClass: 'text-[#16A34A] bg-[#DCFCE7]', Icon: CheckCircle2 },
  Absent: { colorClass: 'text-[#DC2626] bg-[#FEE2E2]', Icon: XCircle },
  Cancelled: { colorClass: 'text-[#64748B] bg-[#E2E8F0]', Icon: XCircle },
  Open: { colorClass: 'text-[#16A34A] bg-[#DCFCE7]', Icon: CheckCircle2 },
  Full: { colorClass: 'text-[#D97706] bg-[#FEF3C7]', Icon: AlertTriangle },
  Closed: { colorClass: 'text-[#64748B] bg-[#E2E8F0]', Icon: Lock },
  PendingReview: { colorClass: 'text-[#D97706] bg-[#FEF3C7]', Icon: Clock },
  Refunded: { colorClass: 'text-[#16A34A] bg-[#DCFCE7]', Icon: RefreshCw },
  NoRefund: { colorClass: 'text-[#DC2626] bg-[#FEE2E2]', Icon: XCircle },
  Approved: { colorClass: 'text-[#16A34A] bg-[#DCFCE7]', Icon: CheckCircle2 },
  Pending: { colorClass: 'text-[#D97706] bg-[#FEF3C7]', Icon: Clock },
};

export function StatusBadge({
  status,
  customLabel,
}: {
  status: StatusType;
  customLabel?: string;
}) {
  const config = STATUS_STYLE_MAP[status];
  const Icon = config.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 ${config.colorClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{customLabel ?? THAI_STATUS_LABELS[status]}</span>
    </span>
  );
}
