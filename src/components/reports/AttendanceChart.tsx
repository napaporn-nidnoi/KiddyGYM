import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AttendanceKpiSummary,
  AttendanceTrendPoint,
  ClassUtilizationPoint,
  CreditMovementChartPoint,
  PaymentTrendPoint,
} from '../../types/attendance';

export function AttendanceChartsPanel({
  attendanceKpi,
  attendanceTrend,
  utilizationSeries,
  creditMovementSeries,
  paymentTrend,
}: {
  attendanceKpi: AttendanceKpiSummary;
  attendanceTrend: AttendanceTrendPoint[];
  utilizationSeries: ClassUtilizationPoint[];
  creditMovementSeries: CreditMovementChartPoint[];
  paymentTrend: PaymentTrendPoint[];
}) {
  const breakdownData = [
    { name: 'มาเรียนแล้ว', value: attendanceKpi.completedCount, color: '#16A34A' },
    { name: 'ขาดเรียน (รวม 3 สถานะ)', value: attendanceKpi.absentTotalCount, color: '#DC2626' },
    { name: 'รอเช็คชื่อ (BOOKED)', value: attendanceKpi.pendingCheckInCount, color: '#428D78' },
  ].filter((d) => d.value > 0);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* 1. Attendance Trend */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-3">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            แนวโน้มการเข้าเรียนรายวัน (ฐาน: วันเรียน)
          </h3>
          <p className="text-[12px] text-[#64748B]">
            แยกจำนวนมาเรียน ขาดเรียน และรอเช็คชื่อ (ไม่รวมรายการยกเลิก)
          </p>
        </div>

        {attendanceTrend.length === 0 ? (
          <div className="flex h-[250px] items-center justify-center rounded-2xl bg-[#F5F9F8] text-[13px] text-[#64748B]">
            ไม่มีข้อมูลการจองในวันเรียนที่เลือก
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceTrend} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE8" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="completed" name="มาเรียน" fill="#16A34A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="absent" name="ขาดเรียน" fill="#DC2626" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey="bookedPending"
                  name="รอเช็คชื่อ"
                  fill="#428D78"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 2. Attendance vs Absence */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-3">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            สัดส่วนมาเรียน vs ขาดเรียน
          </h3>
          <p className="text-[12px] text-[#64748B]">
            คำนวณอัตราเข้าเรียนจาก COMPLETED / (COMPLETED + ขาดเรียน 3 สถานะ) เท่านั้น
          </p>
        </div>

        {breakdownData.length === 0 ? (
          <div className="flex h-[250px] items-center justify-center rounded-2xl bg-[#F5F9F8] text-[13px] text-[#64748B]">
            ไม่มีข้อมูลการเข้าเรียนในช่วงที่เลือก
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={breakdownData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {breakdownData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 3. Class Utilization */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-3">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            อัตราการใช้ที่นั่งรายคลาส (Utilization %)
          </h3>
          <p className="text-[12px] text-[#64748B]">
            จำนวนจองที่ไม่ยกเลิก / ความจุรอบเรียน (เฉพาะคลาสที่ไม่ยกเลิก)
          </p>
        </div>

        {utilizationSeries.length === 0 ? (
          <div className="flex h-[250px] items-center justify-center rounded-2xl bg-[#F5F9F8] text-[13px] text-[#64748B]">
            ไม่มีรอบคลาสในช่วงที่เลือก
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={utilizationSeries.slice(0, 10)}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE8" />
                <XAxis dataKey="className" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <Tooltip />
                <Bar
                  dataKey="utilizationPct"
                  name="การใช้ที่นั่ง (%)"
                  fill="#6366F1"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 4. Credit Movement */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="mb-3">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            ความเคลื่อนไหวเครดิต (ฐาน: Ledger createdAt)
          </h3>
          <p className="text-[12px] text-[#64748B]">
            แยก CHECK_IN ออกจาก NO_SHOW_FORFEIT และแยก RELEASE_VALID / RELEASE_EXPIRED ชัดเจน
          </p>
        </div>

        {creditMovementSeries.every((c) => c.quantity === 0) ? (
          <div className="flex h-[250px] items-center justify-center rounded-2xl bg-[#F5F9F8] text-[13px] text-[#64748B]">
            ไม่มีรายการความเคลื่อนไหวเครดิตในช่วงที่เลือก
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={creditMovementSeries}
                margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE8" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="quantity" name="จำนวนเครดิต" fill="#428D78" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 5. Payment Revenue Trend */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6 lg:col-span-2">
        <div className="mb-3">
          <h3 className="font-display text-[17px] font-bold text-[#243B35]">
            รายรับที่บันทึกตามวันชำระ (ฐาน: paidAt · บาท)
          </h3>
          <p className="text-[12px] text-[#64748B]">
            แสดงยอดรับชำระยืนยันแล้ว (CONFIRMED) แยกจากรายการยกเลิกเครดิต (REVERSED)
          </p>
        </div>

        {paymentTrend.length === 0 ? (
          <div className="flex h-[230px] items-center justify-center rounded-2xl bg-[#F5F9F8] text-[13px] text-[#64748B]">
            ไม่มีรายการรับชำระในช่วงที่เลือก
          </div>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paymentTrend} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE8" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="confirmedBaht"
                  name="รับชำระยืนยันแล้ว (บาท)"
                  fill="#24594B"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="reversedBaht"
                  name="ยกเลิกรายการ (Reversal · บาท)"
                  fill="#D97706"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
