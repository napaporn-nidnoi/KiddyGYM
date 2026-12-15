import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { SearchBar } from '../../components/common/SearchBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, EmptyState } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { MOCK_GUARDIANS } from '../../mocks/fixtures';

export function AdminParentsPage() {
  const { pushToast, uiState, setUiState } = usePrototypeApp();
  const [query, setQuery] = useState('');

  if (uiState === 'empty') {
    return (
      <EmptyState
        title="ยังไม่มีบัญชีผู้ปกครอง (จำลอง)"
        description="แอดมินต้องเพิ่มอีเมล Google ของผู้ปกครองในรายชื่อที่อนุญาตก่อนจึงจะเข้าสู่ระบบได้"
        actionLabel="กลับสู่ข้อมูลตัวอย่าง"
        onAction={() => setUiState('ready')}
      />
    );
  }

  const filtered = MOCK_GUARDIANS.filter((g) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${g.name} ${g.email} ${g.phone}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#243B35]">
              บัญชีผู้ปกครอง & รายชื่ออีเมลที่อนุญาต (ข้อมูลจำลอง)
            </h2>
            <p className="text-[13px] text-[#64748B]">
              แอดมินเป็นผู้เพิ่มและอนุมัติอีเมล Google ก่อนผู้ปกครองเข้าใช้งานจริง (ห้ามผู้ปกครองตั้งสิทธิ์แอดมินเอง)
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              pushToast({
                tone: 'info',
                title: 'เพิ่มอีเมลผู้ปกครอง (โหมดต้นแบบ)',
                description:
                  'การบันทึกอีเมลที่อนุญาตและเชื่อม Google Sign-In จะพัฒนาในโมดูลที่ 2',
              })
            }
            className="clay-button-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-[14px] font-semibold"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>อนุญาตอีเมลใหม่ (ต้นแบบ)</span>
          </button>
        </div>

        <div className="mb-4 max-w-md">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อผู้ปกครอง, อีเมล, เบอร์โทร..."
            ariaLabel="ค้นหาผู้ปกครอง"
          />
        </div>

        <DataTable
          rowKey={(row) => row.id}
          rows={filtered}
          columns={[
            {
              key: 'name',
              header: 'ชื่อผู้ปกครอง',
              render: (row) => (
                <div>
                  <p className="font-semibold text-[#243B35]">{row.name}</p>
                  <p className="font-mono text-[12px] text-[#64748B]">{row.email}</p>
                </div>
              ),
            },
            {
              key: 'phone',
              header: 'เบอร์ติดต่อ',
              render: (row) => <span className="font-mono">{row.phone}</span>,
            },
            {
              key: 'children',
              header: 'จำนวนเด็ก',
              align: 'right',
              render: (row) => <span>{row.childCount} คน</span>,
            },
            {
              key: 'credits',
              header: 'เครดิตพร้อมใช้',
              align: 'right',
              render: (row) => (
                <span className="font-semibold text-[#428D78]">{row.totalAvailableCredits} ครั้ง</span>
              ),
            },
            {
              key: 'status',
              header: 'สถานะสิทธิ์',
              render: (row) => <StatusBadge status={row.status} />,
            },
          ]}
        />
      </section>
    </div>
  );
}
