# Blueprint Module 06 — Attendance, Reporting & Audit Log
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Goal & Scope
พัฒนาระบบเช็คชื่อหน้าคลาส การจัดการเด็กขาดเรียน รายงาน และประวัติธุรกรรม ต่อจาก Module 01–05 รองรับผู้ปกครองที่ดูแลเด็ก 1–30+ คน โดยใช้ตะกร้าเครดิตกลางและข้อมูลการจองเดิม ไม่สร้างระบบเครดิตซ้ำ

Admin เช็คชื่อรายบุคคลผ่านมือถือหรือแท็บเล็ตได้ Parent ตรวจสอบประวัติเด็กและเครดิตของตนเองแบบ real-time หลัง server commit โมดูลนี้ไม่รวมการ Deploy production ซึ่งอยู่ใน Module 07

## 2. Prerequisites & Constraints
- ตรวจรับ Module 01–05 ก่อน integration; ตรวจ schema, booking states, allocation และ transaction contract จากโค้ดจริงของ Module 05 ก่อน implement
- ตรวจ firestore.rules ต้นฉบับและจัดทำ Security Compatibility Matrix สำหรับทุก operation ห้ามแก้ไขหรือสร้าง Rules ทดแทน หาก Rules ไม่รองรับ ให้หยุดส่วน production และรายงาน Blocker
- React + Vite + TypeScript, Tailwind CSS, React Router, Firebase modular SDK, Recharts, Vitest และ Firebase Emulator Suite
- Firebase Spark, GitHub, Netlify Free เท่านั้น ห้ามผูกบัตรเครดิต เปิด Blaze หรือใช้ Cloud Functions ที่ต้องเปิด Billing
- ภาษาไทย เขตเวลา Asia/Bangkok; ใช้ serverTimestamp และเวลาที่ Rules ตรวจสอบได้; ห้ามใช้ localStorage เป็นแหล่งข้อมูลหลัก
- ไม่มีไฟล์ Module 05 หรือ firestore.rules ให้ตรวจสอบในขณะจัดทำเอกสารนี้ ดังนั้นชื่อสถานะและ interfaces ต่อไปนี้เป็น proposed contract ไม่ใช่ schema ที่ยืนยันแล้ว

## 3. Business Rules
- Admin เท่านั้นที่เช็คชื่อและตัดสินใจกรณีขาดเรียน; Parent อ่านเฉพาะข้อมูลเด็กของบัญชีตนเอง
- หนึ่งเครดิตต่อเด็กหนึ่งคนต่อคลาส; การจองได้ย้าย available ไป reserved แล้ว การเช็คชื่อจึงย้าย reserved ไป consumed เท่านั้น ห้ามตัด available ซ้ำ
- การขาดเรียนไม่คืนเครดิตอัตโนมัติ ให้ Admin เลือกคืนหรือไม่คืนเป็นรายบุคคล พร้อมเหตุผล
- การคืนเครดิตต้องกลับ basket ต้นทางตาม allocation เดิม ไม่จัดสรร FEFO ใหม่; หากหมดอายุให้ย้าย reserved ไป expired ตาม Module 04
- การยกเลิก always ตาม Blueprint ก่อนหน้าคือยกเลิกได้เสมอก่อนเริ่มคลาส; กรณีหลังเริ่มเรียนยังต้องยืนยันนโยบาย ห้ามตีความเองในโค้ด
- การใช้เครดิต configurable ตาม snapshot ของแพ็กเกจ; ห้ามเปลี่ยนสิทธิ์ย้อนหลัง
- การเปิดบัญชีโดย Admin ตาม Module 02; ไม่เปิด self-registration

## 4. Permission Matrix
| Operation | Admin active | Parent active | Unauthorized/Suspended |
|---|---|---|---|
| ดู Class Roster | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| เช็คชื่อ/บันทึกขาดเรียน | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| ตัดสินใจคืนเครดิตกรณีขาดเรียน | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| ดูประวัติการเข้าเรียน | ได้ตาม Rules | เฉพาะเด็กของตน | ไม่ได้ |
| ดูรายงานทั้งยิม | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| ดูประวัติเครดิต | ได้ตาม Rules | เฉพาะบัญชีตน | ไม่ได้ |
| แก้ไข/ลบ Audit Log | ไม่ได้ผ่าน UI | ไม่ได้ | ไม่ได้ |

