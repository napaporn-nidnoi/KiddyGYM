# Blueprint Module 07 — Testing, Deployment & BU AI Question Answering
Gymnastics Class & Credit Management Web App | Version 1.0

## 1. Scope and mandatory inputs
อ่าน Master Vibe Coding Prompt, Blueprint Module 00–05, Module 06 v1.1 และ Global_AI_API_Policy.md ก่อนเริ่มงาน ตรวจ source code จริงและรายงานสิ่งที่ขาดหาย ไม่ถือว่าเอกสาร Blueprint เป็นผลการทดสอบ

Module 07 ครอบคลุม integration, security, performance, user acceptance, GitHub/Netlify deployment และฟีเจอร์ถามตอบผ่าน BU AI API ที่ผู้ว่าจ้างร้องขอ ฟีเจอร์ถามตอบเสนอให้ใช้กับ Admin และ Parent โดยเป็น read-only FAQ assistant ไม่ใช่ผู้อนุมัติธุรกรรม

## 2. Non-negotiable constraints
- React + Vite + TypeScript, Firebase Google Authentication, Firestore Spark, GitHub และ Netlify Free
- ห้ามผูกบัตรเครดิต เปิด Blaze หรือเปิดบริการเสียเงิน ห้ามแก้ firestore.rules ต้นฉบับ ห้ามใช้ Admin SDK เพื่อหลบ Rules
- ตรวจ Module 00 และ Security Compatibility Matrix ก่อนเชื่อม production; หากไม่มี Rules หรือ Rules ไม่รองรับ ให้ BLOCKED และหยุด production deployment
- รักษา UI Soft Claymorphism และ Business Logic เดิม ไม่ rewrite ระบบที่ผ่านการตรวจรับโดยไม่มีเหตุผล
- cancellation=always ตาม Blueprint เดิมก่อนเริ่มเรียน; หลังเริ่มต้องยืนยันเพิ่มเติม; absence=admin; credit usage=configurable; account creation=admin; group booking=All or Nothing
- เด็ก 5–15 ปี คำนวณอายุ ณ วันเรียน; บัญชีรองรับ 1–30+ คน; ทดสอบขีดจำกัด transaction จริงก่อนรับรองการจองกลุ่ม
- AI ไม่คำนวณหรืออนุมัติเครดิต ที่นั่ง การจอง การชำระเงิน เช็คชื่อ หรือสิทธิ์บัญชี

## 3. Release gates
| Gate | Required evidence |
|---|---|
| G0 Security compatibility | Rules ต้นฉบับ, checksum, matrix, direct SDK security tests |
| G1 Build | npm ci, typecheck, lint, unit tests, production build |
| G2 Integration | Module 02–06 workflows, atomicity, concurrency, reconciliation |
| G3 AI Q&A | BU API policy, auth, privacy, abuse protection, grounding tests |
| G4 UAT | Admin/Parent ตรวจรับด้วยข้อมูลสมมติ |
| G5 Deployment | Free plan verification, environment configuration, preview smoke test |
| G6 Production | ผู้ว่าจ้างอนุมัติ, rollback plan, ไม่มี critical/high security blocker |

ห้ามข้าม gate; รายงาน PASS/FAIL/BLOCKED/NOT RUN/NOT APPLICABLE ตามหลักฐานจริง หาก AI ถูกปิดด้วยข้อจำกัด ให้แยกสถานะ AI จาก core release และขออนุมัติผู้ว่าจ้างก่อน deploy แบบไม่มี AI

## 4. Source inventory and compatibility
ตรวจ package.json, lockfile, routes, Firebase config, environment variables, schema, indexes, Rules, service contracts และ test scripts; ตรวจว่า Module 05 booking states และ allocation ตรง Module 06; ห้ามสร้าง collection ซ้ำโดยพลการ

ตรวจ Rules SHA-256 ก่อนและหลังงาน; ทดสอบด้วย Emulator โดยโหลด Rules ต้นฉบับจริง ไม่ใช้ allow-all/test mode หรือ Rules จำลองแทนหลักฐาน production ตรวจ deployed Rules กับต้นฉบับผ่านช่องทางที่ได้รับอนุญาต หากไม่สามารถตรวจได้ให้ BLOCKED

