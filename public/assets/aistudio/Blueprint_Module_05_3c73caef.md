# Blueprint Module 05 — Class & Multi-Child Booking Engine
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Goal & Scope
พัฒนาระบบค้นหาและจองคลาสยิมนาสติกตามอายุ 5–15 ปี สำหรับผู้ปกครองที่ดูแลเด็ก 1–30+ คน รองรับการจองรายบุคคลและหลายคนในคลาสเดียว โดยเชื่อมข้อมูลหลัก Module 03 และตะกร้าเครดิต Module 04 พร้อมส่งต่อสถานะการจองให้ Module 06 เช็คชื่อและจัดการขาดเรียน ไม่สร้างระบบเครดิตซ้ำ

## 2. Prerequisites & Constraints
- ตรวจรับ Module 01–04 และตรวจ contract จาก source code จริงก่อน integration
- ตรวจ firestore.rules ต้นฉบับและจัดทำ Compatibility Matrix สำหรับ read/write, ownership, transaction, cross-document validation และ audit; ห้ามแก้ไขหรือสร้าง Rules ทดแทน
- หาก Rules ไม่รองรับ atomic booking ที่ปลอดภัย ให้รายงาน Blocker และจำกัดเป็น development-only prototype ห้าม Deploy production
- React + Vite + TypeScript, Tailwind CSS, React Router, Firebase modular SDK, Vitest และ Firebase Emulator Suite; Firebase Spark, GitHub, Netlify Free เท่านั้น ห้ามผูกบัตรเครดิต เปิด Blaze หรือใช้บริการที่ต้องเปิด Billing
- ภาษาไทย เขตเวลา Asia/Bangkok; ใช้ serverTimestamp และ request.time ตาม Rules; ไม่ใช้ localStorage เป็นแหล่งข้อมูลเครดิตหรือสิทธิ์

## 3. Business Rules
- Admin เปิดบัญชีผู้ปกครองตาม Module 02; Parent จองเฉพาะเด็ก ACTIVE ของบัญชีตนเอง
- อายุเต็มปีคำนวณ ณ วันที่เริ่มเรียนตามเวลาไทย ต้องอยู่ในช่วง minAge–maxAge ของคลาส รวมขอบเขตทั้งสองด้าน และอยู่ในช่วง 5–15 ปี
- หนึ่งเด็กหนึ่งคลาสใช้หนึ่งเครดิตจากตะกร้ากลาง; ห้ามจองซ้ำในคลาสเดียวกันขณะมี booking ที่ยังใช้สิทธิ์อยู่
- การใช้เครดิต configurable: ALL_CLASSES หรือ SPECIFIC_CLASSES ตาม snapshot ณ วันที่ซื้อ ไม่ใช้เงื่อนไขแพ็กเกจล่าสุดแทน
- จองหลายคนแบบ All or Nothing: เด็กทุกคนผ่านเกณฑ์ เครดิตและที่นั่งเพียงพอ จึง commit ทั้งกลุ่ม; ไม่อนุมัติบางคนโดยอัตโนมัติ
- การยกเลิก always: ตาม Module 01–04 ตีความว่ายกเลิกได้เสมอก่อนเริ่มเรียน ไม่มีค่าปรับ; หลังเริ่มเรียนยังต้องยืนยันนโยบาย ไม่อนุญาตให้ AI กำหนดเอง
- การขาดเรียน admin: ส่งต่อ Module 06 ให้ Admin พิจารณาคืนหรือไม่คืน ไม่คืนเครดิตอัตโนมัติ
- การเช็คชื่อไม่ตัดเครดิตพร้อมใช้ซ้ำ

