# Blueprint Module 04 — Payment & Credit Management Engine
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Goal & Scope
พัฒนาระบบรับชำระเงินโดย Admin และตะกร้าเครดิตกลางของผู้ปกครอง ต่อจาก Module 01–03 รองรับเด็ก 1–30+ คนต่อบัญชี ซื้อหลายแพ็กเกจและหลายรอบบิล แสดงยอดพร้อมใช้ จองไว้ ใช้แล้ว และหมดอายุจากฐานข้อมูลเดียวกันทั้งสองบทบาท โดยไม่ตัดเครดิตซ้ำ

Module 04 รับผิดชอบการรับชำระเงิน เติมเครดิต ตรวจวันหมดอายุ ประวัติธุรกรรม และ service contract สำหรับ Module 05/06 เท่านั้น ยังไม่เปิดการจองหรือเช็คชื่อจริง

## 2. Mandatory Prerequisites
- Module 01–03 ผ่านการตรวจรับ และมี parentId, courseId, classTypeId ที่คงที่
- ตรวจ firestore.rules ต้นฉบับและจัดทำ Compatibility Matrix สำหรับทุก operation รวม transaction และการตรวจ getAfter หากจำเป็น ห้ามแก้ไข Rules หรือสร้างทดแทน
- หาก Rules ไม่สามารถบังคับความถูกต้องและสิทธิ์ของธุรกรรมได้ ให้หยุด integration ที่เกี่ยวข้องและรายงาน Blocker ห้ามใช้ client validation เป็นตัวทดแทน Security Rules
- React + Vite + TypeScript, Tailwind CSS, Firebase modular SDK, Vitest, Firebase Emulator Suite; Firebase Spark, GitHub และ Netlify Free เท่านั้น ห้ามเปิด Billing, Blaze, Cloud Functions ที่ต้องเปิด Billing หรือบริการชำระเงินภายนอกที่เสียเงิน
- ใช้ภาษาไทย เขตเวลา Asia/Bangkok; serverTimestamp สำหรับเวลาบันทึก; ห้ามฝัง private key หรือใช้ Admin SDK ใน browser

## 3. Business Rules
- Admin รับชำระเงินนอกระบบและบันทึกยอดจริง ผู้ปกครองไม่ต้องอัปโหลดสลิป ไม่มี payment gateway
- หนึ่งเครดิตต่อเด็กหนึ่งคนต่อคลาส ใช้ตะกร้ากลางของบัญชี ไม่แยกเครดิตเป็นกรรมสิทธิ์รายเด็ก
- การใช้เครดิต configurable ตามแพ็กเกจ ALL_CLASSES หรือ SPECIFIC_CLASSES; เก็บ snapshot เงื่อนไขเมื่อซื้อ ไม่เปลี่ยนสิทธิ์ย้อนหลังเมื่อแก้แพ็กเกจ
- การยกเลิก always: ตามรายละเอียดที่ใช้ใน Blueprint ก่อนหน้า ผู้ปกครองยกเลิกก่อนเริ่มคลาสได้โดยคืนเครดิตไปยังตะกร้าต้นทาง; กรณีหลังเริ่มคลาสต้องยืนยันนโยบายเพิ่มเติมก่อน implement
- การขาดเรียน admin: Admin ตัดสินใจคืนหรือไม่คืนเครดิตเป็นรายบุคคล ไม่คืนอัตโนมัติ
- จองกลุ่ม All or Nothing; ตัดจากยอดพร้อมใช้เมื่อจองโดยย้ายเป็น reserved; เช็คชื่อย้าย reserved เป็น consumed ไม่ตัดยอดพร้อมใช้ซ้ำ
- FEFO (First Expired, First Out): ใช้ตะกร้าที่หมดอายุก่อนในกลุ่มที่มีสิทธิ์เท่านั้น; หากวันหมดอายุเท่ากันเรียงวันที่ซื้อและ basketId