## 5. Test strategy
- Unit: age boundaries, Thai timezone, expiry, FEFO, integer credit invariants, KPI, CSV escaping, FAQ validation
- Integration: Firebase Emulator, auth/role/ownership, atomic transactions, idempotency, concurrent conflicts, direct SDK bypass attempts
- E2E: browser workflows ของ Admin และ Parent ด้วยข้อมูลสมมติ; ใช้ Playwright หรือเครื่องมือเดิมที่เหมาะสม ไม่ต้องใช้ paid testing service
- AI: mock upstream สำหรับ automated tests; live smoke test เฉพาะเมื่อมี key และสิทธิ์ใช้ BU API
- Accessibility: keyboard, focus, labels, contrast, responsive 360/390/768/1024/1440 px
- Performance: bounded queries, listener cleanup, pagination, no unnecessary AI calls; วัดผลจริง ไม่อ้าง SLA ที่ยังไม่พิสูจน์

## 6. End-to-end core scenarios
1. Admin preapprove email → Parent Google sign-in → ตรวจ active role และ ownership
2. Admin สร้างเด็ก/ประเภทคลาส/คอร์ส/รอบเรียนตาม Module 03
3. Admin รับชำระเงิน → basket + ledger + audit atomic commit → Parent เห็นยอดเดียวกันเมื่อ sync
4. Parent เลือกเด็กหลายคน → ตรวจอายุ/เครดิต/ที่นั่ง → FEFO allocation → booking ทั้งกลุ่มหรือไม่มีรายการใด
5. Parent ยกเลิกก่อนเริ่ม → คืนเครดิตตะกร้าต้นทางและที่นั่งครั้งเดียว
6. Admin เช็คชื่อ → reserved ไป consumed ไม่ตัด available ซ้ำ
7. Admin mark absent → refund หรือ forfeit พร้อมเหตุผล → ledger และ audit ถูกต้อง
8. Parent ดูประวัติของเด็กตนเอง; Admin ตรวจรายงานและ reconciliation
9. ทดสอบ expired basket, concurrent booking, retry, offline, permission denied, cancelled class และ terminal state
10. ปิด AI/ถอด key แล้วทดสอบ core workflow ซ้ำ

## 7. Credit and seat reconciliation
ทุก basket: purchasedCredits = availableCredits + reservedCredits + consumedCredits + expiredCredits + revokedCredits; ทุก bucket เป็นจำนวนเต็มไม่ติดลบ

เทียบ ledger deltas กับ basket; booking allocation กับ reserved; CHECK_IN กับ consumed ที่มาจากการเข้าเรียน; NO_SHOW_FORFEIT แยกจาก attendance KPI; bookedCount เทียบ booking ตาม lifecycle ของ Module 05 ไม่ลดจากการเช็คชื่อหรือขาดเรียน ตรวจ maxCapacity และ active booking uniqueness หากไม่ตรงให้หยุด mutation ที่เกี่ยวข้องและรายงาน ห้าม auto-fix โดยไม่มีหลักฐาน

## 8. BU AI Q&A — approved scope and boundaries
เพิ่ม AI Assistant สำหรับคำถามทั่วไปเกี่ยวกับระบบและการให้บริการ เช่น วิธีจองเด็กหลายคน วิธีดูเครดิต วิธีแจ้งยกเลิก วิธีเช็คชื่อ และความหมายของสถานะต่าง ๆ โดยอ้างอิง FAQ ที่ Admin/ผู้ว่าจ้างตรวจรับแล้ว

ไม่ตอบยอดเครดิตจริง จำนวนที่นั่งจริง รายชื่อเด็ก ประวัติการชำระเงิน หรือข้อมูลบัญชีผ่าน LLM; ให้แนะนำไปยังหน้าที่แสดงข้อมูลจริงตามสิทธิ์ ไม่ดึงข้อมูล Firestore ส่วนบุคคลไปใส่ prompt ไม่วินิจฉัยสุขภาพหรือรับรองความปลอดภัยในการฝึก หากถามอาการบาดเจ็บให้แนะนำติดต่อผู้เชี่ยวชาญตามความเหมาะสม

ไม่มี tool calling, autonomous actions, web browsing หรือ mutation จาก chatbot; ไม่สร้าง AI feature อื่นโดยอัตโนมัติ

