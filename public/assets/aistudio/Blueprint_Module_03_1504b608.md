# Blueprint Module 03 — Admin & Master Data Management
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Goal & Scope
พัฒนาระบบจัดการข้อมูลหลักต่อจาก Module 01 (Project Foundation & UI Design System) และ Module 02 (Authentication & Authorization) ให้ Admin จัดการผู้ปกครอง เด็ก แพ็กเกจคอร์ส ประเภทคลาส และตารางคลาสได้ พร้อมให้ Parent จัดการเด็กในความดูแลของตนเอง รองรับเด็กอายุ 5–15 ปี จำนวน 1–30+ คนต่อบัญชี

ขอบเขต: CRUD ตามสิทธิ์, การค้นหา, ตัวกรอง, Pagination, การตรวจสอบข้อมูล, การเปิด/ปิดใช้งาน และ Audit Log สำหรับข้อมูลหลัก ไม่รวมการรับชำระเงิน/เติมเครดิต (Module 04), การจองจริง (Module 05), การเช็คชื่อและรายงานเต็มรูปแบบ (Module 06)

## 2. Prerequisites & Mandatory Constraints
- Module 01 ผ่านการตรวจรับ UI และ Module 02 ผ่านการตรวจรับ Authentication/Authorization ก่อนเชื่อมข้อมูลจริง
- Phase 0 ต้องตรวจสอบ firestore.rules ต้นฉบับและจัดทำ Compatibility Matrix สำหรับทุก collection และ operation; ห้ามแก้ไขหรือสร้าง Rules ทดแทน
- หากยังไม่มี Rules หรือ Rules ไม่รองรับสิทธิ์/ความถูกต้องของข้อมูล ให้รายงาน Blocker และจำกัดงานเป็น development-only prototype; ห้าม Deploy production
- React + Vite + TypeScript, Tailwind CSS, React Router, Lucide React, Firebase modular SDK, Vitest และ Firebase Emulator Suite
- Firebase Spark, GitHub, Netlify Free เท่านั้น; ห้ามเปิด Billing, Blaze, Paid API หรือ Cloud Functions ที่ต้องเปิด Billing
- ใช้ภาษาไทยและ Asia/Bangkok; บันทึกเวลาทำรายการด้วย serverTimestamp; วันเกิดเก็บเป็นวันที่ปฏิทิน YYYY-MM-DD (ค.ศ.) ไม่ใช่เวลา UTC ที่อาจเลื่อนวัน
- ห้ามใช้ localStorage เป็นแหล่งข้อมูลหลัก ห้ามฝัง Service Account หรือ Private Key

## 3. Permission Matrix
| Operation | Admin active | Parent active | Unauthorized / Suspended |
|---|---|---|---|
| ดู/สร้างบัญชีผู้ปกครอง | ได้ตาม Rules | ดูเฉพาะตนเอง | ไม่ได้ |
| แก้ข้อมูลติดต่อ | ได้ | เฉพาะตนเองและฟิลด์ที่อนุญาต | ไม่ได้ |
| เปลี่ยน role, UID, อีเมลอนุญาต | ตาม workflow Module 02 เท่านั้น | ไม่ได้ | ไม่ได้ |
| จัดการเด็ก | ได้ | เฉพาะเด็กของตน | ไม่ได้ |
| จัดการ Course / Class Type | ได้ | อ่านข้อมูลที่เปิดเผยได้ตาม Rules | ไม่ได้ |
| จัดการ Class Schedule | ได้ | อ่านคลาสที่เปิดรับตาม Rules | ไม่ได้ |
| เพิ่มเครดิต / แก้ bookedCount / เช็คชื่อ | ไม่อยู่ใน Module 03 | ไม่ได้ | ไม่ได้ |
| อ่าน Audit Log | ได้ตาม Rules | ไม่เปิดให้ดูข้อมูลผู้อื่น | ไม่ได้ |

บังคับสิทธิ์ด้วย Security Rules ไม่ใช่เพียงซ่อนปุ่มหรือ ProtectedRoute; ทดสอบการเรียก SDK โดยตรงด้วย

