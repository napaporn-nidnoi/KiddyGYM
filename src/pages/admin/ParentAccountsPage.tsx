import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  ChevronRight,
  FileClock,
  Loader2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingSkeleton,
  Pagination,
} from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import {
  PHASE_0_COMPATIBILITY_MATRIX,
  preapproveParent,
  setParentStatus,
} from '../../services/accountService';
import { listAuditLogs } from '../../services/auditService';
import { listChildren } from '../../services/childService';
import { listParents } from '../../services/parentService';
import type { AccountStatus, GuardianType, ParentDoc } from '../../types/auth';
import {
  type AuditLogRecord,
  formatGuardianTypeLabel,
  GUARDIAN_TYPE_OPTIONS,
  normalizeGuardianType,
} from '../../types/masterData';
import { formatThaiDate } from '../../utils/dateTime';

const PAGE_SIZE = 10;

export function ParentAccountsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { pushToast, eraFormat } = usePrototypeApp();

  const [parents, setParents] = useState<ParentDoc[]>([]);
  const [childCountByParent, setChildCountByParent] = useState<Map<string, number>>(new Map());
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'childrenDesc'>('newest');
  const [page, setPage] = useState(1);

  // Pre-approval form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [guardianType, setGuardianType] = useState<GuardianType>('FAMILY');
  const [organizationName, setOrganizationName] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Confirm status dialog
  const [pendingStatusTarget, setPendingStatusTarget] = useState<ParentDoc | null>(null);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [parentsRes, childrenRes, logsRes] = await Promise.all([
        listParents(200),
        listChildren({ limitCount: 500 }),
        listAuditLogs({ limitCount: 25 }),
      ]);
      const counts = new Map<string, number>();
      for (const ch of childrenRes) {
        counts.set(ch.parentId, (counts.get(ch.parentId) ?? 0) + 1);
      }
      setParents(parentsRes);
      setChildCountByParent(counts);
      setAuditLogs(logsRes);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลบัญชีผู้ปกครองจาก Firestore ได้'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const filteredParents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = parents.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && normalizeGuardianType(p.guardianType) !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return `${p.fullName} ${p.email} ${p.phone} ${p.parentId} ${p.organizationName ?? ''}`
        .toLowerCase()
        .includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName, 'th');
      if (sortBy === 'childrenDesc') {
        return (childCountByParent.get(b.parentId) ?? 0) - (childCountByParent.get(a.parentId) ?? 0);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [parents, search, statusFilter, typeFilter, sortBy, childCountByParent]);

  const totalPages = Math.max(1, Math.ceil(filteredParents.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedParents = filteredParents.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, typeFilter, sortBy]);

  if (loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (loadError) {
    return (
      <ErrorState
        variant="error"
        title="ไม่สามารถโหลดข้อมูลจาก Firestore ได้"
        description={loadError}
        onRetry={() => void refreshData()}
      />
    );
  }

  const handlePreapproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    setSubmitting(true);

    try {
      const actorUid = profile?.uid ?? '';
      const res = await preapproveParent(actorUid, {
        fullName,
        phone,
        email,
        guardianType,
        organizationName,
      });

      if (!res.ok) {
        setFormErrors(res.errors ?? { auth: 'ไม่สามารถบันทึกข้อมูลได้' });
        return;
      }

      setFullName('');
      setPhone('');
      setEmail('');
      setOrganizationName('');
      await refreshData();
      pushToast({
        tone: 'success',
        title: 'เพิ่มบัญชีผู้ปกครองและอนุญาตอีเมลแล้ว',
        description: `เพิ่ม ${res.parent?.email} (${res.parent?.parentId}) รอเข้าสู่ระบบครั้งแรกด้วย Google`,
      });
    } catch (err: unknown) {
      setFormErrors({
        auth: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูลลง Firestore',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!pendingStatusTarget) return;
    const parent = pendingStatusTarget;
    setPendingStatusTarget(null);
    const nextStatus: AccountStatus = parent.status === 'active' ? 'suspended' : 'active';

    try {
      const res = await setParentStatus(profile?.uid ?? '', parent.parentId, nextStatus);
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'เปลี่ยนสถานะไม่สำเร็จ',
          description: res.error,
        });
        return;
      }

      await refreshData();
      pushToast({
        tone: nextStatus === 'suspended' ? 'warning' : 'success',
        title: nextStatus === 'suspended' ? 'ระงับบัญชีใน Firestore แล้ว' : 'เปิดใช้งานบัญชีอีกครั้งแล้ว',
        description: `${parent.fullName} · สถานะ ${nextStatus}`,
      });
    } catch (err: unknown) {
      pushToast({
        tone: 'error',
        title: 'อัปเดตสถานะไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Pre-approval Form */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              สร้างบัญชีผู้ปกครอง & อนุญาตอีเมล Google ล่วงหน้า
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              รองรับผู้ปกครองครอบครัว กลุ่มเพื่อน โรงเรียน และมูลนิธิ (1–30+ คน) พร้อมล็อกสิทธิ์ด้วย SHA-256 และ UID Binding
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D4EDE3] px-3 py-1.5 text-[12px] font-semibold text-[#24594B]">
            <UserCheck className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
            <span>Pre-Approval Active</span>
          </span>
        </div>

        <form
          onSubmit={(e) => void handlePreapproveSubmit(e)}
          className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label htmlFor="pre-fullname" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              ชื่อ-นามสกุลผู้ดูแล *
            </label>
            <input
              id="pre-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="เช่น คุณนภา ใจดี"
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
            />
            {formErrors.fullName && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{formErrors.fullName}</p>
            )}
          </div>

          <div>
            <label htmlFor="pre-email" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              อีเมล Google *
            </label>
            <input
              id="pre-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="parent.name@gmail.com"
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
            />
            {formErrors.email && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{formErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="pre-phone" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              เบอร์โทรศัพท์ *
            </label>
            <input
              id="pre-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812345678"
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
            />
            {formErrors.phone && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{formErrors.phone}</p>
            )}
          </div>

          <div>
            <label htmlFor="pre-type" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              ประเภทผู้ดูแล *
            </label>
            <select
              id="pre-type"
              value={guardianType}
              onChange={(e) => setGuardianType(e.target.value as GuardianType)}
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
            >
              {GUARDIAN_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pre-org" className="mb-1.5 block text-[13px] font-semibold text-[#243B35]">
              ชื่อองค์กร / โรงเรียน / มูลนิธิ (ถ้ามี)
            </label>
            <input
              id="pre-org"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="จำเป็นสำหรับโรงเรียนหรือมูลนิธิ"
              className="min-h-[44px] w-full rounded-2xl bg-[#F5F9F8] px-3.5 text-base text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
            />
            {formErrors.organizationName && (
              <p className="mt-1 text-[12px] font-medium text-[#DC2626]">
                {formErrors.organizationName}
              </p>
            )}
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="clay-button-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'กำลังบันทึก...' : 'เพิ่มอีเมลที่อนุญาต'}</span>
            </button>
          </div>
        </form>

        {formErrors.auth && (
          <p className="mt-3 text-[13px] font-semibold text-[#DC2626]">{formErrors.auth}</p>
        )}
      </section>

      {/* Parent Accounts Table & Filters */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[19px] font-bold text-[#243B35]">
              รายชื่อผู้ปกครองทั้งหมด ({filteredParents.length} จาก {parents.length} บัญชี)
            </h3>
            <p className="text-[12px] text-[#64748B]">
              จำนวนเด็กคำนวณจากคอลเลกชัน children จริง · กดดูรายละเอียดเพื่อแก้ไขข้อมูลติดต่อและดูเด็กในความดูแล
            </p>
          </div>
          <div className="w-full max-w-xs">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="ค้นหาชื่อ, อีเมล, เบอร์โทร, parentId..."
              ariaLabel="ค้นหาบัญชีผู้ปกครอง"
            />
          </div>
        </div>

        <div className="mb-4">
          <FilterPanel>
            <select
              aria-label="กรองตามสถานะบัญชี"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="active">ใช้งานปกติ (Active)</option>
              <option value="suspended">ถูกระงับ (Suspended)</option>
            </select>

            <select
              aria-label="กรองตามประเภทผู้ดูแล"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="ALL">ประเภทผู้ดูแล: ทั้งหมด</option>
              {GUARDIAN_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="เรียงลำดับ"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'childrenDesc')}
              className="min-h-[40px] rounded-xl bg-[#F5F9F8] px-3 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3]"
            >
              <option value="newest">เรียง: สร้างล่าสุด</option>
              <option value="name">เรียง: ชื่อ ก–ฮ</option>
              <option value="childrenDesc">เรียง: จำนวนเด็กมากสุด</option>
            </select>
          </FilterPanel>
        </div>

        {paginatedParents.length === 0 ? (
          <EmptyState
            title="ไม่พบบัญชีผู้ปกครองที่ตรงกับเงื่อนไข"
            description="ลองปรับคำค้นหาหรือเพิ่มอีเมล Google ของผู้ปกครองในแบบฟอร์มด้านบน"
          />
        ) : (
          <>
            <DataTable
              rowKey={(row) => row.parentId}
              rows={paginatedParents}
              columns={[
                {
                  key: 'fullName',
                  header: 'ผู้ปกครอง / ประเภท',
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-[#243B35]">{row.fullName}</p>
                      <p className="text-[12px] text-[#64748B]">
                        {formatGuardianTypeLabel(row.guardianType)}
                        {row.organizationName ? ` · ${row.organizationName}` : ''}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">{row.parentId}</p>
                    </div>
                  ),
                },
                {
                  key: 'email',
                  header: 'อีเมล Google & UID',
                  render: (row) => (
                    <div>
                      <p className="font-mono text-[13px] text-[#243B35]">{row.email}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {row.authUid ? `ผูก UID: ${row.authUid.slice(0, 12)}...` : 'รอเข้าสู่ระบบครั้งแรก'}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'phone',
                  header: 'เบอร์โทร / วันที่สร้าง',
                  render: (row) => (
                    <div className="tabular-nums">
                      <p className="font-mono text-[13px]">{row.phone}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {formatThaiDate(row.createdAt, eraFormat)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'children',
                  header: 'จำนวนเด็ก',
                  render: (row) => (
                    <span className="inline-flex rounded-xl bg-[#DCE8F8] px-2.5 py-1 text-[12px] font-bold text-[#243B35] tabular-nums">
                      {childCountByParent.get(row.parentId) ?? 0} คน
                    </span>
                  ),
                },
                {
                  key: 'status',
                  header: 'สถานะ',
                  render: (row) => (
                    <StatusBadge
                      status={row.status === 'active' ? 'Approved' : 'Absent'}
                      customLabel={row.status === 'active' ? 'ใช้งานปกติ' : 'ถูกระงับ'}
                    />
                  ),
                },
                {
                  key: 'actions',
                  header: 'จัดการ',
                  align: 'right',
                  render: (row) => (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/parents/${row.parentId}`)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#D4EDE3] px-3 py-1.5 text-[13px] font-semibold text-[#24594B] hover:bg-[#BFE3D4]"
                      >
                        <span>รายละเอียด</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingStatusTarget(row)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-semibold ${
                          row.status === 'active'
                            ? 'bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA]'
                            : 'bg-[#DCFCE7] text-[#16A34A] hover:bg-[#BBF7D0]'
                        }`}
                      >
                        {row.status === 'active' ? (
                          <>
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>ระงับ</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>เปิดใช้</span>
                          </>
                        )}
                      </button>
                    </div>
                  ),
                },
              ]}
            />
            <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </section>

      {/* Bottom: Compatibility Matrix Summary & Recent Audit Log */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="clay-card rounded-[24px] p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-[18px] font-bold text-[#243B35]">
            <UserCheck className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
            <span>Firestore Security Compatibility Matrix</span>
          </h3>
          <ul className="mt-3 space-y-2.5 text-[13px]">
            {PHASE_0_COMPATIBILITY_MATRIX.map((row) => (
              <li key={row.area} className="rounded-2xl bg-[#F5F9F8] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#243B35]">{row.area}</span>
                  <span className="font-bold text-[#16A34A]">{row.status}</span>
                </div>
                <p className="mt-1 text-[12px] text-[#64748B]">{row.evidence}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="clay-card rounded-[24px] p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-[18px] font-bold text-[#243B35]">
            <FileClock className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
            <span>บันทึกตรวจสอบล่าสุด (Firestore Audit Logs)</span>
          </h3>
          {auditLogs.length === 0 ? (
            <p className="mt-3 text-[13px] text-[#64748B]">
              ยังไม่มีรายการบันทึกใน Firestore
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#F0F6F4] text-[13px]">
              {auditLogs.slice(0, 8).map((log) => (
                <li key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="font-semibold text-[#243B35]">{log.summary}</p>
                  <p className="font-mono text-[11px] text-[#64748B]">
                    {log.action} · {log.targetId} · actor: {log.actorUid.slice(0, 10)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmationDialog
        open={Boolean(pendingStatusTarget)}
        title={
          pendingStatusTarget?.status === 'active'
            ? 'ยืนยันการระงับบัญชีผู้ปกครอง?'
            : 'ยืนยันการเปิดใช้งานบัญชีอีกครั้ง?'
        }
        description={
          pendingStatusTarget?.status === 'active'
            ? `การระงับบัญชี ${pendingStatusTarget?.fullName} จะปิดสิทธิ์การเข้าถึงทันที แต่จะไม่ลบข้อมูลเด็ก เครดิต หรือประวัติการจองเดิม`
            : `เปิดใช้งานสิทธิ์การเข้าสู่ระบบสำหรับ ${pendingStatusTarget?.fullName} อีกครั้ง`
        }
        confirmLabel={pendingStatusTarget?.status === 'active' ? 'ระงับบัญชี' : 'เปิดใช้งาน'}
        onConfirm={() => void confirmToggleStatus()}
        onCancel={() => setPendingStatusTarget(null)}
      />
    </div>
  );
}