## 4. Permission Matrix
| Operation | Admin active | Parent active | Unauthorized / Suspended |
|---|---|---|---|
| บันทึกรับชำระ/เติมเครดิต | ได้ตาม Rules | ไม่ได้ | ไม่ได้ |
| อ่าน payment / basket / ledger | ได้ตาม Rules | เฉพาะบัญชีตนเอง | ไม่ได้ |
| แก้ยอดเครดิตโดยตรง | ไม่ได้ผ่านฟอร์มทั่วไป | ไม่ได้ | ไม่ได้ |
| ยกเลิกรายการรับเงินผิด | ผ่าน reversal ที่ตรวจสอบได้ | ไม่ได้ | ไม่ได้ |
| Reserve / Release / Consume | ผ่าน workflow Module 05/06 เท่านั้น | จอง/ยกเลิกผ่าน Module 05 เท่านั้น | ไม่ได้ |
| แก้หรือลบประวัติ ledger | ไม่ได้ | ไม่ได้ | ไม่ได้ |

สิทธิ์จริงต้องบังคับด้วย Rules; หาก Rules ไม่รองรับ matrix นี้ให้รายงานข้อขัดแย้ง ไม่แก้ Rules เอง

## 5. Proposed Data Contract
ชื่อ collection และ field เป็นข้อเสนอ ต้องปรับให้ตรง firestore.rules เดิมก่อนใช้งานจริง

### payments/{paymentId}
parentId, courseId, basketId, courseSnapshot, amountSatang, currency=THB, paymentMethod, paymentReference (optional), paidAt, recordedAt, recordedBy, status=CONFIRMED|REVERSED, operationId, reversalReason (optional)

### creditBaskets/{basketId}
parentId, paymentId, courseId, courseSnapshot, purchasedCredits, availableCredits, reservedCredits, consumedCredits, expiredCredits, revokedCredits, validFrom, expiresAt, status=ACTIVE|REVERSED, createdAt, updatedAt

courseSnapshot: courseName, creditAmount, priceSatang, validityDays, accessType, allowedClassTypeIds; เก็บค่าตามวันที่ซื้อ ไม่ดึงเงื่อนไขจาก course ปัจจุบันเพื่อคำนวณสิทธิ์ย้อนหลัง

### creditLedger/{entryId}
operationId, parentId, basketId, paymentId (optional), bookingId (optional), childId (optional), eventType, quantity, deltaAvailable, deltaReserved, deltaConsumed, deltaExpired, deltaRevoked, actorUid, reasonCode, createdAt

### operations/{operationId}
actorUid, parentId, operationType, payloadFingerprint, resultIds, createdAt; ใช้ป้องกัน retry ซ้ำ หาก Rules รองรับ โดย ID ต้องไม่ชนข้ามบัญชี และห้ามเชื่อ fingerprint ที่ client ส่งมาโดยไม่ตรวจสอบข้อมูลจริง

### auditLogs/{logId}
actorUid, actorRole, action, entityType, entityId, operationId, reason, createdAt; ใช้ contract จาก Module 03

## 6. Credit Accounting & Invariants
ทุก bucket เป็นจำนวนเต็มไม่ติดลบ และทุก basket ต้องสมดุลเสมอ:

```text
purchasedCredits = availableCredits + reservedCredits + consumedCredits + expiredCredits + revokedCredits
```

ยอดพร้อมใช้จริง ณ เวลาปัจจุบัน = ผลรวม availableCredits ของตะกร้าที่ไม่ถูก reverse และอยู่ในช่วง validFrom <= now < expiresAt; หากเลือกคลาสต้องกรองสิทธิ์ประเภทคลาสและวันเรียนด้วย

แยกยอดพร้อมใช้ทั่วไปจากยอดที่ใช้ได้กับคลาสที่เลือก ไม่รวม reserved เป็นเครดิตพร้อมใช้ และไม่ใช้ยอดเงินเป็นตัวแทนจำนวนเครดิต

