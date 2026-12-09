import React from 'react';
import { NavSection } from '../types/school';

interface AlponaBackdropProps {
  section: NavSection;
}

/**
 * Renders a unique, authentic Bengali Alpona vector artwork per page inspired by
 * traditional Bangla alpona motifs (Padma lotus, Sankha conch, Kalka paisley, Lata-Pata creepers,
 * Chakri sun-wheel, and Mandira borders) balanced at subtle opacity for crisp foreground contrast.
 */
export const AlponaBackdrop: React.FC<AlponaBackdropProps> = ({ section }) => {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden -z-10 select-none"
      aria-hidden="true"
    >
      {section === 'dashboard' && (
        <>
          {/* Shoto-Dala Padma (Hundred-Petal Lotus) Mandala + Rice-Paste Bindu Rim */}
          <svg
            viewBox="0 0 460 460"
            className="absolute -right-24 -bottom-24 w-[470px] h-[470px] text-rose-900 opacity-[0.065]"
            fill="none"
          >
            <circle cx="230" cy="230" r="205" stroke="currentColor" strokeWidth="2.5" strokeDasharray="8 6" />
            <circle cx="230" cy="230" r="184" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="230" cy="230" r="136" stroke="currentColor" strokeWidth="2" />
            <circle cx="230" cy="230" r="88" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
            <circle cx="230" cy="230" r="40" stroke="currentColor" strokeWidth="2.5" />
            {Array.from({ length: 16 }, (_, i) => i * 22.5).map((deg) => (
              <g key={deg} transform={`rotate(${deg} 230 230)`}>
                <path
                  d="M208 46 Q230 20 252 46"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M230 48 C246 78, 244 104, 230 132 C216 104, 214 78, 230 48 Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <line x1="230" y1="62" x2="230" y2="118" stroke="currentColor" strokeWidth="1.2" />
                <circle cx="230" cy="26" r="4" fill="currentColor" />
              </g>
            ))}
          </svg>
          {/* Complementary Corner Lata-Pata Creeper */}
          <svg
            viewBox="0 0 260 260"
            className="absolute -left-12 top-32 w-64 h-64 text-indigo-900 opacity-[0.055]"
            fill="none"
          >
            {Array.from({ length: 12 }, (_, i) => i * 30).map((deg) => (
              <g key={deg} transform={`rotate(${deg} 130 130)`}>
                <path
                  d="M130 22 Q156 72 130 124 Q104 72 130 22 Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="130" cy="14" r="3" fill="currentColor" />
              </g>
            ))}
          </svg>
        </>
      )}

      {section === 'profile' && (
        /* Sankha-Chala & Traditional Kulo Geometric Bengali Courtyard Alpona */
        <svg
          viewBox="0 0 520 520"
          className="absolute -right-12 top-24 w-[480px] h-[480px] text-amber-900 opacity-[0.065]"
          fill="none"
        >
          <rect x="65" y="65" width="390" height="390" rx="28" stroke="currentColor" strokeWidth="2.4" strokeDasharray="9 6" />
          <rect x="98" y="98" width="324" height="324" rx="20" stroke="currentColor" strokeWidth="2.2" transform="rotate(45 260 260)" />
          <circle cx="260" cy="260" r="118" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="260" cy="260" r="76" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 4" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 260 260)`}>
              <path
                d="M260 142 C288 182, 288 222, 260 260 C232 222, 232 182, 260 142 Z"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <circle cx="260" cy="126" r="4" fill="currentColor" />
            </g>
          ))}
        </svg>
      )}

      {section === 'teachers' && (
        /* Kalka (Bengali Paisley) & Flowing Lata-Pata Vine Garland */
        <svg
          viewBox="0 0 460 460"
          className="absolute -left-20 bottom-0 w-[440px] h-[440px] text-emerald-900 opacity-[0.065]"
          fill="none"
        >
          <circle cx="230" cy="230" r="196" stroke="currentColor" strokeWidth="2.2" strokeDasharray="6 6" />
          <circle cx="230" cy="230" r="168" stroke="currentColor" strokeWidth="2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 230 230)`}>
              <path
                d="M230 62 C272 86, 282 142, 230 178 C202 154, 212 114, 230 96"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M230 178 Q210 198 230 210 Q250 198 230 178"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="244" cy="122" r="4.5" fill="currentColor" />
            </g>
          ))}
          <circle cx="230" cy="230" r="40" stroke="currentColor" strokeWidth="2.4" />
        </svg>
      )}

      {section === 'routine' && (
        /* Surya-Chakri (Sun Wheel) & Double-Triangle Shatkona Alpona */
        <svg
          viewBox="0 0 480 480"
          className="absolute right-0 bottom-6 w-[450px] h-[450px] text-indigo-950 opacity-[0.06]"
          fill="none"
        >
          <circle cx="240" cy="240" r="205" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="240" cy="240" r="168" stroke="currentColor" strokeWidth="1.8" strokeDasharray="5 5" />
          <circle cx="240" cy="240" r="126" stroke="currentColor" strokeWidth="2" />
          {Array.from({ length: 24 }, (_, i) => i * 15).map((deg) => (
            <g key={deg} transform={`rotate(${deg} 240 240)`}>
              <line x1="240" y1="62" x2="240" y2="118" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="240" cy="48" r="3" fill="currentColor" />
            </g>
          ))}
          <polygon points="240,86 372,316 108,316" stroke="currentColor" strokeWidth="2.2" />
          <polygon points="240,394 372,164 108,164" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      )}

      {section === 'exports' && (
        /* Mandira (Temple Arch) & Eight-Pointed Tara (Star) Alpona */
        <svg
          viewBox="0 0 460 460"
          className="absolute left-1/2 -translate-x-1/2 bottom-0 w-[460px] h-[460px] text-purple-950 opacity-[0.06]"
          fill="none"
        >
          <rect x="74" y="74" width="312" height="312" stroke="currentColor" strokeWidth="2.2" />
          <rect x="74" y="74" width="312" height="312" stroke="currentColor" strokeWidth="2.2" transform="rotate(45 230 230)" />
          <circle cx="230" cy="230" r="94" stroke="currentColor" strokeWidth="2.4" />
          {[0, 30, 60, 90, 120, 150].map((deg) => (
            <ellipse
              key={deg}
              cx="230"
              cy="230"
              rx="150"
              ry="38"
              stroke="currentColor"
              strokeWidth="1.6"
              transform={`rotate(${deg} 230 230)`}
            />
          ))}
          <circle cx="230" cy="230" r="24" stroke="currentColor" strokeWidth="2" />
        </svg>
      )}

      {section === 'absent_info' && (
        /* Crescent Padma Petal & Bindu Lattice Alpona */
        <svg
          viewBox="0 0 440 440"
          className="absolute -right-8 -bottom-8 w-[420px] h-[420px] text-pink-950 opacity-[0.065]"
          fill="none"
        >
          <circle cx="220" cy="220" r="192" stroke="currentColor" strokeWidth="2.2" strokeDasharray="7 5" />
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 220 220)`}>
              <path
                d="M220 38 Q254 92 220 148 Q186 92 220 38 Z"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <path
                d="M220 62 Q236 96 220 130 Q204 96 220 62 Z"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <circle cx="220" cy="24" r="4.5" fill="currentColor" />
            </g>
          ))}
          <circle cx="220" cy="220" r="56" stroke="currentColor" strokeWidth="2.2" strokeDasharray="4 4" />
        </svg>
      )}
    </div>
  );
};
