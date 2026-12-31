import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import {
  ActiveHolidayCelebration,
  HOLIDAY_ANIMATION_THEMES,
  resolveActiveHolidayCelebration,
} from '../data/holidayThemes';
import { HolidayAnimationIntensity, HolidayAnimationThemeId } from '../types/atelier';

interface ParticleConfig {
  id: number;
  leftPct: number;
  topPct: number;
  size: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  variant: 0 | 1 | 2;
}

function buildParticles(count: number, seedOffset: number): ParticleConfig[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1 + seedOffset * 7;
    const leftPct = (n * 19 + (idx % 3) * 7) % 94 + 3;
    const topPct = (n * 23) % 78 + 8;
    const size = 14 + ((n * 5) % 14);
    const durationSec = 9 + ((n * 3) % 7);
    const delaySec = -((idx * 1.45) % 10);
    const driftPx = ((idx % 2 === 0 ? 1 : -1) * (12 + ((n * 7) % 22)));
    const opacity = 0.52 + ((n % 4) * 0.1);
    const variant = (idx % 3) as 0 | 1 | 2;
    return {
      id: idx,
      leftPct,
      topPct,
      size,
      durationSec,
      delaySec,
      driftPx,
      opacity,
      variant,
    };
  });
}

function renderThemeParticleSvg(
  themeId: HolidayAnimationThemeId,
  variant: 0 | 1 | 2,
  size: number
) {
  switch (themeId) {
    case 'natal':
      if (variant === 2) {
        return (
          <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 2L14.3 8.2L20.8 9.2L16 13.7L17.2 20.2L12 17L6.8 20.2L8 13.7L3.2 9.2L9.7 8.2L12 2Z"
              fill="#E9C46A"
              stroke="#B68B2E"
              strokeWidth="0.9"
            />
          </svg>
        );
      }
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <g stroke={variant === 0 ? '#FFFFFF' : '#E3F2FD'} strokeWidth="1.7" strokeLinecap="round">
            <path d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17" />
            <path d="M9.5 4.2L12 6.5L14.5 4.2M9.5 19.8L12 17.5L14.5 19.8" />
          </g>
          <circle cx="12" cy="12" r="2" fill="#E9C46A" />
        </svg>
      );

    case 'imlek':
      if (variant === 0) {
        return (
          <svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <ellipse cx="12" cy="12" rx="7.5" ry="6.5" fill="#D62828" stroke="#F4C44E" strokeWidth="1.2" />
            <path d="M8.5 6.3C10 9.5 10 14.5 8.5 17.7M15.5 6.3C14 9.5 14 14.5 15.5 17.7" stroke="#F4C44E" strokeWidth="0.9" />
            <rect x="9.5" y="4.5" width="5" height="2" rx="0.8" fill="#F4C44E" />
            <rect x="9.5" y="17.5" width="5" height="2" rx="0.8" fill="#F4C44E" />
            <path d="M12 19.5V23" stroke="#F4C44E" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        );
      }
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <g fill={variant === 1 ? '#F26A8D' : '#FFD166'}>
            <circle cx="12" cy="6.2" r="3.2" />
            <circle cx="17.5" cy="10.2" r="3.2" />
            <circle cx="15.4" cy="16.7" r="3.2" />
            <circle cx="8.6" cy="16.7" r="3.2" />
            <circle cx="6.5" cy="10.2" r="3.2" />
          </g>
          <circle cx="12" cy="12" r="2.1" fill="#FFF3B0" />
        </svg>
      );

    case 'idul-fitri':
      if (variant === 0 || variant === 1) {
        return (
          <svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 3.5L19.5 11L12 18.5L4.5 11L12 3.5Z"
              fill={variant === 0 ? '#1B6B48' : '#E5BC5B'}
              stroke="#F7E3A3"
              strokeWidth="1.2"
            />
            <path d="M8.2 7.2L15.8 14.8M15.8 7.2L8.2 14.8" stroke="#F7E3A3" strokeWidth="1" />
            <path d="M10.5 18.5L9.5 22.5M13.5 18.5L14.5 22.5" stroke="#E5BC5B" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        );
      }
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16.5A6.3 6.3 0 1 1 15.5 4.2Z"
            fill="#E5BC5B"
          />
          <path d="M17.5 6.5L18.3 8.5L20.3 9.3L18.3 10.1L17.5 12.1L16.7 10.1L14.7 9.3L16.7 8.5L17.5 6.5Z" fill="#FFF2C6" />
        </svg>
      );

    case 'islamic-lantern':
      if (variant === 0) {
        return (
          <svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 2V4.5" stroke="#D4A03E" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M8.5 7.5L12 4.5L15.5 7.5L16.5 16.5L12 20L7.5 16.5L8.5 7.5Z" fill="#F8E1A6" stroke="#B68023" strokeWidth="1.2" />
            <circle cx="12" cy="12" r="2.2" fill="#D4A03E" />
          </svg>
        );
      }
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {variant === 1 ? (
            <path d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16.5A6.3 6.3 0 1 1 15.5 4.2Z" fill="#D4A03E" />
          ) : (
            <path
              d="M12 2.5L14.2 7.8L19.5 6.5L16.2 11L21.5 13L16.2 15L19.5 19.5L14.2 18.2L12 23.5L9.8 18.2L4.5 19.5L7.8 15L2.5 13L7.8 11L4.5 6.5L9.8 7.8L12 2.5Z"
              fill="#E7BE65"
            />
          )}
        </svg>
      );

    case 'waisak':
      if (variant === 0 || variant === 1) {
        return (
          <svg width={size + 3} height={size + 3} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M6.5 8.5C6.5 5 9 3 12 3C15 3 17.5 5 17.5 8.5L16 18.5H8L6.5 8.5Z"
              fill={variant === 0 ? '#FFD07F' : '#FFB78A'}
              stroke="#D97B29"
              strokeWidth="1.1"
            />
            <ellipse cx="12" cy="18.5" rx="3.8" ry="1.2" fill="#FFF3D1" />
            <circle cx="12" cy="13" r="2.1" fill="#FFF9E6" />
          </svg>
        );
      }
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4C14.5 8 15 13 12 18C9 13 9.5 8 12 4Z" fill="#F7B7C8" />
          <path d="M12 18C7 16 5 12 6 8C9.5 9.5 11.5 13.5 12 18Z" fill="#F29BB2" />
          <path d="M12 18C17 16 19 12 18 8C14.5 9.5 12.5 13.5 12 18Z" fill="#F29BB2" />
        </svg>
      );

    case 'kemerdekaan':
      if (variant === 2) {
        return (
          <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 2.5L14.5 8.5L21 9.2L16.1 13.6L17.5 20L12 16.6L6.5 20L7.9 13.6L3 9.2L9.5 8.5L12 2.5Z"
              fill="#E5B94C"
              stroke="#B4861E"
              strokeWidth="0.9"
            />
          </svg>
        );
      }
      return (
        <svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 7C8 5 11 9 15 7C17.5 5.8 19.5 6.8 20.5 7.5V12.2C19 11.3 17 10.6 15 11.7C11 13.8 8 9.8 4 11.8V7Z"
            fill="#CE1126"
          />
          <path
            d="M4 11.8C8 9.8 11 13.8 15 11.7C17 10.6 19 11.3 20.5 12.2V16.8C19 16 17 15.3 15 16.4C11 18.5 8 14.5 4 16.5V11.8Z"
            fill="#FFFFFF"
            stroke="#E5D5D7"
            strokeWidth="0.6"
          />
        </svg>
      );

    case 'new-year':
      return (
        <svg width={size + 4} height={size + 4} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <g stroke={variant === 0 ? '#E9B949' : variant === 1 ? '#FF84AE' : '#FFF1B8'} strokeWidth="1.5" strokeLinecap="round">
            <path d="M12 2V6.5M12 17.5V22M2 12H6.5M17.5 12H22" />
            <path d="M4.9 4.9L8.1 8.1M15.9 15.9L19.1 19.1M19.1 4.9L15.9 8.1M8.1 15.9L4.9 19.1" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#FFF7D6" />
        </svg>
      );

    case 'nyepi':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="6.5" fill="rgba(229, 185, 92, 0.25)" />
          <circle cx="12" cy="12" r="3.1" fill={variant === 0 ? '#F5DFBB' : '#E5B95C'} />
        </svg>
      );

    case 'paskah':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {variant === 2 ? (
            <path d="M12 3L13.6 9.4L20 11L13.6 12.6L12 19L10.4 12.6L4 11L10.4 9.4L12 3Z" fill="#E9D39D" />
          ) : (
            <path
              d="M12 3.5C15.5 7 16.5 13 12 19.5C7.5 13 8.5 7 12 3.5Z"
              fill={variant === 0 ? '#FFFFFF' : '#FFF7E0'}
              stroke="#E2CFA0"
              strokeWidth="0.9"
            />
          )}
        </svg>
      );

    case 'kasih-sayang':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {variant === 0 || variant === 1 ? (
            <path
              d="M12 20.3L10.6 19C5.6 14.5 2.5 11.7 2.5 8.2C2.5 5.4 4.7 3.2 7.5 3.2C9.1 3.2 10.6 4 12 5.2C13.4 4 14.9 3.2 16.5 3.2C19.3 3.2 21.5 5.4 21.5 8.2C21.5 11.7 18.4 14.5 13.4 19L12 20.3Z"
              fill={variant === 0 ? '#D64576' : '#F48FB1'}
            />
          ) : (
            <path d="M12 4C16 7 16 14 12 19C8 14 8 7 12 4Z" fill="#FFD1E0" />
          )}
        </svg>
      );

    case 'wanita-kartini-ibu':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {variant === 0 || variant === 1 ? (
            <>
              <g fill={variant === 0 ? '#FFFFFF' : '#FFD4E5'} stroke="#E5B7C8" strokeWidth="0.7">
                <ellipse cx="12" cy="6.2" rx="2.4" ry="4" />
                <ellipse cx="12" cy="17.8" rx="2.4" ry="4" />
                <ellipse cx="6.2" cy="12" rx="4" ry="2.4" />
                <ellipse cx="17.8" cy="12" rx="4" ry="2.4" />
              </g>
              <circle cx="12" cy="12" r="2.2" fill="#F2C96B" />
            </>
          ) : (
            <path d="M12 4C15.5 7 16.2 14 12 19.5C7.8 14 8.5 7 12 4Z" fill="#E975A2" />
          )}
        </svg>
      );

    case 'batik-bumi':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {variant === 0 ? (
            <>
              <ellipse cx="12" cy="7.5" rx="2.4" ry="4" fill="#D4A045" opacity="0.88" />
              <ellipse cx="12" cy="16.5" rx="2.4" ry="4" fill="#D4A045" opacity="0.88" />
              <ellipse cx="7.5" cy="12" rx="4" ry="2.4" fill="#B57A29" opacity="0.88" />
              <ellipse cx="16.5" cy="12" rx="4" ry="2.4" fill="#B57A29" opacity="0.88" />
              <circle cx="12" cy="12" r="1.8" fill="#FFF3D1" />
            </>
          ) : (
            <path
              d="M18.5 4.5C11.5 4.8 6.5 9.2 5.5 17.5C13.8 16.5 18.2 11.5 18.5 4.5Z"
              fill={variant === 1 ? '#5CA468' : '#E2B45A'}
            />
          )}
        </svg>
      );
  }
}

