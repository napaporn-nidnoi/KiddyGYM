import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  ADMIN_QUICK_QUESTIONS,
  INTERNAL_ROUTE_LABELS,
  PARENT_QUICK_QUESTIONS,
} from '../../constants/approvedFaq';
import { useAuth } from '../../hooks/useAuth';
import { askFaqAssistant, type AiChatResult } from '../../services/aiService';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user' | 'error';
  text: string;
  faqIds?: string[];
  recommendedRoutes?: string[];
  mode?: AiChatResult['mode'];
  retryQuestion?: string;
}

interface ChatPanelProps {
  role: 'admin' | 'parent';
  compact?: boolean;
  onClose?: () => void;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  sender: 'assistant',
  text: 'สวัสดีค่ะ ฉันคือผู้ช่วยตอบคำถามเกี่ยวกับการจองคลาสและการใช้บริการ',
};

export function ChatPanel({ role, compact = false, onClose }: ChatPanelProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const lastUidRef = useRef<string | null>(user?.uid ?? null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Clear in-memory chat whenever user logs out or switches UID
  useEffect(() => {
    const currentUid = user?.uid ?? null;
    if (lastUidRef.current !== currentUid) {
      lastUidRef.current = currentUid;
      setMessages([WELCOME_MESSAGE]);
      setInput('');
    }
  }, [user?.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const quickQuestions = role === 'admin' ? ADMIN_QUICK_QUESTIONS : PARENT_QUICK_QUESTIONS;

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE]);
    setInput('');
  };

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const result = await askFaqAssistant(trimmed, role);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'assistant',
          text: result.answer,
          faqIds: result.faqIds,
          recommendedRoutes: result.recommendedRoutes,
          mode: result.mode,
        },
      ]);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'ไม่สามารถสอบถามผู้ช่วยได้ในขณะนี้';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          sender: 'error',
          text: errMsg,
          retryQuestion: trimmed,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(input);
  };

  return (
    <section
      aria-label="หน้าต่างผู้ช่วยตอบคำถาม FAQ"
      className={`clay-card flex flex-col overflow-hidden rounded-[26px] border border-[#D4EDE3] bg-white ${
        compact ? 'h-[540px] max-h-[82vh]' : 'min-h-[540px]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E9F2EE] bg-[#F5F9F8] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D4EDE3] text-[#24594B]">
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-[15px] font-bold text-[#243B35]">
              ผู้ช่วยถามตอบ (Read-Only FAQ)
            </h2>
            <p className="truncate text-[11px] text-[#64748B]">
              {role === 'admin' ? 'โหมดผู้ดูแลยิม' : 'โหมดผู้ปกครอง'} · อ้างอิงคู่มือระบบ
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            aria-label="เริ่มสนทนาใหม่"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#24594B] ring-1 ring-[#D4EDE3] transition-colors hover:bg-[#D4EDE3]/50 focus-visible:outline-2 focus-visible:outline-[#428D78]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เริ่มใหม่</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างผู้ช่วย"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#64748B] ring-1 ring-[#D4EDE3] hover:bg-[#FCE5D1]/60 hover:text-[#243B35] focus-visible:outline-2 focus-visible:outline-[#428D78]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Privacy & Accuracy Notice */}
      <div className="border-b border-[#FCE5D1] bg-[#FCE5D1]/45 px-4 py-2 text-[12px] text-[#243B35]">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
          <p>
            กรุณาอย่าส่งชื่อเด็ก เบอร์โทร อีเมล หรือข้อมูลการชำระเงิน · AI อาจตอบคลาดเคลื่อนได้
            กรุณาตรวจสอบยอดจริงในหน้าระบบโดยตรง
          </p>
        </div>
      </div>

      {/* Quick Questions */}
      <div className="border-b border-[#E9F2EE] bg-white px-4 py-2.5">
        <p className="mb-1.5 text-[11px] font-semibold text-[#64748B]">คำถามยอดนิยม</p>
        <div className="flex flex-wrap gap-1.5">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => void submitQuestion(q)}
              className="min-h-[34px] rounded-xl bg-[#F5F9F8] px-2.5 py-1 text-[12px] font-medium text-[#24594B] ring-1 ring-[#D4EDE3] transition-colors hover:bg-[#D4EDE3] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#428D78]"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-[#F5F9F8]/60 p-4" aria-live="polite">
        {messages.map((msg) => {
          if (msg.sender === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#428D78] px-3.5 py-2.5 text-[13px] leading-relaxed text-white">
                  {msg.text}
                </div>
              </div>
            );
          }

          if (msg.sender === 'error') {
            return (
              <div
                key={msg.id}
                className="rounded-2xl border border-[#DC2626]/25 bg-white p-3 text-[13px] text-[#243B35]"
              >
                <div className="flex items-start gap-2 text-[#DC2626]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="font-medium">{msg.text}</p>
                </div>
                {msg.retryQuestion && (
                  <button
                    type="button"
                    onClick={() => void submitQuestion(msg.retryQuestion!)}
                    className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#FCE5D1] px-3 py-1 text-[12px] font-semibold text-[#243B35] hover:bg-[#FCE5D1]/80"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    ลองส่งอีกครั้ง
                  </button>
                )}
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex justify-start">
              <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm border border-[#D4EDE3] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#243B35]">
                <p className="whitespace-pre-line">{msg.text}</p>

                {(msg.faqIds && msg.faqIds.length > 0) || msg.mode === 'bu-ai' ? (
                  <p className="text-[11px] font-medium text-[#64748B]">
                    {msg.mode === 'bu-ai' ? 'วิเคราะห์โดย BU AI' : 'คู่มือระบบ'}
                    {msg.faqIds && msg.faqIds.length > 0
                      ? ` · แหล่งอ้างอิง: ${msg.faqIds.join(' · ')}`
                      : ''}
                  </p>
                ) : null}

                {msg.recommendedRoutes && msg.recommendedRoutes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.recommendedRoutes.map((route) => (
                      <button
                        key={route}
                        type="button"
                        onClick={() => {
                          navigate(route);
                          onClose?.();
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#DCE8F8] px-2.5 py-1 text-[12px] font-semibold text-[#243B35] transition-colors hover:bg-[#DCE8F8]/80 focus-visible:outline-2 focus-visible:outline-[#428D78]"
                      >
                        <span>{INTERNAL_ROUTE_LABELS[route] || route}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[#D4EDE3] bg-white px-3.5 py-2.5 text-[13px] text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#428D78]" aria-hidden="true" />
              <span>กำลังค้นหาคำตอบจากคู่มือที่อนุมัติ...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleFormSubmit}
        className="flex items-center gap-2 border-t border-[#E9F2EE] bg-white p-3"
      >
        <label htmlFor={`ai-chat-input-${role}`} className="sr-only">
          พิมพ์คำถามเกี่ยวกับการใช้งานระบบ
        </label>
        <input
          id={`ai-chat-input-${role}`}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          disabled={sending}
          placeholder="ถามวิธีจอง ดูเครดิต หรือยกเลิกคลาส..."
          className="min-h-[44px] flex-1 rounded-2xl border border-[#D4EDE3] bg-[#F5F9F8] px-3.5 py-2 text-[13px] text-[#243B35] placeholder:text-[#64748B] focus:border-[#428D78] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="ส่งคำถาม"
          className="clay-button-primary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>ส่ง</span>
        </button>
      </form>
    </section>
  );
}