| Event | Available | Reserved | Consumed | Expired | Revoked |
|---|---:|---:|---:|---:|---:|
| PURCHASE n | +n | 0 | 0 | 0 | 0 |
| RESERVE n | -n | +n | 0 | 0 | 0 |
| CHECK_IN n | 0 | -n | +n | 0 | 0 |
| RELEASE_VALID n | +n | -n | 0 | 0 | 0 |
| RELEASE_EXPIRED n | 0 | -n | 0 | +n | 0 |
| NO_SHOW_FORFEIT n | 0 | -n | +n | 0 | 0 |
| EXPIRE n | -n | 0 | 0 | +n | 0 |
| REVERSE_UNUSED n | -n | 0 | 0 | 0 | +n |

ตัวอย่างซื้อ 20 ครั้ง จอง 5 ครั้ง: available=15, reserved=5; มาเรียน 3: available=15, reserved=2, consumed=3; ยกเลิกก่อนหมดอายุ 2: available=17, reserved=0, consumed=3

## 7. Payment & Top-up Workflow
1. Admin เลือกผู้ปกครองที่ active และ Course ที่ active
2. แสดงชื่อแพ็กเกจ จำนวนเครดิต ราคา ระยะเวลา และประเภทคลาสที่ใช้ได้
3. กรอกวันที่ชำระจริง วิธีชำระ (เงินสด/โอน/อื่น ๆ) จำนวนเงินที่รับ และเลขอ้างอิงถ้ามี; ไม่เก็บเลขบัตรหรือข้อมูลบัญชีธนาคารที่ไม่จำเป็น
4. ตรวจจำนวนเงินเป็นจำนวนเต็มสตางค์ ไม่ติดลบ; หากไม่ตรงราคาให้แจ้งเตือนและต้องระบุเหตุผลตามนโยบายส่วนลดที่ Admin ได้รับอนุญาต (หากยังไม่ยืนยันนโยบาย ให้ปฏิเสธยอดไม่ตรงราคา)
5. Preview แสดงเครดิตที่จะเพิ่มและวันหมดอายุ; ยืนยันด้วย Confirmation Dialog
6. สร้าง operationId หนึ่งครั้งต่อเจตนาทำรายการ เก็บไว้สำหรับ retry เดิม; ตรวจซ้ำก่อนเขียน
7. ใช้ runTransaction อ่าน parent, course และ operation record ก่อนเขียน; ตรวจสถานะและ snapshot ล่าสุด
8. สร้าง payment, basket, PURCHASE ledger, audit และ operation record ใน atomic commit เดียว ตามที่ Rules รองรับ
9. แสดงสำเร็จเมื่อ server commit เท่านั้น; หาก timeout ให้ตรวจ operationId ก่อน retry ห้ามสร้าง ID ใหม่โดยอัตโนมัติ
10. ซื้อเพิ่มสร้าง basket ใหม่ทุกครั้ง ไม่รวมยอดจนสูญเสียวันหมดอายุหรือเงื่อนไขแพ็กเกจเดิม

