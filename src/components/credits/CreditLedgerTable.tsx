import React from 'react';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import type { CreditLedgerEntry, LedgerEventType } from '../../types/credit';
import { formatThaiDateTime } from '../../utils/dateTime';
import { DataTable, EmptyState } from '../common/UiStates';

const EVENT_LABELS: Record<LedgerEventType, string> = {
  PURCHASE: 'รับชำระ / เติมเครดิต',
  RESERVE: 'จองคลาสเรียน',
  CHECK_IN: 'เช็คชื่อเข้าเรียน',
  RELEASE_VALID: 'คืนเครดิต (ยกเลิกก่อนหมดอายุ)',
  RELEASE_EXPIRED: 'ย้ายจองที่หมดอายุ',
  NO_SHOW_FORFEIT: 'ตัดเครดิต (ขาดเรียน)',
  EXPIRE: 'ปรับยอดหมดอายุ',
  REVERSE_UNUSED: 'ยกเลิกรายการรับเงิน',
};

function formatDelta(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

interface CreditLedgerTableProps {
  entries: CreditLedgerEntry[];
  emptyTitle?: string;
  emptyDescription?: string;
}

export function CreditLedgerTable({
  entries,
  emptyTitle = 'ยังไม่มีประวัติธุรกรรมเครดิต',
  emptyDescription = 'เมื่อแอดมินบันทึกรับชำระหรือปรับยอดเครดิต รายการบัญชีแยกประเภท (Append-only) จะแสดงที่นี่',
}: CreditLedgerTableProps) {
  const { eraFormat } = usePrototypeApp();

  if (entries.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <DataTable
      rowKey={(row) => row.entryId}
      rows={entries}
      columns={[
        {
          key: 'createdAt',
          header: 'วันเวลาที่บันทึก',
          render: (row) => (
            <div className="tabular-nums">
              <p className="font-medium text-[#243B35]">
                {formatThaiDateTime(row.createdAt, eraFormat)}
              </p>
              <p className="font-mono text-[11px] text-[#64748B]">{row.basketId}</p>
            </div>
          ),
        },
        {
          key: 'event',
          header: 'ประเภทธุรกรรม',
          render: (row) => (
            <div>
              <p className="font-semibold text-[#243B35]">
                {EVENT_LABELS[row.eventType] ?? row.eventType}
              </p>
              <p className="text-[12px] text-[#64748B]">
                {row.note ?? row.reasonCode}
              </p>
            </div>
          ),
        },
        {
          key: 'available',
          header: 'พร้อมใช้',
          align: 'right',
          render: (row) => (
            <span
              className={`font-semibold tabular-nums ${
                row.deltaAvailable > 0
                  ? 'text-[#16A34A]'
                  : row.deltaAvailable < 0
                    ? 'text-[#DC2626]'
                    : 'text-[#94A3B8]'
              }`}
            >
              {formatDelta(row.deltaAvailable)}
            </span>
          ),
        },
        {
          key: 'reserved',
          header: 'จองไว้',
          align: 'right',
          render: (row) => (
            <span className="font-semibold text-[#24594B] tabular-nums">
              {formatDelta(row.deltaReserved)}
            </span>
          ),
        },
        {
          key: 'consumed',
          header: 'ใช้แล้ว',
          align: 'right',
          render: (row) => (
            <span className="font-semibold text-[#64748B] tabular-nums">
              {formatDelta(row.deltaConsumed)}
            </span>
          ),
        },
        {
          key: 'expiredOrRevoked',
          header: 'หมดอายุ / เพิกถอน',
          align: 'right',
          render: (row) => {
            const combined = row.deltaExpired + row.deltaRevoked;
            return (
              <span
                className={`font-semibold tabular-nums ${
                  combined > 0 ? 'text-[#DC2626]' : 'text-[#94A3B8]'
                }`}
              >
                {formatDelta(combined)}
              </span>
            );
          },
        },
      ]}
    />
  );
}
