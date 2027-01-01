import React from 'react';
import { HOLIDAY_ANIMATION_THEMES } from '../data/holidayThemes';
import { HolidayAnimationThemeId } from '../types/atelier';

interface HolidayBackdropLayerProps {
  themeId: HolidayAnimationThemeId;
  contained?: boolean;
}

function renderScenicSvgPattern(themeId: HolidayAnimationThemeId, uid: string) {
  const merahId = `holMerahWave-${uid}`;
  const putihId = `holPutihWave-${uid}`;
  const ketupatId = `holKetupatLattice-${uid}`;
  const kawungId = `holKawungMotif-${uid}`;

  switch (themeId) {
    case 'kemerdekaan':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-55"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={merahId} x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#CE1126" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#CE1126" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={putihId} x1="1" y1="0" x2="0" y2="0.5">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 0H1200V120C930 220 520 55 0 190V0Z" fill={`url(#${merahId})`} />
          <path d="M0 190C520 55 930 220 1200 120V195C910 295 510 130 0 265V190Z" fill={`url(#${putihId})`} />
          <path d="M0 615C380 545 810 660 1200 570V720H0V615Z" fill={`url(#${merahId})`} />
        </svg>
      );

    case 'idul-fitri':
    case 'islamic-lantern':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-45"
          aria-hidden="true"
        >
          <defs>
            <pattern id={ketupatId} width="84" height="84" patternUnits="userSpaceOnUse">
              <path
                d="M42 6L78 42L42 78L6 42L42 6Z"
                fill="none"
                stroke="#E5BC5B"
                strokeWidth="0.9"
                strokeOpacity="0.38"
              />
              <circle cx="42" cy="42" r="3" fill="#E5BC5B" fillOpacity="0.24" />
            </pattern>
          </defs>
          <rect width="1200" height="720" fill={`url(#${ketupatId})`} opacity="0.5" />
          <path
            d="M120 720V300C120 160 270 70 600 40C930 70 1080 160 1080 300V720"
            fill="none"
            stroke="#E5BC5B"
            strokeWidth="2"
            strokeOpacity="0.4"
          />
        </svg>
      );

    case 'imlek':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-50"
          aria-hidden="true"
        >
          <circle cx="600" cy="360" r="290" fill="none" stroke="#F4C44E" strokeWidth="1.8" strokeOpacity="0.4" />
          <circle cx="600" cy="360" r="306" fill="none" stroke="#D62828" strokeWidth="1.2" strokeOpacity="0.45" />
          <path
            d="M0 640C180 570 310 660 510 610C720 555 890 650 1200 595V720H0V640Z"
            fill="#D62828"
            fillOpacity="0.22"
          />
        </svg>
      );

    case 'natal':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-45"
          aria-hidden="true"
        >
          <path d="M0 0L260 0C160 95 75 180 0 250V0Z" fill="#1D5E43" fillOpacity="0.34" />
          <path d="M1200 0L940 0C1040 95 1125 180 1200 250V0Z" fill="#1D5E43" fillOpacity="0.34" />
          <path
            d="M0 650C260 610 470 670 760 630C960 605 1090 635 1200 620V720H0V650Z"
            fill="#FFFFFF"
            fillOpacity="0.18"
          />
        </svg>
      );

    case 'nyepi':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-45"
          aria-hidden="true"
        >
          <circle cx="600" cy="320" r="220" fill="none" stroke="#E5B95C" strokeWidth="1.2" strokeOpacity="0.32" />
          <circle cx="600" cy="320" r="275" fill="none" stroke="#A7B8D9" strokeWidth="1" strokeOpacity="0.25" />
          <path d="M0 610Q600 520 1200 610V720H0V610Z" fill="#161A2A" fillOpacity="0.36" />
        </svg>
      );

    case 'waisak':
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-48"
          aria-hidden="true"
        >
          <ellipse cx="600" cy="640" rx="460" ry="150" fill="#E59A46" fillOpacity="0.2" />
          <ellipse cx="600" cy="665" rx="310" ry="95" fill="#F7B7C8" fillOpacity="0.18" />
        </svg>
      );

    case 'batik-bumi':
    case 'wanita-kartini-ibu': {
      const strokeHex = themeId === 'wanita-kartini-ibu' ? '#F5DFBB' : '#E2B45A';
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-42"
          aria-hidden="true"
        >
          <defs>
            <pattern id={kawungId} width="96" height="96" patternUnits="userSpaceOnUse">
              <ellipse cx="48" cy="24" rx="10" ry="20" fill="none" stroke={strokeHex} strokeOpacity="0.32" />
              <ellipse cx="48" cy="72" rx="10" ry="20" fill="none" stroke={strokeHex} strokeOpacity="0.32" />
              <ellipse cx="24" cy="48" rx="20" ry="10" fill="none" stroke={strokeHex} strokeOpacity="0.32" />
              <ellipse cx="72" cy="48" rx="20" ry="10" fill="none" stroke={strokeHex} strokeOpacity="0.32" />
            </pattern>
          </defs>
          <rect width="1200" height="720" fill={`url(#${kawungId})`} opacity="0.45" />
        </svg>
      );
    }

    case 'new-year':
    case 'paskah':
    case 'kasih-sayang':
    default:
      return (
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-42"
          aria-hidden="true"
        >
          <circle
            cx="600"
            cy="340"
            r="340"
            fill="none"
            stroke={HOLIDAY_ANIMATION_THEMES[themeId].accentColor}
            strokeOpacity="0.28"
            strokeWidth="1.4"
          />
          <path
            d="M0 645C360 580 840 665 1200 590V720H0V645Z"
            fill={HOLIDAY_ANIMATION_THEMES[themeId].accentColor}
            fillOpacity="0.16"
          />
        </svg>
      );
  }
}

export function HolidayBackdropLayer({ themeId, contained = false }: HolidayBackdropLayerProps) {
  const reactId = React.useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const spec = HOLIDAY_ANIMATION_THEMES[themeId];
  if (!spec) return null;

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
      style={{ backgroundImage: spec.backgroundWashCss }}
    >
      <div className={`w-full h-full atelier-hol-backdrop-breathe ${contained ? '' : 'opacity-95'}`}>
        {renderScenicSvgPattern(themeId, uid)}
      </div>
    </div>
  );
}