## 8. Expiry & FEFO Engine
- ข้อเสนอเริ่มต้น: validFrom เป็นวันชำระเงินตามเวลาไทย; expiresAt เป็นเวลา 00:00 ของวันถัดจากวันสุดท้ายที่ใช้ได้ โดย validityDays นับรวมวันเริ่มต้น เช่น ซื้อ 1 ม.ค. อายุ 30 วัน ใช้ได้ถึง 30 ม.ค. และหมดอายุ 31 ม.ค. 00:00
- ใช้ช่วงเวลาแบบ exclusive end; คำนวณวันที่ปฏิทินไทยอย่างถูกต้อง ไม่บวกชั่วโมงแบบคลุมเครือ
- ข้อเสนอ: คลาสต้องเริ่มก่อน expiresAt และไม่ก่อน validFrom; ตรวจทั้งเวลาจองและเวลาเริ่มเรียน
- Spark ไม่ต้องมี scheduled function: แสดง effective balance โดยไม่นับเครดิตหมดอายุทันทีที่เวลาผ่าน และ reconcile available -> expired ใน transaction ที่ได้รับอนุญาตเมื่อมีการทำรายการหรือ Admin สั่งตรวจยอด
- UI แสดงยอดหมดอายุที่ยังไม่ reconcile เป็น derived value แยกจากยอด persisted; ห้ามนับซ้ำ และห้ามอ้างว่ามี background job ทำงานอัตโนมัติ
- ใช้เวลาจาก server/request.time ในการบังคับสิทธิ์จริงตาม Rules; client clock ใช้แสดงผลเท่านั้น หาก Rules ไม่รองรับให้ Blocked
- reserved ที่ยังมี booking ไม่ถูก expire แบบเหมา; เมื่อยกเลิกหลังหมดอายุให้ย้ายไป expired ไม่สร้างสิทธิ์ใหม่; การเช็คชื่อที่ถูกต้องย้าย reserved ไป consumed
- FEFO เลือกเฉพาะ basket ของ parentId เดียวกัน ที่ active มี available > 0 และอนุญาต classTypeId; จัดสรรข้ามหลาย basket ได้ พร้อมเก็บ allocation ต่อเด็ก/booking

ตัวอย่าง: Basket A เหลือ 4 หมดอายุก่อน, B เหลือ 8 หมดอายุทีหลัง, C เหลือ 20 แต่ไม่อนุญาตคลาสนี้; จอง 10 คนต้องใช้ A=4, B=6, C=0; หากจอง 13 คนต้องปฏิเสธทั้งหมด

## 9. Reversal & Correction
- ห้ามแก้ payment amount หรือ purchasedCredits หลังยืนยันโดยตรง ห้ามลบ ledger
- ข้อเสนอ: reverse ได้เฉพาะ basket ที่ยังไม่เคยใช้/จอง/หมดอายุ และไม่มีรายการค้าง โดยตรวจทุก bucket และประวัติที่จำเป็นใน transaction
- ย้าย available ทั้งหมดไป revoked, เปลี่ยน payment/basket เป็น REVERSED, บันทึกเหตุผลและ ledger/audit; ป้องกัน reverse ซ้ำ
- หากมีการใช้หรือหมดอายุแล้ว ให้ Blocked และส่งให้ Admin ตรวจสอบตามนโยบายที่ต้องยืนยันเพิ่มเติม ห้ามปรับยอดติดลบหรือสร้างเครดิตชดเชยเอง
- การ reverse ในระบบไม่ใช่การโอนเงินคืนจริง ให้ Admin จัดการเงินนอกระบบและบันทึกตามนโยบายที่อนุมัติ

## 10. Atomic Transaction & Security Design
- อ่านเอกสารทั้งหมดที่ต้องใช้ก่อนเขียน; transaction callback อาจรันซ้ำ ห้ามส่ง toast, สร้าง side effect หรือเปลี่ยน operationId ภายใน callback
- ทุก mutation ต้องตรวจ ownership, role, status, integer invariants, allowed transitions, operation uniqueness และ references ที่เกี่ยวข้อง
- Firestore transaction ช่วยป้องกัน concurrent lost updates แต่ไม่ป้องกัน malicious client โดยลำพัง; Rules ต้องตรวจความสัมพันธ์ของ payment/basket/ledger และการเปลี่ยน bucket ที่สำคัญ
- ตรวจข้อจำกัดจำนวน document writes, request size และ Security Rules document access calls สำหรับการจองกลุ่ม 30+ คนใน Module 05; ห้ามแบ่ง commit จนสูญเสีย All or Nothing; หากเกินขีดจำกัดให้ปฏิเสธทั้งรายการและรายงาน Blocker
- ห้ามใช้ increment อย่างเดียวโดยไม่ตรวจยอดล่าสุด; ห้ามใช้ localStorage หรือยอดใน UI เป็นแหล่งข้อมูลเครดิต
- Ledger เป็น append-only ตาม Rules; การแก้ไขต้องผ่าน compensating event; หาก Rules ไม่รับรองความครบถ้วนของ ledger ให้ระบุข้อจำกัดและไม่เปิด production

