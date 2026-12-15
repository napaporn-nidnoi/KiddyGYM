import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MOCK_COURSE_DISTRIBUTION, MOCK_WEEKLY_BOOKING_CHART } from '../../mocks/fixtures';

export function ActivityOverviewChart({
  title = 'ภาพรวมการจองรายวัน',
}: {
  title?: string;
}) {
  const [range, setRange] = useState<'week' | 'month'>('week');

  const data =
    range === 'week'
      ? MOCK_WEEKLY_BOOKING_CHART
      : MOCK_WEEKLY_BOOKING_CHART.map((d) => ({
          ...d,
          bookings: Math.round(d.bookings * 3.8),
          attended: Math.round(d.attended * 3.8),
        }));

  return (
    <section className="clay-card rounded-[24px] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-[18px] font-bold text-[#243B35]">{title}</h3>
          <p className="text-[12px] text-[#64748B]">จำนวนที่นั่งที่จองเทียบรายวัน (ข้อมูลจำลอง)</p>
        </div>
        <select
          aria-label="เลือกช่วงเวลาของกราฟ"
          value={range}
          onChange={(e) => setRange(e.target.value as 'week' | 'month')}
          className="min-h-[38px] rounded-xl bg-[#F5F9F8] px-3 py-1.5 text-[13px] font-semibold text-[#243B35] ring-1 ring-[#D4EDE3] focus:ring-2 focus:ring-[#428D78] focus:outline-none"
        >
          <option value="week">สัปดาห์นี้</option>
          <option value="month">เดือนนี้</option>
        </select>
      </div>

      <div className="mt-4 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E6EFEA" />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 12 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: '#F5F9F8' }}
              contentStyle={{
                borderRadius: 16,
                border: '1px solid #D4EDE3',
                boxShadow: '0 8px 20px rgba(36, 89, 75, 0.12)',
                fontSize: 13,
              }}
              formatter={(value) => [`${value ?? 0} ที่นั่ง`, 'ยอดจอง']}
            />
            <Bar dataKey="bookings" radius={[12, 12, 6, 6]} maxBarSize={34}>
              {data.map((entry, idx) => (
                <Cell key={`bar-${idx}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export function CategoryDonutChart({
  title = 'สัดส่วนคลาสยอดนิยม',
}: {
  title?: string;
}) {
  return (
    <section className="clay-card rounded-[24px] p-5 sm:p-6">
      <div>
        <h3 className="font-display text-[18px] font-bold text-[#243B35]">{title}</h3>
        <p className="text-[12px] text-[#64748B]">แยกตามประเภทคลาสเรียน (ข้อมูลจำลอง)</p>
      </div>

      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
        <div className="h-48 w-48 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={MOCK_COURSE_DISTRIBUTION}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={4}
                cornerRadius={6}
              >
                {MOCK_COURSE_DISTRIBUTION.map((entry, index) => (
                  <Cell key={`slice-${index}`} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: 14,
                  border: '1px solid #D4EDE3',
                  fontSize: 13,
                }}
                formatter={(value) => [`${value ?? 0}%`, 'สัดส่วน']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <ul className="w-full space-y-2.5 text-[14px]">
          {MOCK_COURSE_DISTRIBUTION.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="truncate text-[#243B35]">{item.name}</span>
              </span>
              <span className="font-semibold text-[#243B35] tabular-nums">{item.value}%</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
