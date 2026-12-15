import OpenAI from 'openai';

export const BU_AI_BASE_URL = 'https://model.bu.ac.th/v1';
export const BU_AI_MODEL = 'bu-nai/gemma-4-31b-it';

export interface BuChatCompletionClient {
  chat: {
    completions: {
      create(params: {
        model: string;
        messages: Array<{ role: 'system' | 'user'; content: string }>;
        temperature?: number;
        max_tokens?: number;
      }): Promise<{
        choices: Array<{ message?: { content?: string | null } }>;
      }>;
    };
  };
}

export class BuAiError extends Error {
  code: string;
  statusCode: number;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function sanitizeQuestionForAi(question: string): string {
  return question
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 500);
}

export async function answerApprovedFaq(
  approvedContext: string,
  userQuestion: string,
  options?: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    clientOverride?: BuChatCompletionClient;
  }
): Promise<string> {
  const apiKey = options?.apiKey ?? process.env.BU_AI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new BuAiError(
      503,
      'AI_NOT_CONFIGURED',
      'ผู้ช่วย AI ยังไม่พร้อมใช้งาน กรุณาดูคู่มือ FAQ หรือติดต่อผู้ดูแลยิมค่ะ'
    );
  }

  const configuredBaseUrl = options?.baseUrl ?? process.env.BU_AI_BASE_URL ?? BU_AI_BASE_URL;
  const configuredModel = options?.model ?? process.env.BU_AI_MODEL ?? BU_AI_MODEL;

  if (configuredBaseUrl !== BU_AI_BASE_URL || configuredModel !== BU_AI_MODEL) {
    throw new BuAiError(500, 'AI_CONFIG_INVALID', 'การตั้งค่าผู้ให้บริการ AI ไม่ตรงตามนโยบายที่อนุญาต');
  }

  const cleanQuestion = sanitizeQuestionForAi(userQuestion);
  if (!approvedContext.trim() || !cleanQuestion) {
    throw new BuAiError(400, 'AI_CONTEXT_INVALID', 'ไม่มีข้อมูล FAQ ที่อนุมัติหรือคำถามไม่ถูกต้อง');
  }

  const client: BuChatCompletionClient =
    options?.clientOverride ??
    new OpenAI({
      apiKey,
      baseURL: BU_AI_BASE_URL,
      timeout: 15000,
      maxRetries: 0,
    });

  const prompt = [
    'คุณคือผู้ช่วยตอบคำถามแบบอ่านอย่างเดียว (Read-Only FAQ Assistant) สำหรับระบบจัดการคลาสยิมนาสติกและเครดิต KiddyGym',
    'กติกาเคร่งครัด:',
    '1. วิเคราะห์คำถามของผู้ใช้โดยอ้างอิงเฉพาะข้อเท็จจริงจากคลัง FAQ ที่อนุมัติด้านล่างเท่านั้น ห้ามแต่งตัวเลข ราคา วันหมดอายุ หรือข้อมูลที่ไม่มีใน FAQ',
    '2. ตอบเป็นภาษาไทยที่สุภาพ กระชับ เข้าใจง่าย ตรงประเด็นกับคำถามของผู้ใช้ และระบุรหัส FAQ ที่ใช้อ้างอิงในคำตอบ เช่น [FAQ-01] หรือ [FAQ-06]',
    '3. ห้ามใส่ลิงก์ URL ภายนอก ห้ามใส่แท็ก HTML และห้ามพูดว่าได้ดำเนินการจอง คืนเครดิต เช็คชื่อ หรือแก้ไขข้อมูลให้แล้ว',
    '4. หากคำถามไม่เกี่ยวข้องกับระบบยิมนาสติก หรือไม่มีข้อมูลใดในคลัง FAQ ที่ตอบได้ ให้ตอบสั้นๆ เพียงคำเดียวว่า [OUT_OF_SCOPE]',
    '',
    'คลัง FAQ ที่อนุมัติแล้ว:',
    approvedContext,
    '',
    `คำถามของผู้ใช้: ${cleanQuestion}`,
  ].join('\n');

  try {
    const completion = await client.chat.completions.create({
      model: BU_AI_MODEL,
      temperature: 0.2,
      max_tokens: 450,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    const answer = completion.choices[0]?.message?.content;
    if (!answer || !answer.trim()) {
      throw new BuAiError(502, 'AI_EMPTY_RESPONSE', 'ไม่สามารถสร้างคำตอบได้ในขณะนี้');
    }
    return answer.trim();
  } catch (err: unknown) {
    if (err instanceof BuAiError) {
      throw err;
    }
    const status = (err as { status?: number })?.status;
    if (status === 401 || status === 403) {
      throw new BuAiError(503, 'AI_UPSTREAM_UNAUTHORIZED', 'AI ยังไม่พร้อมใช้งานในขณะนี้');
    }
    if (status === 429) {
      throw new BuAiError(429, 'AI_UPSTREAM_RATE_LIMITED', 'ระบบ AI มีผู้ใช้งานจำนวนมาก กรุณาลองใหม่ภายหลัง');
    }
    throw new BuAiError(502, 'AI_UPSTREAM_FAILED', 'เชื่อมต่อบริการตอบคำถามไม่ได้ชั่วคราว');
  }
}
