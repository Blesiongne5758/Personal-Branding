import React, { useId } from 'react';

interface SilhouetteLoaderProps {
  label?: string;
  compact?: boolean;
}

const WOMAN_SILHOUETTE_OUTLINE =
  'M 114 28 C 103 27, 94 33, 93 41 C 92 45, 86 50, 85 53 C 84 55, 89 56, 89 58 C 87 60, 87 62, 89 63 C 88 65, 89 67, 91 69 C 93 72, 99 73, 104 72 C 105 80, 103 88, 96 94 C 89 99, 80 104, 79 115 C 78 126, 86 136, 93 147 C 96 153, 79 175, 68 205 C 58 232, 48 256, 44 268 C 68 278, 106 280, 166 268 C 158 242, 145 204, 134 172 C 128 156, 123 148, 125 142 C 129 128, 138 110, 132 97 C 127 88, 121 80, 121 69 C 128 66, 139 60, 141 49 C 143 38, 133 28, 114 28 Z';

const WOMAN_INNER_HAIR_LINE = 'M 110 30 C 124 34, 130 48, 120 64';
const WOMAN_INNER_DRAPE_LINE =
  'M 122 104 C 134 118, 138 136, 123 150 C 110 166, 102 212, 108 273';

export function SilhouetteLoader({
  label = 'Menyiapkan halaman...',
  compact = false,
}: SilhouetteLoaderProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `atelier-neon-grad-${uid}`;
  const subGradId = `atelier-neon-sub-${uid}`;
  const glowId = `atelier-neon-glow-${uid}`;
  const softGlowId = `atelier-neon-soft-${uid}`;

  return (
    <div
      role="status"
      aria-label={label}
      className={`w-full flex flex-col items-center justify-center px-4 ${
        compact ? 'py-6' : 'min-h-[64vh] py-12'
      }`}
    >
      <div className="relative flex flex-col items-center justify-center rounded-3xl bg-gradient-to-b from-[#1D0B14] via-[#28101C] to-[#14070D] border border-[#FF84AE]/30 shadow-[0_24px_64px_rgba(90,17,52,0.3)] px-8 pt-6 pb-5 overflow-hidden">
        {/* Ambient neon floor & crown aura */}
        <div
          aria-hidden="true"
          className="atelier-neon-aura pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_50%_46%,rgba(255,132,174,0.24),rgba(245,223,187,0.1)_42%,transparent_72%)]"
        />

        <svg
          viewBox="0 0 220 300"
          fill="none"
          aria-hidden="true"
          className={`${compact ? 'w-28 h-36' : 'w-36 h-48 sm:w-40 sm:h-52'} relative z-10 overflow-visible`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF72B6" />
              <stop offset="50%" stopColor="#F5DFBB" />
              <stop offset="100%" stopColor="#FF9ED0" />
            </linearGradient>

            <linearGradient id={subGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F5DFBB" />
              <stop offset="100%" stopColor="#FF72B6" />
            </linearGradient>

            <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4.5" result="blurOuter" />
              <feGaussianBlur stdDeviation="1.8" result="blurInner" />
              <feMerge>
                <feMergeNode in="blurOuter" />
                <feMergeNode in="blurInner" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id={softGlowId} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="3" result="blurSub" />
              <feMerge>
                <feMergeNode in="blurSub" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle continuous silhouette guide line */}
          <path
            d={WOMAN_SILHOUETTE_OUTLINE}
            stroke="rgba(255, 164, 206, 0.22)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={WOMAN_INNER_HAIR_LINE}
            stroke="rgba(245, 223, 187, 0.2)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d={WOMAN_INNER_DRAPE_LINE}
            stroke="rgba(255, 164, 206, 0.18)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Outer luminous neon halo tracing along the woman silhouette */}
          <path
            d={WOMAN_SILHOUETTE_OUTLINE}
            pathLength={1000}
            stroke={`url(#${gradId})`}
            strokeWidth="5.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowId})`}
            className="atelier-neon-trace"
          />

          {/* Crisp bright neon core filament following the silhouette line */}
          <path
            d={WOMAN_SILHOUETTE_OUTLINE}
            pathLength={1000}
            stroke="#FFF4FA"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="atelier-neon-trace"
          />

          {/* Secondary hair wave & couture drape neon trace */}
          <path
            d={WOMAN_INNER_HAIR_LINE}
            pathLength={600}
            stroke={`url(#${subGradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            filter={`url(#${softGlowId})`}
            className="atelier-neon-trace-sub"
          />
          <path
            d={WOMAN_INNER_DRAPE_LINE}
            pathLength={600}
            stroke={`url(#${subGradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            filter={`url(#${softGlowId})`}
            className="atelier-neon-trace-sub"
          />
        </svg>

        <div className="relative z-10 mt-2 flex flex-col items-center gap-0.5 text-center">
          <span className="font-display italic text-sm text-[#F5DFBB] tracking-wide">
            Bunawan Atelier
          </span>
          <span className="font-body text-label-sm text-[#FFD8EA]/85">{label}</span>
        </div>
      </div>
    </div>
  );
}
