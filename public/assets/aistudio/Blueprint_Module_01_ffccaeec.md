# Blueprint Module 01
## Project Foundation & UI Design System
Gymnastics Class & Credit Management Web App | Version 1.0 | 15 ธันวาคม 2569

## 1. เป้าหมายและขอบเขต
สร้างรากฐานเว็บแอปสำหรับ Admin และ Parent/Guardian รองรับเด็กอายุ 5–15 ปี และบัญชีที่ดูแลเด็ก 1–30+ คน โดยเน้นโครงสร้างโปรเจกต์ ระบบออกแบบ UI และหน้าจอ Dashboard แบบ Responsive ก่อนเชื่อมธุรกรรมจริง
- ในขอบเขต: React scaffold, routing, layout, design tokens, reusable components, dashboard และสถานะหน้าจอ
- นอกขอบเขต: Google Login จริง การเติมเครดิต การจอง การคืนเครดิต การเช็คชื่อ และการ Deploy production ซึ่งอยู่ในโมดูลถัดไป
- สถานะเอกสาร: ข้อกำหนดสำหรับพัฒนา ไม่ใช่ผลการทดสอบหรือระบบที่สร้างเสร็จแล้ว

## 2. ข้อกำหนดธุรกิจที่ต้องรักษา
- ผู้ปกครองยกเลิกได้ก่อนเวลาเริ่มเรียนและได้รับคืนเครดิตตามเงื่อนไขวันหมดอายุของตะกร้าต้นทาง
- กรณีขาดเรียน แอดมินพิจารณาคืนหรือไม่คืนเครดิตเป็นรายบุคคล
- แพ็กเกจกำหนดประเภทคลาสที่ใช้ได้โดยแอดมิน และรองรับหลายรอบซื้อ
- แอดมินอนุญาตอีเมลก่อนผู้ปกครองเข้าระบบด้วย Google
- จองกลุ่มแบบ All or Nothing; เครดิต 1 ครั้งต่อเด็ก 1 คนต่อคลาส; เช็คชื่อไม่ตัดเครดิตซ้ำ
- ใช้ฐานข้อมูลเดียวกันสำหรับยอดเครดิตทั้งสองฝั่ง; คำนวณอายุ ณ วันที่เรียน; จัดสรรเครดิตตาม FEFO

## 3. Technology Stack และข้อจำกัด
- React + Vite + TypeScript; Tailwind CSS; React Router; Lucide React; Recharts; Vitest
- Firebase Authentication (Google), Cloud Firestore, onSnapshot และ runTransaction สำหรับโมดูลถัดไป
- GitHub + Netlify Free; Firebase Spark เท่านั้น; ห้ามผูกบัตรเครดิต เปิด Blaze หรือใช้ Paid API / Cloud Functions ที่ต้องเปิด Billing
- ภาษาไทยเป็นหลัก เขตเวลา Asia/Bangkok; เก็บวันเวลาแบบมาตรฐานและแสดงตามเขตเวลาไทย
- ห้ามใช้ localStorage เป็นแหล่งข้อมูลเครดิตหรือสิทธิ์; ห้ามฝัง Service Account หรือ Private Key
- Phase 0 เป็น prerequisite: ต้องตรวจสอบ firestore.rules ต้นฉบับก่อนเชื่อมฐานข้อมูลจริง ห้ามแก้ไขหรือสร้าง Rules ทดแทน หากยังไม่มีไฟล์ ให้ทำได้เฉพาะ UI แบบจำลองแยกจาก production และรายงาน Blocker

## 4. Project Structure
```text
src/
  assets/                 # local visual assets
  components/
    common/ layout/ dashboard/ booking/
    children/ credits/ attendance/
  pages/ auth/ admin/ parent/
  layouts/ AdminLayout.tsx ParentLayout.tsx
  routes/                 # route definitions
  contexts/ hooks/        # future auth and data adapters
  services/               # future Firebase integration
  types/ utils/ constants/
  mocks/                  # development fixtures only
  tests/
  App.tsx main.tsx index.css
public/images/
.env.example
.gitignore
netlify.toml
package.json
README.md
```
- ให้ pages/auth, pages/admin และ pages/parent เป็นโฟลเดอร์ย่อยของ pages; แยกไฟล์ layout และ entry point ตามชื่อข้างต้น
- เก็บ design tokens ใน constants หรือ CSS variables; แยก UI ออกจาก data adapters เพื่อเปลี่ยนจาก fixture เป็น Firestore ในอนาคต
- ไฟล์ firestore.rules, firestore.indexes.json และ firebase.json ให้จัดการหลัง Phase 0 ตามผลตรวจสอบเท่านั้น

