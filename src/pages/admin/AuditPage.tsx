import React, { useCallback, useEffect, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { Download, FileClock, Loader2, RefreshCw } from 'lucide-react';
import { SearchBar } from '../../components/common/SearchBar';
import {
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingSkeleton,
} from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { listAuditLogsPage } from '../../services/auditService';
import type { AuditAction, AuditLogRecord } from '../../types/masterData';
import { buildCsvWithBom, downloadCsvFile } from '../../utils/csvExport';
import { formatThaiDateTime } from '../../utils/dateTime';

const AUDIT_ACTIONS: Array<AuditAction | 'ALL'> = [
  'ALL',
  'ATTENDANCE_CHECKED_IN',
  'ABSENCE_MARKED',
  'ABSENCE_REFUNDED',
  'ABSENCE_FORFEITED',
  'BOOKING_CREATED',
  'BOOKING_CANCELLED',
  'CLASS_CANCELLED_WITH_BOOKINGS',
  'PAYMENT_CONFIRMED',
  'PAYMENT_REVERSED',
  'CREDIT_EXPIRY_RECONCILED',
  'CLASS_CREATED',
  'CLASS_UPDATED',
  'CLASS_STATUS_CHANGED',
  'PREAPPROVE_PARENT',
  'SUSPEND_PARENT',
  'REACTIVATE_PARENT',
];

export function AuditPage() {
  const { eraFormat, pushToast } = usePrototypeApp();

  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [cursorDoc, setCursorDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<AuditAction | 'ALL'>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [operationIdFilter, setOperationIdFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAuditLogsPage({
        limitCount: 50,
        filters: {
          action: actionFilter,
          entityType: entityFilter,
          operationId: operationIdFilter,
          startDate,
          endDate,
          search,
        },
      });
      setLogs(res.items);
      setCursorDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถโหลด Audit Log ได้');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, entityFilter, operationIdFilter, startDate, endDate, search]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  const handleLoadMore = async () => {
    if (!cursorDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await listAuditLogsPage({
        limitCount: 50,
        cursorDoc,
        filters: {
          action: actionFilter,
          entityType: entityFilter,
          operationId: operationIdFilter,
          startDate,
          endDate,
          search,
        },
      });
      setLogs((prev) => [...prev, ...res.items]);
      setCursorDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'โหลดหน้าถัดไปไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'กรุณาลองใหม่',
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Log ID',
      'เวลาบันทึก (ไทย)',
      'Action',
      'Entity Type',
      'Target ID',
      'Operation ID',
      'Actor UID',
      'Actor Role',
      'สรุป',
      'เหตุผล',
    ];
    const rows = logs.map((l) => [
      l.id,
      formatThaiDateTime(l.createdAt, eraFormat),
      l.action,
      l.entityType ?? '',
      l.targetId,
      l.operationId ?? '',
      l.actorUid,
      l.actorRole ?? '',
      l.summary,
      l.reason ?? '',
    ]);
    const csv = buildCsvWithBom(headers, rows);
    downloadCsvFile(`audit-logs-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    pushToast({
      tone: 'success',
      title: 'ส่งออก Audit Log CSV แล้ว',
      description: `UTF-8 BOM (${rows.length} รายการ)`,
    });
  };

  if (loading && logs.length === 0) return <LoadingSkeleton rows={6} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดบันทึกตรวจสอบไม่สำเร็จ"
        description={error}
        onRetry={() => void loadFirstPage()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              บันทึกตรวจสอบ (Append-only Audit Log)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              ไม่สามารถแก้ไขหรือลบผ่านระบบได้ · ติดตามย้อนหลังได้ตาม Operation ID, Actor, Action และ Target ID
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadFirstPage()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#F5F9F8] px-4 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#24594B] px-4 text-[13px] font-semibold text-white hover:bg-[#1C473C]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>ส่งออก CSV (UTF-8 BOM)</span>
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาข้อความสรุป Target ID, Actor UID, เหตุผล..."
            ariaLabel="ค้นหาบันทึก Audit Log"
          />

          <FilterPanel>
            <select
              aria-label="กรองตาม Action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as AuditAction | 'ALL')}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a === 'ALL' ? 'ทุก Action' : a}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตาม Entity Type"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ทุก Entity</option>
              <option value="booking">booking</option>
              <option value="class">class</option>
              <option value="payment">payment</option>
              <option value="creditBasket">creditBasket</option>
              <option value="parent">parent</option>
              <option value="child">child</option>
            </select>

            <input
              type="text"
              aria-label="กรองตาม Operation ID"
              value={operationIdFilter}
              onChange={(e) => setOperationIdFilter(e.target.value)}
              placeholder="กรอง Operation ID..."
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            />

            <input
              type="date"
              aria-label="ตั้งแต่วันที่"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            />

            <input
              type="date"
              aria-label="ถึงวันที่"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] text-[#243B35] ring-1 ring-[#D4EDE3]"
            />
          </FilterPanel>
        </div>

        <div className="mt-5">
          {logs.length === 0 ? (
            <EmptyState
              title="ไม่พบบันทึก Audit Log ตามตัวกรอง"
              description="ลองล้างตัวกรอง Operation ID หรือช่วงวันที่แล้วโหลดข้อมูลอีกครั้ง"
              actionLabel="ล้างตัวกรอง"
              onAction={() => {
                setSearch('');
                setActionFilter('ALL');
                setEntityFilter('ALL');
                setOperationIdFilter('');
                setStartDate('');
                setEndDate('');
              }}
            />
          ) : (
            <DataTable
              rowKey={(l) => l.id}
              rows={logs}
              columns={[
                {
                  key: 'time',
                  header: 'เวลาบันทึก (ไทย)',
                  render: (l) => (
                    <span className="text-[12px] tabular-nums">
                      {formatThaiDateTime(l.createdAt, eraFormat)}
                    </span>
                  ),
                },
                {
                  key: 'action',
                  header: 'Action / Entity',
                  render: (l) => (
                    <div>
                      <span className="inline-block rounded-xl bg-[#DCE8F8] px-2.5 py-0.5 text-[11px] font-bold text-[#243B35]">
                        {l.action}
                      </span>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {l.entityType ?? '—'} · {l.targetId}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'summary',
                  header: 'รายละเอียด & เหตุผล',
                  render: (l) => (
                    <div>
                      <p className="text-[13px] font-medium text-[#243B35]">{l.summary}</p>
                      {l.reason && (
                        <p className="text-[12px] text-[#24594B]">เหตุผล: {l.reason}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'trace',
                  header: 'Operation / Actor',
                  render: (l) => (
                    <div className="text-[11px] text-[#64748B]">
                      <p>Op: {l.operationId ?? '—'}</p>
                      <p>
                        Actor: {l.actorRole ? `[${l.actorRole}] ` : ''}
                        {l.actorUid}
                      </p>
                    </div>
                  ),
                },
              ]}
            />
          )}

          {hasMore && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#F5F9F8] px-5 text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]"
              >
                {loadingMore ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileClock className="h-4 w-4" aria-hidden="true" />
                )}
                <span>โหลดบันทึกเก่ากว่า (Cursor Pagination)</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