## 4. Parent Management
### 4.1 List & Detail
แสดง Parent ID, ชื่อ–นามสกุล, เบอร์โทร, อีเมล Google, ประเภทผู้ดูแล, ชื่อองค์กร (ถ้ามี), สถานะ, จำนวนเด็ก และวันที่สร้างบัญชี รองรับค้นหาชื่อ/อีเมล/เบอร์โทร, Filter สถานะและประเภทผู้ดูแล, Sort, Pagination

ประเภทผู้ดูแล: FAMILY, FRIEND_GROUP, SCHOOL, FOUNDATION, OTHER

หน้ารายละเอียดมีแท็บข้อมูลบัญชี, เด็กในความดูแล, คอร์ส/เครดิต, การจอง และประวัติ โดยแท็บของโมดูลถัดไปแสดง Coming Soon ไม่สร้างยอดจำลองเป็นข้อมูลจริง

### 4.2 Create / Edit / Suspend
1. Admin กรอกชื่อ อีเมล Google เบอร์โทร และประเภทผู้ดูแล
2. ตรวจข้อมูลและอีเมลซ้ำผ่านกลไก pre-approval จาก Module 02; ห้ามสร้าง workflow ซ้ำที่ข้ามการผูก UID
3. บันทึก parentId และข้อมูลบัญชีตาม Rules; หากต้องเขียนหลายเอกสารให้ใช้ atomic operation
4. แก้ข้อมูลติดต่อได้ตามสิทธิ์; ห้ามแก้ authUid, role หรือ email mapping ผ่านฟอร์มทั่วไป
5. การระงับ/เปิดบัญชีใช้ accountService จาก Module 02; ไม่ลบเด็ก เครดิต หรือประวัติการจอง
6. แสดงผลสำเร็จหลัง commit และบันทึก Audit Log ตาม Rules

ห้ามใช้จำนวนเด็กเป็นฟิลด์ที่ Parent แก้เอง หากต้องแสดงจำนวน ให้คำนวณจาก query ที่อนุญาตหรือใช้ counter ที่ได้รับการตรวจสอบความสอดคล้องแล้ว

## 5. Child Management
### 5.1 Data & Validation
- Child ID, Parent ID, ชื่อจริง, นามสกุล, ชื่อเล่น, วันเดือนปีเกิด, สถานะ ACTIVE/INACTIVE, หมายเหตุที่จำเป็นต่อการเรียน, createdAt, updatedAt
- parentId กำหนดจากบัญชีที่ได้รับอนุญาต ไม่เชื่อค่าจาก URL หรือฟอร์ม Parent; ห้ามเปลี่ยนเจ้าของเด็กผ่านฟอร์มทั่วไป
- ตรวจวันเกิดที่มีอยู่จริงและไม่อยู่ในอนาคต; คำนวณอายุเต็มปีตามวันเดือนปีเกิด ณ วันที่อ้างอิงในเขตเวลาไทย
- เด็กใหม่สำหรับบริการต้องอายุ 5–15 ปี ณ วันเพิ่มข้อมูล (ข้อเสนอเบื้องต้น); เด็กที่อายุเกินเกณฑ์ภายหลังยังคงประวัติได้ และ Module 05 ตรวจอายุ ณ วันที่เรียนอีกครั้ง
- ไม่ใช้ชื่อเป็น unique key เพราะเด็กต่างคนอาจชื่อเหมือนกัน; แจ้งเตือนเมื่อชื่อและวันเกิดซ้ำในบัญชีเดียวกัน ให้ผู้ใช้ตรวจสอบก่อนบันทึก
- เก็บข้อมูลเท่าที่จำเป็นตาม PDPA; ไม่เก็บภาพเด็กหรือข้อมูลสุขภาพโดยไม่จำเป็น

### 5.2 UI & Workflow
- Admin เลือกผู้ปกครองก่อนเพิ่มเด็ก; Parent เพิ่มเด็กภายใต้บัญชีตนเอง
- รองรับ List View และ Card View; ค้นหาชื่อ/ชื่อเล่น, Filter ช่วงอายุ/สถานะ, Sort และ Pagination
- รองรับ 1, 30 และ 50+ รายชื่อ โดยไม่กำหนดเพดานจำนวนเด็กต่อบัญชีที่ 30
- เพิ่มและแก้ไขทีละคน; การนำเข้ารายชื่อจำนวนมากผ่าน CSV เป็นงานเสริม ไม่ใช่ข้อบังคับของ Module 03
- ใช้ INACTIVE แทนการลบถาวร; หากมีการจองที่ยังไม่สิ้นสุด ให้ปฏิเสธการระงับจนกว่าจะจัดการผ่าน Module 05/06 อย่างถูกต้อง ห้ามคืนเครดิตหรือยกเลิกการจองโดยอัตโนมัติใน Module 03
- แสดง Loading, Empty, Error, Permission Denied และ Offline; ไม่แสดงผลสำเร็จจนฐานข้อมูลยืนยัน