## 5. Visual Design System
อ้างอิงภาพ Dashboard ที่ผู้ใช้แนบ: Sidebar มุมโค้ง, Welcome Banner, KPI Cards, กราฟ และภาพตัวละครสามมิติ เปลี่ยนจากธีมเพลงเป็นยิมนาสติก ใช้ Clean, Modern, Energetic, Family-friendly Soft UI / Claymorphism โดยไม่ลดความชัดเจนของข้อความ
- Primary #428D78; Dark Mint #24594B; Soft Mint #D4EDE3
- Pastel Blue #DCE8F8; Peach #FCE5D1; Lavender #EBE3F6
- Background #F5F9F8; Card #FFFFFF; Text #243B35; Secondary #64748B
- Success #16A34A; Warning #D97706; Error #DC2626; ใช้ข้อความหรือไอคอนประกอบสถานะ ไม่ใช้สีเพียงอย่างเดียว
- ฟอนต์ Noto Sans Thai หรือ Kanit; หัวหน้า 24–32 px; หัวข้อ 18–22 px; เนื้อหา 14–16 px; KPI 28–36 px
- การ์ด radius 16–24 px; spacing ตามระบบ 4/8 px; เงานุ่ม; ปุ่มสัมผัสอย่างน้อย 44 × 44 px; ช่องกรอกบนมือถืออย่างน้อย 16 px
- ใช้ภาพประกอบเด็กยิมนาสติกแบบ 3D ที่มีสิทธิ์ใช้งาน ไม่ใช้ภาพเด็กจริงเป็นค่าเริ่มต้น
- ตรวจ contrast ระดับ WCAG AA, keyboard focus, accessible labels และ reduced motion

## 6. Responsive Layout & Navigation
- Desktop ตั้งแต่ 1024 px: Sidebar ซ้าย, Topbar, KPI Grid, Charts และ Data Table
- Tablet 768–1023 px: Sidebar ยุบได้, Grid 2 คอลัมน์, ปุ่มเช็คชื่อขนาดใหญ่
- Mobile ต่ำกว่า 768 px: Bottom Navigation, หน้าจอคอลัมน์เดียว, Bottom Sheet และ Sticky Action/Booking Summary; ไม่มี horizontal overflow ทั้งหน้า
- Admin routes: /admin, /admin/parents, /admin/children, /admin/courses, /admin/payments, /admin/classes, /admin/bookings, /admin/attendance, /admin/absence, /admin/reports, /admin/audit, /admin/settings
- Parent routes: /parent, /parent/children, /parent/credits, /parent/classes, /parent/bookings, /parent/attendance, /parent/transactions, /parent/profile
- /login สำหรับหน้าล็อกอินต้นแบบ; /403 และหน้า Not Found; เมนูที่ยังไม่พัฒนาให้แสดง Coming Soon อย่างชัดเจน
- Mobile Parent: หน้าหลัก, จองคลาส, เด็ก, เครดิต, บัญชี; Admin: หน้าหลัก, คลาส, เช็คชื่อ, ผู้ปกครอง, เพิ่มเติม
- การสลับบทบาทในโหมดจำลองใช้ได้เฉพาะ development ไม่ใช่การอนุญาตสิทธิ์จริง

## 7. Dashboard Specifications
### Admin Dashboard
- Topbar: ชื่อยิม, วันที่, การแจ้งเตือนต้นแบบ, โปรไฟล์; Welcome Banner พร้อมทางลัดจัดการคลาส
- KPI: ผู้ปกครอง, เด็ก, คลาสวันนี้, การจองวันนี้, มาเรียน, รอเช็คชื่อ, ขาดเรียนรอพิจารณา, เครดิตพร้อมใช้/จองไว้, คอร์สใกล้หมดอายุ, ยอดรับชำระ
- Charts: การจองตามช่วงเวลา, ผู้เรียนตามช่วงอายุ/ประเภทคลาส, อัตราเข้าเรียนและขาดเรียน
- Today's Classes: ชื่อคลาส เวลา ช่วงอายุ จำนวนจอง/ความจุ และทางลัดไป Roster; Recent Activity แสดงรายการจำลอง
### Parent Dashboard
- Welcome Banner พร้อมปุ่มจองคลาส; KPI เครดิตพร้อมใช้, เครดิตจองไว้, เด็กในความดูแล, คลาสที่กำลังจะมาถึง
- Credit Basket Card แยกตาม Course และรอบซื้อ: ซื้อทั้งหมด, พร้อมใช้, จองไว้, ใช้แล้ว, หมดอายุ, วันหมดอายุ และประเภทคลาสที่ใช้ได้
- Upcoming Classes: ชื่อคลาส วันเวลา ช่วงอายุ ที่นั่งว่าง; My Bookings แสดงชื่อเด็กและสถานะ; แจ้งเตือนคอร์สใกล้หมดอายุ
- ตัวอย่างข้อมูล UI: ซื้อ 20 ครั้ง = พร้อมใช้ 18 + จองไว้ 1 + ใช้แล้ว 1 + หมดอายุ 0; ติดป้ายข้อมูลจำลองทุกหน้าที่ใช้ fixture