## 11. Real-time Sync & Reconciliation
- Admin และ Parent อ่าน creditBaskets จากแหล่งเดียวกันด้วย query ตามสิทธิ์; ใช้ pure function เดียวสำหรับคำนวณยอดและ group by courseId
- ใช้ onSnapshot เฉพาะบัญชีที่กำลังดู; ยกเลิก listener เมื่อเปลี่ยนบัญชี/หน้า/logout; ledger และ payment history ใช้ cursor pagination
- แสดงยอดแยกตาม Course และรอบซื้อ รวมวันหมดอายุและประเภทคลาส; แสดง last synced และสถานะ pending/cache/offline
- เมื่อ offline ห้ามยืนยันการเติมเครดิตหรือธุรกรรมใหม่; ยอด cache ต้องติดป้ายว่าอาจไม่ล่าสุด
- ใช้ metadata ของ snapshot แยก pending writes และ cache; ไม่รับประกันว่าทุกอุปกรณ์เห็นข้อมูลในเวลาเดียวกัน แต่ยอดที่ยืนยันจากฐานข้อมูลเดียวกันต้องสอดคล้องเมื่อ sync สำเร็จ
- ตรวจ reconciliation: sum ledger deltas เทียบ bucket ปัจจุบัน; PURCHASE total เทียบ purchasedCredits; รายการไม่ตรงให้แจ้ง Admin และหยุด mutation ที่เกี่ยวข้อง ห้าม auto-fix โดยไม่มีหลักฐาน
- ตรวจโควตา Spark ก่อนใช้งานจริง; ไม่โหลด ledger ทั้งระบบทุกครั้งที่เปิด Dashboard

## 12. UI/UX & Routes
ใช้ Design System Module 01: Mint #428D78, Dark Mint #24594B, Soft Mint #D4EDE3, Blue #DCE8F8, Peach #FCE5D1, Lavender #EBE3F6, Background #F5F9F8; Noto Sans Thai หรือ Kanit; touch target >=44 px

| Route | Screen |
|---|---|
| /admin/payments | รับชำระเงินและประวัติ |
| /admin/parents/:parentId | แท็บตะกร้าเครดิตและธุรกรรม |
| /admin/credits | ค้นหาตะกร้าและตรวจยอด (route เพิ่มเติม) |
| /parent/credits | ตะกร้าคอร์สของฉัน |
| /parent/transactions | ประวัติเครดิตของฉัน |

Admin: Search Parent, Course Selector, Payment Form, Preview, Confirm, Receipt Detail, Reversal Dialog, Reconciliation Alert

Parent: KPI พร้อมใช้/จองไว้/ใช้แล้ว/หมดอายุ, Course Cards, expandable purchase lots, progress bar, วันหมดอายุ, ป้ายประเภทคลาส, transaction timeline; ไม่แสดงปุ่มเติมเครดิตเอง

ตัวอย่าง UI: ซื้อ 20 ครั้ง เหลือพร้อมใช้ 18 / 20 ครั้ง จองไว้ 1 ใช้แล้ว 1; แจ้งเตือนใกล้หมดอายุ 7 วัน (ค่าเสนอปรับได้); รองรับ viewport 360, 390, 768, 1024, 1440 px; loading/empty/error/offline/permission denied; fixture ต้องติดป้ายชัดเจน