## 6. Class Type Management
สร้างประเภทคลาสเป็นข้อมูลหลักแยกจากรอบเรียน เพื่อใช้กำหนดสิทธิ์แพ็กเกจใน Module 04/05
- classTypeId, name, description, status, createdAt, updatedAt
- ตัวอย่าง Little Gymnast, Junior Gymnast, Advanced Gymnast; ช่วงอายุจริงกำหนดที่รอบคลาส
- ชื่อไม่ว่างและไม่ซ้ำตามนโยบายชื่อที่ตกลง; หากต้องบังคับ uniqueness ให้ใช้กลไกที่ Rules รองรับ ไม่พึ่งการตรวจ query ฝั่ง client อย่างเดียว
- INACTIVE ไม่ให้เลือกสร้างแพ็กเกจหรือคลาสใหม่ แต่เก็บ reference เดิมไว้; ไม่ลบประเภทคลาสที่ถูกอ้างอิง
- การปิดประเภทคลาสไม่เปลี่ยนสิทธิ์คอร์สที่ซื้อไปแล้วโดยอัตโนมัติ

## 7. Course Package Management
### 7.1 Fields
courseId, courseName, description, creditAmount, price, validityDays, accessType, allowedClassTypeIds, status, createdAt, updatedAt

### 7.2 Validation & Business Logic
- creditAmount และ validityDays เป็นจำนวนเต็มบวก; ราคาไม่ติดลบ ใช้หน่วยสตางค์เป็นจำนวนเต็มในชั้นจัดเก็บตาม schema ที่ได้รับอนุมัติ (price แสดงเป็นบาท)
- accessType = ALL_CLASSES หรือ SPECIFIC_CLASSES
- ALL_CLASSES: ไม่ต้องเลือกประเภทคลาส; SPECIFIC_CLASSES: ต้องเลือกอย่างน้อยหนึ่งประเภทที่ ACTIVE และไม่ซ้ำ
- ตัวอย่าง Basic 10 ครั้ง, Junior 20 ครั้ง, All Access 30 ครั้ง, School Group 100 ครั้ง เป็น fixture เท่านั้น ไม่กำหนดราคา/อายุคอร์สจริงแทนผู้ว่าจ้าง
- Admin สร้าง แก้ไข เปิด/ปิดแพ็กเกจ; Parent อ่านเฉพาะข้อมูลที่ได้รับอนุญาต
- การสร้างแพ็กเกจไม่ใช่การขายหรือเติมเครดิต; ห้ามเขียน creditBaskets หรือ payments จากหน้าจอนี้
- Module 04 ต้อง snapshot ชื่อ จำนวนเครดิต ราคา ระยะเวลา และเงื่อนไขประเภทคลาส ณ วันที่ซื้อ; การแก้แพ็กเกจภายหลังไม่เปลี่ยนสิทธิ์ที่ซื้อแล้ว
- INACTIVE ไม่อนุญาตให้ขายใหม่ แต่ไม่ยกเลิกเครดิตที่ซื้อไปแล้ว

### 7.3 UI
Course Card / Data Table แสดงชื่อ จำนวนครั้ง ราคา ระยะเวลา ประเภทคลาสที่ใช้ได้ สถานะ; ฟอร์มใช้ Radio ALL_CLASSES/SPECIFIC_CLASSES และ Multi-select พร้อม Search; มี Confirmation Dialog ก่อนปิดแพ็กเกจ

## 8. Class Schedule Management
### 8.1 Fields
classId, classTypeId, className, description, minAge, maxAge, classDate, startAt, endAt, maxCapacity, bookedCount, instructor, location, status, createdBy, createdAt, updatedAt

