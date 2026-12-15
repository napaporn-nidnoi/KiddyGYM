import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, Search, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ChatPanel } from '../../components/ai/ChatPanel';
import {
  INTERNAL_ROUTE_LABELS,
  type ClientApprovedFaqItem,
} from '../../constants/approvedFaq';
import { fetchApprovedFaqs, sanitizeAllowlistedRoutes } from '../../services/aiService';

export function HelpPage() {
  const navigate = useNavigate();
  const [faqs, setFaqs] = useState<ClientApprovedFaqItem[]>([]);
  const [aiLiveAvailable, setAiLiveAvailable] = useState(false);
  const [kbVersion, setKbVersion] = useState('2026.12.14-draft');
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    let active = true;
    void fetchApprovedFaqs('parent').then((catalog) => {
      if (!active) return;
      setFaqs(catalog.items);
      setAiLiveAvailable(catalog.aiLiveAvailable);
      setKbVersion(catalog.knowledgeBaseVersion);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredFaqs = faqs.filter((item) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.keywords.some((k) => k.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="clay-banner rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold text-[#24594B]">
              ศูนย์ช่วยเหลือผู้ปกครอง · คู่มือเวอร์ชัน {kbVersion}
            </p>
            <h1 className="font-display text-[22px] font-bold text-[#243B35] sm:text-[26px]">
              คำถามที่พบบ่อย & ผู้ช่วยถามตอบ
            </h1>
            <p className="max-w-2xl text-[14px] text-[#243B35]/85">
              ค้นหาคำแนะนำการจองคลาสหลายเด็ก เครดิต FEFO การยกเลิกก่อนเรียน และการติดตามประวัติเข้าเรียน
            </p>
          </div>
          <div className="rounded-2xl bg-white/85 px-4 py-2.5 text-[12px] text-[#243B35] ring-1 ring-[#D4EDE3]">
            <p className="font-semibold">
              สถานะ AI Live: {aiLiveAvailable ? 'เปิดใช้งาน (BU AI)' : 'โหมดคู่มือ FAQ ออฟไลน์'}
            </p>
            <p className="text-[#64748B]">ตอบอ้างอิงเฉพาะข้อมูลที่ผ่านการตรวจรับเท่านั้น</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-6">
          <ChatPanel role="parent" />
        </div>

        <section
          aria-label="รายการคำถามที่พบบ่อย"
          className="clay-card space-y-4 rounded-[26px] p-5 lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#428D78]" aria-hidden="true" />
              <h2 className="font-display text-[18px] font-bold text-[#243B35]">
                คู่มือ FAQ สำหรับผู้ปกครอง
              </h2>
            </div>
            <span className="text-[12px] text-[#64748B] tabular-nums">
              {filteredFaqs.length} หัวข้อ
            </span>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <label htmlFor="parent-faq-search" className="sr-only">
              ค้นหาคำถามที่พบบ่อย
            </label>
            <input
              id="parent-faq-search"
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาคำถาม เช่น จองหลายคน, เครดิต, ยกเลิก..."
              className="min-h-[44px] w-full rounded-2xl border border-[#D4EDE3] bg-[#F5F9F8] py-2 pr-4 pl-10 text-[13px] text-[#243B35] focus:border-[#428D78] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            {filteredFaqs.map((faq) => {
              const routes = sanitizeAllowlistedRoutes(faq.recommendedRoutes);
              return (
                <article
                  key={faq.id}
                  className="rounded-2xl border border-[#E9F2EE] bg-[#F5F9F8]/65 p-4"
                >
                  <p className="text-[11px] font-semibold text-[#428D78]">
                    {faq.id} · อัปเดต {faq.approvedAt}
                  </p>
                  <h3 className="mt-1 font-display text-[15px] font-bold text-[#243B35]">
                    {faq.question}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#243B35]/90">
                    {faq.answer}
                  </p>
                  {routes.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {routes.map((route) => (
                        <button
                          key={route}
                          type="button"
                          onClick={() => navigate(route)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-[12px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]/60"
                        >
                          <span>{INTERNAL_ROUTE_LABELS[route] || route}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-2xl bg-[#DCE8F8]/45 p-3 text-[12px] text-[#243B35]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#24594B]" aria-hidden="true" />
            <p>
              ข้อมูลยอดเครดิตคงเหลือและสิทธิ์การจองจริงอ้างอิงตามฐานข้อมูล Cloud Firestore ที่หน้าหลักและหน้าตะกร้าเครดิตเท่านั้น
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