## 8. Reusable Components & UI States
- AppShell, Sidebar, Topbar, BottomNavigation: รับ role, active route และ menu configuration
- StatCard, CreditBasketCard, ClassCard, ChildSelectionCard, StatusBadge, ProgressBar: รับข้อมูลผ่าน props ไม่อ่านฐานข้อมูลเอง
- SearchBar, FilterPanel, DataTable, Pagination, Calendar, Modal, ConfirmationDialog, Toast, LoadingSkeleton, EmptyState, ErrorState
- Child selector prototype: รองรับรายชื่อ 1, 30 และ 50 คน; ค้นหาชื่อ กรองอายุ เลือกทั้งหมดที่มีสิทธิ์ เลือกเฉพาะผลค้นหา ล้างการเลือก และแสดงจำนวนที่เลือก
- สถานะ Loading, Empty, Error, Offline, Synced และ Permission Denied; ปุ่มที่ยังไม่มี backend ต้องไม่แสดงผลสำเร็จจริง
- แสดงข้อความภาษาไทย; ไม่เปิดเผยข้อมูลเด็กจริงใน fixture; ใช้ ID และชื่อสมมติ

## 9. Implementation & Configuration
- สร้าง Vite React TypeScript project; ติดตั้ง dependencies ตาม stack และบันทึก lockfile; ใช้ Node LTS ที่รองรับ dependencies
- กำหนด scripts: dev, build, preview, test และ lint; ตรวจ TypeScript และ build ก่อนส่งมอบ
- สร้าง .env.example เฉพาะชื่อ VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_STORAGE_BUCKET โดยไม่ใส่ข้อมูลจริง
- ตั้ง netlify.toml: build command npm run build; publish dist; SPA redirect จาก /* ไป /index.html status 200; ยังไม่ Deploy production
- แยก mock adapter จาก production; production ต้องไม่ fallback ไปใช้ fixture เมื่อ Firebase ผิดพลาด
- README อธิบาย npm ci, npm run dev, npm run build, npm run test และวิธีเปิดดู Admin/Parent prototype

## 10. Acceptance Criteria & Handoff
- AC01: npm ci และ npm run build สำเร็จ; ไม่มี TypeScript error; รายงานผลจริง
- AC02: เปิด Admin และ Parent Dashboard ได้ใน development; navigation ถูกต้อง; route ที่ยังไม่พร้อมมีป้ายกำกับ
- AC03: ทดสอบ viewport 360, 390, 768, 1024 และ 1440 px; ไม่มี overflow ทั้งหน้า; เมนูและปุ่มใช้งานได้
- AC04: Child selector ใช้ได้กับ 1, 30 และ 50 รายชื่อสมมติ; การค้นหา/กรอง/เลือกทั้งหมดไม่ทำให้เกิด ID ซ้ำ
- AC05: การ์ดเครดิตแสดงสมการสมดุล; ทดสอบ formatter และข้อมูล fixture; ไม่อ้างว่าทดสอบธุรกรรมจริงแล้ว
- AC06: Loading, Empty, Error และ Offline states แสดงได้; keyboard navigation และ contrast ผ่านการตรวจ
- AC07: ไม่มีการเขียน production Firestore, ไม่มี secret, ไม่มีการแก้ firestore.rules และไม่มีบริการเสียเงิน
- AC08: ส่ง source code, README, design tokens, route map, component inventory, screenshots และ test report พร้อมรายการ Blocker
- เกณฑ์ส่งต่อ: ผู้ว่าจ้างตรวจรับ UI และผลทดสอบ Module 1; Phase 0 ต้องผ่านก่อนเริ่ม Module 2 Authentication & Authorization ที่เชื่อม Firebase จริง

## 11. Prompt สำหรับ AI Coding Agent
ให้พัฒนาเฉพาะ Module 01 ตาม Blueprint นี้ ตรวจสอบ Phase 0 ก่อนเชื่อม Firebase หากไม่มี firestore.rules ให้รายงาน Blocker และจำกัดงานเป็น development-only UI prototype สร้างโครง React, design tokens, responsive layouts, routes, dashboard ทั้งสองบทบาท และ reusable components ตามข้อกำหนด ใช้ fixture ที่ติดป้ายชัดเจน ห้ามสร้างธุรกรรมจริงหรือแก้ Rules ห้ามเปิด Billing ทดสอบตาม AC01–AC08 และรายงานไฟล์ที่สร้าง ผลทดสอบจริง ภาพหน้าจอ ข้อจำกัด และงานที่ยังไม่เสร็จ จากนั้นหยุดรออนุมัติก่อนเริ่ม Module 2

## 12. สมมติฐานและข้อจำกัด
- เลือก breakpoint, ชื่อ routes, ชุด viewport ทดสอบ และ fixture 50 คนเป็นข้อเสนอเพิ่มเติมเพื่อให้ตรวจรับได้ชัดเจน
- ยังไม่ได้รับ firestore.rules จึงยังไม่ยืนยัน schema, สิทธิ์, atomic booking หรือความปลอดภัยจริง; ห้ามถือว่า UI prototype พร้อม production
- ยังไม่ได้ตรวจโควตาปัจจุบันของ Free Plan หรือรัน build/test ของเว็บแอป เอกสารนี้เป็น Blueprint เท่านั้น
- อ้างอิง Master Vibe Coding Prompt และภาพ Dashboard ที่ผู้ใช้ให้ในบทสนทนา; ไม่เปลี่ยนเงื่อนไขธุรกิจที่ยืนยันแล้ว
