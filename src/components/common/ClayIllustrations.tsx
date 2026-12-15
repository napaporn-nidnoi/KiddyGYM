import React from 'react';

export function ClayAvatar({ role = 'parent', size = 56 }: { role?: 'parent' | 'admin'; size?: number }) {
  const bg = role === 'admin' ? '#DCE8F8' : '#EBE3F6';
  const outfit = role === 'admin' ? '#428D78' : '#9B8AE6';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-md"
    >
      <defs>
        <radialGradient id={`av-bg-${role}`} cx="35%" cy="25%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="100%" stopColor={bg} />
        </radialGradient>
        <radialGradient id="clay-skin" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFE9DA" />
          <stop offset="100%" stopColor="#F5C7AC" />
        </radialGradient>
      </defs>
      <circle cx="40" cy="40" r="38" fill={`url(#av-bg-${role})`} stroke="#FFFFFF" strokeWidth="3" />
      {/* Shoulders */}
      <path d="M18 70C20 55 30 50 40 50C50 50 60 55 62 70" fill={outfit} />
      {/* Hair back */}
      <circle cx="40" cy="34" r="19" fill="#5B3A29" />
      <circle cx="40" cy="14" r="8" fill="#5B3A29" />
      {/* Face */}
      <circle cx="40" cy="37" r="14.5" fill="url(#clay-skin)" />
      {/* Hair bangs */}
      <path d="M26 33C29 24 38 22 47 24C51 25 54 29 54 33C49 29 44 28 39 29C34 30 29 31 26 33Z" fill="#6E4733" />
      {/* Eyes & Smile */}
      <circle cx="34.5" cy="37.5" r="2" fill="#243B35" />
      <circle cx="45.5" cy="37.5" r="2" fill="#243B35" />
      <circle cx="31.5" cy="40.5" r="2.5" fill="#F69B95" fillOpacity="0.55" />
      <circle cx="48.5" cy="40.5" r="2.5" fill="#F69B95" fillOpacity="0.55" />
      <path d="M36 43C38.5 45.2 41.5 45.2 44 43" stroke="#8F4F43" strokeWidth="2" strokeLinecap="round" />
      {/* Ribbon / Whistle detail */}
      {role === 'parent' ? (
        <circle cx="47" cy="18" r="3.5" fill="#F6A6B2" />
      ) : (
        <rect x="36" y="54" width="8" height="4" rx="2" fill="#FFFFFF" />
      )}
    </svg>
  );
}

export function ClayGymnastHero({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 175"
      fill="none"
      className={className}
      role="img"
      aria-label="ภาพประกอบ 3 มิติ นักกีฬายิมนาสติกเด็กกับริบบิ้น"
    >
      <defs>
        <radialGradient id="skin3d" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFECE0" />
          <stop offset="100%" stopColor="#F2BFA2" />
        </radialGradient>
        <linearGradient id="mintSuit" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#65B89E" />
          <stop offset="100%" stopColor="#3B836F" />
        </linearGradient>
        <linearGradient id="ribbonFlow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A594F9" />
          <stop offset="50%" stopColor="#F6A6B2" />
          <stop offset="100%" stopColor="#F7CE68" />
        </linearGradient>
      </defs>
      {/* Soft floor mat */}
      <ellipse cx="110" cy="158" rx="82" ry="12" fill="#24594B" fillOpacity="0.12" />
      {/* Flowing gymnastics ribbon */}
      <path
        d="M150 56C174 34 198 46 196 68C194 92 162 92 170 116C175 130 198 130 206 118"
        stroke="url(#ribbonFlow)"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M150 56C174 34 198 46 196 68C194 92 162 92 170 116"
        stroke="#FFFFFF"
        strokeOpacity="0.38"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      {/* Hair bun & head */}
      <circle cx="110" cy="36" r="14" fill="#5A3928" />
      <circle cx="110" cy="36" r="16" stroke="#F6A6B2" strokeWidth="3.5" strokeDasharray="8 6" />
      <circle cx="110" cy="64" r="30" fill="#5A3928" />
      <circle cx="110" cy="68" r="24" fill="url(#skin3d)" />
      {/* Hair bangs */}
      <path d="M86 61C91 46 106 42 120 46C128 48 133 54 134 61C126 55 117 53 108 55C99 57 92 58 86 61Z" fill="#6B4531" />
      {/* Happy closed/sparkling eyes */}
      <path d="M97 68C99 65 103 65 105 68" stroke="#243B35" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M115 68C117 65 121 65 123 68" stroke="#243B35" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="94" cy="74" r="4" fill="#F69B95" fillOpacity="0.55" />
      <circle cx="126" cy="74" r="4" fill="#F69B95" fillOpacity="0.55" />
      <path d="M104 78C108 82 112 82 116 78" stroke="#8F4F43" strokeWidth="2.4" strokeLinecap="round" />
      {/* Body / Leotard */}
      <path d="M78 148C81 112 92 98 110 98C128 98 139 112 142 148Z" fill="url(#mintSuit)" />
      {/* Arms */}
      <path d="M86 108C70 106 58 92 60 76" stroke="url(#skin3d)" strokeWidth="12" strokeLinecap="round" />
      <path d="M134 108C144 94 148 76 150 58" stroke="url(#skin3d)" strokeWidth="12" strokeLinecap="round" />
      {/* Ribbon wand */}
      <line x1="150" y1="70" x2="150" y2="54" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      {/* Star sticker on leotard */}
      <path
        d="M110 114L112.6 119.3L118.4 120.1L114.2 124.2L115.2 130L110 127.3L104.8 130L105.8 124.2L101.6 120.1L107.4 119.3Z"
        fill="#FCE5D1"
      />
      {/* Floating clay hoop & ball */}
      <circle cx="48" cy="116" r="15" stroke="#9B8AE6" strokeWidth="5.5" fill="none" />
      <circle cx="46" cy="52" r="8" fill="#F7CE68" />
    </svg>
  );
}