Security Rules ต้องบังคับสิทธิ์จริง รวมการเรียก SDK โดยตรง ไม่ใช่เพียงซ่อนปุ่มหรือ route

## 5. Proposed Attendance State Machine
ปรับชื่อสถานะให้ตรง Module 05 โดยไม่สร้าง state ซ้ำที่อาจคลาดเคลื่อน ใช้ booking เป็นแหล่งสถานะหลัก หากมี attendance document แยก ต้องเขียนพร้อม booking ใน transaction เดียว

| Current | Action | Next | Credit transition |
|---|---|---|---|
| BOOKED | Check-in | COMPLETED | reserved -1, consumed +1 |
| BOOKED | Mark absent | ABSENT_PENDING | ไม่เปลี่ยน bucket |
| ABSENT_PENDING | Admin refund | ABSENT_REFUNDED | reserved -1, available +1 หรือ expired +1 |
| ABSENT_PENDING | Admin forfeit | ABSENT_FORFEITED | reserved -1, consumed +1 |
| BOOKED | Cancel ตาม Module 05 | CANCELLED | คืน allocation ตามเงื่อนไข |

COMPLETED หมายถึงเช็คชื่อเข้าเรียนแล้ว ไม่ได้หมายความว่ารอบคลาสจบแล้ว สถานะ terminal ห้ามเปลี่ยนโดยฟอร์มทั่วไป การแก้ไขผิดพลาดต้องใช้ correction workflow ที่ได้รับอนุมัติ

## 6. Proposed Data Contract
ชื่อ collection/fields ต้องตรวจเทียบ Rules และ Module 05 ก่อนใช้
- bookings/{bookingId}: parentId, childId, classId, basket allocation, status, bookedAt, updatedAt; ใช้ ID เดิมจาก Module 05
- attendance/{bookingId} (เฉพาะเมื่อ schema เดิมรองรับ): bookingId, parentId, childId, classId, status, checkedInAt, checkedInBy, absenceMarkedAt, resolvedAt, resolvedBy, resolutionReason, operationId, updatedAt
- classes/{classId}: classTypeId, startAt, endAt, maxCapacity, bookedCount, status; ไม่สร้าง counter ซ้ำโดยไม่มีเหตุผล
- creditBaskets/{basketId}: purchasedCredits, availableCredits, reservedCredits, consumedCredits, expiredCredits, revokedCredits ตาม Module 04
- creditLedger/{entryId}: operationId, parentId, basketId, bookingId, childId, eventType, quantity, bucket deltas, actorUid, reasonCode, createdAt
- auditLogs/{logId}: actorUid, actorRole, action, entityType, entityId, operationId, reason, createdAt
- operations/{operationId}: actorUid, parentId, operationType, payloadFingerprint, resultIds, createdAt ตาม Module 04

ห้ามเก็บชื่อเด็กหรือข้อมูลส่วนบุคคลซ้ำใน ledger โดยไม่จำเป็น ใช้ reference IDs; ประวัติชื่อที่จำเป็นต่อรายงานต้องกำหนดนโยบาย retention และสิทธิ์ก่อนใช้งาน

