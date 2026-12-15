# KiddyGym Class & Credit Management Web App (Module 01–07)

เว็บแอปพลิเคชันจัดการตารางเรียนยิมนาสติก ระบบยืนยันตัวตนด้วย Google Sign-In ระบบจัดการข้อมูลหลัก ระบบรับชำระเงิน & ตะกร้าเครดิตกลาง ระบบจองคลาสแบบรายบุคคลและกลุ่ม (All-or-Nothing + FEFO) ระบบเช็คชื่อ/ขาดเรียน/รายงาน KPI & Audit Log และ **ชุดตรวจสอบความพร้อมก่อนปล่อยใช้งาน (Release Gates) พร้อมผู้ช่วยถามตอบ FAQ แบบ Read-Only ผ่าน Bangkok University AI API (Module 07)**

## สถานะการเชื่อมต่อ Firebase / Cloud Firestore
- **Project**: `gen-lang-client-0765575959` (`ai-studio-kiddygymclasscre-4282fc30-26d6-40fa-b0b5-fdf6157dd94b`, Spark Plan / `asia-southeast1`)
- **Authentication**: Google Sign-In (`signInWithPopup` พร้อม `signInWithRedirect` fallback และ `browserSessionPersistence`)
- **Security Rules**: ไม่มีการแก้ไข `firestore.rules` ต้นฉบับจาก Module 06 — ผ่าน `npx eslint firestore.rules` 0 errors
- **Firestore Rules SHA-256 (Module 06 & Verified in Module 07)**: `9d4dac7e603fb5fe71627eb445b5684510a8e34444cc81ddda3dd8c52d68982f`

## Release Gates Summary (Module 07)
| Gate | คำอธิบาย | สถานะ | หลักฐาน / หมายเหตุ |
|---|---|---|---|
| **G0** Security compatibility | Rules ต้นฉบับ, SHA-256, eslint-plugin-security-rules, direct SDK bypass | **PARTIAL / BLOCKED (Emulator)** | SHA-256 ตรงต้นฉบับ (`9d4dac7e...`) และ `npx eslint firestore.rules` ผ่าน 0 errors; Direct SDK tests ใน Firebase Emulator **NOT RUN** ภายใน container นี้ |
| **G1** Build & Unit/Static Checks | `npm run lint`, `npm run test`, `npm run build`, secret scan | **PASS** | `tsc --noEmit`, Vitest (Module 01–07), `vite build`, และตรวจไม่พบ key/secret ใน `src/` และ git-ignored `.env*` |
| **G2** Integration & Reconciliation | Module 02–06 workflows, credit/seat reconciliation | **PARTIAL** | `reconcileSystemState` unit tests ผ่านครบทุก invariant; Live Emulator concurrency/race tests **NOT RUN** ใน container นี้ |
| **G3** BU AI Q&A | Read-only FAQ proxy, token + active role verify, PII/injection block, grounding | **PASS (Mocked) / BLOCKED (Live Key & Distributed Limiter)** | Proxy, Firebase RS256 JWT + Firestore REST role check, canonical prompt-only forwarding, และ `openai` SDK client (`https://model.bu.ac.th/v1`, `bu-nai/gemma-4-31b-it`) ทดสอบผ่านด้วย mock; ยังไม่มี `BU_AI_API_KEY` จริง (live smoke **NOT RUN**) และ rate limiter เป็น single-instance in-memory จึงปิด `AI_ENABLED=false` เป็นค่าเริ่มต้น และเปิดใช้งาน **Approved Static FAQ** แบบไม่เรียก API แทน |
| **G4** UAT | Admin & Parent walkthrough ด้วยข้อมูลสมมติ | **NOT RUN** | รอผู้ว่าจ้างทดสอบใน Preview / UAT environment |
| **G5** Deployment Prep | `netlify.toml`, `server.ts`, `.env.example`, SPA routing, Free plan check | **PASS (Config) / NOT RUN (Netlify Preview)** | ตั้งค่า `netlify.toml`, `server.ts`, `.env.example` ครบถ้วน โดยไม่เปิด billing หรือ Blaze |
| **G6** Production Release | Sign-off ผู้ว่าจ้าง, Rules check, Rollback plan | **HOLD (รอผู้ว่าจ้างอนุมัติ)** | ยังไม่ได้ deploy production hosting ตามเงื่อนไข Module 07 |