### 8.2 Validation
- 5 <= minAge <= maxAge <= 15; เป็นจำนวนเต็ม
- วันและเวลาเริ่ม/สิ้นสุดถูกต้อง; endAt > startAt; แปลงเวลา Asia/Bangkok เป็น Firestore Timestamp; classDate สอดคล้องกับ startAt ในเขตเวลาไทย
- maxCapacity เป็นจำนวนเต็มบวก; bookedCount เริ่มต้น 0 และไม่ให้แก้จากฟอร์มทั่วไป
- availableSeats = maxCapacity - bookedCount; FULL เป็นสถานะที่คำนวณ ไม่เก็บซ้ำเป็น lifecycle status
- ห้ามลด maxCapacity ต่ำกว่า bookedCount; การแก้ความจุต้องอ่านค่าล่าสุดใน transaction ที่ Rules รองรับ
- ตรวจความขัดแย้งของเวลา/สถานที่/ผู้สอนและแสดงคำเตือน (ข้อเสนอ); นโยบายห้ามเปิดคลาสซ้อนต้องได้รับการยืนยันก่อนบังคับใช้

### 8.3 Class Lifecycle
| Status | ความหมาย | การเปลี่ยนสถานะ |
|---|---|---|
| DRAFT | ร่าง | Admin เปิดเป็น OPEN หลังตรวจข้อมูล |
| OPEN | เปิดรับจอง | Admin ปิดรับเป็น CLOSED |
| CLOSED | ปิดรับจอง | เปิดใหม่ได้ก่อนเริ่มเรียนหากเงื่อนไขผ่าน |
| IN_PROGRESS | กำลังเรียน | จัดการตาม Module 06 |
| COMPLETED | เรียนเสร็จ | จัดการตาม Module 06 |
| CANCELLED | ยกเลิกคลาส | คลาสไม่มีการจองยกเลิกได้; หากมีการจองต้องผ่าน Module 05 |

ไม่เปิดรับจองเมื่อถึงเวลาเริ่มเรียน แม้ status ยัง OPEN; ใช้เวลาที่เชื่อถือได้สำหรับการบังคับใช้จริงใน Rules ไม่พึ่งนาฬิกา client เพียงอย่างเดียว

หากมีผู้จองแล้ว ห้ามแก้ช่วงอายุ ประเภทคลาส วันเวลา หรือยกเลิกคลาสโดยตรงใน Module 03; ต้องใช้ workflow ตรวจผลกระทบ คืนเครดิต และแจ้งผู้ปกครองใน Module 05 ห้ามลบคลาสที่มีประวัติ

### 8.4 UI & Workflow
- Calendar View และ List View; กรองวัน ช่วงอายุ ประเภทคลาส ผู้สอน สถานะ
- Create Class: เลือกประเภทคลาส กรอกชื่อ อายุ วันเวลา จำนวนรับ ผู้สอน สถานที่; Preview ก่อนเปิดรับ
- ตัวอย่างช่วงอายุ 5–7, 8–11, 12–15 ปี เป็นค่าแนะนำ ไม่บังคับให้มีเพียงสามช่วง
- แสดงจำนวนจอง/ความจุและที่นั่งว่าง; ปุ่ม Roster เป็นทางลัดไป Module 06 โดยยังไม่เช็คชื่อจริง
- Parent อ่านคลาส OPEN ที่ได้รับอนุญาต; การกรองอายุรายเด็กและจองจริงอยู่ใน Module 05

## 9. Proposed Firestore Data Contract
ชื่อ collection และ field ต่อไปนี้อ้างอิง Master Prompt และ Module 02 แต่ต้องตรวจสอบกับ Rules ต้นฉบับก่อน implement
| Collection | Document ID | Main fields |
|---|---|---|
| users | uid | email, role, status, parentId |
| parents | parentId | authUid, fullName, email, phone, guardianType, organizationName, status |
| children | childId | parentId, firstName, lastName, nickname, dateOfBirth, status, notes |
| classTypes | classTypeId | name, description, status |
| courses | courseId | courseName, description, creditAmount, price, validityDays, accessType, allowedClassTypeIds, status |
| classes | classId | classTypeId, className, minAge, maxAge, classDate, startAt, endAt, maxCapacity, bookedCount, instructor, location, status |
| auditLogs | logId | actorUid, actorRole, action, entityType, entityId, reason, createdAt |

