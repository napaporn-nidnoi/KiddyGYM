import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { AttendanceStatusBadge, formatBookingStatusThai } from '../../components/attendance/AttendanceStatusBadge';
import { DataTable, EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { AttendanceChartsPanel } from '../../components/reports/AttendanceChart';
import { ReportFilters } from '../../components/reports/ReportFilters';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { listClasses } from '../../services/classService';
import { listParents } from '../../services/parentService';
import { loadReportBundle } from '../../services/reportService';
import type { ReportBundle, ReportFiltersState } from '../../types/attendance';
import type { ParentDoc } from '../../types/auth';
import type { ClassScheduleRecord } from '../../types/masterData';
import { buildCsvWithBom, downloadCsvFile } from '../../utils/csvExport';
import { formatThaiDateTime } from '../../utils/dateTime';
import { formatSatangToThb } from '../../utils/dateUtils';
import { formatPercentageOrDash, getBangkokPresetRange } from '../../utils/reportMath';

export function ReportsPage() {
  const { eraFormat, pushToast } = usePrototypeApp();

  const defaultRange = useMemo(() => getBangkokPresetRange('THIS_MONTH'), []);
  const [filters, setFilters] = useState<ReportFiltersState>({
    preset: 'THIS_MONTH',
    startDate: defaultRange.startDate,
    endDate: defaultRange.endDate,
    classTypeId: 'ALL',
    classId: 'ALL',
    parentId: 'ALL',
    status: 'ALL',
  });

  const [bundle, setBundle] = useState<ReportBundle | null>(null);
  const [allClasses, setAllClasses] = useState<ClassScheduleRecord[]>([]);
  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drillTab, setDrillTab] = useState<'ATTENDANCE' | 'CREDIT' | 'PAYMENT'>('ATTENDANCE');

  const fetchReport = useCallback(async (activeFilters: ReportFiltersState) => {
    setLoading(true);
    setError(null);
    try {
      const [reportData, clsList, parentList] = await Promise.all([
        loadReportBundle(activeFilters),
        listClasses({ limitCount: 250 }),
        listParents(250),
      ]);
      setBundle(reportData);
      setAllClasses(clsList);
      setParents(parentList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายงานได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReport(filters);
  }, [fetchReport, filters]);

  const parentMap = useMemo(() => {
    const map = new Map<string, ParentDoc>();
    for (const p of parents) map.set(p.parentId, p);
    return map;
  }, [parents]);

  const handleExportAttendanceCsv = () => {
    if (!bundle) return;
    const headers = [
      'รหัสจอง',
      'วันเรียน',
      'รอบคลาส',
      'ชื่อเล่นเด็ก',
      'ชื่อ-สกุลเด็ก',
      'รหัสผู้ปกครอง',
      'สถานะ',
      'แพ็กเกจเครดิต',
      'เหตุผลพิจารณา',
      'Operation ID',
    ];
    const rows = bundle.bookings.map((b) => [
      b.bookingId,
      b.classSnapshot.classDate,
      b.classSnapshot.className,
      b.childSnapshot.nickname,
      `${b.childSnapshot.firstName} ${b.childSnapshot.lastName}`,
      parentMap.get(b.parentId)?.fullName ?? b.parentId,
      formatBookingStatusThai(b.status),
      b.allocation.courseName,
      b.resolutionReason ?? b.cancellationReason ?? '',
      b.lastOperationId ?? b.operationId,
    ]);

    const csv = buildCsvWithBom(headers, rows);
    downloadCsvFile(`attendance-report-${filters.startDate}-to-${filters.endDate}.csv`, csv);
    pushToast({
      tone: 'success',
      title: 'ส่งออก CSV รายงานเข้าเรียนแล้ว',
      description: `UTF-8 BOM (${rows.length} รายการ) ป้องกัน Formula Injection เรียบร้อย`,
    });
  };

  const handleExportCreditCsv = () => {
    if (!bundle) return;
    const headers = [
      'Entry ID',
      'Operation ID',
      'ประเภทเหตุการณ์',
      'จำนวน',
      'Δพร้อมใช้',
      'Δจองไว้',
      'Δใช้เรียน',
      'Δหมดอายุ',
      'Δเพิกถอน',
      'ผู้ปกครอง',
      'รหัสเหตุผล',
      'เวลาบันทึก (ไทย)',
    ];
    const rows = bundle.ledgerEntries.map((e) => [
      e.entryId,
      e.operationId,
      e.eventType,
      e.quantity,
      e.deltaAvailable,
      e.deltaReserved,
      e.deltaConsumed,
      e.deltaExpired,
      e.deltaRevoked,
      parentMap.get(e.parentId)?.fullName ?? e.parentId,
      e.reasonCode,
      formatThaiDateTime(e.createdAt, eraFormat),
    ]);
    const csv = buildCsvWithBom(headers, rows);
    downloadCsvFile(`credit-ledger-${filters.startDate}-to-${filters.endDate}.csv`, csv);
    pushToast({
      tone: 'success',
      title: 'ส่งออก CSV ความเคลื่อนไหวเครดิตแล้ว',
      description: `จำนวน ${rows.length} รายการ`,
    });
  };

  if (loading && !bundle) return <LoadingSkeleton rows={6} />;
  if (error) {
    return (
      <ErrorState
        variant="error"
        title="โหลดรายงานไม่สำเร็จ"
        description={error}
        onRetry={() => void fetchReport(filters)}
      />
    );
  }
  if (!bundle) return null;

  const { attendanceKpi, creditSummary, paymentSummary } = bundle;

  return (
    <div className="space-y-5">
      <ReportFilters
        filters={filters}
        classTypes={bundle.classTypes}
        classes={allClasses}
        parents={parents}
        onChange={setFilters}
        onRefresh={() => void fetchReport(filters)}
        loading={loading}
      />

      {bundle.hasPartialData && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-[#FEF3C7] p-4 text-[13px] font-medium text-[#92400E] ring-1 ring-[#FDE68A]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span>
            <strong>ข้อมูลบางส่วน (Partial Result):</strong> แหล่งข้อมูล {bundle.truncatedSources.join(', ')}{' '}
            ถึงขีดจำกัดการโหลดต่อครั้ง (500 รายการ) กรุณาบีบช่วงวันที่หรือกรองคลาสให้แคบลงเพื่อดูยอดรวมที่ครบถ้วน
          </span>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="clay-card rounded-[22px] p-4 sm:p-5">
          <span className="text-[12px] font-semibold text-[#64748B]">
            อัตราเข้าเรียน (ฐาน: วันเรียน)
          </span>
          <p className="mt-1 font-display text-[28px] font-bold text-[#16A34A] tabular-nums">
            {formatPercentageOrDash(attendanceKpi.attendanceRate)}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
            มาเรียน {attendanceKpi.completedCount} · ขาด {attendanceKpi.absentTotalCount} (ไม่นับยกเลิก/รอเช็คชื่อ)
          </p>
        </div>

        <div className="clay-card rounded-[22px] p-4 sm:p-5">
          <span className="text-[12px] font-semibold text-[#64748B]">
            อัตราขาดเรียน (รวม 3 สถานะ)
          </span>
          <p className="mt-1 font-display text-[28px] font-bold text-[#DC2626] tabular-nums">
            {formatPercentageOrDash(attendanceKpi.absenceRate)}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
            รอพิจารณา {attendanceKpi.absentPendingCount} · คืน {attendanceKpi.absentRefundedCount} · ตัดสิทธิ์{' '}
            {attendanceKpi.absentForfeitedCount}
          </p>
        </div>

        <div className="clay-card rounded-[22px] p-4 sm:p-5">
          <span className="text-[12px] font-semibold text-[#64748B]">
            จำนวนคลาส &amp; การจองรายเด็ก
          </span>
          <p className="mt-1 font-display text-[28px] font-bold text-[#243B35] tabular-nums">
            {attendanceKpi.uniqueClassCount} คลาส / {attendanceKpi.activeBookingsCount} จอง
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
            รอเช็คชื่อ (BOOKED): {attendanceKpi.pendingCheckInCount} · ยกเลิกแยกต่างหาก:{' '}
            {attendanceKpi.cancelledBookingsCount}
          </p>
        </div>

        <div className="clay-card rounded-[22px] p-4 sm:p-5">
          <span className="text-[12px] font-semibold text-[#64748B]">
            รายรับบันทึก (ฐาน: paidAt)
          </span>
          <p className="mt-1 font-display text-[28px] font-bold text-[#24594B] tabular-nums">
            ฿{formatSatangToThb(paymentSummary.confirmedSatang)}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
            ยืนยันแล้ว {paymentSummary.confirmedCount} บิล · ยกเลิกแยกต่างหาก {paymentSummary.reversedCount} (฿
            {formatSatangToThb(paymentSummary.reversedSatang)})
          </p>
        </div>
      </section>

      {/* Credit Movement KPI Bar */}
      <section className="clay-card rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            สรุปความเคลื่อนไหวเครดิต (ฐาน: Ledger createdAt)
          </h3>
          <span className="text-[12px] text-[#64748B]">
            CHECK_IN แยกจาก NO_SHOW_FORFEIT · RELEASE_VALID แยกจาก RELEASE_EXPIRED
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-2xl bg-[#F5F9F8] p-3 ring-1 ring-[#D4EDE3]">
            <span className="text-[11px] text-[#64748B]">เติมเครดิต (PURCHASE)</span>
            <p className="font-display text-[20px] font-bold text-[#24594B] tabular-nums">
              +{creditSummary.purchasedCredits}
            </p>
          </div>
          <div className="rounded-2xl bg-[#DCFCE7] p-3 ring-1 ring-[#BBF7D0]">
            <span className="text-[11px] text-[#166534]">ใช้เรียนจริง (CHECK_IN)</span>
            <p className="font-display text-[20px] font-bold text-[#16A34A] tabular-nums">
              {creditSummary.checkInCredits}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FEE2E2] p-3 ring-1 ring-[#FECACA]">
            <span className="text-[11px] text-[#991B1B]">เสียสิทธิ์ขาดเรียน (NO_SHOW_FORFEIT)</span>
            <p className="font-display text-[20px] font-bold text-[#DC2626] tabular-nums">
              {creditSummary.forfeitCredits}
            </p>
          </div>
          <div className="rounded-2xl bg-[#D4EDE3]/60 p-3 ring-1 ring-[#A7D7C5]">
            <span className="text-[11px] text-[#24594B]">คืนเข้าพร้อมใช้ (RELEASE_VALID)</span>
            <p className="font-display text-[20px] font-bold text-[#24594B] tabular-nums">
              {creditSummary.releasedValidCredits}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FEF3C7] p-3 ring-1 ring-[#FDE68A]">
            <span className="text-[11px] text-[#92400E]">คืนแต่หมดอายุ (RELEASE_EXPIRED)</span>
            <p className="font-display text-[20px] font-bold text-[#D97706] tabular-nums">
              {creditSummary.releasedExpiredCredits}
            </p>
          </div>
          <div className="rounded-2xl bg-[#E2E8F0]/70 p-3 ring-1 ring-[#CBD5E1]">
            <span className="text-[11px] text-[#475569]">หมดอายุ / เพิกถอน</span>
            <p className="font-display text-[20px] font-bold text-[#475569] tabular-nums">
              {creditSummary.expiredCredits} / {creditSummary.reversedCredits}
            </p>
          </div>
        </div>
      </section>

      {/* Recharts Panels */}
      <AttendanceChartsPanel
        attendanceKpi={attendanceKpi}
        attendanceTrend={bundle.attendanceTrend}
        utilizationSeries={bundle.utilizationSeries}
        creditMovementSeries={bundle.creditMovementSeries}
        paymentTrend={bundle.paymentTrend}
      />

      {/* Drill-down Table + CSV Export */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDrillTab('ATTENDANCE')}
              className={`min-h-[42px] rounded-2xl px-4 text-[13px] font-semibold ${
                drillTab === 'ATTENDANCE'
                  ? 'bg-[#428D78] text-white'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
              }`}
            >
              ตารางเข้าเรียนรายเด็ก ({bundle.bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setDrillTab('CREDIT')}
              className={`min-h-[42px] rounded-2xl px-4 text-[13px] font-semibold ${
                drillTab === 'CREDIT'
                  ? 'bg-[#428D78] text-white'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
              }`}
            >
              ตารางเครดิต Ledger ({bundle.ledgerEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setDrillTab('PAYMENT')}
              className={`min-h-[42px] rounded-2xl px-4 text-[13px] font-semibold ${
                drillTab === 'PAYMENT'
                  ? 'bg-[#428D78] text-white'
                  : 'bg-[#F5F9F8] text-[#243B35] ring-1 ring-[#D4EDE3]'
              }`}
            >
              ตารางรับชำระ ({bundle.payments.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              drillTab === 'CREDIT' ? handleExportCreditCsv() : handleExportAttendanceCsv()
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#24594B] px-4 text-[13px] font-semibold text-white hover:bg-[#1C473C]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {drillTab === 'CREDIT'
                ? 'ส่งออก CSV เครดิต (UTF-8 BOM)'
                : 'ส่งออก CSV เข้าเรียน (UTF-8 BOM)'}
            </span>
          </button>
        </div>

        <div className="mt-4">
          {drillTab === 'ATTENDANCE' &&
            (bundle.bookings.length === 0 ? (
              <EmptyState
                title="ไม่มีรายการเข้าเรียนตามตัวกรอง"
                description="ลองปรับช่วงวันที่ หรือตัวกรองคลาส/ผู้ปกครอง"
              />
            ) : (
              <DataTable
                rowKey={(r) => r.bookingId}
                rows={bundle.bookings.slice(0, 100)}
                columns={[
                  {
                    key: 'date',
                    header: 'วันเรียน',
                    render: (r) => <span className="tabular-nums">{r.classSnapshot.classDate}</span>,
                  },
                  {
                    key: 'class',
                    header: 'คลาส',
                    render: (r) => (
                      <div>
                        <p className="font-semibold text-[#243B35]">{r.classSnapshot.className}</p>
                        <p className="text-[11px] text-[#64748B]">{r.bookingId}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'child',
                    header: 'เด็ก',
                    render: (r) => (
                      <span>
                        {r.childSnapshot.nickname} ({r.childSnapshot.firstName})
                      </span>
                    ),
                  },
                  {
                    key: 'parent',
                    header: 'ผู้ปกครอง',
                    render: (r) => parentMap.get(r.parentId)?.fullName ?? r.parentId,
                  },
                  {
                    key: 'status',
                    header: 'สถานะ',
                    render: (r) => <AttendanceStatusBadge status={r.status} compact />,
                  },
                  {
                    key: 'reason',
                    header: 'หมายเหตุ / Operation ID',
                    render: (r) => (
                      <div className="text-[12px] text-[#64748B]">
                        <p>{r.resolutionReason || r.cancellationReason || '—'}</p>
                        <p className="text-[11px]">{r.lastOperationId ?? r.operationId}</p>
                      </div>
                    ),
                  },
                ]}
              />
            ))}

          {drillTab === 'CREDIT' &&
            (bundle.ledgerEntries.length === 0 ? (
              <EmptyState
                title="ไม่มีความเคลื่อนไหวเครดิตในช่วงที่เลือก"
                description="ลองขยายช่วงวันที่หรือล้างตัวกรองบัญชีผู้ปกครอง"
              />
            ) : (
              <DataTable
                rowKey={(e) => e.entryId}
                rows={bundle.ledgerEntries.slice(0, 100)}
                columns={[
                  {
                    key: 'time',
                    header: 'เวลาบันทึก (ไทย)',
                    render: (e) => (
                      <span className="tabular-nums text-[12px]">
                        {formatThaiDateTime(e.createdAt, eraFormat)}
                      </span>
                    ),
                  },
                  {
                    key: 'event',
                    header: 'เหตุการณ์',
                    render: (e) => (
                      <span className="rounded-xl bg-[#DCE8F8] px-2.5 py-1 text-[12px] font-semibold text-[#243B35]">
                        {e.eventType}
                      </span>
                    ),
                  },
                  {
                    key: 'parent',
                    header: 'ผู้ปกครอง',
                    render: (e) => parentMap.get(e.parentId)?.fullName ?? e.parentId,
                  },
                  {
                    key: 'qty',
                    header: 'จำนวน / Δ',
                    render: (e) => (
                      <span className="text-[12px] tabular-nums">
                        qty {e.quantity} (avail {e.deltaAvailable}, res {e.deltaReserved}, cons{' '}
                        {e.deltaConsumed}, exp {e.deltaExpired})
                      </span>
                    ),
                  },
                  {
                    key: 'op',
                    header: 'Operation ID',
                    render: (e) => <span className="text-[11px] text-[#64748B]">{e.operationId}</span>,
                  },
                ]}
              />
            ))}

          {drillTab === 'PAYMENT' &&
            (bundle.payments.length === 0 ? (
              <EmptyState
                title="ไม่มีรายการรับชำระในช่วงที่เลือก"
                description="รายงานการเงินอ้างอิงจากวันที่ชำระเงิน (paidAt)"
              />
            ) : (
              <DataTable
                rowKey={(p) => p.paymentId}
                rows={bundle.payments.slice(0, 100)}
                columns={[
                  {
                    key: 'paidAt',
                    header: 'วันที่ชำระ (paidAt)',
                    render: (p) => (
                      <span className="tabular-nums text-[12px]">
                        {formatThaiDateTime(p.paidAt, eraFormat)}
                      </span>
                    ),
                  },
                  {
                    key: 'parent',
                    header: 'ผู้ปกครอง',
                    render: (p) => parentMap.get(p.parentId)?.fullName ?? p.parentId,
                  },
                  {
                    key: 'course',
                    header: 'คอร์ส',
                    render: (p) => p.courseSnapshot.courseName,
                  },
                  {
                    key: 'amount',
                    header: 'ยอดเงิน',
                    render: (p) => (
                      <span className="font-semibold text-[#243B35] tabular-nums">
                        ฿{formatSatangToThb(p.amountSatang)}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'สถานะ',
                    render: (p) => (
                      <span
                        className={`rounded-xl px-2.5 py-1 text-[12px] font-semibold ${
                          p.status === 'CONFIRMED'
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : 'bg-[#FEF3C7] text-[#92400E]'
                        }`}
                      >
                        {p.status}
                      </span>
                    ),
                  },
                ]}
              />
            ))}
        </div>
      </section>
    </div>
  );
}