export function ClayCoachHero({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 175"
      fill="none"
      className={className}
      role="img"
      aria-label="ภาพประกอบ 3 มิติ ผู้ดูแลยิมนาสติกและอุปกรณ์ฝึก"
    >
      <defs>
        <linearGradient id="coachCard" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCE8F8" />
        </linearGradient>
        <linearGradient id="ringMint" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#5BB49B" />
          <stop offset="100%" stopColor="#24594B" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="156" rx="80" ry="11" fill="#24594B" fillOpacity="0.12" />
      {/* Gymnastics rings */}
      <line x1="64" y1="10" x2="64" y2="56" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <circle cx="64" cy="74" r="18" stroke="url(#ringMint)" strokeWidth="7" fill="none" />
      <line x1="156" y1="10" x2="156" y2="46" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <circle cx="156" cy="64" r="18" stroke="#9B8AE6" strokeWidth="7" fill="none" />
      {/* Clay Clipboard */}
      <rect x="82" y="34" width="64" height="92" rx="16" fill="url(#coachCard)" stroke="#FFFFFF" strokeWidth="4" />
      <rect x="98" y="26" width="32" height="14" rx="7" fill="#428D78" />
      <rect x="95" y="56" width="38" height="8" rx="4" fill="#428D78" />
      <rect x="95" y="74" width="28" height="8" rx="4" fill="#A594F9" />
      <rect x="95" y="92" width="34" height="8" rx="4" fill="#F5A67E" />
      {/* Checkmark clay badge */}
      <circle cx="144" cy="116" r="18" fill="#16A34A" />
      <path d="M136 116L141.5 121.5L152 111" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClayStarMascot({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-sm">
      <defs>
        <radialGradient id="star3d" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF4B8" />
          <stop offset="100%" stopColor="#F5BD41" />
        </radialGradient>
      </defs>
      <path
        d="M32 6L39.6 21.4L56.6 23.9L44.3 35.9L47.2 52.8L32 44.8L16.8 52.8L19.7 35.9L7.4 23.9L24.4 21.4L32 6Z"
        fill="url(#star3d)"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="27" cy="30" r="2.2" fill="#243B35" />
      <circle cx="37" cy="30" r="2.2" fill="#243B35" />
      <path d="M29 35C30.8 36.8 33.2 36.8 35 35" stroke="#243B35" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ClayGymProp({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 110" fill="none" className={className} aria-hidden="true">
      {/* Clay Trophy / Mat Prop */}
      <ellipse cx="55" cy="96" rx="34" ry="8" fill="#24594B" fillOpacity="0.12" />
      <rect x="38" y="82" width="34" height="12" rx="6" fill="#E6C79C" />
      <path d="M32 30H78L72 64C70 73 63 78 55 78C47 78 40 73 38 64L32 30Z" fill="#F7CE68" />
      <path d="M32 36C22 36 18 46 24 54C28 59 34 58 37 56" stroke="#F5B041" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M78 36C88 36 92 46 86 54C82 59 76 58 73 56" stroke="#F5B041" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M55 41L57.5 46.2L63.2 47L59.1 51L60.1 56.7L55 54L49.9 56.7L50.9 51L46.8 47L52.5 46.2Z" fill="#FFFFFF" />
    </svg>
  );
}
