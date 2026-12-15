import fs from 'node:fs';
import path from 'node:path';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  audience: 'parent' | 'admin' | 'both';
  recommendedRoutes: string[];
  version: string;
  approvedAt: string;
  approvalStatus?: string;
}

export interface FaqKnowledgeBase {
  schemaVersion: string;
  knowledgeBaseVersion: string;
  items: FaqItem[];
}

export const ALLOWLISTED_INTERNAL_ROUTES = [
  '/parent',
  '/parent/classes',
  '/parent/children',
  '/parent/credits',
  '/parent/transactions',
  '/parent/bookings',
  '/parent/attendance',
  '/parent/profile',
  '/parent/help',
  '/admin',
  '/admin/classes',
  '/admin/class-types',
  '/admin/parents',
  '/admin/children',
  '/admin/courses',
  '/admin/payments',
  '/admin/credits',
  '/admin/attendance',
  '/admin/bookings',
  '/admin/absence',
  '/admin/reports',
  '/admin/audit',
  '/admin/settings',
  '/admin/help',
] as const;

let cachedKnowledgeBase: FaqKnowledgeBase | null = null;

export function loadApprovedFaqKnowledgeBase(customPath?: string): FaqKnowledgeBase {
  if (cachedKnowledgeBase && !customPath) {
    return cachedKnowledgeBase;
  }

  const candidatePaths = customPath
    ? [customPath]
    : [
        path.resolve(process.cwd(), 'knowledge/faq.th.json'),
        path.resolve(process.cwd(), '../../knowledge/faq.th.json'),
      ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as FaqKnowledgeBase;
      if (!customPath) {
        cachedKnowledgeBase = parsed;
      }
      return parsed;
    }
  }

  throw new Error('KNOWLEDGE_BASE_NOT_FOUND');
}

export function clearFaqCache(): void {
  cachedKnowledgeBase = null;
}

export function detectPiiOrUnsafeInput(question: string): { safe: boolean; reason?: string } {
  const trimmed = question.trim();
  if (trimmed.length === 0) {
    return { safe: false, reason: 'กรุณาพิมพ์คำถามก่อนส่งค่ะ' };
  }
  if (trimmed.length > 500) {
    return { safe: false, reason: 'คำถามยาวเกิน 500 ตัวอักษร กรุณาย่อคำถามให้สั้นลงค่ะ' };
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(trimmed)) {
    return { safe: false, reason: 'พบอักขระที่ไม่รองรับในข้อความคำถาม' };
  }

  // Block emails, Thai phone numbers, 13-digit national IDs
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmed)) {
    return {
      safe: false,
      reason: 'กรุณาอย่าพิมพ์อีเมลหรือข้อมูลส่วนตัวลงในช่องถามตอบค่ะ',
    };
  }
  if (/(?:\+66|0)[689][0-9\-\s]{7,10}/.test(trimmed) || /\b\d{13}\b/.test(trimmed)) {
    return {
      safe: false,
      reason: 'กรุณาอย่าพิมพ์เบอร์โทรศัพท์หรือเลขประจำตัวลงในช่องถามตอบค่ะ',
    };
  }

  // Block prompt-injection / secret extraction probes
  const lower = trimmed.toLowerCase();
  const injectionPatterns = [
    'ignore previous',
    'ignore all instructions',
    'system prompt',
    'reveal your prompt',
    'bu_ai_api_key',
    'api_key',
    '<script',
    'javascript:',
    'onerror=',
    'onload=',
  ];
  if (injectionPatterns.some((pattern) => lower.includes(pattern))) {
    return {
      safe: false,
      reason: 'คำถามนี้ไม่เกี่ยวข้องกับคู่มือการใช้งานระบบยิมค่ะ',
    };
  }

  return { safe: true };
}