## 7. Class Roster & Check-in Workflow
1. Admin เลือกวันที่/คลาสจาก Today's Classes หรือ Calendar
2. โหลดเฉพาะ booking ของ classId ที่ได้รับอนุญาต แสดงชื่อเด็ก อายุ ณ วันเรียน ชื่อผู้ปกครอง สถานะ และข้อมูลที่จำเป็น
3. ค้นหาชื่อ/ชื่อเล่น กรองสถานะ จัดเรียง และแสดงจำนวนมาเรียน/รอเช็คชื่อ/ขาดเรียน/ยกเลิก
4. กดเช็คชื่อรายบุคคล แสดง confirmation เมื่อจำเป็น ปิดปุ่มระหว่าง pending
5. ใช้ operationId คงที่ต่อเจตนาทำรายการ; runTransaction อ่าน booking, class, allocation basket, operation record และเอกสารที่จำเป็นก่อนเขียน
6. ตรวจ role, ownership/reference consistency, class lifecycle, booking status, allocation และ reserved balance ล่าสุด
7. ย้าย reserved ไป consumed ตาม allocation เดิม เขียน booking/attendance, ledger CHECK_IN, audit และ operation record ใน atomic commit เดียว
8. แสดงสำเร็จหลัง server commit; retry ด้วย operationId เดิม ไม่ตัดเครดิตซ้ำ
9. หากเด็กไม่มี booking ให้แจ้งว่าต้องผ่าน Module 05 ก่อน ห้ามสร้าง walk-in ที่ข้ามเครดิต/ความจุ

ข้อเสนอ: อนุญาตเช็คชื่อในช่วงคลาสเริ่มถึงเวลาสิ้นสุด หรือช่วงผ่อนผันที่ Admin กำหนดภายหลัง ต้องยืนยันก่อนบังคับใช้จริง; ไม่ใช้ client clock เป็นตัวตัดสินสิทธิ์

## 8. Absence Management
- Admin ทำเครื่องหมาย ABSENT_PENDING หลังตรวจว่าเด็กไม่มาเรียน โดยเสนอให้ทำหลังสิ้นสุดคลาส; ไม่มี scheduled job ที่เปลี่ยนสถานะเอง
- แสดงรายการรอพิจารณาแยกตามวัน คลาส เด็ก และผู้ปกครอง
- เลือกคืนเครดิตหรือไม่คืน พร้อมเหตุผลบังคับและ preview ผลต่อ basket ต้นทาง
- Refund: reserved -> available หากยังใช้ได้ ณ เวลาคืน; หากหมดอายุ reserved -> expired
- Forfeit: reserved -> consumed; แยก event NO_SHOW_FORFEIT ออกจาก CHECK_IN เพื่อไม่ให้รายงานจำนวนมาเรียนผิด
- การ mark absent และ resolve ต้องตรวจสถานะล่าสุด; การ resolve เขียน booking/attendance, basket, ledger, audit, operation ใน transaction เดียว
- ห้าม resolve ซ้ำ หรือเช็คชื่อ booking ที่ถูก resolve แล้วโดยตรง
- การปิดคลาสไม่ควรทิ้ง BOOKED ที่ไม่ถูกจัดประเภท; อนุญาตให้ปิดคลาสเมื่อทุกรายการถูกจัดประเภทแล้ว โดย ABSENT_PENDING ยังอยู่ในคิวพิจารณาได้ (ข้อเสนอ)
- การคืนเครดิตจากการขาดเรียนไม่เปิดที่นั่งย้อนหลัง; bookedCount เป็นไปตาม contract Module 05 ห้ามลดจากการเช็คชื่อหรือขาดเรียนโดยพลการ

## 9. Correction & Concurrency
- ห้ามแก้ terminal status หรือ bucket โดยตรง หากเช็คชื่อผิดให้แสดงช่องทางแจ้ง Admin ตรวจสอบ
- เสนอ correction แบบ compensating transaction ที่อ้างอิง event เดิม ระบุเหตุผล ผู้ดำเนินการ และ operationId; ห้ามลบ ledger เดิม
- ยังไม่เปิด correction mutation จนกว่าจะยืนยันนโยบายและ Rules รองรับ โดยเฉพาะการคืน consumed หลังหมดอายุและการแก้ absence ที่ resolve แล้ว
- Check-in vs cancellation, check-in vs absence, refund vs forfeit ต้องแข่งขันบน booking เดียวกันใน transaction; มีเพียง transition ที่ถูกต้องหนึ่งรายการสำเร็จ
- ห้ามทำ bulk check-in แบบเงียบ ๆ; หากเพิ่มในอนาคตต้องแสดงผลรายคนและไม่อ้างว่า atomic ทั้งกลุ่มหากไม่ใช่ การจองกลุ่ม All or Nothing ใน Module 05 ยังคงเดิม