## 4. Permission Matrix
| Operation | Admin active | Parent active | Unauthorized/Suspended |
|---|---|---|---|
| ดูคลาสที่เปิดรับ | ได้ | ได้ตาม Rules | ไม่ได้ |
| ดูเด็กและตะกร้า | ได้ตาม Rules | เฉพาะบัญชีตน | ไม่ได้ |
| จอง/ยกเลิก | ตาม workflow ที่อนุญาต | เฉพาะเด็กของตน | ไม่ได้ |
| ดูรายการจองทั้งหมด | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| ปิดรับ/ยกเลิกคลาส | ได้ตาม workflow | ไม่ได้ | ไม่ได้ |
| แก้เครดิต/ที่นั่งโดยตรง | ไม่ผ่านฟอร์มทั่วไป | ไม่ได้ | ไม่ได้ |
| เช็คชื่อ/พิจารณาขาดเรียน | Module 06 | ไม่ได้ | ไม่ได้ |

การจองแทนผู้ปกครองโดย Admin เป็นข้อเสนอเพิ่มเติม เปิดได้เมื่อได้รับอนุมัติและ Rules รองรับเท่านั้น ใช้ validation เดียวกับ Parent

## 5. Proposed Data Contract
ชื่อ collection และ field ต้องตรวจสอบกับ Rules เดิมและ Module 03–04 ก่อน implement
- classes/{classId}: classTypeId, className, minAge, maxAge, classDate, startAt, endAt, maxCapacity, bookedCount, status
- children/{childId}: parentId, dateOfBirth, status, firstName, lastName, nickname
- bookings/{bookingId}: parentId, childId, classId, groupId, allocation (basketId, quantity=1), status, bookedAt, bookedBy, updatedAt, cancelledAt, cancelledBy, cancellationReason, operationId
- bookingGroups/{groupId} (ถ้า Rules รองรับ): parentId, classId, bookingIds, requestedCount, operationId, createdAt; เป็น reference ของการจองชุดเดียว ไม่ใช่แหล่งยอดเครดิตหรือสถานะรายเด็ก
- creditBaskets/{basketId}, creditLedger/{entryId}, operations/{operationId}, auditLogs/{logId}: reuse Module 04
- เสนอ activeBookingKeys/{key} โดย key ผูก classId และ childId แบบไม่ชนกัน เพื่อป้องกันจองซ้ำด้วย transaction และ Rules; หาก schema เดิมใช้ deterministic booking ID หรือกลไกอื่นที่ปลอดภัย ให้ใช้ของเดิม
- การจองใหม่หลังยกเลิกต้องสร้างประวัติรอบใหม่ ไม่ overwrite ประวัติเดิม; ปลด active key เฉพาะเมื่อยกเลิกสำเร็จตามเงื่อนไข

## 6. Booking State Machine
| Current | Action | Next | Credit / seat |
|---|---|---|---|
| ไม่มี booking | Reserve | BOOKED | available -1, reserved +1, bookedCount +1 |
| BOOKED | Cancel ก่อนเริ่ม | CANCELLED | reserved -1, available หรือ expired +1, bookedCount -1 |
| BOOKED | Check-in (M06) | COMPLETED | reserved -1, consumed +1; seat ไม่เปลี่ยน |
| BOOKED | Mark absent (M06) | ABSENT_PENDING | ไม่เปลี่ยน bucket หรือ seat |
| ABSENT_PENDING | Refund (M06) | ABSENT_REFUNDED | reserved -1, available หรือ expired +1 |
| ABSENT_PENDING | Forfeit (M06) | ABSENT_FORFEITED | reserved -1, consumed +1 |

สถานะ terminal ห้ามแก้โดย generic update; การยกเลิกหลังเริ่มเรียนและ correction ต้องยืนยันนโยบายแยก ไม่สร้าง transition เอง