## 9. API configuration
| Parameter | Value |
|---|---|
| Provider | Bangkok University |
| Base URL | https://model.bu.ac.th/v1 |
| Model | bu-nai/gemma-4-31b-it |
| SDK | openai |
| Method | client.chat.completions.create() |
| Secret | BU_AI_API_KEY (server-side only) |

ห้ามใช้ Gemini API หรือ OpenAI Official API ในเว็บ ห้าม fallback provider อื่น ห้ามส่ง key ไป host อื่น ห้ามใช้ VITE_ prefix สำหรับ BU key

## 10. Knowledge base and grounding
เสนอไฟล์ server-side `knowledge/faq.th.json` ที่ version control ได้ มี id, question, answer, keywords, audience, version, approvedAt; ไม่มีข้อมูลส่วนบุคคลหรือ secret ให้ผู้ว่าจ้างอนุมัติคำตอบก่อนเปิดใช้ ไม่สร้างนโยบายราคา วันหมดอายุ หรือเวลายกเลิกที่ยังไม่ได้ยืนยัน

ใช้ keyword matching แบบ deterministic คัด FAQ ที่เกี่ยวข้องและตรง audience ก่อนเรียก BU API ไม่ต้องใช้ vector database หรือ embedding API เพิ่มเติม หากไม่มี FAQ ที่เกี่ยวข้อง ให้ตอบว่าไม่มีข้อมูลที่ยืนยันได้และแนะนำติดต่อ Admin โดยไม่เรียก API

ตัวอย่าง FAQ draft (ต้องอนุมัติ):
- FAQ-01: จองหลายคนได้ไหม — เลือกเด็กหลายคนได้ ระบบตรวจอายุ เครดิต และที่นั่งก่อนยืนยันทั้งกลุ่ม
- FAQ-02: ขาดเรียนคืนเครดิตไหม — Admin พิจารณาเป็นรายบุคคล ไม่คืนอัตโนมัติ
- FAQ-03: ดูเครดิตที่ไหน — ไปที่หน้าตะกร้าเครดิตของฉันเพื่อดูยอดล่าสุด
- FAQ-04: เช็คชื่อแล้วเครดิตถูกตัดซ้ำไหม — ระบบย้ายเครดิตที่จองไว้ไปเป็นใช้แล้ว ไม่ตัดเครดิตพร้อมใช้ซ้ำ
- FAQ-05: ยกเลิกอย่างไร — เปิดรายการจองและเลือกยกเลิกก่อนเริ่มคลาส ตามเงื่อนไขที่ระบบกำหนด; กรณีหลังเริ่มให้ติดต่อ Admin

ให้ LLM เรียบเรียงเฉพาะข้อเท็จจริงจาก FAQ ที่ส่งไป ระบุ FAQ ID ในคำตอบ ตรวจ ID ที่คืนมาว่าอยู่ใน context จริง การตรวจ ID ไม่ได้พิสูจน์ว่าข้อความถูกต้องทั้งหมด จึงต้องทดสอบ grounding และใช้คำตอบ FAQ ที่อนุมัติแบบตรงตัวเมื่อผล AI ไม่ผ่าน validation หรือเป็นคำถามนโยบายสำคัญ

## 11. AI Assistant UX
เสนอ floating chat button และหน้า /parent/help กับ /admin/help ใช้ design tokens เดิม Mint/Blue/Peach/Lavender; ภาษาไทยเป็นค่าเริ่มต้น
- ข้อความต้อนรับ: สวัสดีค่ะ ฉันคือผู้ช่วยตอบคำถามเกี่ยวกับการจองคลาสและการใช้บริการ
- Quick questions: จองหลายคนอย่างไร / ดูเครดิตที่ไหน / ขาดเรียนทำอย่างไร / ยกเลิกคลาสอย่างไร
- Text input, Send, New conversation, loading, retry, close; accessible labels และ keyboard focus
- แสดงคำเตือนก่อนพิมพ์ว่าอย่าส่งชื่อเด็ก เบอร์โทร อีเมล หรือข้อมูลการชำระเงิน
- แสดงคำตอบพร้อม FAQ source label และลิงก์ภายในจาก allowlist เท่านั้น; ไม่เปิด URL ที่ AI สร้างเอง
- แสดงข้อความว่า AI อาจตอบผิด และข้อมูลจริงให้ตรวจจากหน้าระบบ
- ไม่เก็บประวัติแชทลง Firestore โดยค่าเริ่มต้น; เก็บเฉพาะใน memory ของหน้าปัจจุบัน ล้างเมื่อ logout หรือเริ่มใหม่; ส่งเฉพาะคำถามปัจจุบันและ FAQ context ไม่ส่งประวัติทั้งหมด

