import React from 'react';

interface SchoolLogoProps {
  logoDataUrl: string | null;
  schoolName?: string;
  size?: 'sm' | 'md' | 'lg';
}

interface PBAppEmblemProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  rounded?: 'xl' | 'full';
  className?: string;
}

/**
 * Crisp, bold, high-contrast "PB" app emblem framed by a subtle Bengali Alpona accent ring.
 */
export const PBAppEmblem: React.FC<PBAppEmblemProps> = ({
  size = 'md',
  rounded = 'xl',
  className = '',
}) => {
  const dim =
    size === 'xl'
      ? 'w-20 h-20'
      : size === 'lg'
        ? 'w-16 h-16'
        : size === 'md'
          ? 'w-11 h-11'
          : 'w-9 h-9';

  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-2xl';

  return (
    <div
      className={`${dim} ${radiusClass} shadow-md ring-1 ring-white/30 overflow-hidden shrink-0 flex items-center justify-center bg-indigo-950 ${className}`}
      aria-label="PB School Routine Emblem"
    >
      <svg viewBox="0 0 128 128" className="w-full h-full" fill="none">
        <defs>
          <radialGradient id="pbEmblemGrad" cx="35%" cy="28%" r="75%">
            <stop offset="0%" stopColor="#312e81" />
            <stop offset="60%" stopColor="#1e1b4b" />
            <stop offset="100%" stopColor="#0f172a" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="128" height="128" fill="url(#pbEmblemGrad)" />
        <circle
          cx="64"
          cy="64"
          r="54"
          stroke="#fde68a"
          strokeOpacity="0.48"
          strokeWidth="1.5"
          strokeDasharray="3.5 3"
        />
        <circle cx="64" cy="64" r="49" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="1.6" />
        <circle cx="64" cy="64" r="43" stroke="#fde68a" strokeOpacity="0.32" strokeWidth="1.1" />

        {Array.from({ length: 12 }, (_, i) => i * 30).map((deg) => (
          <g key={deg} transform={`rotate(${deg} 64 64)`}>
            <path
              d="M58 15 Q64 9 70 15"
              stroke="#ffffff"
              strokeOpacity="0.72"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            <circle cx="64" cy="8.5" r="1.6" fill="#fde68a" />
          </g>
        ))}

        {/* Bold, High-Contrast "PB" Monogram */}
        <g transform="translate(64 64) scale(0.88) translate(-64.75 -64)">
          <path
            fill="#ffffff"
            fillRule="evenodd"
            d="M29 41 L49 41 C57 41 62 46.2 62 54.5 C62 62.8 57 68 49 68 L38.5 68 L38.5 87 L29 87 Z M38.5 49.5 L38.5 59.5 L47.5 59.5 C51 59.5 52.5 57.5 52.5 54.5 C52.5 51.5 51 49.5 47.5 49.5 Z"
          />
          <path
            fill="#ffffff"
            fillRule="evenodd"
            d="M67 41 L87 41 C94.5 41 99 45.2 99 52.2 C99 56.8 96.8 60.2 93.2 62 C97.6 63.8 100.5 67.8 100.5 73.5 C100.5 81.8 95.2 87 87 87 L67 87 Z M76.5 49 L76.5 58.8 L85.2 58.8 C88.2 58.8 89.8 57 89.8 53.9 C89.8 50.8 88.2 49 85.2 49 Z M76.5 66.8 L76.5 78.8 L86 78.8 C89.5 78.8 91.2 76.5 91.2 72.8 C91.2 69.1 89.5 66.8 86 66.8 Z"
          />
          <rect x="44" y="92.5" width="41.5" height="3.2" rx="1.6" fill="#fde68a" />
        </g>
      </svg>
    </div>
  );
};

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

  return <PBAppEmblem size={size} />;
};