## 7. Class Discovery & Age Validation
- แสดงคลาส OPEN ที่ยังไม่เริ่มเรียน พร้อมวันเวลา ประเภทคลาส ช่วงอายุ ผู้สอน สถานที่ และ availableSeats = maxCapacity - bookedCount
- FULL เป็นสถานะคำนวณ ไม่เก็บซ้ำ; คลาสเต็มยังแสดงได้แต่ปิดปุ่มจอง
- กรองตามวัน ช่วงอายุ ประเภทคลาส และเด็กที่เลือก; แสดงเหตุผลหากเด็กไม่ผ่านเกณฑ์ เช่น อายุไม่ตรง จองแล้ว หรือ inactive
- ใช้ dateOfBirth แบบ YYYY-MM-DD จาก Module 03; ไม่ใช้ age ที่กรอกไว้หรืออายุ ณ วันจองแทนอายุ ณ วันเรียน
- ตรวจข้อมูลอีกครั้งใน transaction; UI preview ไม่ใช่การล็อกที่นั่งหรือรับประกันสิทธิ์
- เสนอเตือนเมื่อเด็กมีคลาสเวลาทับซ้อน; การบังคับห้ามจองทับซ้อนต้องได้รับอนุมัติและมีกลไก concurrency ที่ Rules รองรับ

## 8. Multi-Child Selection UX
1. Parent เลือกคลาสและเปิดหน้ารายชื่อเด็กในบัญชี
2. แสดงเด็กที่มีสิทธิ์ก่อน พร้อม Search ชื่อ/ชื่อเล่น Filter อายุ/สถานะ และจำนวนที่เลือก
3. Select All Eligible เลือกเด็กที่มีสิทธิ์ทั้งหมดในขอบเขตข้อมูลที่โหลดครบ; Select Filtered เลือกเฉพาะผลค้นหา; แยกคำสั่งชัดเจน ไม่เลือกเด็กที่ disabled
4. รองรับ 1, 15, 30, 50+ คน ไม่มีเพดานบัญชี 30; ใช้ pagination หรือ virtual list ตามความเหมาะสม เก็บ selection ด้วย Set ของ childId ข้ามหน้า
5. Sticky summary แสดงจำนวนเด็ก เครดิตที่ต้องใช้ เครดิตที่ใช้ได้กับคลาสนี้ และที่นั่งว่าง
6. Preview รายชื่อและ allocation ตาม FEFO พร้อมคำเตือนว่ายอดอาจเปลี่ยนก่อน commit
7. Confirm Booking; หากไม่พอให้ผู้ใช้ปรับการเลือกเอง ไม่ตัดบางคนอัตโนมัติ
8. แสดงผลสำเร็จและรายการจองหลัง server commit เท่านั้น

## 9. Credit Eligibility & FEFO
ใช้ pure utilities จาก Module 04; basket ต้องเป็นของ parentId เดียวกัน ACTIVE ไม่ reversed มี availableCredits > 0 และ validFrom <= เวลาจอง < expiresAt รวมทั้งวันเริ่มคลาสอยู่ในช่วงอายุคอร์สตามนโยบายเสนอเดิม

จัดเรียง basket ตาม expiresAt, วันที่ซื้อ, basketId; จัดสรรหนึ่งเครดิตต่อ childId โดยลำดับเด็ก deterministic; เก็บ allocation จริงราย booking เพื่อคืนสิทธิ์ได้ถูกต้อง

ตัวอย่าง: A เหลือ 4, B เหลือ 12, C เหลือ 20 แต่ใช้คลาสนี้ไม่ได้; จอง 15 คน ใช้ A=4 B=11 หากที่นั่งเหลือ 15 ขึ้นไป; หากเหลือ 14 ที่นั่งหรือเครดิตที่ใช้ได้เพียง 14 ต้องปฏิเสธทั้งกลุ่ม

สมการทุก basket:
```
purchasedCredits = availableCredits + reservedCredits + consumedCredits + expiredCredits + revokedCredits
```

