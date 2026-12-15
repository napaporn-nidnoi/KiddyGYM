import {
  FALLBACK_STATIC_FAQS,
  isAllowlistedInternalRoute,
  type ClientApprovedFaqItem,
} from '../constants/approvedFaq';
import { auth } from './firebase';

export interface AiChatResult {
  answer: string;
  faqIds: string[];
  recommendedRoutes: string[];
  requestId: string;
  mode: 'bu-ai' | 'approved-faq-fallback' | 'policy-guidance' | 'no-match' | 'static-faq-offline';
}

export interface FaqCatalogResponse {
  knowledgeBaseVersion: string;
  aiLiveAvailable: boolean;
  items: ClientApprovedFaqItem[];
}

export function sanitizeAllowlistedRoutes(routes: unknown): string[] {
  if (!Array.isArray(routes)) return [];
  const clean: string[] = [];
  for (const r of routes) {
    if (typeof r === 'string' && isAllowlistedInternalRoute(r) && !clean.includes(r)) {
      clean.push(r);
    }
  }
  return clean;
}

export function searchStaticApprovedFaq(
  question: string,
  role: 'admin' | 'parent',
  catalog: ClientApprovedFaqItem[] = FALLBACK_STATIC_FAQS
): ClientApprovedFaqItem | null {
  const q = question.toLowerCase().trim();
  if (!q) return null;

  const scoped = catalog.filter((item) => item.audience === 'both' || item.audience === role);
  let best: { item: ClientApprovedFaqItem; score: number } | null = null;
  for (const item of scoped) {
    let score = 0;
    for (const kw of item.keywords) {
      if (q.includes(kw.toLowerCase())) {
        score += kw.length >= 4 ? 3 : 2;
      }
    }
    if (q === item.question.toLowerCase()) score += 10;
    if (score >= 2 && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best?.item ?? null;
}

export async function fetchApprovedFaqs(role: 'admin' | 'parent'): Promise<FaqCatalogResponse> {
  const fallbackItems = FALLBACK_STATIC_FAQS.filter(
    (item) => item.audience === 'both' || item.audience === role
  );

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      return {
        knowledgeBaseVersion: '2026.12.14-draft',
        aiLiveAvailable: false,
        items: fallbackItems,
      };
    }

    const res = await fetch('/api/faqs', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return {
        knowledgeBaseVersion: '2026.12.14-draft',
        aiLiveAvailable: false,
        items: fallbackItems,
      };
    }

    const data = (await res.json()) as {
      knowledgeBaseVersion?: string;
      aiLiveAvailable?: boolean;
      items?: ClientApprovedFaqItem[];
    };

    return {
      knowledgeBaseVersion: data.knowledgeBaseVersion || '2026.12.14-draft',
      aiLiveAvailable: Boolean(data.aiLiveAvailable),
      items: Array.isArray(data.items) && data.items.length > 0 ? data.items : fallbackItems,
    };
  } catch {
    return {
      knowledgeBaseVersion: '2026.12.14-draft',
      aiLiveAvailable: false,
      items: fallbackItems,
    };
  }
}

export async function askFaqAssistant(
  question: string,
  role: 'admin' | 'parent'
): Promise<AiChatResult> {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error('กรุณาพิมพ์คำถามก่อนส่งค่ะ');
  }
  if (trimmed.length > 500) {
    throw new Error('คำถามต้องยาวไม่เกิน 500 ตัวอักษรค่ะ');
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนใช้งานผู้ช่วยค่ะ');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);

  try {
    const res = await fetch('/.netlify/functions/bu-ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ question: trimmed }),
      signal: controller.signal,
    });

    const payload = (await res.json().catch(() => ({}))) as {
      answer?: string;
      faqIds?: string[];
      recommendedRoutes?: string[];
      requestId?: string;
      mode?: AiChatResult['mode'];
      error?: string;
      message?: string;
      fallbackFaq?: {
        id: string;
        question: string;
        answer: string;
        recommendedRoutes?: string[];
      };
    };

    if (!res.ok) {
      if (payload.error === 'AI_NOT_CONFIGURED' && payload.fallbackFaq) {
        return {
          answer: `[${payload.fallbackFaq.id}] ${payload.fallbackFaq.answer}\n\n(หมายเหตุ: ขณะนี้ระบบ AI Live ปิดใช้งานชั่วคราว แสดงคำตอบจากคู่มือ FAQ ที่อนุมัติแล้วค่ะ)`,
          faqIds: [payload.fallbackFaq.id],
          recommendedRoutes: sanitizeAllowlistedRoutes(payload.fallbackFaq.recommendedRoutes),
          requestId: payload.requestId || 'static-fallback',
          mode: 'static-faq-offline',
        };
      }
      throw new Error(payload.message || 'ไม่สามารถสอบถามผู้ช่วยได้ในขณะนี้');
    }

    return {
      answer: payload.answer || 'ไม่มีคำตอบในขณะนี้',
      faqIds: Array.isArray(payload.faqIds) ? payload.faqIds : [],
      recommendedRoutes: sanitizeAllowlistedRoutes(payload.recommendedRoutes),
      requestId: payload.requestId || '',
      mode: payload.mode || 'bu-ai',
    };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('การเชื่อมต่อผู้ช่วยหมดเวลา กรุณาลองใหม่อีกครั้งค่ะ');
    }
    if (err instanceof Error && err.message) {
      throw err;
    }
    const localMatch = searchStaticApprovedFaq(trimmed, role);
    if (localMatch) {
      return {
        answer: `[${localMatch.id}] ${localMatch.answer}`,
        faqIds: [localMatch.id],
        recommendedRoutes: sanitizeAllowlistedRoutes(localMatch.recommendedRoutes),
        requestId: 'local-faq-fallback',
        mode: 'static-faq-offline',
      };
    }
    throw new Error('เชื่อมต่อบริการตอบคำถามไม่ได้ชั่วคราว');
  } finally {
    clearTimeout(timeout);
  }
}