## สถาปัตยกรรมผู้ช่วยถามตอบ BU AI (`knowledge/faq.th.json` + Proxy)
- **Boundary**: อ่านอย่างเดียว (Read-Only FAQ) เท่านั้น ห้ามAI คำนวณ/อนุมัติเครดิต ที่นั่ง การจอง ชำระเงิน เช็คชื่อ หรือสิทธิ์บัญชี; ห้ามส่งข้อมูลเด็ก ยอดเครดิตจริง หรือคำถามที่มี PII เข้าไปยัง LLM
- **Provider Isolation**: ใช้เฉพาะ `openai` SDK ชี้ไปยัง `https://model.bu.ac.th/v1` โมเดล `bu-nai/gemma-4-31b-it` ด้วย `BU_AI_API_KEY` ฝั่งเซิร์ฟเวอร์เท่านั้น (ไม่ใช้ Gemini/OpenAI Official API และไม่ใช้ `VITE_` prefix)
- **Auth & Access**: Proxy (`netlify/functions/bu-ai.ts` และ Express `server.ts`) ตรวจลายเซ็น Firebase ID Token (RS256 กับ Google X.509 certs) แล้วตรวจสถานะ `users/{uid}` (`status == 'active'`, `role in ['admin', 'parent']`) ผ่าน Firestore REST API โดยใช้ Bearer Token ของผู้เรียกเองภายใต้ `firestore.rules` (ไม่ใช้ Admin SDK และไม่หลบ Rules)
- **Grounding & Fallback**: ระบบจับคู่ keyword แบบ deterministic ก่อนส่ง **เฉพาะ `approvedContext` และ `canonicalQuestion` จาก `knowledge/faq.th.json`** (ไม่ส่ง raw user prompt) และตรวจว่าผลลัพธ์อ้างอิง FAQ ID ที่อนุญาตโดยไม่มี URL/HTML/secret; เมื่อ `AI_ENABLED=false` หรือไม่มี `BU_AI_API_KEY` ระบบหลักยังคงทำงาน 100% และหน้าช่วยเหลือแสดงคู่มือ FAQ ที่อนุมัติแล้วแบบออฟไลน์ได้ทันที
- **Approved FAQ Draft Status**: รายการ `FAQ-01` ถึง `FAQ-10` ใน `knowledge/faq.th.json` อยู่ในสถานะ `DRAFT_FOR_CLIENT_APPROVAL` — ผู้ว่าจ้างควรตรวจรับข้อความก่อนเปิด `AI_ENABLED=true`

## Data Dictionary, State Transition & Reconciliation (Module 01–07)
- **Reconciliation Check (`/admin/settings` & `src/utils/reconciliation.ts`)**:
  - ทุกตะกร้า: `purchasedCredits = availableCredits + reservedCredits + consumedCredits + expiredCredits + revokedCredits` และ `available/reserved/consumed/expired/revoked >= 0` (จำนวนเต็ม)
  - Ledger: ผลรวม delta ใน `creditLedger` ตรงกับทุก bucket ใน `creditBaskets`
  - Allocation: ยอด `allocation` ของ `BOOKED + ABSENT_PENDING` ตรงกับ `reservedCredits`
  - Attendance & Forfeit: จำนวน `CHECK_IN` ใน ledger ตรงกับจำนวน `COMPLETED`, และ `NO_SHOW_FORFEIT` ตรงกับ `ABSENT_FORFEITED` (แยกจากอัตราเข้าเรียน)
  - Class Seats: `bookedCount` ตรงกับจำนวน booking ที่ไม่ใช่ `CANCELLED`, `bookedCount <= maxCapacity`, และไม่มี `(classId, childId)` ซ้ำที่สถานะ `BOOKED`