## 10. Atomic Booking Transaction
1. สร้าง operationId คงที่ต่อการยืนยันหนึ่งครั้ง; deduplicate childIds และ reject input ที่ซ้ำหรือว่าง
2. โหลด candidate basket IDs ตาม query ที่ได้รับอนุญาต; การ query นอก transaction ไม่ใช่หลักฐานยอดล่าสุดหรือความครบถ้วนของ FEFO
3. ใช้ runTransaction อ่าน operation, parent, class, children, active booking keys และ basket documents ที่จำเป็นทั้งหมดก่อนเขียน
4. หาก operation เดิมสำเร็จแล้วและ payload ตรงกัน คืนผลเดิม; หาก payload ต่างให้ reject conflict
5. ตรวจ role, parent status, ownership, อายุ, class OPEN, เวลา, duplicate, capacity, basket eligibility และยอดล่าสุด
6. คำนวณ allocation และ assert ทุก invariant; availableSeats >= จำนวนเด็ก และ eligibleCredits >= จำนวนเด็ก
7. เขียน booking รายเด็ก, active keys, group reference (ถ้ามี), basket updates แบบรวม delta ต่อ basket, class bookedCount, ledger, audit และ operation record ใน commit เดียว
8. เมื่อ transaction retry ต้องคำนวณใหม่จาก snapshot ล่าสุด ห้ามสร้าง side effect หรือ operationId ใหม่ใน callback
9. หาก conflict/timeout ให้ตรวจ operation record ก่อน retry; หากไม่สำเร็จไม่มีการตัดเครดิตหรือที่นั่งบางส่วน

FEFO แบบเคร่งครัดต้องมีวิธีตรวจ candidate set ที่ครบถ้วนและป้องกันการซื้อ basket ใหม่พร้อมกัน เช่น version/index ของตะกร้าที่ Rules รองรับ; หากทำไม่ได้ให้รายงานข้อจำกัด ไม่อ้างว่ารับประกัน FEFO ทุกกรณี

## 11. Security & Transaction Limits
- Firestore client transaction ป้องกัน lost updates แต่ไม่รับประกันความปลอดภัยจาก malicious client; Rules ต้องตรวจ booking, ownership, capacity, bucket delta, allocation, ledger และ operation ที่สัมพันธ์กัน
- ตรวจ document access-call limits ของ Rules, write count, request size และ transaction timeout ด้วย Emulator และสภาพแวดล้อมจริงที่ได้รับอนุญาต
- ห้ามสมมติว่าการจอง 30 หรือ 50 คนผ่านได้เพียงเพราะ UI รองรับ; ทดสอบ worst-case หลาย basket และหลาย ledger entries
- หากเกินขีดจำกัด ให้ปฏิเสธทั้งกลุ่มก่อน commit และแสดงเหตุผล; ห้ามแบ่งธุรกรรมโดยทำลาย All or Nothing; รายงาน Blocker หากไม่สามารถรองรับขนาดกลุ่มตามเป้าหมาย
- ห้ามแก้ Rules, เปิด Billing หรือใช้ trusted backend ที่ไม่ได้รับอนุมัติเพื่อหลบข้อจำกัด

## 12. Cancellation & Refund
- Parent เลือกยกเลิกรายเด็กหรือหลายคนในคลาสเดียวกันก่อนเริ่มเรียน; แสดงรายชื่อ เครดิตที่จะคืน และผลวันหมดอายุ
- ข้อเสนอ: การยกเลิกหลายคนใช้ All or Nothing ภายในคำขอเดียว
- Transaction อ่าน booking, class, basket allocation, active key, operation และข้อมูลสิทธิ์; ตรวจ BOOKED และเวลาอีกครั้ง
- คืน reserved ไป available หาก basket ยังไม่หมดอายุ มิฉะนั้นไป expired; คืน basket เดิม ไม่จัดสรร FEFO ใหม่
- ลด bookedCount ตามจำนวน booking ที่ยกเลิกสำเร็จ; ไม่ต่ำกว่า 0; เปลี่ยนสถานะ CANCELLED และปลด active key พร้อม ledger RELEASE_VALID/RELEASE_EXPIRED, audit และ operation
- Retry ไม่คืนเครดิตหรือที่นั่งซ้ำ; การยกเลิกแข่งกับ check-in ต้องมีเพียง transition ที่ถูกต้องหนึ่งรายการสำเร็จ
- ไม่มีการคืนเงินจริงจากการยกเลิกคลาส; เป็นการคืนสิทธิ์เครดิตเท่านั้น