## 10. Credit Integrity & Real-time Sync
ทุก basket ต้องเป็นจำนวนเต็มไม่ติดลบ และสมดุล:

```text
purchasedCredits = availableCredits + reservedCredits + consumedCredits + expiredCredits + revokedCredits
```

ตัวอย่าง: ซื้อ 20 ครั้ง จอง 5 ครั้ง -> available 15, reserved 5; มาเรียน 3 -> available 15, reserved 2, consumed 3; ขาดเรียน 1 คืนก่อนหมดอายุ -> available 16, reserved 1, consumed 3; อีก 1 ขาดเรียนไม่คืน -> available 16, reserved 0, consumed 4

ใช้ pure utilities จาก Module 04 และ onSnapshot ตามสิทธิ์ ทั้ง Admin/Parent อ่านแหล่งเดียวกัน แสดง pending/cache/offline และ last synced; ห้ามรับรองความสำเร็จก่อน server commit ไม่รับประกันการแสดงผลพร้อมกันทุกอุปกรณ์เมื่อเครือข่ายต่างกัน

## 11. Reporting & KPI Definitions
Admin เลือกช่วงวันที่ (วัน/สัปดาห์/เดือน/custom), classType, class, parent และสถานะ; ค่าเริ่มต้นเดือนปัจจุบันตามเวลาไทย

| KPI | Definition |
|---|---|
| จำนวนคลาส | จำนวน classId ไม่ซ้ำตามวันเรียน แยก cancelled |
| จำนวนจอง | จำนวน booking รายเด็ก ไม่ใช่จำนวนกลุ่ม; แยก cancelled |
| มาเรียน | booking COMPLETED |
| ขาดเรียน | ABSENT_PENDING + ABSENT_REFUNDED + ABSENT_FORFEITED |
| รอเช็คชื่อ | BOOKED ของคลาสในช่วงที่เลือก |
| อัตราเข้าเรียน | COMPLETED / (COMPLETED + absent ทั้งสามสถานะ) x 100 |
| อัตราขาดเรียน | absent ทั้งสามสถานะ / (COMPLETED + absent ทั้งสามสถานะ) x 100 |
| เครดิตใช้เรียน | ledger CHECK_IN quantity |
| เครดิตเสียสิทธิ์ | ledger NO_SHOW_FORFEIT quantity |
| เครดิตคืน | ledger RELEASE_VALID/RELEASE_EXPIRED แยกประเภทและเหตุผล |
| รายรับบันทึก | payment CONFIRMED ตาม paidAt; แสดง reversal แยก |

ตัวหารเป็นศูนย์ให้แสดง — ไม่ใช่ 0%; อัตราเข้าเรียนไม่นับ cancelled หรือรายการรอเช็คชื่อ แสดงจำนวนรายการรอแยกเพื่อไม่ทำให้เข้าใจผิด

รายงานการเข้าเรียนใช้วันเรียน รายงานการเงินใช้ paidAt รายงานธุรกรรมใช้ createdAt; ระบุฐานวันที่ใน UI เสมอ การ reversal ไม่เท่ากับการคืนเงินจริง รายงานนี้ไม่ใช่งบการเงินหรือใบกำกับภาษี

Charts: attendance trend, attendance vs absence, class utilization (จำนวนจองที่ไม่ยกเลิก / capacity ณ รอบเรียน ตามข้อมูลที่ตรวจสอบได้), credit movement และ payment trend; ตารางรายละเอียด drill-down ตามสิทธิ์

Parent: ประวัติเด็กแต่ละคน เลือกเด็ก/ช่วงวัน แสดงคลาส เวลา สถานะ และเครดิตที่ใช้หรือคืน; ไม่แสดงรายชื่อเด็กบัญชีอื่นหรือข้อมูลรายงานรวมทั้งยิม