ทุกเอกสารที่เกี่ยวข้องมี createdAt/updatedAt ตาม Rules; ใช้ document ID เป็นตัวระบุคงที่ ห้ามเปลี่ยน ID เมื่อแก้ชื่อ

Query/index ที่เสนอ: children(parentId,status), classes(status,startAt), classes(classTypeId,startAt), courses(status,courseName); สร้าง index เฉพาะ query ที่จำเป็นและได้รับอนุญาตจริง Firestore ไม่ใช่ full-text search engine; ใช้การค้นหาภายในข้อมูลที่ได้รับอนุญาตหรือ prefix search ที่ออกแบบและทดสอบแล้ว ห้ามโหลดข้อมูลผู้ปกครองทั้งหมดให้ Parent เพื่อค้นหา

## 10. Data Integrity & Audit
- ตรวจ required fields, type, enum, length, numeric ranges และ references ก่อนบันทึก; Security Rules ต้องบังคับข้อกำหนดสำคัญที่ client อาจข้ามได้
- ใช้ transaction สำหรับการแก้ไขที่ต้องตรวจค่าปัจจุบัน/หลายเอกสาร และ batched write เมื่อไม่ต้องอ่านค่าก่อน; ไม่ถือว่า transaction ฝั่ง client เพียงอย่างเดียวรับประกันความปลอดภัย
- ป้องกัน double submit และ stale edits; ใช้ version หรือ updatedAt comparison หาก Rules รองรับ; แจ้งให้โหลดข้อมูลล่าสุดเมื่อเกิด conflict
- Audit actions: PARENT_CREATED, PARENT_UPDATED, PARENT_STATUS_CHANGED, CHILD_CREATED, CHILD_UPDATED, CHILD_STATUS_CHANGED, CLASS_TYPE_CREATED/UPDATED/STATUS_CHANGED, COURSE_CREATED/UPDATED/STATUS_CHANGED, CLASS_CREATED/UPDATED/STATUS_CHANGED
- บันทึก actor UID, role, entity ID, action, server timestamp และเหตุผลเมื่อเปลี่ยนสถานะ; หลีกเลี่ยงการคัดลอกข้อมูลส่วนบุคคลของเด็กทั้งหมดลง log
- Audit Log ต้องไม่ถูกแก้ไขหรือลบโดย Parent; หาก Rules ไม่สามารถรับรองความถูกต้องของ log หรือ atomic write ที่จำเป็น ให้รายงาน Blocker

## 11. UI/UX & Routes
ใช้ Design System Module 01: Mint #428D78, Dark Mint #24594B, Soft Mint #D4EDE3, Blue #DCE8F8, Peach #FCE5D1, Lavender #EBE3F6, Background #F5F9F8; Noto Sans Thai หรือ Kanit; Soft UI / Claymorphism; touch target >=44 px

| Route | Screen |
|---|---|
| /admin/parents | Parent list / pre-approval |
| /admin/parents/:parentId | Parent detail |
| /admin/children | Child management |
| /admin/courses | Course packages |
| /admin/class-types | Class types (เสนอเป็นเมนูย่อยของคลาส) |
| /admin/classes | Class schedule |
| /parent/children | My Children |
| /parent/classes | Read-only class list ก่อน Module 05 |
| /parent/profile | ข้อมูลติดต่อที่อนุญาต |

ใช้ SearchBar, FilterPanel, DataTable, Pagination, Modal/Bottom Sheet, StatusBadge, ConfirmationDialog, Toast, LoadingSkeleton, EmptyState, ErrorState จาก Module 01; รองรับ 360, 390, 768, 1024, 1440 px; ตารางบนมือถือใช้ card หรือ scroll เฉพาะตาราง ไม่ให้ทั้งหน้า overflow