## 13. Admin Class Cancellation
- คลาสไม่มี booking ใช้ cancelEmptyClass จาก Module 03
- คลาสที่มี booking ต้องมี preview ผลกระทบและยืนยันโดย Admin; ปิดรับการจองก่อนเริ่ม workflow ตาม state ที่ Rules รองรับ
- เสนอให้ยกเลิกคลาสก่อนเริ่มเรียนและคืนทุก BOOKED allocation ตามเงื่อนไขวันหมดอายุเดิม โดย commit สถานะคลาสและ booking/seat/basket/ledger/audit พร้อมกันเมื่ออยู่ในขีดจำกัด
- หากขนาดรายการเกิน transaction limits ให้ Blocked; ห้ามทำ partial refund แล้วแสดงว่าคลาสยกเลิกครบ ห้ามสร้าง batch workflow ที่ไม่มีนโยบาย recovery และการอนุมัติ
- คลาสที่เริ่มแล้วหรือมี terminal booking ต้องใช้ workflow เฉพาะที่ได้รับอนุมัติ ไม่แก้ประวัติเดิม
- แสดงสถานะในหน้าจอผู้ปกครองจากฐานข้อมูลเดียวกัน ไม่รับประกัน push notification ภายนอก

## 14. Real-time Sync & Error Handling
- ใช้ onSnapshot สำหรับคลาสที่กำลังดู ตะกร้าของบัญชี และรายการจองที่จำเป็น; query แบบ bounded และ unsubscribe เมื่อเปลี่ยนหน้า/logout
- Admin/Parent ใช้ข้อมูล class/bookings/baskets เดียวกัน; แสดง pending, offline, cache และ last synced
- ไม่อนุญาตจอง/ยกเลิกแบบ offline; ไม่แสดง success จาก optimistic UI ก่อน server commit
- Error codes เสนอ: AGE_INELIGIBLE, CHILD_INACTIVE, DUPLICATE_BOOKING, CLASS_CLOSED, CAPACITY_INSUFFICIENT, CREDIT_INSUFFICIENT, CREDIT_EXPIRED, PERMISSION_DENIED, CONFLICT, OFFLINE, TRANSACTION_LIMIT
- แสดงข้อความภาษาไทยและทางเลือกที่ทำได้ เช่น เลือกเด็กน้อยลงหรือเลือกคลาสอื่น; ไม่เปิดเผยข้อมูลบัญชีอื่น

## 15. UI/UX & Routes
ใช้ Soft UI / Claymorphism จาก Module 01: Mint #428D78, Dark Mint #24594B, Soft Mint #D4EDE3, Blue #DCE8F8, Peach #FCE5D1, Lavender #EBE3F6, Background #F5F9F8; Noto Sans Thai หรือ Kanit; touch target >=44 px

| Route | Screen |
|---|---|
| /parent/classes | Calendar / Class list |
| /parent/classes/:classId | Class detail / Child selector (เสนอ) |
| /parent/bookings | Upcoming / History / Cancel |
| /admin/classes | Class management / capacity |
| /admin/bookings | Booking list / filters / details |
| /admin/attendance/:classId | ส่งต่อ Roster Module 06 |

รองรับ viewport 360, 390, 768, 1024, 1440 px; Mobile ใช้ Bottom Sheet และ Sticky Booking Summary; Desktop ใช้สองคอลัมน์; Loading, Empty, Error, Offline, Permission Denied; keyboard focus และ accessible labels; fixture ต้องติดป้ายชัดเจน