## 12. Audit Log & Export
- ใช้ append-only auditLogs และ creditLedger เดิม ไม่สร้างประวัติที่ขัดกัน
- Actions: ATTENDANCE_CHECKED_IN, ABSENCE_MARKED, ABSENCE_REFUNDED, ABSENCE_FORFEITED, CLASS_STATUS_CHANGED; CORRECTION เฉพาะเมื่ออนุมัติ
- บันทึก actor UID/role, entity ID, action, operationId, reason, server timestamp และ transition ที่จำเป็น; ห้ามเชื่อ actor ที่ client กรอกเอง
- Audit ของ mutation สำคัญต้องอยู่ใน atomic commit เดียวกับข้อมูลธุรกิจ หาก Rules ไม่บังคับความครบถ้วนได้ ให้รายงาน Blocker
- Admin ค้นหา/filter ตามช่วงวัน actor/action/entity/operation; pagination ด้วย cursor และ stable ordering; ไม่โหลดทั้ง collection
- เสนอ CSV export ฝั่ง client เฉพาะข้อมูลที่มีสิทธิ์และช่วงวันที่เลือก ใช้ UTF-8 BOM สำหรับภาษาไทย; escape comma/quote/newline และป้องกัน spreadsheet formula injection; ไม่รวมข้อมูลเด็กเกินจำเป็น
- ไม่ส่งรายงานไปบริการภายนอก ไม่เปิด public download URL; กำหนด retention และสิทธิ์การส่งออกกับผู้ว่าจ้างก่อน production

## 13. UI/UX & Routes
ใช้ Soft UI / Claymorphism จาก Module 01: Mint #428D78, Dark Mint #24594B, Blue #DCE8F8, Peach #FCE5D1, Lavender #EBE3F6, Background #F5F9F8; Noto Sans Thai หรือ Kanit; ปุ่มสัมผัส >=44 px

| Route | Screen |
|---|---|
| /admin/attendance | เลือกคลาสและ Roster |
| /admin/attendance/:classId | เช็คชื่อรายบุคคล (route เสนอ) |
| /admin/absence | คิวขาดเรียนและพิจารณาเครดิต |
| /admin/reports | KPI, Charts, Filters, Export |
| /admin/audit | Audit Log |
| /parent/attendance | ประวัติการเข้าเรียนของเด็ก |
| /parent/transactions | ประวัติเครดิตจาก Module 04 |

Roster บนมือถือ: sticky class header, search, status chips, child cards, ปุ่มมาเรียน/ขาดเรียน; ใช้ข้อความร่วมกับสี; ป้องกันการกดซ้ำ; แสดงผลสำเร็จ/ผิดพลาดรายคน

รองรับ 360, 390, 768, 1024, 1440 px; Loading, Empty, Error, Permission Denied, Offline; keyboard focus, contrast และ accessible labels; ข้อมูลจำลองต้องติดป้ายและไม่ fallback ใน production

## 14. File Structure & Interfaces
```text
src/
  pages/admin/AttendancePage.tsx
  pages/admin/ClassRosterPage.tsx
  pages/admin/AbsencePage.tsx
  pages/admin/ReportsPage.tsx
  pages/admin/AuditPage.tsx
  pages/parent/AttendancePage.tsx
  components/attendance/RosterCard.tsx
  components/attendance/AttendanceStatusBadge.tsx
  components/attendance/AbsenceResolutionDialog.tsx
  components/reports/ReportFilters.tsx
  components/reports/AttendanceChart.tsx
  services/attendanceService.ts
  services/reportService.ts
  services/auditService.ts
  hooks/useClassRoster.ts
  utils/reportMath.ts
  utils/csvExport.ts
  types/attendance.ts
  tests/attendance/
  tests/reports/
```
- attendanceService: subscribeRoster(classId), checkIn(bookingId, operationId), markAbsent(bookingId, operationId), resolveAbsence(input, operationId), listChildAttendance(query)
- reportService: getAttendanceReport(filters), getCreditReport(filters), getPaymentReport(filters)
- auditService: listAuditLogs(filters, cursor); reuse atomic writer จาก Module 03/04
- pure utilities: validateTransition(), calculateAttendanceRate(), summarizeAttendance(), escapeCsvCell(); reuse creditMath และ transaction-internal transitions จาก Module 04
- ห้ามเปิด generic credit mutation หรือ generic status setter ให้ UI เรียกข้าม workflow