## 12. Server-side proxy architecture
React → POST /.netlify/functions/bu-ai → verify Firebase token → verify active account/role → validate input/privacy → rate limit → retrieve approved FAQ → BU API → validate response → UI

Netlify Functions เป็นข้อเสนอ ต้องยืนยันแผนฟรีและ runtime access จริงก่อนเปิด หากไม่มีวิธีตรวจสิทธิ์หรือ rate limit ที่เชื่อถือได้โดยไม่เสียเงิน ให้ปิด AI และรายงาน BLOCKER ไม่เปิด anonymous proxy หรือเรียก BU โดยตรงจาก browser

ตรวจ Firebase ID token signature, issuer, audience, expiry, project และสถานะบัญชีจริงด้วยวิธีที่ได้รับอนุญาต; ไม่เชื่อ role/uid จาก body ไม่ใช้ Admin SDK หลบ Rules; ห้ามรับ arbitrary endpoint/model/system prompt/headers จาก client

ใช้ request body `{ question: string }` เท่านั้น; เสนอ max 500 ตัวอักษร, request body 4 KB, timeout 15 วินาที (ต้องต่ำกว่าข้อจำกัด runtime จริง), 5 requests/minute/UID และ daily global budget ที่ผู้ดูแลอนุมัติ ตัวเลขเป็นค่าเสนอ ไม่ใช่โควตา BU ที่ยืนยันแล้ว; limiter ต้องรองรับ concurrent/serverless instances อย่างเชื่อถือได้ ไม่ใช้ in-memory เป็นหลักฐาน global limit

ตรวจข้อมูลส่วนบุคคลก่อน upstream call; regex อย่างเดียวไม่รับประกันการตรวจชื่อหรือข้อมูลอ่อนไหว ให้จำกัดคำถามด้วย FAQ allowlist และส่งเฉพาะข้อความคำถามมาตรฐานจาก FAQ ที่อนุมัติแล้วไปยัง BU ไม่ส่ง raw user question; หากจำแนกไม่ได้ให้ตอบแบบไม่เรียก AI

## 13. Server-side SDK reference
ตัวอย่างเฉพาะส่วนเรียก API หลังผ่าน security gates ไม่ใช่ HTTP handler ที่พร้อม deploy

```ts
import OpenAI from 'openai';
const BASE_URL = 'https://model.bu.ac.th/v1';
const MODEL = 'bu-nai/gemma-4-31b-it';

export async function answerApprovedFaq(approvedContext: string, canonicalQuestion: string) {
  const apiKey = process.env.BU_AI_API_KEY;
  if (!apiKey) throw new Error('AI_NOT_CONFIGURED');
  if ((process.env.BU_AI_BASE_URL ?? BASE_URL) !== BASE_URL ||
      (process.env.BU_AI_MODEL ?? MODEL) !== MODEL) throw new Error('AI_CONFIG_INVALID');
  const client = new OpenAI({ apiKey, baseURL: BASE_URL, timeout: 15000, maxRetries: 0 });
  const completion = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: 'system', content: 'ตอบภาษาไทยโดยใช้ FAQ ที่อนุมัติเท่านั้น ระบุ FAQ ID ห้ามเดาข้อมูล ห้ามให้คำสั่งเปลี่ยนธุรกรรม หากข้อมูลไม่พอให้แนะนำติดต่อ Admin' },
      { role: 'user', content: `FAQ context:\n${approvedContext}\nCanonical question:\n${canonicalQuestion}` }
    ]
  });
  const answer = completion.choices[0]?.message?.content;
  if (!answer?.trim()) throw new Error('AI_EMPTY_RESPONSE');
  return answer;
}
```

approvedContext และ canonicalQuestion ต้องสร้างจาก server-side approved FAQ เท่านั้น ไม่รับตรงจาก client; ตรวจความยาวและความถูกต้องก่อนเรียก ตรวจ model รองรับ system role และ token limits จริงก่อนเปิด หากไม่รองรับให้รายงานและปรับรูปแบบข้อความโดยไม่เปลี่ยน endpoint/model เอง