## 16. File Structure & Interfaces
```text
src/
  pages/parent/ClassListPage.tsx
  pages/parent/ClassBookingPage.tsx
  pages/parent/MyBookingsPage.tsx
  pages/admin/BookingsPage.tsx
  components/booking/ChildSelector.tsx
  components/booking/BookingSummary.tsx
  components/booking/BookingConfirmation.tsx
  components/booking/CancellationDialog.tsx
  services/bookingService.ts
  services/classService.ts
  hooks/useClassAvailability.ts
  hooks/useBookings.ts
  utils/bookingValidation.ts
  types/booking.ts
  tests/booking/
```
- bookingService: previewBooking(input), confirmBooking(input, operationId), cancelBookings(input, operationId), listBookings(filters), subscribeBookings(query)
- classService: reuse Module 03; cancelClassWithBookings(input, operationId) เฉพาะเมื่อได้รับอนุมัติและ Rules รองรับ
- reuse ageCalculator, creditAllocation, creditMath, expiryCalculator และ transaction-internal transitions จาก Module 03/04
- UI ไม่เขียน basket, bookedCount หรือ booking status โดยตรง; ไม่มี generic mutation ที่ข้าม workflow

## 17. Acceptance Criteria & Tests
| ID | Test | Expected result |
|---|---|---|
| AC01 | จองเด็ก 1 คน | booking + seat + reserved ถูกต้อง |
| AC02 | จอง 15 คน เครดิต/ที่นั่งพอ | สำเร็จทั้ง 15 |
| AC03 | เครดิตไม่พอหนึ่งครั้ง | ไม่ commit ทั้งกลุ่ม |
| AC04 | ที่นั่งไม่พอหนึ่งที่ | ไม่ commit ทั้งกลุ่ม |
| AC05 | เลือกเด็กอายุไม่ตรง | ปฏิเสธทั้งกลุ่ม |
| AC06 | วันเกิดตรงวันเรียน | คำนวณอายุเต็มปีถูกต้อง |
| AC07 | เด็ก inactive | ปฏิเสธ |
| AC08 | เด็กบัญชีอื่นผ่าน SDK | Rules ปฏิเสธ |
| AC09 | childId ซ้ำในคำขอ | ปฏิเสธ |
| AC10 | จองเด็กคนเดิมซ้ำ | ไม่เกิด active booking ซ้ำ |
| AC11 | สองเครื่องจองเด็กคนเดียวพร้อมกัน | สำเร็จเพียงหนึ่ง |
| AC12 | สองบัญชีแย่งที่นั่งสุดท้าย | ไม่เกิน capacity |
| AC13 | บัญชีเดียวจองสองคลาสพร้อมกัน | เครดิตไม่ติดลบ |
| AC14 | FEFO ข้ามหลาย basket | allocation ถูกต้อง |
| AC15 | SPECIFIC_CLASSES ไม่ตรง | ไม่ใช้ basket นั้น |
| AC16 | คอร์สหมดอายุ ณ เวลาจอง | ปฏิเสธ |
| AC17 | วันเรียนตรง expiresAt | ปฏิเสธตามนโยบายเสนอ |
| AC18 | คลาส CLOSED/FULL/CANCELLED | ไม่จอง |
| AC19 | ถึงเวลาเริ่มคลาส | ไม่เปิดจอง |
| AC20 | double click/retry operationId | ไม่สร้าง booking ซ้ำ |
| AC21 | operationId เดิม payload ต่าง | conflict |
| AC22 | transaction failure | ไม่มี partial booking/credit/seat |
| AC23 | ยกเลิกก่อนเริ่ม | คืนเครดิตต้นทางและที่นั่ง |
| AC24 | ยกเลิกเมื่อ basket หมดอายุ | คืนไป expired |
| AC25 | ยกเลิกซ้ำ | ไม่คืนซ้ำ |
| AC26 | ยกเลิกแล้วจองใหม่ | ประวัติเดิมยังอยู่ |
| AC27 | ยกเลิกแข่งกับ check-in | transition เดียวสำเร็จ (integration M06) |
| AC28 | Admin ยกเลิกคลาสที่มี booking | คืนสิทธิ์ครบหรือไม่ commit |
| AC29 | Parent แก้ bookedCount/credit ผ่าน SDK | Rules ปฏิเสธ |
| AC30 | Search/Filter/Select All 1/30/50+ คน | selection ถูกต้อง |
| AC31 | จองกลุ่ม 30/50 คน หลาย basket | ทดสอบ limits จริง; ไม่ partial commit |
| AC32 | offline/timeout | ไม่แจ้งสำเร็จก่อน commit |
| AC33 | Admin/Parent sync | ยอดตรงกันหลัง server sync |
| AC34 | ledger/basket/seat reconciliation | สมดุล ไม่มีค่าติดลบ |
| AC35 | responsive/keyboard | ผ่าน viewport ที่กำหนด |
| AC36 | build/lint/test/Rules checksum | ผ่านจริง ไม่มี secret หรือการแก้ Rules |