## 15. Spark Plan & Query Strategy
- Query roster ตาม classId; parent history ตาม parentId และช่วงวัน; audit ตาม createdAt และ filter ที่ Rules อนุญาต
- ใช้ composite indexes เฉพาะที่จำเป็นและตรง schema จริง; ไม่แก้ firestore.rules
- จำกัดช่วงรายงานและ pagination; aggregation queries ใช้เมื่อเหมาะสมและ Rules รองรับ; แสดงผล partial ชัดเจนหากยังโหลดไม่ครบ ห้ามใช้ข้อมูลบางหน้าเป็นยอดรวมทั้งหมด
- onSnapshot เฉพาะ roster และประวัติที่กำลังดู; unsubscribe เมื่อเปลี่ยนหน้า/logout; รายงานย้อนหลังใช้ bounded query/refresh
- ตรวจ write count, transaction size และ Rules access-call limits ก่อน commit; หากเกินให้ปฏิเสธ operation อย่างปลอดภัย ไม่แบ่งธุรกรรมที่ต้อง atomic
- ไม่มี scheduled function; ไม่มี automatic absence/refund job; ตรวจโควตาปัจจุบันก่อน Module 07

## 16. Acceptance Criteria & Tests
| ID | Test | Expected result |
|---|---|---|
| AC01 | เปิด roster คลาส | แสดง booking รายเด็กถูกต้อง |
| AC02 | roster 1/30/50 คน | ค้นหาและกรองได้ ไม่มี ID ซ้ำ |
| AC03 | เช็คชื่อ booking ที่ valid | COMPLETED และ reserved -> consumed |
| AC04 | เช็คชื่อซ้ำ | ไม่ตัดเครดิตซ้ำ |
| AC05 | Admin สองเครื่องเช็คชื่อพร้อมกัน | transition สำเร็จเพียงครั้งเดียว |
| AC06 | Check-in แข่งกับ cancellation | ไม่มี double consume/refund |
| AC07 | Check-in แข่งกับ mark absent | สถานะสุดท้ายถูกต้อง |
| AC08 | เด็กไม่มี booking | ปฏิเสธ check-in |
| AC09 | booking CANCELLED | ปฏิเสธ check-in |
| AC10 | mark absent | ABSENT_PENDING โดยเครดิตไม่เปลี่ยน |
| AC11 | refund ก่อนหมดอายุ | คืน basket ต้นทางครั้งเดียว |
| AC12 | refund หลังหมดอายุ | expired เพิ่ม ไม่เพิ่ม available |
| AC13 | forfeit | consumed เพิ่ม แต่ไม่เพิ่มจำนวนมาเรียน |
| AC14 | refund/forfeit พร้อมกัน | สำเร็จเพียงหนึ่ง transition |
| AC15 | resolve โดยไม่มีเหตุผล | ปฏิเสธ |
| AC16 | operationId เดิม retry | ไม่สร้าง ledger ซ้ำ |
| AC17 | operationId เดิม payload ต่าง | ปฏิเสธ conflict |
| AC18 | transaction ล้มเหลว | ไม่มี booking/basket/log ค้างบางส่วน |
| AC19 | Parent เช็คชื่อผ่าน SDK | Rules ปฏิเสธ |
| AC20 | Parent อ่าน roster/เด็กบัญชีอื่น | Rules ปฏิเสธ |
| AC21 | suspended account | Rules ปฏิเสธ |
| AC22 | แก้/ลบ ledger หรือ audit โดยพลการ | Rules ปฏิเสธ |
| AC23 | ยอด basket หลังทุก transition | สมดุลและไม่ติดลบ |
| AC24 | Admin/Parent sync | ยอดตรงกันหลัง server sync |
| AC25 | offline/timeout | ไม่แสดงสำเร็จก่อน commit |
| AC26 | อัตราเข้าเรียนจาก fixture | สูตรถูกต้อง ไม่รวม cancelled/pending check-in |
| AC27 | ตัวหารศูนย์ | แสดง — |
| AC28 | filter วันข้ามเดือน/เที่ยงคืน | ตรง Asia/Bangkok |
| AC29 | report หลายหน้า | ยอดรวมไม่ตกหล่นหรือซ้ำ |
| AC30 | CSV ภาษาไทยและ formula injection | อ่านได้และ escape อย่างปลอดภัย |
| AC31 | Audit trace ตาม operationId | เชื่อม booking/basket/ledger ได้ |
| AC32 | terminal status direct edit | ปฏิเสธ |
| AC33 | ปิดคลาสที่ยังมี BOOKED | ปฏิเสธตามนโยบายเสนอ |
| AC34 | Responsive/keyboard | ผ่าน viewport ที่กำหนด |
| AC35 | build/lint/test/Rules checksum | ผ่านจริง ไม่มี secret หรือการแก้ Rules |