function renderCornerOrnaments(themeId: HolidayAnimationThemeId, contained: boolean) {
  const scaleClass = contained ? 'w-9 h-14' : 'w-11 h-16 md:w-14 md:h-20';
  if (themeId === 'imlek') {
    return (
      <>
        <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${scaleClass}`}>
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="14" stroke="#F4C44E" strokeWidth="2" />
            <rect x="17" y="14" width="14" height="5" rx="2" fill="#F4C44E" />
            <ellipse cx="24" cy="36" rx="16" ry="18" fill="#D62828" stroke="#F4C44E" strokeWidth="1.5" />
            <path d="M16 19C19 28 19 44 16 53M32 19C29 28 29 44 32 53" stroke="#F4C44E" strokeWidth="1.2" />
            <rect x="17" y="52" width="14" height="5" rx="2" fill="#F4C44E" />
            <line x1="24" y1="57" x2="24" y2="73" stroke="#F4C44E" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <div
          className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${scaleClass}`}
          style={{ animationDelay: '-1.8s' }}
        >
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="14" stroke="#F4C44E" strokeWidth="2" />
            <rect x="17" y="14" width="14" height="5" rx="2" fill="#F4C44E" />
            <ellipse cx="24" cy="36" rx="16" ry="18" fill="#D62828" stroke="#F4C44E" strokeWidth="1.5" />
            <path d="M16 19C19 28 19 44 16 53M32 19C29 28 29 44 32 53" stroke="#F4C44E" strokeWidth="1.2" />
            <rect x="17" y="52" width="14" height="5" rx="2" fill="#F4C44E" />
            <line x1="24" y1="57" x2="24" y2="73" stroke="#F4C44E" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </>
    );
  }

  if (themeId === 'idul-fitri' || themeId === 'islamic-lantern') {
    const fillMain = themeId === 'idul-fitri' ? '#1B6B48' : '#E5BA5E';
    const fillBorder = themeId === 'idul-fitri' ? '#F3D27A' : '#B58122';
    return (
      <>
        <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${scaleClass}`}>
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="16" stroke={fillBorder} strokeWidth="2" />
            <path d="M24 16L38 30L24 44L10 30L24 16Z" fill={fillMain} stroke={fillBorder} strokeWidth="1.6" />
            <path d="M17 23L31 37M31 23L17 37" stroke={fillBorder} strokeWidth="1.2" />
            <path d="M21 44L19 56M27 44L29 56" stroke={fillBorder} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>
        <div
          className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${scaleClass}`}
          style={{ animationDelay: '-2.1s' }}
        >
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="16" stroke={fillBorder} strokeWidth="2" />
            <path d="M24 16L38 30L24 44L10 30L24 16Z" fill={fillMain} stroke={fillBorder} strokeWidth="1.6" />
            <path d="M17 23L31 37M31 23L17 37" stroke={fillBorder} strokeWidth="1.2" />
            <path d="M21 44L19 56M27 44L29 56" stroke={fillBorder} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>
      </>
    );
  }

  if (themeId === 'kemerdekaan') {
    return (
      <>
        <div
          className={`absolute top-0 left-0 pointer-events-none ${
            contained ? 'w-20 h-16' : 'w-28 h-20 md:w-36 md:h-24'
          }`}
        >
          <svg viewBox="0 0 120 80" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M0 0H92C70 18 46 30 0 42V0Z" fill="#CE1126" opacity="0.82" />
            <path d="M0 42C46 30 70 18 92 0H110C82 26 52 44 0 58V42Z" fill="#FFFFFF" opacity="0.88" />
          </svg>
        </div>
        <div
          className={`absolute top-0 right-0 pointer-events-none ${
            contained ? 'w-20 h-16' : 'w-28 h-20 md:w-36 md:h-24'
          }`}
        >
          <svg viewBox="0 0 120 80" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M120 0H28C50 18 74 30 120 42V0Z" fill="#CE1126" opacity="0.82" />
            <path d="M120 42C74 30 50 18 28 0H10C38 26 68 44 120 58V42Z" fill="#FFFFFF" opacity="0.88" />
          </svg>
        </div>
      </>
    );
  }

  if (themeId === 'natal') {
    return (
      <>
        <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${scaleClass}`}>
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="18" stroke="#E9C46A" strokeWidth="1.8" />
            <rect x="20" y="16" width="8" height="4" rx="1" fill="#E9C46A" />
            <circle cx="24" cy="34" r="13" fill="#C5293E" stroke="#E9C46A" strokeWidth="1.5" />
            <path d="M24 26L25.8 31.2L31.2 31.4L27 34.8L28.4 40L24 37L19.6 40L21 34.8L16.8 31.4L22.2 31.2L24 26Z" fill="#F6DF9F" />
          </svg>
        </div>
        <div
          className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${scaleClass}`}
          style={{ animationDelay: '-2s' }}
        >
          <svg viewBox="0 0 48 76" fill="none" className="w-full h-full" aria-hidden="true">
            <line x1="24" y1="0" x2="24" y2="18" stroke="#E9C46A" strokeWidth="1.8" />
            <rect x="20" y="16" width="8" height="4" rx="1" fill="#E9C46A" />
            <circle cx="24" cy="34" r="13" fill="#1D5E43" stroke="#E9C46A" strokeWidth="1.5" />
            <path d="M24 26L25.8 31.2L31.2 31.4L27 34.8L28.4 40L24 37L19.6 40L21 34.8L16.8 31.4L22.2 31.2L24 26Z" fill="#F6DF9F" />
          </svg>
        </div>
      </>
    );
  }

  return null;
}

