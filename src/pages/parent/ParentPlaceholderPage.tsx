import React from 'react';
import { Hammer, Mail, Phone, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ClayAvatar } from '../../components/common/ClayIllustrations';
import { StatusBadge } from '../../components/common/StatusBadge';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';

export function ParentProfilePage() {
  const { profile, parentRecord } = useAuth();
  const { guardianProfile, childrenList, eraFormat, setEraFormat } = usePrototypeApp();

  const displayName = parentRecord?.fullName ?? profile?.displayName ?? guardianProfile.name;
  const displayEmail = parentRecord?.email ?? profile?.email ?? guardianProfile.email;
  const displayPhone = parentRecord?.phone ?? guardianProfile.phone;
  const displayId = parentRecord?.parentId ?? guardianProfile.id;

  return (
    <div className="space-y-5">
      <section className="clay-card rounded-[24px] p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <ClayAvatar role="parent" size={72} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[22px] font-bold text-[#243B35]">
                {displayName}
              </h2>
              <StatusBadge status={guardianProfile.status} />
            </div>
            <p className="mt-1 text-[13px] text-[#64748B]">
              รหัสผู้ปกครอง {displayId} · เด็กในความดูแล {childrenList.length} คน (ข้อมูลจำลอง)
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-[#F5F9F8] p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B]">
              <Mail className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
              <span>อีเมล Google ที่ได้รับอนุญาต</span>
            </p>
            <p className="mt-1 font-mono text-[14px] font-medium text-[#243B35]">
              {displayEmail}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F9F8] p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B]">
              <Phone className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
              <span>เบอร์โทรศัพท์ติดต่อ</span>
            </p>
            <p className="mt-1 font-mono text-[14px] font-medium text-[#243B35]">
              {displayPhone}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#D4EDE3]/50 p-4">
          <div className="flex items-center gap-2.5 text-[13px] text-[#24594B]">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>รูปแบบการแสดงวันที่ในแอป (เขตเวลา Asia/Bangkok)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEraFormat('BE')}
              className={`min-h-[38px] rounded-xl px-3.5 text-[13px] font-semibold ${
                eraFormat === 'BE' ? 'bg-[#428D78] text-white' : 'bg-white text-[#243B35]'
              }`}
            >
              พ.ศ. (2569)
            </button>
            <button
              type="button"
              onClick={() => setEraFormat('AD')}
              className={`min-h-[38px] rounded-xl px-3.5 text-[13px] font-semibold ${
                eraFormat === 'AD' ? 'bg-[#428D78] text-white' : 'bg-white text-[#243B35]'
              }`}
            >
              ค.ศ. (2026)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ComingSoonPage({
  title,
  moduleNote,
  backPath,
}: {
  title: string;
  moduleNote: string;
  backPath: string;
}) {
  const navigate = useNavigate();

  return (
    <div className="clay-card flex flex-col items-center justify-center rounded-[24px] px-6 py-14 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EBE3F6] text-[#5B3E96]">
        <Hammer className="h-8 w-8" aria-hidden="true" />
      </div>
      <p className="mt-4 text-[13px] font-semibold text-[#5B3E96]">Coming Soon · กำลังพัฒนาในโมดูลถัดไป</p>
      <h2 className="mt-1 font-display text-[22px] font-bold text-[#243B35]">{title}</h2>
      <p className="mt-2 max-w-md text-[14px] text-[#64748B]">{moduleNote}</p>
      <button
        type="button"
        onClick={() => navigate(backPath)}
        className="clay-button-primary mt-6 min-h-[44px] rounded-2xl px-6 py-2.5 text-[14px] font-semibold"
      >
        กลับหน้าแดชบอร์ด
      </button>
    </div>
  );
}
