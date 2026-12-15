# Blueprint Module 02 — Authentication & Authorization
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Goal & Scope
พัฒนาระบบ Google Sign-in และการควบคุมสิทธิ์ Admin / Parent ต่อจาก Module 01 (React + Vite + TypeScript, Tailwind CSS, React Router, Mobile-first UI) โดยแอดมินต้องอนุญาตอีเมลผู้ปกครองก่อนเข้าใช้งาน รองรับบัญชีผู้ดูแลเด็ก 1–30+ คน โดยไม่จำกัดจำนวนเด็กในขั้นตอน Authentication

ขอบเขต: Login, Logout, Session, Account Activation, Role Resolution, Protected Routes, Admin Bootstrap, การระงับบัญชี และการทดสอบสิทธิ์ ไม่รวมการเติมเครดิต การจอง การเช็คชื่อ หรือการจัดการเด็กเต็มรูปแบบ ซึ่งอยู่ในโมดูลถัดไป

## 2. Mandatory Prerequisite — Phase 0
- ตรวจสอบ firestore.rules ต้นฉบับก่อนเชื่อม Firestore จริง ห้ามแก้ไข สร้างทดแทน หรือผ่อนปรน Rules
- ตรวจสอบ collection paths, document IDs, field names, การอ่าน/เขียนตาม role, การอนุญาตอีเมลก่อนผูก UID และการระงับบัญชี
- จัดทำ Compatibility Matrix: Compatible / Conditional / Blocked พร้อมหลักฐานจาก Rules และผล Emulator Test
- หากไม่มีไฟล์ Rules หรือ Rules ไม่รองรับการควบคุมสิทธิ์ ให้หยุดส่วนที่เกี่ยวข้องและรายงาน Blocker; อนุญาตเฉพาะ UI prototype ใน development โดยติดป้ายข้อมูลจำลอง ห้าม Deploy เป็นระบบจริง
- ใช้ Firebase Spark และ Netlify Free เท่านั้น ห้ามผูกบัตรเครดิต เปิด Blaze ใช้ Paid API หรือ Cloud Functions ที่ต้องเปิด Billing

## 3. Roles & Permission Matrix
| Operation | Unauthenticated / Unauthorized | Parent active | Admin active |
|---|---|---|---|
| Google Sign-in / Sign-out | ได้ | ได้ | ได้ |
| อ่านข้อมูลบัญชีตนเอง | ไม่ได้ | ได้ | ได้ |
| อ่านข้อมูลเด็กและเครดิตของตน | ไม่ได้ | ได้ตาม Rules | ได้ตาม Rules |
| อ่านข้อมูลผู้ปกครองอื่น | ไม่ได้ | ไม่ได้ | ได้ตาม Rules |
| อนุญาตอีเมลผู้ปกครอง | ไม่ได้ | ไม่ได้ | ได้ตาม Rules |
| ระงับ/เปิดบัญชีผู้ปกครอง | ไม่ได้ | ไม่ได้ | ได้ตาม Rules |
| เปลี่ยน role ตนเอง | ไม่ได้ | ไม่ได้ | ไม่ผ่าน UI ทั่วไป |
| เติมเครดิต / เช็คชื่อ | ไม่ได้ | ไม่ได้ | โมดูลถัดไป |

บัญชี suspended หรือไม่พบการอนุญาต ต้องถูกปฏิเสธการเข้าถึงข้อมูล ไม่ใช่เพียงซ่อนเมนู สิทธิ์จริงต้องบังคับใช้โดย Firestore Security Rules ทุกครั้ง

## 4. Proposed Data Contract (ต้องตรวจสอบ Rules ก่อนใช้)
### users/{uid}
- uid: string; email: string; displayName: string; role: admin | parent
- status: active | suspended; parentId: string | null
- createdAt, updatedAt: server timestamp
### parents/{parentId}
- parentId, authUid (nullable ก่อน activation), email, fullName, phone
- guardianType, organizationName (optional), status, createdAt, updatedAt
### Pre-approved email lookup
ใช้กลไกและ path ที่ Rules ต้นฉบับรองรับเท่านั้น อาจเป็นเอกสารอ้างอิงอีเมลแบบ deterministic ที่ Admin สร้างก่อน หรือข้อมูลบัญชีที่ผูก UID ไว้แล้ว ห้ามเปิดให้ Parent อ่านรายชื่ออีเมลทั้งหมด ห้ามใช้การ query แบบเปิดกว้างเพื่อค้นหาบัญชี