## Blockers & Free-Plan Operational Limits
1. **Live BU AI Smoke Test & Distributed Rate Limit**: ยังไม่มี `BU_AI_API_KEY` จริงใน environment และบน Netlify Functions Free Plan หากมีหลาย instance พร้อมกัน ตัวนับใน memory (`netlify/functions/lib/rateLimit.ts`) ไม่สามารถรับประกัน global daily quota แบบกระจายได้โดยไม่เพิ่ม external store ดังนั้นจึงตั้งค่า `AI_ENABLED="false"` ไว้เป็นค่าเริ่มต้นจนกว่าผู้ดูแลจะตั้ง key และตัดสินใจเรื่อง quota
2. **Firebase Emulator Suite**: ยังไม่ได้รัน direct-SDK bypass / concurrency stress test (1/15/30/50) ใน Emulator ภายใน container นี้
3. **20-Lookup Transaction Limit (Module 05)**: Group booking/cancel บน Spark Plan ยังถูกจำกัดที่ <= 20 cross-document lookups ต่อ 1 client transaction; กลุ่มขนาด 30–50+ คนต้องแบ่ง batch หรือรันผ่าน Trusted Server บน Blaze Plan
4. **Git Repository Not Initialized in Container**: ยังไม่มี `.git` remote ใน environment นี้ จึงต้องนำโค้ดขึ้น repository ของผู้ว่าจ้างเพื่อสร้าง branch `release/module-07` และเชื่อม Netlify Preview/Authorized Domains ด้วยตนเอง

## Runbook: GitHub / Netlify Preview & Rollback
1. **GitHub & Secret Scan**: ตรวจ `git status` และ scan หา `BU_AI_API_KEY` / `.env` ก่อน push ขึ้น private repo (`release/module-07`), คง `.env*` ใน `.gitignore` (commit เฉพาะ `.env.example`).
2. **Netlify Free Setup**: เชื่อม repo ตั้งค่า build `npm run build`, publish `dist`, functions `netlify/functions`, ใส่เฉพาะ `VITE_FIREBASE_*` (public config) และตั้ง `BU_AI_API_KEY` เฉพาะฝั่ง Functions runtime เมื่อผู้ว่าจ้างอนุมัติเปิด AI; เพิ่ม Preview/Production hostname ใน Firebase Auth Authorized domains.
3. **Rollback Plan**:
   - **กรณีปัญหา AI**: ปรับ env `AI_ENABLED="false"` (หรือลบ `BU_AI_API_KEY`) ใน Netlify Runtime แล้ว redeploy ทันที ระบบจะกลับไปใช้ Approved Static FAQ โดยไม่กระทบการจอง/เครดิต
   - **กรณีปัญหา Frontend**: Redeploy known-good commit ใน Netlify Dashboard; การ rollback frontend **ไม่ย้อนธุรกรรมใน Firestore** ให้รันตรวจสอบใน `/admin/settings` (`reconcileSystemState`) หลัง rollback ทุกครั้ง และห้ามลบหรือแก้เอกสาร Firestore ด้วยมือโดยไม่มีหลักฐาน

## Route Map (Module 01–07)
- `/login`, `/403`, `/account-suspended` — การยืนยันตัวตนและจัดการสถานะสิทธิ์
- `/admin/parents`, `/admin/parents/:parentId` — รายชื่อผู้ปกครอง เด็ก ตะกร้าเครดิตและธุรกรรม
- `/admin/children`, `/admin/class-types`, `/admin/courses`, `/admin/classes` — ข้อมูลหลักและตารางคลาส
- `/admin/payments`, `/admin/credits` — รับชำระเงิน เติมเครดิต Reconcile วันหมดอายุ และ Audit Reconciliation
- `/admin/bookings`, `/admin/attendance`, `/admin/attendance/:classId`, `/admin/absence` — จัดการจอง เช็คชื่อหน้าคลาส และพิจารณาขาดเรียน
- `/admin/reports`, `/admin/audit` — แดชบอร์ด KPI, กราฟ Recharts 5 ชุด, CSV Export (UTF-8 BOM) และ Audit Log
- `/admin/settings`, `/admin/help` — **นโยบายยิม, Live Credit & Seat Reconciliation และคู่มือ/ผู้ช่วย FAQ แอดมิน**
- `/parent/children`, `/parent/classes`, `/parent/classes/:classId`, `/parent/bookings`, `/parent/attendance`, `/parent/credits`, `/parent/transactions`, `/parent/help`, `/parent/profile` — **พอร์ทัลผู้ปกครองครบทุกขั้นตอนพร้อมศูนย์ช่วยเหลือ FAQ**

## คำสั่งตรวจสอบและทดสอบ
```bash
npm run lint               # ตรวจสอบ TypeScript (tsc --noEmit)
npx eslint firestore.rules # ตรวจสอบความปลอดภัยของ Firestore Security Rules
npm run test               # รันชุดทดสอบ Vitest (Module 01–07)
npm run build              # สร้างไฟล์ Production ใน dist/
```