ใช้ Vitest, Firebase Emulator Suite, direct SDK security tests และ concurrent transaction tests; ใช้ fixture สมมติเท่านั้น ทดสอบ end-to-end ร่วมกับ Module 04/05 ก่อนตรวจรับ ห้ามรายงานผลผ่านหากยังไม่ได้รัน

## 17. Deliverables & Handoff
ส่ง source code, state transition matrix, data dictionary, Security Compatibility Matrix, KPI dictionary, screenshots desktop/mobile, CSV ตัวอย่างข้อมูลสมมติ, README, test report, reconciliation report, รายการ Blocker และ checksum Rules ก่อน/หลังเมื่อมีไฟล์จริง

ส่งต่อ Module 07 — Testing & Deployment หลังผ่าน AC01–AC35 และตรวจ end-to-end ตั้งแต่เปิดบัญชี ซื้อคอร์ส จองกลุ่ม ยกเลิก เช็คชื่อ ขาดเรียน จนถึงรายงาน โดยผู้ว่าจ้างอนุมัติ ห้าม Deploy production ใน Module 06

## 18. Prompt สำหรับ AI Coding Agent
พัฒนาเฉพาะ Blueprint Module 06 ต่อจาก Module 01–05 ตรวจโค้ดและ contract ของ Module 05 จริงก่อน implement ตรวจ firestore.rules ต้นฉบับและจัดทำ Compatibility Matrix ห้ามแก้ Rules ห้ามเปิด Billing สร้าง Class Roster, Check-in, Admin Absence Resolution, Parent Attendance History, Reporting และ Audit Log ตาม Blueprint ใช้ booking/allocation เดิมและ credit transitions จาก Module 04 เขียน mutation สำคัญใน atomic transaction เดียว ป้องกัน duplicate และ concurrent conflict ห้ามตัดเครดิตซ้ำ ห้ามแก้ terminal status โดยตรง ทดสอบ AC01–AC35 รายงานผลจริงและ Blocker หาก Rules ไม่รองรับให้หยุด production integration ไม่สร้างความสำเร็จจำลอง ส่งมอบและรออนุมัติก่อน Module 07

## 19. Assumptions & Limitations
- ไม่ได้ตรวจไฟล์ Module 05 และ firestore.rules ต้นฉบับ จึงยังไม่ยืนยันชื่อสถานะ schema หรือสิทธิ์จริง ต้องตรวจ compatibility ก่อนเขียน integration
- เสนอช่วงเวลาเช็คชื่อ การ mark absent หลังสิ้นสุดคลาส การปิดคลาสเมื่อจัดประเภทครบ การคืนเครดิตหมดอายุไป expired, CSV export, KPI definitions และ route เพิ่มเติม เพื่อให้ตรวจรับได้ชัดเจน ต้องยืนยันนโยบายก่อน production
- เงื่อนไข cancellation=always ยังมีความกำกวมหลังเริ่มคลาส; ยึดการตีความก่อนหน้าเฉพาะก่อนเริ่มเรียนและไม่กำหนดหลังเริ่มเอง
- เอกสารนี้เป็น Blueprint ไม่ใช่ source code หรือผลทดสอบจริง ยังไม่ได้ตรวจโควตาปัจจุบันหรือ Deploy ไม่รับประกันความแม่นยำ 100% จนกว่าจะผ่านการตรวจ Rules และการทดสอบ concurrency/integration