interface HolidayAnimationOverlayProps {
  previewThemeId?: HolidayAnimationThemeId;
  previewIntensity?: HolidayAnimationIntensity;
  contained?: boolean;
}

export function HolidayAnimationOverlay({
  previewThemeId,
  previewIntensity,
  contained = false,
}: HolidayAnimationOverlayProps) {
  const { holidayAnimationSettings, calendarEvents, screen } = useAtelier();
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return sessionStorage.getItem('bunawan_holiday_banner_dismissed');
    } catch {
      return null;
    }
  });

  const activeCelebration: ActiveHolidayCelebration | null = useMemo(() => {
    if (previewThemeId) {
      const theme = HOLIDAY_ANIMATION_THEMES[previewThemeId] || HOLIDAY_ANIMATION_THEMES.natal;
      return {
        source: 'manual',
        themeId: theme.id,
        theme,
        holidayName: theme.label,
        greetingText: theme.defaultGreeting,
        dateKey: 'preview',
        kindLabel: 'Pratinjau Tema',
      };
    }
    return resolveActiveHolidayCelebration({
      settings: holidayAnimationSettings,
      calendarEvents,
    });
  }, [previewThemeId, holidayAnimationSettings, calendarEvents]);

  const effectiveIntensity: HolidayAnimationIntensity =
    previewIntensity || holidayAnimationSettings.intensity || 'halus';

  const particles = useMemo(() => {
    if (!activeCelebration) return [];
    const baseCount = contained
      ? effectiveIntensity === 'meriah'
        ? 12
        : 7
      : effectiveIntensity === 'meriah'
        ? 20
        : 11;
    const seed = activeCelebration.themeId
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return buildParticles(baseCount, seed);
  }, [activeCelebration, contained, effectiveIntensity]);

  useEffect(() => {
    if (!activeCelebration || contained) return;
    try {
      const stored = sessionStorage.getItem('bunawan_holiday_banner_dismissed');
      setDismissedKey(stored);
    } catch {
      // ignore storage errors
    }
  }, [activeCelebration?.dateKey, activeCelebration?.themeId, contained]);

  if (!activeCelebration) {
    return null;
  }

  const { themeId, theme, greetingText, kindLabel, dateKey } = activeCelebration;
  const sessionBannerId = `${dateKey}:${themeId}`;

  const motionClass =
    themeId === 'waisak'
      ? contained
        ? 'atelier-hol-rise-contained'
        : 'atelier-hol-rise'
      : themeId === 'new-year'
        ? 'atelier-hol-burst'
        : themeId === 'nyepi'
          ? 'atelier-hol-firefly'
          : contained
            ? 'atelier-hol-fall-contained'
            : 'atelier-hol-fall';

  const useFixedPositionParticles = themeId === 'new-year' || themeId === 'nyepi';

  const showBanner =
    !contained &&
    holidayAnimationSettings.showGreetingBanner &&
    screen !== 'admin' &&
    screen !== 'login-admin' &&
    dismissedKey !== sessionBannerId;

  const handleDismissBanner = () => {
    setDismissedKey(sessionBannerId);
    try {
      sessionStorage.setItem('bunawan_holiday_banner_dismissed', sessionBannerId);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      {/* Ambient Holiday Animation Canvas */}
      <div
        aria-hidden="true"
        style={contained ? { containerType: 'size' } : undefined}
        className={`${
          contained ? 'absolute inset-0' : 'fixed inset-0 z-30'
        } pointer-events-none overflow-hidden select-none`}
      >
        {renderCornerOrnaments(themeId, contained)}

        {particles.map((p) => {
          const style: React.CSSProperties & Record<string, string | number> = {
            left: `${p.leftPct}%`,
            opacity: p.opacity,
            '--hol-dur': `${contained ? Math.max(4.5, p.durationSec * 0.65) : p.durationSec}s`,
            '--hol-delay': `${p.delaySec}s`,
            '--hol-drift': `${p.driftPx}px`,
          };
          if (useFixedPositionParticles) {
            style.top = `${p.topPct}%`;
          } else {
            style.top = '0';
          }
          return (
            <div
              key={`${themeId}-${p.id}`}
              style={style}
              className={`absolute will-change-transform ${motionClass}`}
            >
              {renderThemeParticleSvg(themeId, p.variant, p.size)}
            </div>
          );
        })}
      </div>

      {/* Compact Dismissible Greeting Banner */}
      {showBanner && (
        <aside
          aria-label={greetingText}
          style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 md:bottom-[78px] md:left-auto md:right-6 md:translate-x-0 z-40 max-w-[calc(100vw-24px)] md:max-w-sm rounded-full pl-3.5 pr-2 py-1.5 shadow-xl border border-white/20 backdrop-blur-md flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
            {theme.bannerIcon}
          </span>
          <div className="min-w-0 flex items-center gap-1.5 text-xs font-body">
            <span className="truncate font-medium">{greetingText}</span>
            <span className="hidden sm:inline opacity-75 shrink-0">· {kindLabel}</span>
          </div>
          <button
            type="button"
            onClick={handleDismissBanner}
            aria-label="Tutup ucapan hari libur"
            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              close
            </span>
          </button>
        </aside>
      )}
    </>
  );
}
