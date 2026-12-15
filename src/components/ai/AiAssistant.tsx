import React, { useState } from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import { ChatPanel } from './ChatPanel';

interface AiAssistantProps {
  role: 'admin' | 'parent';
}

export function AiAssistant({ role }: AiAssistantProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed right-4 bottom-20 z-40 lg:right-6 lg:bottom-6">
      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="ผู้ช่วยตอบคำถามระบบ"
          className="w-[min(92vw,390px)] shadow-2xl"
        >
          <ChatPanel role={role} compact onClose={() => setOpen(false)} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="เปิดผู้ช่วยถามตอบ"
          className="clay-button-primary flex min-h-[48px] items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold shadow-lg focus-visible:outline-2 focus-visible:outline-[#24594B]"
        >
          <MessageCircleQuestion className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">ถาม-ตอบผู้ช่วย</span>
        </button>
      )}
    </div>
  );
}