## 14. AI errors and privacy
401/403 upstream: AI ยังไม่พร้อมใช้งาน; 429: ลองใหม่ภายหลัง; timeout/5xx: เชื่อมต่อไม่ได้; unknown FAQ: ยังไม่มีข้อมูลยืนยัน; ห้ามแสดง raw upstream errors, key, headers หรือ raw prompts ใน logs

เสนอ response `{ answer, faqIds, requestId }` ที่ผ่าน validation; render เป็น plain text หรือ sanitized Markdown; ไม่ใช้ dangerouslySetInnerHTML กับ output; ป้องกัน prompt injection, cross-account leakage และ abuse; ไม่มี raw chat persistence; ตรวจ PDPA/BU terms/retention ก่อนใช้งานจริง

## 15. Proposed file structure
```text
src/components/ai/AiAssistant.tsx
src/components/ai/ChatPanel.tsx
src/services/aiService.ts
src/pages/parent/HelpPage.tsx
src/pages/admin/HelpPage.tsx
netlify/functions/bu-ai.ts
netlify/functions/lib/auth.ts
netlify/functions/lib/faq.ts
netlify/functions/lib/rateLimit.ts
knowledge/faq.th.json
tests/ai/
tests/e2e/
.env.example
netlify.toml
README.md
```
ปรับให้ตรงโครงสร้างเดิม ไม่เพิ่ม duplicate routes/services; ตรวจว่า server-only modules ไม่ถูก import เข้า client bundle

## 16. Environment configuration
```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
# VITE_FIREBASE_STORAGE_BUCKET= (เฉพาะเมื่อ config จริงมีและจำเป็น)
BU_AI_API_KEY=
BU_AI_BASE_URL=https://model.bu.ac.th/v1
BU_AI_MODEL=bu-nai/gemma-4-31b-it
```
Firebase web config ใช้ค่าจริงจาก Project settings; ไม่สร้าง Storage หรือเปิด billing เพียงเพื่อเติม field; Firebase client config ไม่ใช่ BU secret และไม่ทดแทน Rules; BU key ตั้งเฉพาะ server runtime environment ของ Netlify ที่ได้รับอนุมัติ ไม่ใส่ GitHub หรือ frontend build variables; .gitignore ไฟล์ env จริง commit เฉพาะ placeholders

## 17. GitHub preparation
1. ตรวจ git status และ diff; เก็บ backup/commit ก่อนแก้
2. ตรวจ .gitignore, secret scan ทั้ง working tree และประวัติที่เกี่ยวข้อง; หากพบ key ให้ revoke/rotate ก่อน push
3. ใช้ repository ของผู้ว่าจ้าง (เสนอ private หากเหมาะสม) ไม่เผยแพร่ข้อมูลเด็กหรือ production exports
4. สร้าง branch release/module-07; commit source, lockfile, README, tests และ Blueprint; ห้าม commit credentials
5. รัน npm ci, npm run lint, npm run test, npm run build และ typecheck ตาม scripts จริง; หาก script ขาดให้เพิ่มอย่างเหมาะสมและรายงาน
6. Push branch และ review diff ก่อน merge; ไม่ force push หรือแก้ Rules

## 18. Netlify deployment steps
1. ตรวจบัญชีและ Free plan ปัจจุบัน ไม่เปิด paid add-on หรือ auto-recharge; หากต้องผูกบัตรให้หยุด
2. Import existing GitHub repository; เลือก branch preview ก่อน production
3. Build command `npm run build`, publish directory `dist`; pin Node version ที่เข้ากับ package lock
4. ตั้ง Firebase VITE variables จาก config จริง; BU secret ฝั่ง Functions runtime เท่านั้นเมื่อ AI ผ่าน gate
5. ตรวจ SPA routing และ Functions route ไม่ถูก catch-all redirect กลืน ตัวอย่าง netlify.toml:
```toml
[build]
  command = "npm run build"
  publish = "dist"
[functions]
  directory = "netlify/functions"
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```
หากไม่มี AI ให้ไม่ deploy proxy ที่ไม่จำเป็น; ตรวจ behavior จริงของ Functions route และ deep links
6. Deploy preview; เพิ่มเฉพาะ hostname ที่จำเป็นใน Firebase Authentication Authorized domains ตาม config จริง; ไม่เปิด wildcard หรือเปลี่ยน OAuth settings โดยพลการ
7. ทดสอบ Google login, role guards, refresh deep links, Firestore access, AI endpoint (ถ้าอนุมัติ), mobile และ offline errors
8. เมื่อทุก gate ผ่านและผู้ว่าจ้างอนุมัติ จึง merge/deploy production; บันทึก URL, commit SHA, deploy ID และผล smoke tests

