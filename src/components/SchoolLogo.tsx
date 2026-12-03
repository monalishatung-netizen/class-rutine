import React from 'react';

interface SchoolLogoProps {
  logoDataUrl: string | null;
  schoolName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  logoDataUrl,
  schoolName = 'PB School Routine',
  size = 'sm',
}) => {
  const dim =
    size === 'lg' ? 'w-16 h-16' : size === 'md' ? 'w-11 h-11' : 'w-9 h-9';

  if (logoDataUrl) {
    return (
      <div
        className={`${dim} rounded-xl bg-white/95 p-0.5 shadow-sm ring-1 ring-white/40 overflow-hidden shrink-0 flex items-center justify-center`}
      >
        <img
          src={logoDataUrl}
          alt={`${schoolName} emblem`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dim} rounded-xl bg-white/95 shadow-sm ring-1 ring-white/50 shrink-0 flex items-center justify-center p-1`}
      aria-label="PB School Routine Crest"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
        {/* Outer Alpona Lotus Ring */}
        <circle cx="32" cy="32" r="28" stroke="#1e293b" strokeWidth="2" strokeDasharray="3 2" />
        <circle cx="32" cy="32" r="23" stroke="#be123c" strokeWidth="1.5" />
        {/* 8 Alpona Petals */}
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path
            key={deg}
            d="M32 6 C34 10, 34 13, 32 15 C30 13, 30 10, 32 6 Z"
            fill="#e11d48"
            opacity="0.85"
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
        {/* Open Book */}
        <path
          d="M17 37 C22 34, 27 34, 32 38 C37 34, 42 34, 47 37 L47 45 C42 42, 37 42, 32 45 C27 42, 22 42, 17 45 Z"
          fill="#1e3a8a"
        />
        <path
          d="M32 23 L32 44"
          stroke="#f8fafc"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Torch / Knowledge Flame */}
        <path
          d="M32 17 C35 21, 35 25, 32 28 C29 25, 29 21, 32 17 Z"
          fill="#f59e0b"
        />
      </svg>
    </div>
  );
};