## 12. File Structure & Service Interfaces
```text
src/
  pages/admin/ParentAccountsPage.tsx
  pages/admin/ParentDetailPage.tsx
  pages/admin/ChildrenPage.tsx
  pages/admin/CoursesPage.tsx
  pages/admin/ClassTypesPage.tsx
  pages/admin/ClassesPage.tsx
  pages/parent/MyChildrenPage.tsx
  pages/parent/ClassListPage.tsx
  pages/parent/ProfilePage.tsx
  components/children/ChildForm.tsx
  components/courses/CourseForm.tsx
  components/classes/ClassForm.tsx
  services/accountService.ts
  services/parentService.ts
  services/childService.ts
  services/courseService.ts
  services/classTypeService.ts
  services/classService.ts
  services/auditService.ts
  utils/ageCalculator.ts
  utils/dateUtils.ts
  utils/validators.ts
  types/
  tests/master-data/
```
- parentService: listParents(), getParent(), updateContact(); ใช้ accountService ของ Module 02 สำหรับ preapproveParent() และ setParentStatus()
- childService: listChildren(), createChild(), updateChild(), setChildStatus()
- courseService / classTypeService: list(), create(), update(), setStatus()
- classService: listClasses(), createClass(), updateClass(), publishClass(), closeClass(), cancelEmptyClass()
- auditService: สร้าง log ตาม Rules ภายใน atomic operation เมื่อจำเป็น ไม่เปิด generic log writer ให้ Parent ส่ง actor หรือ action ตามใจ
- UI ไม่เรียก Firestore โดยตรง; services รับ typed inputs และส่งผล/ข้อผิดพลาดที่ชัดเจน; ใช้ converters/validation ตาม schema จริง

## 13. Free Plan & Real-time Strategy
- ใช้ onSnapshot เฉพาะหน้าที่จำเป็น เช่น รายการคลาสที่เปิดรับ; ข้อมูลหลักที่เปลี่ยนไม่บ่อยใช้ bounded queries และ refresh ตามความเหมาะสม
- Pagination ด้วย cursor; จำกัดช่วงวันที่; ยกเลิก listeners เมื่อออกจากหน้า/logout
- ไม่อ่านทุก collection เพื่อคำนวณ dashboard ทุกครั้ง; ใช้ query ที่ Rules อนุญาตและแสดงข้อมูลไม่พร้อมเมื่อยังไม่มีแหล่งข้อมูลจริง
- Offline ให้แสดงสถานะชัดเจนและไม่ยืนยัน mutation ก่อน server commit; ไม่ fallback ไปใช้ fixture ใน production
- ตรวจโควตาปัจจุบันก่อน Deploy; ห้ามอัปเกรดแผนอัตโนมัติ

## 14. Acceptance Criteria & Tests
| ID | Test | Expected result |
|---|---|---|
| AC01 | Admin เพิ่มผู้ปกครอง | ใช้ pre-approval Module 02 ถูกต้อง |
| AC02 | อีเมลซ้ำ/กดส่งซ้ำ | ไม่สร้างบัญชีซ้ำ |
| AC03 | Parent แก้ role, UID, owner ผ่าน SDK | Rules ปฏิเสธ |
| AC04 | Parent อ่าน/แก้เด็กของบัญชีอื่น | Rules ปฏิเสธ |
| AC05 | เพิ่มเด็ก 1, 30, 50 คน | ไม่มีเพดาน 30; ค้นหา/กรองได้ |
| AC06 | วันเกิดผิด/อนาคต/อายุไม่เข้าเกณฑ์ | ปฏิเสธข้อมูลใหม่ตามนโยบาย |
| AC07 | วันเกิดตรงวันเปลี่ยนอายุ | คำนวณอายุเต็มปีถูกต้อง |
| AC08 | ระงับเด็กที่มีประวัติ | ไม่ลบประวัติ; ตรวจรายการจองค้าง |
| AC09 | สร้าง Course เครดิต 0/ติดลบ/ทศนิยม | ปฏิเสธ |
| AC10 | SPECIFIC_CLASSES ไม่เลือกประเภท | ปฏิเสธ |
| AC11 | ALL_CLASSES | ไม่ต้องเลือกประเภทคลาส |
| AC12 | แก้แพ็กเกจเดิม | ไม่เปลี่ยนสิทธิ์รอบซื้อเดิม (ทดสอบ contract; integration ใน Module 04) |
| AC13 | ปิด Class Type ที่ถูกอ้างอิง | เก็บ reference เดิม ไม่เลือกสร้างใหม่ |
| AC14 | minAge > maxAge หรืออยู่นอก 5–15 | ปฏิเสธ |
| AC15 | endAt <= startAt หรือ capacity ไม่ถูกต้อง | ปฏิเสธ |
| AC16 | ลดความจุต่ำกว่า bookedCount | ปฏิเสธแม้มี concurrent update |
| AC17 | แก้ bookedCount ผ่านฟอร์ม/SDK โดยไม่มีสิทธิ์ | ปฏิเสธ |
| AC18 | แก้เวลา/อายุหรือยกเลิกคลาสที่มี booking | ปฏิเสธ direct edit |
| AC19 | เปิด/ปิดคลาส | สถานะและข้อมูลแสดงตรงกันหลัง commit |
| AC20 | Parent พยายามสร้าง course/class ผ่าน SDK | Rules ปฏิเสธ |
| AC21 | Network error / stale edit | ไม่แจ้งสำเร็จผิดพลาด; แจ้ง conflict |
| AC22 | Audit Log | actor/action/time ถูกต้องและไม่แก้ไขโดย Parent |
| AC23 | Responsive และ keyboard | ใช้งานได้ทุก viewport ที่กำหนด |
| AC24 | Build/lint/test และ Rules checksum | ผ่านจริง; ไม่มี secret หรือการแก้ Rules |