## 13. File Structure & Interfaces
```text
src/
  pages/admin/PaymentsPage.tsx
  pages/admin/CreditsPage.tsx
  pages/parent/CreditsPage.tsx
  pages/parent/TransactionsPage.tsx
  components/credits/CreditBasketCard.tsx
  components/credits/CreditSummary.tsx
  components/credits/CreditLedgerTable.tsx
  components/payments/PaymentForm.tsx
  components/payments/PaymentPreview.tsx
  services/paymentService.ts
  services/creditService.ts
  services/auditService.ts
  hooks/useCreditBaskets.ts
  utils/creditMath.ts
  utils/creditAllocation.ts
  utils/expiryCalculator.ts
  types/credit.ts
  types/payment.ts
  tests/credits/
```
- paymentService: confirmPayment(input, operationId), reverseUnusedPayment(input, operationId), listPayments(query)
- creditService: subscribeBaskets(parentId), listLedger(query), reconcileExpiry(input), verifyBalance(parentId)
- pure utilities: assertInvariant(basket), summarizeCredits(baskets, now), isEligible(basket, classTypeId, classStart, now), allocateFEFO(baskets, quantity, context), calculateExpiry(paidAt, validityDays)
- Module 05/06 contract: reserve, release, consume, forfeit เป็น transaction-internal operations ที่ต้องรวมกับ booking/seat/attendance updates ใน commit เดียว ห้าม expose เป็น standalone client mutations; Module 04 เขียน pure transition tests ได้แต่ยังไม่เปิดใช้งานจริง

## 14. Acceptance Criteria & Tests
| ID | Test | Expected result |
|---|---|---|
| AC01 | Admin รับชำระคอร์ส 20 ครั้ง | payment/basket/ledger/audit commit ครบ |
| AC02 | ซื้อเพิ่ม 10 ครั้ง | สร้าง basket ใหม่ ยอดรวม 30 |
| AC03 | Parent เติมเครดิตผ่าน SDK | Rules ปฏิเสธ |
| AC04 | Parent อ่าน basket/ledger ผู้อื่น | Rules ปฏิเสธ |
| AC05 | เครดิต 0/ติดลบ/ทศนิยม | ปฏิเสธ |
| AC06 | จำนวนเงินผิดหรือไม่ตรงราคา | ปฏิเสธตามนโยบาย |
| AC07 | double click/retry operationId เดิม | เพิ่มเครดิตครั้งเดียว |
| AC08 | operationId เดิม payload ต่าง | ปฏิเสธ conflict |
| AC09 | transaction ล้มเหลวกลางทาง | ไม่มีเอกสารธุรกรรมค้างบางส่วน |
| AC10 | ซื้อพร้อมกันสองรายการที่ต่างกัน | ยอดรวมถูกต้องทั้งสองรายการ |
| AC11 | แก้ Course หลังซื้อ | snapshot เดิมไม่เปลี่ยน |
| AC12 | ALL_CLASSES/SPECIFIC_CLASSES | กรองสิทธิ์ถูกต้อง |
| AC13 | FEFO หลาย basket | ใช้ basket ที่หมดอายุก่อน |
| AC14 | FEFO วันหมดอายุเท่ากัน | เรียงอย่าง deterministic |
| AC15 | เครดิตไม่พอ 15 คน | allocation ปฏิเสธทั้งหมด |
| AC16 | จัดสรร 30/50 คน | pure allocation ถูกต้อง; integration ทดสอบ Module 05 |
| AC17 | ก่อน/ตรง/หลัง expiresAt | ใช้ได้เฉพาะก่อนหมดอายุ |
| AC18 | วันเรียนหลังหมดอายุ | ไม่เข้าเกณฑ์ตามนโยบายเสนอ |
| AC19 | reconcile expiry ซ้ำ | ไม่ย้ายเครดิตซ้ำ |
| AC20 | คืน reserved ก่อนหมดอายุ | available เพิ่มครั้งเดียว |
| AC21 | คืน reserved หลังหมดอายุ | expired เพิ่ม ไม่เพิ่ม available |
| AC22 | check-in ซ้ำ | ไม่ consume ซ้ำ (contract test) |
| AC23 | no-show คืน/ไม่คืน | transition ถูกต้องตาม Admin (contract test) |
| AC24 | reverse basket ที่ยังไม่ใช้ | revoked เพิ่มและประวัติครบ |
| AC25 | reverse ซ้ำหรือ basket มี booking | ปฏิเสธ |
| AC26 | Admin/Parent เปิดบัญชีเดียวกัน | ยอดตรงกันเมื่อ server sync สำเร็จ |
| AC27 | offline/timeout | ไม่แจ้งสำเร็จก่อน commit |
| AC28 | SDK พยายามแก้ ledger/ยอดโดยพลการ | Rules ปฏิเสธ |
| AC29 | ledger กับ basket ไม่สมดุล | แจ้งเตือน ไม่แก้เอง |
| AC30 | build/lint/test/responsive/checksum | ผ่านจริง ไม่มี secret หรือการแก้ Rules |