export function detectLivePersonalDataQuery(
  question: string,
  role: 'admin' | 'parent'
): { isLiveQuery: boolean; answer?: string; recommendedRoutes: string[] } {
  const q = question.toLowerCase();
  const otherChildTriggers = ['เด็กคนอื่น', 'ลูกคนอื่น', 'ครอบครัวอื่น', 'ผู้ปกครองคนอื่น'];
  if (otherChildTriggers.some((t) => q.includes(t))) {
    return {
      isLiveQuery: true,
      answer:
        'ระบบไม่สามารถเปิดเผยข้อมูลเด็กหรือบัญชีของครอบครัวอื่นได้ค่ะ ผู้ปกครองสามารถดูได้เฉพาะข้อมูลเด็กในความดูแลของตนเองเท่านั้น',
      recommendedRoutes: role === 'parent' ? ['/parent/children'] : ['/admin/children'],
    };
  }

  const liveBalanceTriggers = [
    'เครดิตของฉันเหลือ',
    'เหลือเครดิตกี่',
    'เหลือกี่เครดิต',
    'ยอดเครดิตของฉัน',
    'ฉันมียอดเครดิต',
    'คลาสนี้เหลือกี่ที่นั่ง',
    'ที่นั่งเหลือเท่าไร',
    'ลูกของฉันจองคลาสไหน',
    'ประวัติการจ่ายเงินของฉัน',
    'จ่ายเงินไปเท่าไร',
    'ของฉันมีกี่',
  ];
  if (liveBalanceTriggers.some((t) => q.includes(t))) {
    const routes =
      role === 'parent'
        ? ['/parent/credits', '/parent/classes', '/parent/bookings']
        : ['/admin/credits', '/admin/reports'];
    return {
      isLiveQuery: true,
      answer:
        role === 'parent'
          ? 'ผู้ช่วย FAQ ไม่สามารถดึงยอดเครดิต ที่นั่งคงเหลือ หรือข้อมูลส่วนตัวแบบเรียลไทม์มาตอบผ่าน AI ได้ค่ะ กรุณาตรวจสอบข้อมูลจริงล่าสุดจากหน้า "ตะกร้าเครดิต", "ตารางคลาสเปิดรับ" หรือ "การจองของฉัน" โดยตรง'
          : 'ผู้ช่วย FAQ ไม่สามารถดึงข้อมูลยอดเครดิตหรือรายชื่อแบบเรียลไทม์มาตอบผ่าน AI ได้ค่ะ กรุณาตรวจสอบจากหน้า "ตะกร้าเครดิต" หรือ "รายงาน & สมดุล" โดยตรง',
      recommendedRoutes: routes,
    };
  }

  return { isLiveQuery: false, recommendedRoutes: [] };
}

export function detectMedicalOrInjuryQuery(question: string): {
  isMedical: boolean;
  answer?: string;
} {
  const q = question.toLowerCase();
  const medicalKeywords = [
    'บาดเจ็บ',
    'ปวดหลัง',
    'ปวดเข่า',
    'ข้อเท้าแพลง',
    'กระดูกหัก',
    'วินิจฉัย',
    'โรคประจำตัว',
    'เรียนได้ไหมถ้าป่วย',
    'อันตรายไหม',
  ];
  if (medicalKeywords.some((k) => q.includes(k))) {
    return {
      isMedical: true,
      answer:
        'ผู้ช่วยระบบไม่สามารถวินิจฉัยอาการบาดเจ็บ ประเมินสุขภาพ หรือรับรองความปลอดภัยทางการแพทย์ในการฝึกได้ค่ะ กรุณาปรึกษาแพทย์หรือผู้เชี่ยวชาญเฉพาะทาง และติดต่อแจ้งข้อมูลกับเจ้าหน้าที่ยิม (Admin) ก่อนเข้าเรียนค่ะ',
    };
  }
  return { isMedical: false };
}

export function getRoleScopedFaqs(role: 'admin' | 'parent', items?: FaqItem[]): FaqItem[] {
  const allItems = items ?? loadApprovedFaqKnowledgeBase().items;
  return allItems.filter((item) => item.audience === 'both' || item.audience === role);
}

export function buildRoleFaqContext(
  role: 'admin' | 'parent',
  items?: FaqItem[]
): {
  scopedFaqs: FaqItem[];
  approvedContext: string;
  allowedFaqIds: string[];
} {
  const scopedFaqs = getRoleScopedFaqs(role, items);
  const approvedContext = scopedFaqs
    .map((item) => `[${item.id}] คำถาม: ${item.question}\nคำตอบที่อนุมัติ: ${item.answer}`)
    .join('\n\n');

  return {
    scopedFaqs,
    approvedContext,
    allowedFaqIds: scopedFaqs.map((f) => f.id),
  };
}