ใช้ Vitest สำหรับ pure validation/FEFO/age boundaries; Emulator สำหรับ security, concurrency, atomicity, idempotency และ worst-case group size; ทดสอบ direct SDK calls ที่ข้าม UI; รายงานผลจริง PASS/FAIL/BLOCKED/NOT RUN ห้ามอ้างว่าผ่านก่อนรัน

## 18. Deliverables & Handoff
ส่ง source code, data dictionary, state machine, Security Compatibility Matrix, transaction write-set และ limits report, UI screenshots, README, test report, reconciliation report, Blocker และ checksum Rules ก่อน/หลังเมื่อมีไฟล์จริง

ส่งต่อ Module 06 — Attendance, Reporting & Audit Log โดยใช้ bookingId, parentId, childId, classId, allocation และสถานะ BOOKED/CANCELLED ที่คงที่; Module 06 เปลี่ยน BOOKED เป็น COMPLETED หรือ ABSENT_PENDING และ resolve ตามเงื่อนไขเดิม ห้ามตัด available ซ้ำ

## 19. Prompt สำหรับ AI Coding Agent
พัฒนาเฉพาะ Blueprint Module 05 ต่อจาก Module 01–04 และตรวจความเข้ากันได้กับ Module 06 ที่จัดทำแล้ว ตรวจ source code และ firestore.rules ต้นฉบับก่อน integration ห้ามแก้ Rules ห้ามเปิด Billing สร้าง age-based class discovery, multi-child selector, booking preview, atomic reservation, FEFO allocation, cancellation และ real-time booking history ตาม Blueprint ใช้ตะกร้าและ ledger เดิม ทดสอบ AC01–AC36 โดยเฉพาะ concurrent booking และกลุ่ม 30+ คน หาก Rules หรือ transaction limits ไม่รองรับ ให้รายงาน Blocker และหยุด production integration ห้ามแบ่ง commit หรือสร้างผลสำเร็จจำลองเป็นข้อมูลจริง ส่งมอบและรออนุมัติก่อน integration Module 06

## 20. Assumptions & Limitations
- ยังไม่ได้รับ firestore.rules ต้นฉบับหรือ source code จริง จึงไม่ยืนยัน schema, security, transaction limits หรือความแม่นยำ 100%; เอกสารนี้เป็น Blueprint ไม่ใช่ระบบที่ผ่านการทดสอบ
- เสนอ active booking key, group reference, ลำดับจัดสรร deterministic, การยกเลิกกลุ่มแบบ All or Nothing, การเตือนคลาสซ้อน, route เพิ่มเติม และ workflow ยกเลิกคลาสโดย Admin; ต้องตรวจรับก่อน production
- cancellation=always ยึดการตีความจาก Module ก่อนหน้าว่ายกเลิกก่อนเริ่มได้เสมอ ส่วนหลังเริ่มยังต้องยืนยัน; การขาดเรียนให้ Admin พิจารณา การใช้เครดิต configurable และการเปิดบัญชีโดย Admin คงเดิม
- ยังไม่ได้ตรวจโควตาปัจจุบัน Firebase/Netlify; รองรับ UI 30+ คนไม่ได้แปลว่า Rules และ transaction รองรับทุกขนาดกลุ่ม ต้องพิสูจน์ก่อน Deploy