ใช้ Vitest สำหรับ pure math, boundary dates, random transition sequences และ invariant tests; Emulator สำหรับ concurrent transactions, idempotency และ direct SDK security tests; ทดสอบ reserve/release/check-in แบบ contract เท่านั้นในโมดูลนี้ และทดสอบ integration ซ้ำใน Module 05/06 ห้ามอ้างผลผ่านก่อนรันจริง

## 15. Deliverables & Handoff
ส่ง source code, data dictionary, ledger transition matrix, Security Compatibility Matrix, README, screenshots, test report, รายการ Blocker, checksum Rules ก่อน/หลังเมื่อได้รับไฟล์ และตัวอย่าง reconciliation report โดยใช้ข้อมูลสมมติ

ส่งต่อ Module 05 — Class & Multi-Child Booking Engine หลังตรวจรับ payment/credit engine และยืนยันนโยบายวันหมดอายุ/การยกเลิก โดย Module 05 ต้องรวม seat capacity, booking, per-child allocation, ledger และ basket updates ใน atomic transaction เดียว

## 16. Prompt สำหรับ AI Coding Agent
พัฒนาเฉพาะ Blueprint Module 04 ต่อจาก Module 01–03 ตรวจไฟล์และผลทดสอบเดิมก่อนเปลี่ยนโค้ด ตรวจ firestore.rules ต้นฉบับและจัดทำ Compatibility Matrix ห้ามแก้ Rules ห้ามเปิด Billing หรือใช้บริการเสียเงิน สร้าง Admin Payment & Top-up, per-purchase Credit Basket, immutable Ledger, idempotent transactions, FEFO, expiry, reversal, reconciliation และ real-time UI ทั้ง Admin/Parent ตาม Blueprint ใช้ pure transition contracts สำหรับ Module 05/06 โดยไม่เปิด booking/attendance mutations จริง ทดสอบ AC01–AC30 ตามขอบเขต รายงานผลจริงและ Blocker หาก Rules ไม่รองรับให้หยุด production integration ห้ามสร้างความสำเร็จจำลองเป็นข้อมูลจริง ส่งมอบและหยุดรออนุมัติก่อน Module 05

## 17. Assumptions & Limitations
- ยังไม่ได้รับ firestore.rules ต้นฉบับ จึงยังไม่ยืนยัน schema, authorization, atomic invariants หรือ ledger integrity; หากไม่รองรับ ต้องหยุดส่วนที่เกี่ยวข้อง ไม่แก้ Rules เอง
- วันเริ่ม/หมดอายุแบบนับวันปฏิทิน การกำหนดให้วันเรียนอยู่ในอายุคอร์ส การคืนเครดิตหมดอายุไป expired, การ reverse เฉพาะตะกร้าที่ยังไม่เคยใช้, การแจ้งเตือน 7 วัน และ route /admin/credits เป็นข้อเสนอที่ต้องตรวจรับ
- เงื่อนไข always ของการยกเลิกถูกตีความตาม Blueprint ก่อนหน้าว่ายกเลิกได้ก่อนเริ่มเรียน; หากต้องการยกเลิกหลังเริ่มเรียนด้วย ต้องยืนยันก่อน Module 05
- ยังไม่ได้ตรวจโควตาปัจจุบันของ Firebase/Netlify หรือทดสอบ Source Code จริง เอกสารนี้เป็น Blueprint ไม่ใช่ระบบพร้อม production และไม่รับประกันยอด 100% จนกว่าจะผ่าน security/concurrency tests