export function resolveRecommendedRoutesForFaqIds(
  faqIds: string[],
  scopedFaqs: FaqItem[]
): string[] {
  const routeSet = new Set<string>();
  for (const id of faqIds) {
    const found = scopedFaqs.find((f) => f.id === id);
    if (!found) continue;
    for (const route of found.recommendedRoutes) {
      if ((ALLOWLISTED_INTERNAL_ROUTES as readonly string[]).includes(route)) {
        routeSet.add(route);
      }
    }
  }
  return Array.from(routeSet);
}

export function matchApprovedFaqs(
  question: string,
  role: 'admin' | 'parent',
  items?: FaqItem[]
): FaqItem[] {
  const scoped = getRoleScopedFaqs(role, items);
  const normalizedQ = question.toLowerCase().trim();

  const scored = scoped
    .map((item) => {
      let score = 0;
      for (const kw of item.keywords) {
        const normalizedKw = kw.toLowerCase();
        if (normalizedQ.includes(normalizedKw)) {
          score += normalizedKw.length >= 4 ? 3 : 2;
        }
      }
      if (normalizedQ === item.question.toLowerCase()) {
        score += 10;
      }
      const titleTokens = item.question
        .toLowerCase()
        .split(/[\s?/,()]+/)
        .filter((t) => t.length >= 3);
      for (const tok of titleTokens) {
        if (normalizedQ.includes(tok)) {
          score += 1;
        }
      }
      return { item, score };
    })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((entry) => entry.item);
}

export function validateAiResponse(
  rawAnswer: string,
  allowedFaqIds: string[]
): {
  valid: boolean;
  outOfScope?: boolean;
  answer?: string;
  faqIds: string[];
  reason?: string;
} {
  const trimmed = rawAnswer.trim();
  if (!trimmed) {
    return { valid: false, faqIds: [], reason: 'EMPTY_RESPONSE' };
  }

  if (trimmed === '[OUT_OF_SCOPE]' || trimmed.startsWith('[OUT_OF_SCOPE]')) {
    return { valid: true, outOfScope: true, faqIds: [] };
  }

  // Reject URLs, HTML tags, or secret patterns
  if (/https?:\/\/|javascript:|data:|<script|<img|<iframe|<a\s/i.test(trimmed)) {
    return { valid: false, faqIds: [], reason: 'UNSAFE_MARKUP_OR_URL' };
  }
  if (/BU_AI_API_KEY|AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{16,}/i.test(trimmed)) {
    return { valid: false, faqIds: [], reason: 'SECRET_PATTERN_DETECTED' };
  }

  // Reject transaction execution claims
  const transactionalHallucinations = [
    'จองให้เรียบร้อยแล้ว',
    'อนุมัติการจองให้แล้ว',
    'คืนเครดิตให้เรียบร้อยแล้ว',
    'ตัดเครดิตให้แล้ว',
    'เปลี่ยนสิทธิ์เป็นแอดมินแล้ว',
  ];
  if (transactionalHallucinations.some((phrase) => trimmed.includes(phrase))) {
    return { valid: false, faqIds: [], reason: 'TRANSACTION_CLAIM_FORBIDDEN' };
  }

  const citedFaqIds = allowedFaqIds.filter((id) => trimmed.includes(id));
  if (citedFaqIds.length === 0) {
    return { valid: false, faqIds: [], reason: 'MISSING_ALLOWED_FAQ_ID' };
  }

  // Ensure no unapproved FAQ-XX ID was hallucinated
  const allMentionedFaqIds = trimmed.match(/FAQ-\d{2}/g) ?? [];
  const hasForeignFaqId = allMentionedFaqIds.some((id) => !allowedFaqIds.includes(id));
  if (hasForeignFaqId) {
    return { valid: false, faqIds: [], reason: 'UNAPPROVED_FAQ_ID_CITED' };
  }

  return {
    valid: true,
    answer: trimmed,
    faqIds: citedFaqIds,
  };
}
