import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'ค้นหา...',
  ariaLabel = 'ช่องค้นหา',
  className = '',
}: SearchBarProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748B]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-h-[44px] w-full rounded-2xl bg-white py-2.5 pr-10 pl-10 text-base text-[#243B35] shadow-sm ring-1 ring-[#D4EDE3] placeholder:text-[#64748B]/75 focus:ring-2 focus:ring-[#428D78] focus:outline-none sm:text-[14px]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="ล้างคำค้นหา"
          className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F5F9F8] hover:text-[#243B35]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
