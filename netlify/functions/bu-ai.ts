import crypto from 'node:crypto';
import { authenticateCaller, AuthError } from './lib/auth.ts';
import { answerApprovedFaq, BuAiError, type BuChatCompletionClient } from './lib/buAiClient.ts';
import {
  buildRoleFaqContext,
  detectLivePersonalDataQuery,
  detectMedicalOrInjuryQuery,
  detectPiiOrUnsafeInput,
  matchApprovedFaqs,
  resolveRecommendedRoutesForFaqIds,
  validateAiResponse,
  type FaqItem,
} from './lib/faq.ts';
import { checkAndConsumeRateLimit } from './lib/rateLimit.ts';

export interface ProxyRequest {
  method: string;
  headers: Record<string, string | undefined>;
  body: string | null;
}

export interface ProxyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export interface BuAiResponsePayload {
  answer: string;
  faqIds: string[];
  recommendedRoutes: string[];
  requestId: string;
  mode: 'bu-ai' | 'approved-faq-fallback' | 'policy-guidance' | 'no-match';
  rateLimitDistributed: boolean;
}

const MAX_BODY_BYTES = 4096;

function jsonResponse(
  statusCode: number,
  payload: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): ProxyResponse {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders ?? {}),
    },
    body: JSON.stringify(payload),
  };
}

function getHeaderCaseInsensitive(
  headers: Record<string, string | undefined>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return v;
    }
  }
  return undefined;
}