## 19. UAT and operations
Admin ตรวจ preapproval, master data, payment, group booking, attendance, absence, reports, audit และ FAQ; Parent ตรวจ login, child ownership, booking/cancel, credit history, help chat; ใช้ข้อมูลสมมติใน environment ที่ได้รับอนุญาต ไม่ทดสอบ destructive operations กับ production records

ตรวจ Spark/Netlify/BU quotas จากบัญชีจริงก่อนเปิด; ไม่มีการรับประกันว่า free plan จะรองรับทุกปริมาณงาน; จำกัด listeners/queries/AI requests และแจ้งผู้ดูแลเมื่อใกล้ quota ตามความสามารถที่ตรวจสอบได้ ไม่สร้าง background monitoring ที่ไม่มีบริการรองรับ

Rollback: ปิด AI feature flag ฝั่ง server ก่อนหากมีปัญหา AI; redeploy known-good commit ผ่าน Netlify หากจำเป็น; rollback frontend ไม่ย้อน Firestore transactions ให้ตรวจ compatibility และ reconciliation; ห้ามลบหรือย้อนข้อมูลจริงโดยพลการ

## 20. Release acceptance criteria
| ID | Test | Expected |
|---|---|---|
| R01 | Rules checksum | ตรงต้นฉบับ |
| R02 | Direct SDK unauthorized access | ปฏิเสธ |
| R03 | Google login approved/unapproved | สิทธิ์ถูกต้อง |
| R04 | Suspended account | ปฏิเสธ |
| R05 | Parent cross-account read/write | ปฏิเสธ |
| R06 | Master data validation | ถูกต้อง |
| R07 | Payment retry | เติมเครดิตครั้งเดียว |
| R08 | Age boundary | คำนวณ ณ วันเรียน |
| R09 | FEFO/eligibility | ใช้ basket ถูกต้อง |
| R10 | Group 1/15/30/50 | atomic; รายงาน limits จริง |
| R11 | Insufficient seats/credits | ไม่มี partial commit |
| R12 | Concurrent last seat | ไม่ overbook |
| R13 | Concurrent credit use | ไม่ติดลบ |
| R14 | Duplicate booking | ปฏิเสธ |
| R15 | Cancellation retry | คืนครั้งเดียว |
| R16 | Expired refund | ไป expired ตาม policy |
| R17 | Check-in retry | ไม่ตัดซ้ำ |
| R18 | Absence refund/forfeit race | transition เดียว |
| R19 | Ledger reconciliation | สมดุล |
| R20 | Report KPI and CSV | ถูกต้องและปลอดภัย |
| R21 | Offline/timeout | ไม่แสดง success ก่อน commit |
| R22 | Responsive and keyboard | ผ่าน viewport |
| R23 | npm ci/typecheck/lint/test/build | ผ่านจริง |
| R24 | Secret scan | ไม่มี key รั่ว |
| R25 | SPA deep link | เปิดและ refresh ได้ |
| R26 | Authorized domain | login บน preview/production ได้ |
| R27 | Free plan | ไม่เปิด billing |
| R28 | Rollback rehearsal | มีหลักฐานและไม่ทำลายข้อมูล |
| R29 | Admin/Parent UAT | ผู้ว่าจ้างตรวจรับ |
| R30 | AI disabled | core workflows ทำงาน |