กำหนดการ normalize อีเมลให้สอดคล้องกับ Rules และ verified identity; ไม่ตัดจุดหรือส่วน +tag โดยพลการ ห้ามใช้ displayName เป็นตัวระบุบัญชี ใช้ UID เป็นตัวระบุ identity หลังผูกบัญชีสำเร็จ และ parentId เป็นตัวระบุเจ้าของข้อมูลธุรกิจ

## 5. Admin Pre-approval Workflow
1. Admin ที่ได้รับสิทธิ์เปิดหน้าจอจัดการบัญชีผู้ปกครอง
2. กรอกชื่อ เบอร์โทร อีเมล Google และประเภทผู้ดูแล; ตรวจรูปแบบและอีเมลซ้ำ
3. สร้างบัญชีธุรกิจ parent และรายการอนุญาตตาม Rules โดยใช้ atomic operation หากต้องเขียนหลายเอกสาร
4. กำหนด role=parent, status=active โดยระบบ ไม่รับ role จาก input ผู้ปกครอง
5. บันทึก actor UID และ server timestamp ใน audit record หาก Rules รองรับ
6. แสดงผลสำเร็จหลัง commit เท่านั้น

การอนุญาตอีเมลไม่ใช่การสร้าง Google Account หรือ Firebase Auth user ล่วงหน้า ผู้ปกครองใช้ Google Account ของตนเองในการเข้าสู่ระบบครั้งแรก

## 6. Google Sign-in & First Login
1. ใช้ Firebase Authentication GoogleAuthProvider ผ่าน signInWithPopup หรือ redirect fallback ที่เหมาะกับมือถือ
2. รอผล onAuthStateChanged; ตรวจ UID และ verified email จาก Firebase identity
3. อ่านข้อมูลสิทธิ์ตาม path ที่ได้รับอนุญาต; หากเป็นการเข้าสู่ระบบครั้งแรก ให้ตรวจรายการ pre-approved ที่ตรงกับ verified email
4. ผูก UID กับ parentId แบบครั้งเดียวผ่านกลไกที่ Rules บังคับใช้ได้ โดยป้องกันการยึดบัญชีและการผูกซ้ำพร้อมกัน
5. ตรวจ role และ status; หาก active ให้เข้า dashboard ตาม role
6. หากไม่พบสิทธิ์ ถูกระงับ หรือข้อมูลไม่สอดคล้อง ให้ fail closed และแสดงข้อความภาษาไทย พร้อมปุ่มออกจากระบบ

ห้ามเชื่อ role, email หรือ parentId ที่มาจาก URL, localStorage หรือ input ของ client เป็นหลักฐานสิทธิ์ ห้ามให้ผู้ใช้สร้างเอกสาร role=admin เอง การผูก UID ต้องถูกตรวจสอบโดย Rules ไม่ใช่ JavaScript อย่างเดียว หาก Rules ไม่รองรับให้รายงาน Blocked

## 7. First Admin Bootstrap
สร้าง Admin คนแรกโดยผู้ดูแล Firebase Project ที่ได้รับอนุญาตผ่าน Firebase Console หรือกลไกที่ Rules รองรับ หลังยืนยัน UID และอีเมลจริง ห้ามกำหนด admin จากอีเมล hardcoded ใน frontend ห้ามฝัง Service Account, private key หรือใช้ public registration สำหรับ admin บันทึกขั้นตอนที่ทำซ้ำได้ใน README โดยไม่เปิดเผยข้อมูลบัญชีจริง

## 8. Session & Account Lifecycle
- AuthContext ใช้ onAuthStateChanged และแยก authentication ออกจาก authorization
- สถานะ: initializing, signedOut, resolvingAccess, authorized, denied, suspended, error
- ตรวจสอบสถานะบัญชีเมื่อเริ่ม session และติดตามเอกสารสิทธิ์ตาม Rules; เมื่อถูกระงับให้ล้างข้อมูลใน UI ยกเลิก listeners และปิด protected routes
- การระงับบัญชีใน Firestore ไม่เท่ากับการ revoke Firebase Auth token; ต้องให้ Rules ปฏิเสธข้อมูลแม้ token ยังใช้งานได้ หากทำไม่ได้ให้ถือเป็น Blocker
- เมื่อ logout ให้ signOut, unsubscribe listeners, reset state และกลับ /login; ไม่แสดงข้อมูลผู้ใช้ก่อนหน้าบนเครื่องร่วมกัน
- หาก offline หรืออ่านสิทธิ์ไม่ได้ ห้ามอนุญาตธุรกรรมหรือใช้ข้อมูล cached เป็นหลักฐานสิทธิ์ใหม่
- ไม่เก็บ password, Google access token หรือ role ใน localStorage ด้วยตนเอง; เลือก session persistence สำหรับอุปกรณ์ร่วมกันเป็นค่าเริ่มต้นที่เสนอ