ใช้ Vitest, Emulator integration และ direct SDK security tests; กรณีที่ขึ้นกับข้อมูลการจอง/เครดิตให้ใช้ fixture ใน Emulator และระบุว่าต้องทดสอบซ้ำเมื่อ Module 04/05 เสร็จ ห้ามอ้างว่าทดสอบ production แล้ว

## 15. Deliverables & Handoff
ส่ง Source Code, Data Dictionary, Permission Matrix, Security Compatibility Report, Route Map, UI screenshots, README, Test Report, รายการ Blocker และ checksum ของ Rules ก่อน/หลังเมื่อได้รับไฟล์จริง

ส่งต่อ Module 04 — Payment & Credit Management Engine เมื่อข้อมูล Parent, Course และ Class Type มี ID คงที่ ผ่านการตรวจสิทธิ์ และผู้ว่าจ้างอนุมัติแล้ว Module 04 จะรับชำระเงิน เติมเครดิต แยกตะกร้าตามรอบซื้อ และจัดการ FEFO โดยไม่เปลี่ยนสิทธิ์แพ็กเกจย้อนหลัง

## 16. Prompt สำหรับ AI Coding Agent
พัฒนาเฉพาะ Blueprint Module 03 ต่อจาก Module 01 และ 02 ตรวจสอบ Phase 0 และ firestore.rules ต้นฉบับก่อนเชื่อม Firebase ห้ามแก้ Rules หรือเปิด Billing สร้าง Parent Management โดย reuse pre-approval, Child Management, Class Type, Course Package และ Class Schedule ตาม Data Contract และ Permission Matrix สร้าง UI responsive และ validation ตามข้อกำหนด ใช้ transaction เมื่อจำเป็นและ Rules รองรับ ทดสอบ AC01–AC24 รวม direct SDK calls รายงานผลจริงและ Blocker หากไม่สามารถบังคับสิทธิ์ได้ให้หยุดส่วน production ห้ามสร้าง payment, credit, booking หรือ attendance engine ในโมดูลนี้ ส่งมอบเอกสารและหยุดรออนุมัติก่อน Module 04

## 17. Assumptions & Limitations
- ยังไม่ได้รับ firestore.rules จึงยังไม่ยืนยัน collection paths, schema, indexes, authorization หรือ audit integrity; ข้อเสนอทั้งหมดต้องตรวจ Phase 0
- การกำหนดอายุ ณ วันเพิ่มเด็ก, หน่วยสตางค์, การเตือนชื่อเด็กซ้ำ, การเตือนคลาสซ้อน, route /admin/class-types และนโยบายป้องกันการแก้ข้อมูลที่มีรายการจองค้าง เป็นข้อเสนอเพิ่มเติมเพื่อให้ตรวจรับได้ชัดเจน
- เงื่อนไขเดิมยังคงเดิม: ยกเลิกก่อนเริ่มเรียนคืนเครดิตตามเงื่อนไข, ขาดเรียนให้ Admin พิจารณา, แพ็กเกจกำหนดประเภทคลาสได้, Admin อนุญาตอีเมลก่อน login, จองกลุ่ม All or Nothing
- เอกสารนี้เป็น Blueprint ไม่ใช่ Source Code หรือผลทดสอบจริง ยังไม่ได้ตรวจโควตาปัจจุบันหรือ Deploy