export async function processBuAiRequest(
  req: ProxyRequest,
  deps?: {
    projectId?: string;
    databaseId?: string;
    fetchFn?: typeof fetch;
    faqItems?: FaqItem[];
    aiClientOverride?: BuChatCompletionClient;
    apiKeyOverride?: string;
    aiEnabledOverride?: boolean;
    nowSec?: number;
    nowMs?: number;
  }
): Promise<ProxyResponse> {
  const requestId = `req_${crypto.randomBytes(6).toString('hex')}`;

  if (req.method.toUpperCase() !== 'POST') {
    return jsonResponse(405, {
      error: 'METHOD_NOT_ALLOWED',
      message: 'รองรับเฉพาะเมธอด POST เท่านั้น',
      requestId,
    });
  }

  const rawBody = req.body ?? '';
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return jsonResponse(413, {
      error: 'PAYLOAD_TOO_LARGE',
      message: 'ขนาดคำขอเกิน 4 KB ที่กำหนด',
      requestId,
    });
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return jsonResponse(400, {
      error: 'INVALID_JSON',
      message: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง',
      requestId,
    });
  }

  if (
    !parsedBody ||
    typeof parsedBody !== 'object' ||
    Array.isArray(parsedBody) ||
    Object.keys(parsedBody).some((k) => k !== 'question') ||
    typeof (parsedBody as { question?: unknown }).question !== 'string'
  ) {
    return jsonResponse(400, {
      error: 'INVALID_INPUT',
      message: 'กรุณาส่งเฉพาะฟิลด์ question ที่เป็นข้อความเท่านั้น',
      requestId,
    });
  }

  const question = (parsedBody as { question: string }).question.trim();

  // 1. Verify Firebase ID Token + Active Account/Role via Firestore REST (respecting Rules)
  let caller;
  try {
    const authHeader = getHeaderCaseInsensitive(req.headers, 'authorization');
    caller = await authenticateCaller(authHeader, {
      projectId: deps?.projectId,
      databaseId: deps?.databaseId,
      fetchFn: deps?.fetchFn,
      nowSec: deps?.nowSec,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse(err.statusCode, {
        error: err.code,
        message: err.message,
        requestId,
      });
    }
    return jsonResponse(401, {
      error: 'UNAUTHORIZED',
      message: 'ไม่สามารถยืนยันตัวตนได้',
      requestId,
    });
  }

  // 2. Validate input & block PII or prompt injection before anything else
  const safety = detectPiiOrUnsafeInput(question);
  if (!safety.safe) {
    return jsonResponse(400, {
      error: 'UNSAFE_OR_INVALID_QUESTION',
      message: safety.reason || 'คำถามไม่ผ่านการตรวจสอบความปลอดภัย',
      requestId,
    });
  }

  // 3. Enforce per-UID + daily global rate limits
  const rate = checkAndConsumeRateLimit(caller.uid, { nowMs: deps?.nowMs });
  if (!rate.allowed) {
    return jsonResponse(
      429,
      {
        error: rate.reason || 'RATE_LIMITED',
        message:
          rate.reason === 'DAILY_GLOBAL_BUDGET'
            ? 'โควตาการใช้งานผู้ช่วยวันนี้เต็มแล้ว กรุณาดูคู่มือ FAQ หรือลองใหม่พรุ่งนี้ค่ะ'
            : `ส่งคำถามถี่เกินไป กรุณารอสัก ${rate.retryAfterSec} วินาทีแล้วลองใหม่อีกครั้งค่ะ`,
        requestId,
      },
      { 'Retry-After': String(rate.retryAfterSec) }
    );
  }

  // 4. Deterministic non-API guards for medical questions & live personal data queries
  const medical = detectMedicalOrInjuryQuery(question);
  if (medical.isMedical && medical.answer) {
    const body: BuAiResponsePayload = {
      answer: medical.answer,
      faqIds: [],
      recommendedRoutes: [caller.role === 'parent' ? '/parent/classes' : '/admin'],
      requestId,
      mode: 'policy-guidance',
      rateLimitDistributed: rate.isDistributed,
    };
    return jsonResponse(200, body as unknown as Record<string, unknown>);
  }

  const liveQuery = detectLivePersonalDataQuery(question, caller.role);
  if (liveQuery.isLiveQuery && liveQuery.answer) {
    const body: BuAiResponsePayload = {
      answer: liveQuery.answer,
      faqIds: [],
      recommendedRoutes: liveQuery.recommendedRoutes,
      requestId,
      mode: 'policy-guidance',
      rateLimitDistributed: rate.isDistributed,
    };
    return jsonResponse(200, body as unknown as Record<string, unknown>);
  }

  // 5. Prepare full role-scoped approved FAQ knowledge base + keyword fallback candidate
  const { scopedFaqs, approvedContext, allowedFaqIds } = buildRoleFaqContext(
    caller.role,
    deps?.faqItems
  );
  const keywordMatches = matchApprovedFaqs(question, caller.role, scopedFaqs);

  // 6. Activate BU AI automatically when BU_AI_API_KEY is configured (unless AI_ENABLED=false)
  const aiEnabled =
    deps?.aiEnabledOverride ?? process.env.AI_ENABLED !== 'false';
  const hasApiKey = Boolean(deps?.apiKeyOverride ?? process.env.BU_AI_API_KEY);

  if (!aiEnabled || !hasApiKey) {
    if (keywordMatches.length === 0) {
      const body: BuAiResponsePayload = {
        answer:
          'ขออภัย ยังไม่มีข้อมูลที่ยืนยันได้ในคู่มือ FAQ สำหรับคำถามนี้ กรุณาติดต่อผู้ดูแลยิม (Admin) โดยตรงค่ะ',
        faqIds: [],
        recommendedRoutes: [caller.role === 'parent' ? '/parent/help' : '/admin/help'],
        requestId,
        mode: 'no-match',
        rateLimitDistributed: rate.isDistributed,
      };
      return jsonResponse(200, body as unknown as Record<string, unknown>);
    }

    const fallbackRoutes = resolveRecommendedRoutesForFaqIds(
      [keywordMatches[0].id],
      scopedFaqs
    );
    return jsonResponse(503, {
      error: 'AI_NOT_CONFIGURED',
      message:
        'ระบบวิเคราะห์คำตอบด้วย AI ยังไม่ได้ตั้งค่า API Key บนเซิร์ฟเวอร์ แสดงคำตอบจากคู่มือ FAQ ที่อนุมัติแล้วแทนค่ะ',
      fallbackFaq: {
        id: keywordMatches[0].id,
        question: keywordMatches[0].question,
        answer: keywordMatches[0].answer,
        recommendedRoutes: fallbackRoutes,
      },
      requestId,
    });
  }

  // 7. Call Bangkok University AI (bu-nai/gemma-4-31b-it) to analyze the sanitized question against approved FAQs
  try {
    const rawAiAnswer = await answerApprovedFaq(approvedContext, question, {
      apiKey: deps?.apiKeyOverride,
      clientOverride: deps?.aiClientOverride,
    });

    const validation = validateAiResponse(rawAiAnswer, allowedFaqIds);
    if (validation.outOfScope) {
      const body: BuAiResponsePayload = {
        answer:
          'ขออภัย ยังไม่มีข้อมูลที่ยืนยันได้ในคู่มือ FAQ สำหรับคำถามนี้ กรุณาติดต่อผู้ดูแลยิม (Admin) โดยตรงค่ะ',
        faqIds: [],
        recommendedRoutes: [caller.role === 'parent' ? '/parent/help' : '/admin/help'],
        requestId,
        mode: 'no-match',
        rateLimitDistributed: rate.isDistributed,
      };
      return jsonResponse(200, body as unknown as Record<string, unknown>);
    }

    if (!validation.valid || !validation.answer) {
      if (keywordMatches.length > 0) {
        const body: BuAiResponsePayload = {
          answer: `[${keywordMatches[0].id}] ${keywordMatches[0].answer}`,
          faqIds: [keywordMatches[0].id],
          recommendedRoutes: resolveRecommendedRoutesForFaqIds(
            [keywordMatches[0].id],
            scopedFaqs
          ),
          requestId,
          mode: 'approved-faq-fallback',
          rateLimitDistributed: rate.isDistributed,
        };
        return jsonResponse(200, body as unknown as Record<string, unknown>);
      }
      const body: BuAiResponsePayload = {
        answer:
          'ขออภัย ยังไม่มีข้อมูลที่ยืนยันได้ในคู่มือ FAQ สำหรับคำถามนี้ กรุณาติดต่อผู้ดูแลยิม (Admin) โดยตรงค่ะ',
        faqIds: [],
        recommendedRoutes: [caller.role === 'parent' ? '/parent/help' : '/admin/help'],
        requestId,
        mode: 'no-match',
        rateLimitDistributed: rate.isDistributed,
      };
      return jsonResponse(200, body as unknown as Record<string, unknown>);
    }

    const body: BuAiResponsePayload = {
      answer: validation.answer,
      faqIds: validation.faqIds,
      recommendedRoutes: resolveRecommendedRoutesForFaqIds(validation.faqIds, scopedFaqs),
      requestId,
      mode: 'bu-ai',
      rateLimitDistributed: rate.isDistributed,
    };
    return jsonResponse(200, body as unknown as Record<string, unknown>);
  } catch (err) {
    if (err instanceof BuAiError) {
      return jsonResponse(err.statusCode, {
        error: err.code,
        message: err.message,
        requestId,
      });
    }
    return jsonResponse(502, {
      error: 'AI_UPSTREAM_FAILED',
      message: 'เชื่อมต่อบริการตอบคำถามไม่ได้ชั่วคราว',
      requestId,
    });
  }
}

export async function handler(event: {
  httpMethod?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
}): Promise<ProxyResponse> {
  return processBuAiRequest({
    method: event.httpMethod || 'GET',
    headers: event.headers || {},
    body: event.body ?? null,
  });
}