## 9. Routes & UI
| Route | Access | UI |
|---|---|---|
| /login | Public | Google Sign-in |
| /admin/* | Active Admin | AdminLayout |
| /parent/* | Active Parent | ParentLayout |
| /403 | Public | ไม่ได้รับอนุญาต |
| /account-suspended | Public | บัญชีถูกระงับ |
| /404 | Public | ไม่พบหน้า |

ใช้ ProtectedRoute และ RoleRoute รอ authorization เสร็จก่อน render; direct URL และ refresh ต้องตรวจสิทธิ์เหมือน navigation ปกติ ไม่แสดงข้อมูล protected ชั่วคราวระหว่าง loading; redirect เฉพาะ route ภายในที่ปลอดภัย

หน้าล็อกอินใช้ Soft UI / Claymorphism จาก Module 01: Primary #428D78, Dark Mint #24594B, Background #F5F9F8, Noto Sans Thai หรือ Kanit, ปุ่ม Google ที่อ่านง่ายและมี accessible label, รองรับ keyboard และมือถือ ปุ่มอย่างน้อย 44 × 44 px

ข้อความ UI: “เข้าสู่ระบบด้วย Google”, “กำลังตรวจสอบสิทธิ์”, “บัญชีของคุณยังไม่ได้รับอนุญาต กรุณาติดต่อแอดมิน”, “บัญชีถูกระงับ”, “ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่” ไม่เปิดเผยข้อมูลบัญชีบุคคลอื่นผ่าน error message

## 10. File Structure & Interfaces
```text
src/
  contexts/AuthContext.tsx
  hooks/useAuth.ts
  services/firebase.ts
  services/authService.ts
  services/accountService.ts
  routes/ProtectedRoute.tsx
  routes/RoleRoute.tsx
  pages/auth/LoginPage.tsx
  pages/auth/AccessDeniedPage.tsx
  pages/auth/SuspendedPage.tsx
  pages/admin/ParentAccountsPage.tsx
  types/auth.ts
  utils/validators.ts
  tests/auth/
.env.example
README.md
```
- authService: signInWithGoogle(), signOutUser(), subscribeAuthState()
- accountService: resolveAccess(), activateApprovedAccount(), preapproveParent(), setParentStatus() — implement เฉพาะที่ Rules รองรับ
- AuthContext expose user, profile, role, accessState, error, login, logout; ห้าม expose วิธีเปลี่ยน role จาก client
- ใช้ Firebase modular SDK และ singleton initialization; .env.example ตาม Module 01; Firebase web config ไม่ใช่กลไก Authorization

## 11. Firebase Setup & Free Plan
- สร้างหรือใช้ Firebase Project แบบ Spark; เปิด Google provider ใน Authentication
- ตั้ง Authorized Domains สำหรับ localhost ที่ใช้ทดสอบและ Netlify domain ที่ได้รับอนุมัติ; ตรวจ redirect configuration ตาม SDK และสภาพแวดล้อมจริง
- ใช้ Firestore Rules ต้นฉบับโดยไม่เปลี่ยนแปลง; ทดสอบด้วย Emulator ก่อน production
- จำกัด listener เฉพาะเอกสารบัญชีที่จำเป็น; unsubscribe เมื่อ logout; ไม่อ่าน users/parents ทั้ง collection จากบัญชี Parent
- ห้ามใช้ Admin SDK ใน browser; ห้ามอัปเกรดแผนอัตโนมัติ; ตรวจโควตาปัจจุบันก่อน Deploy

## 12. Acceptance Criteria & Security Tests
| ID | Test | Expected result |
|---|---|---|
| AC01 | Admin ที่ได้รับอนุญาต login | เข้า /admin ได้ |
| AC02 | Parent ที่ pre-approved login ครั้งแรก | ผูก UID ถูกต้อง เข้า /parent |
| AC03 | Parent login ครั้งถัดไป | ใช้ parentId เดิม ไม่สร้างซ้ำ |
| AC04 | Google email ไม่ได้รับอนุญาต | ไม่เข้าถึงข้อมูล protected |
| AC05 | email ไม่ verified หรือ identity ไม่ตรง | ปฏิเสธ |
| AC06 | Parent เปิด /admin โดยตรง | ปฏิเสธทั้ง UI และ Rules |
| AC07 | Parent เรียก SDK อ่านข้อมูล Parent อื่น | Rules ปฏิเสธ |
| AC08 | Parent เรียก SDK เปลี่ยน role/status/เครดิต | Rules ปฏิเสธ |
| AC09 | Parent พยายามผูก UID กับบัญชีอื่น | Rules ปฏิเสธ |
| AC10 | activation พร้อมกันสองคำขอ | ไม่สร้าง mapping ซ้ำหรือยึดบัญชี |
| AC11 | Admin เพิ่มอีเมลซ้ำ | ไม่สร้างบัญชีซ้ำ |
| AC12 | ระงับบัญชีระหว่าง session | ปิด UI และ Rules ปฏิเสธคำขอใหม่ |
| AC13 | Logout แล้วเปิด protected URL | กลับ login ไม่มีข้อมูลเดิม |
| AC14 | Network failure / offline | ไม่อนุญาตจากข้อมูลสิทธิ์ที่ไม่ยืนยัน |
| AC15 | Refresh และ mobile Google login | ทำงานตาม role โดยไม่เกิด redirect loop |
| AC16 | ตรวจ build, lint, test | ผ่านจริง ไม่มี secret และ Rules ไม่เปลี่ยน |

ทดสอบด้วย Vitest และ Firebase Emulator Suite รวม direct SDK calls ที่พยายามข้าม UI; ทดสอบ Google OAuth จริงแยกจาก Emulator เมื่อได้รับอนุญาต ห้ามรายงานว่าผ่านหากยังไม่ได้รัน

## 13. Deliverables & Handoff
ส่ง source code, route map, account data contract, Security Compatibility Matrix, README การตั้งค่า Google Auth และ Admin คนแรก, screenshots desktop/mobile, test report, รายการ Blocker และหลักฐานว่า firestore.rules ไม่ถูกแก้ไข (เปรียบเทียบ checksum ก่อน/หลังเมื่อมีไฟล์)

ส่งต่อ Module 03 — Admin & Master Data Management เมื่อผ่านเกณฑ์สิทธิ์และได้รับอนุมัติเท่านั้น ห้ามเริ่มธุรกรรมเครดิตหรือการจองใน Module 02

## 14. Prompt สำหรับ AI Coding Agent
พัฒนาเฉพาะ Blueprint Module 02 ต่อจาก Module 01 เริ่มตรวจ Phase 0 และ firestore.rules ต้นฉบับ จัดทำ Compatibility Matrix ก่อนเขียน integration หาก Rules ไม่พร้อมให้หยุดส่วน production และรายงาน Blocker ห้ามแก้ Rules หรือเปิด Billing สร้าง Google Sign-in, Admin Pre-approval, UID binding, AuthContext, Protected Routes, account suspension และ UI ตาม Blueprint ทดสอบ AC01–AC16 โดยเฉพาะการเรียก Firestore SDK โดยตรง รายงานไฟล์ที่สร้าง ผลทดสอบจริง ข้อจำกัด และหยุดรออนุมัติก่อน Module 03

## 15. Assumptions & Limitations
- ยังไม่ได้รับ firestore.rules จึงไม่ยืนยัน schema, UID binding, account suspension หรือการบังคับสิทธิ์จริง ชื่อ collection และ service interfaces เป็นข้อเสนอที่ต้องปรับให้ตรง Rules โดยไม่แก้ Rules
- การใช้ session persistence, route /account-suspended และการตรวจ checksum เป็นข้อเสนอเพิ่มเติมเพื่อความปลอดภัยและตรวจรับงาน
- เอกสารนี้เป็น Blueprint ไม่ใช่ source code ที่ทดสอบหรือ Deploy แล้ว และยังไม่ได้ตรวจโควตาปัจจุบันของ Free Plan
- รักษาเงื่อนไขธุรกิจเดิม: ยกเลิกก่อนเริ่มเรียน, ขาดเรียนให้ Admin พิจารณา, แพ็กเกจกำหนดคลาสได้, Admin อนุญาตอีเมลก่อนเข้าใช้งาน