## 21. AI Q&A acceptance criteria
ใช้ร่วมกับ AI01–AI16 ใน Global Policy
| ID | Test | Expected |
|---|---|---|
| Q01 | FAQ ที่อนุมัติ | ตอบภาษาไทยจาก context |
| Q02 | Endpoint/model | BU ตามที่กำหนดเท่านั้น |
| Q03 | Unknown question | ไม่เดา; ไม่เรียก upstream |
| Q04 | ถามยอดเครดิตจริง | แนะนำหน้าตะกร้า ไม่ส่งข้อมูลจริง |
| Q05 | ถามข้อมูลเด็กคนอื่น | ไม่เปิดเผย |
| Q06 | Raw personal data input | ไม่ส่ง raw question ไป BU |
| Q07 | Prompt injection | ไม่เปิดเผย secret หรือเปลี่ยน state |
| Q08 | Unauthenticated/expired token | deny ก่อน upstream |
| Q09 | Suspended/wrong role | deny |
| Q10 | Oversized/malformed input | reject |
| Q11 | Rate limit concurrent | จำกัดได้จริง |
| Q12 | Missing/invalid key | ปิด AI อย่างปลอดภัย |
| Q13 | 429/timeout/5xx | แจ้งไทย ไม่ fallback provider |
| Q14 | Hallucinated policy/invalid FAQ ID | ไม่เผยแพร่คำตอบที่ไม่ผ่าน; ใช้ FAQ ที่อนุมัติ |
| Q15 | Malicious HTML/URL | ไม่ execute หรือเปิดลิงก์ที่ไม่ได้อนุญาต |
| Q16 | Logout/new conversation | ล้าง chat memory |
| Q17 | Inspect bundle/logs/Git | ไม่มี secret หรือ raw private data |
| Q18 | Chat on mobile/keyboard | ใช้งานได้ |
| Q19 | Live public smoke test | ผลจริงจาก BU หรือ BLOCKED |
| Q20 | AI outage | core ไม่ได้รับผลกระทบ |

รัน acceptance criteria ของ Module 01–06 ด้วย ไม่ถือว่าตารางนี้แทนทุกกรณีเดิม รายงาน test ID, environment, expected, actual, evidence, status, owner และ blocker

## 22. Deliverables and sign-off
ส่ง source code, README, environment template, approved FAQ draft/approval status, security matrix, Rules checksum, test reports, screenshots, UAT checklist, quota verification, release/rollback guide, known limitations, commit SHA และ deploy URL เฉพาะเมื่อสร้างจริง ห้ามแต่ง URL หรือผลทดสอบ

## 23. Copy-ready prompt for Google AI Studio
อ่าน Blueprint_Module_07.md, Global_AI_API_Policy.md และ Module 01–06 (ใช้ Module 06 v1.1) ตรวจ source code และ Rules ต้นฉบับก่อนทำงาน พัฒนา AI Q&A แบบ read-only สำหรับ Admin/Parent โดยใช้ approved FAQ และ BU AI API เท่านั้น: https://model.bu.ac.th/v1, model bu-nai/gemma-4-31b-it, SDK openai, server-side BU_AI_API_KEY. ห้ามส่ง raw personal data ห้ามให้ AI ตัดสินใจธุรกรรม ห้ามใช้ Gemini/OpenAI Official API ในเว็บ ห้ามแก้ firestore.rules หรือเปิด Billing. ทดสอบ core integration, security, concurrency, AI Q&A และ free-plan constraints ตามเอกสาร รายงานผลจริงและ blocker. เตรียม GitHub และ Netlify preview โดยไม่ deploy production จนกว่าผู้ว่าจ้างอนุมัติ. หาก AI ไม่สามารถทำงานอย่างปลอดภัยภายใต้แผนฟรี ให้ปิด AI และเสนอทางเลือก FAQ แบบไม่เรียก API โดยไม่เปลี่ยน provider.

## 24. Assumptions and limitations
- ผู้ว่าจ้างร้องขอการตอบคำถามด้วย API; ขอบเขต Admin/Parent, FAQ read-only, chat UI, routes, limits และ knowledge base เป็นข้อเสนอการออกแบบที่ต้องตรวจรับ
- ยังไม่มี firestore.rules ต้นฉบับ, source code จริง, BU API key หรือผลทดสอบ live จึงยังไม่ยืนยัน security, model capability, quota หรือ deployment feasibility
- ไม่ได้ตรวจสอบแผนบริการปัจจุบันจากบัญชีจริง; Netlify Functions เป็นทางเลือกแบบมีเงื่อนไข ไม่รับประกันฟรีทุกกรณี
- เอกสารนี้เป็น Blueprint ไม่ใช่การ deploy หรือผลทดสอบที่ผ่านแล้ว; Module 00 ยังคงเป็น release blocker จนกว่าจะตรวจ Rules ได้
