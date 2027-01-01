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
  swaySec: number;
  driftPx: number;
  opacity: number;
  variant: 0 | 1 | 2;
}

function buildParticles(count: number, seedOffset: number): ParticleConfig[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1 + seedOffset * 7;
    // Spread particles evenly across width with deterministic jitter to avoid clustering
    const slotWidth = 92 / Math.max(1, count);
    const jitter = (((n * 37) % 100) / 100 - 0.5) * slotWidth * 0.72;
    const leftPct = Math.max(3, Math.min(95, 4 + slotWidth * (idx + 0.5) + jitter));
    const topPct = 10 + ((n * 29) % 74);
    const size = 15 + ((n * 5) % 13);
    const durationSec = 9.5 + ((n * 3) % 7);
    const delaySec = -((idx * durationSec) / Math.max(1, count));
    const swaySec = 3.2 + ((n * 11) % 24) / 10;
    const driftPx = (idx % 2 === 0 ? 1 : -1) * (10 + ((n * 7) % 18));
    const opacity = Number((0.68 + (n % 4) * 0.08).toFixed(2));
    const variant = (idx % 3) as 0 | 1 | 2;
    return {
      id: idx,
      leftPct,
      topPct,
      size,
      durationSec,
      delaySec,
      swaySec,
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
          <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <path
              d="M12 2L14.3 8.2L20.8 9.2L16 13.7L17.2 20.2L12 17L6.8 20.2L8 13.7L3.2 9.2L9.7 8.2L12 2Z"
              fill="#F2CE6B"
              stroke="#9D6F1A"
              strokeWidth="1"
            />
          </svg>
        );
      }
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <g
            stroke={variant === 0 ? '#FFFFFF' : '#DDEEFF'}
            strokeWidth="2.1"
            strokeLinecap="round"
          >
            <path d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17" />
          </g>
          <g
            stroke={variant === 0 ? '#8FAEC9' : '#1B5E42'}
            strokeWidth="0.85"
            strokeLinecap="round"
            opacity="0.72"
          >
            <path d="M9.5 4.2L12 6.5L14.5 4.2M9.5 19.8L12 17.5L14.5 19.8M4.6 10.6L6.9 9.2M17.1 14.8L19.4 13.4M19.4 10.6L17.1 9.2M6.9 14.8L4.6 13.4" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#E9C46A" stroke="#9D6F1A" strokeWidth="0.6" />
        </svg>
      );

    case 'imlek':
      if (variant === 0) {
        return (
          <svg
            width={size + 4}
            height={size + 6}
            viewBox="0 0 24 28"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <line x1="12" y1="0" x2="12" y2="5" stroke="#F4C44E" strokeWidth="1.4" />
            <ellipse cx="12" cy="13.5" rx="7.6" ry="6.8" fill="#D62828" stroke="#F4C44E" strokeWidth="1.3" />
            <path d="M8.5 7.4C10.2 10.8 10.2 16.2 8.5 19.6M15.5 7.4C13.8 10.8 13.8 16.2 15.5 19.6" stroke="#F4C44E" strokeWidth="0.95" />
            <rect x="9.3" y="5" width="5.4" height="2.2" rx="0.8" fill="#F4C44E" />
            <rect x="9.3" y="19.6" width="5.4" height="2.2" rx="0.8" fill="#F4C44E" />
            <path d="M12 21.8V26.5" stroke="#E0A526" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="12" cy="13.5" r="2.3" fill="#FFD166" opacity="0.45" />
          </svg>
        );
      }
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <g fill={variant === 1 ? '#F25C84' : '#FFD166'} stroke={variant === 1 ? '#B81D46' : '#C98A1A'} strokeWidth="0.55">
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
          <svg
            width={size + 3}
            height={size + 5}
            viewBox="0 0 24 28"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <line x1="12" y1="0" x2="12" y2="4.5" stroke="#E5BC5B" strokeWidth="1.3" />
            <path
              d="M12 4.5L19.8 12.3L12 20.1L4.2 12.3L12 4.5Z"
              fill={variant === 0 ? '#1B6B48' : '#E5BC5B'}
              stroke={variant === 0 ? '#F3D27A' : '#8C6214'}
              strokeWidth="1.3"
            />
            <path
              d="M8.1 8.4L15.9 16.2M15.9 8.4L8.1 16.2"
              stroke={variant === 0 ? '#F7E3A3' : '#FFF8E1'}
              strokeWidth="1.05"
            />
            <path d="M10.4 20.1L9.2 25.5M13.6 20.1L14.8 25.5" stroke="#D9A83B" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      }
      return (
        <svg
          width={size + 1}
          height={size + 1}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <path
            d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16.5A6.3 6.3 0 1 1 15.5 4.2Z"
            fill="#E5BC5B"
            stroke="#8B6718"
            strokeWidth="0.9"
          />
          <path
            d="M17.5 6.3L18.3 8.3L20.3 9.1L18.3 9.9L17.5 11.9L16.7 9.9L14.7 9.1L16.7 8.3L17.5 6.3Z"
            fill="#FFF2C6"
            stroke="#A87E1E"
            strokeWidth="0.5"
          />
        </svg>
      );

    case 'islamic-lantern':
      if (variant === 0) {
        return (
          <svg
            width={size + 4}
            height={size + 6}
            viewBox="0 0 24 28"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <path d="M12 0V5" stroke="#D4A03E" strokeWidth="1.4" strokeLinecap="round" />
            <path
              d="M8 9L12 5L16 9L17.2 19L12 23.2L6.8 19L8 9Z"
              fill="#F8E1A6"
              stroke="#18574A"
              strokeWidth="1.3"
            />
            <path d="M9.5 10.5H14.5L15.1 17.5H8.9L9.5 10.5Z" fill="#FFD26A" opacity="0.65" />
            <circle cx="12" cy="14" r="2.3" fill="#FFF8DC" stroke="#B68023" strokeWidth="0.8" />
          </svg>
        );
      }
      return (
        <svg
          width={size + 1}
          height={size + 1}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          {variant === 1 ? (
            <path
              d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16.5A6.3 6.3 0 1 1 15.5 4.2Z"
              fill="#E5BA5E"
              stroke="#18574A"
              strokeWidth="0.85"
            />
          ) : (
            <path
              d="M12 2.2L14.2 7.5L19.7 6.2L16.3 10.8L21.5 12.8L16.3 14.8L19.7 19.4L14.2 18.1L12 23.2L9.8 18.1L4.3 19.4L7.7 14.8L2.5 12.8L7.7 10.8L4.3 6.2L9.8 7.5L12 2.2Z"
              fill="#E7BE65"
              stroke="#8C6214"
              strokeWidth="0.7"
            />
          )}
        </svg>
      );

    case 'waisak':
      if (variant === 0 || variant === 1) {
        return (
          <svg
            width={size + 4}
            height={size + 5}
            viewBox="0 0 24 26"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <circle cx="12" cy="14" r="9" fill="rgba(255, 198, 92, 0.28)" />
            <path
              d="M6.2 9.5C6.2 5.4 8.9 3 12 3C15.1 3 17.8 5.4 17.8 9.5L16.2 20H7.8L6.2 9.5Z"
              fill={variant === 0 ? '#FFD07F' : '#FFB78A'}
              stroke="#B85C16"
              strokeWidth="1.2"
            />
            <ellipse cx="12" cy="20" rx="4" ry="1.3" fill="#FFF3D1" stroke="#B85C16" strokeWidth="0.7" />
            <circle cx="12" cy="14" r="2.6" fill="#FFFBE8" />
          </svg>
        );
      }
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <path d="M12 4C14.5 8 15 13 12 18C9 13 9.5 8 12 4Z" fill="#F7B7C8" stroke="#B54D6B" strokeWidth="0.7" />
          <path d="M12 18C7 16 5 12 6 8C9.5 9.5 11.5 13.5 12 18Z" fill="#F29BB2" stroke="#B54D6B" strokeWidth="0.7" />
          <path d="M12 18C17 16 19 12 18 8C14.5 9.5 12.5 13.5 12 18Z" fill="#F29BB2" stroke="#B54D6B" strokeWidth="0.7" />
        </svg>
      );

    case 'kemerdekaan':
      if (variant === 2) {
        return (
          <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            className="atelier-hol-svg-shadow"
            aria-hidden="true"
          >
            <path
              d="M12 2.5L14.5 8.5L21 9.2L16.1 13.6L17.5 20L12 16.6L6.5 20L7.9 13.6L3 9.2L9.5 8.5L12 2.5Z"
              fill="#F0C652"
              stroke="#9E7112"
              strokeWidth="1"
            />
          </svg>
        );
      }
      return (
        <svg
          width={size + 5}
          height={size + 2}
          viewBox="0 0 26 20"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <path
            d="M3 5.2C7.8 3.2 12.2 7.4 17 5.2C19.6 4 21.8 4.8 23.2 5.6V10.6C21.6 9.8 19.4 9 17 10.2C12.2 12.4 7.8 8.2 3 10.2V5.2Z"
            fill="#CE1126"
            stroke="#8B0A18"
            strokeWidth="0.75"
          />
          <path
            d="M3 10.2C7.8 8.2 12.2 12.4 17 10.2C19.4 9 21.6 9.8 23.2 10.6V15.6C21.6 14.8 19.4 14 17 15.2C12.2 17.4 7.8 13.2 3 15.2V10.2Z"
            fill="#FFFFFF"
            stroke="#B6A3A6"
            strokeWidth="0.85"
          />
        </svg>
      );

    case 'new-year':
      return (
        <svg
          width={size + 8}
          height={size + 8}
          viewBox="0 0 28 28"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          <circle
            cx="14"
            cy="14"
            r="10.5"
            stroke={variant === 0 ? '#E9B949' : variant === 1 ? '#FF7AA8' : '#F3CE68'}
            strokeWidth="0.8"
            strokeDasharray="1.8 3.2"
          />
          <g
            stroke={variant === 0 ? '#E9B949' : variant === 1 ? '#FF6B9E' : '#F5D57A'}
            strokeWidth="1.9"
            strokeLinecap="round"
          >
            <path d="M14 2V7.2M14 20.8V26M2 14H7.2M20.8 14H26" />
            <path d="M5.6 5.6L9.2 9.2M18.8 18.8L22.4 22.4M22.4 5.6L18.8 9.2M9.2 18.8L5.6 22.4" />
          </g>
          <circle cx="14" cy="14" r="2.7" fill="#FFF7D6" stroke="#B6861E" strokeWidth="0.8" />
        </svg>
      );

    case 'nyepi':
      return (
        <svg
          width={size + 2}
          height={size + 2}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" fill={variant === 0 ? 'rgba(245, 223, 187, 0.25)' : 'rgba(229, 185, 92, 0.28)'} />
          <circle cx="12" cy="12" r="5.5" fill="rgba(229, 185, 92, 0.36)" />
          <circle
            cx="12"
            cy="12"
            r="2.9"
            fill={variant === 0 ? '#FFF3D1' : '#E5B95C'}
            stroke="#5A668A"
            strokeWidth="0.65"
          />
        </svg>
      );

    case 'paskah':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          {variant === 2 ? (
            <path
              d="M12 2.8L13.7 9.3L20.2 11L13.7 12.7L12 19.2L10.3 12.7L3.8 11L10.3 9.3L12 2.8Z"
              fill="#F1D690"
              stroke="#8B6F33"
              strokeWidth="0.8"
            />
          ) : (
            <path
              d="M12 3.2C15.8 7 16.8 13.2 12 19.8C7.2 13.2 8.2 7 12 3.2Z"
              fill={variant === 0 ? '#FFFFFF' : '#FFF7E0'}
              stroke="#9C84B0"
              strokeWidth="0.95"
            />
          )}
        </svg>
      );

    case 'kasih-sayang':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          {variant === 0 || variant === 1 ? (
            <path
              d="M12 20.3L10.6 19C5.6 14.5 2.5 11.7 2.5 8.2C2.5 5.4 4.7 3.2 7.5 3.2C9.1 3.2 10.6 4 12 5.2C13.4 4 14.9 3.2 16.5 3.2C19.3 3.2 21.5 5.4 21.5 8.2C21.5 11.7 18.4 14.5 13.4 19L12 20.3Z"
              fill={variant === 0 ? '#D64576' : '#F48FB1'}
              stroke="#8F1F48"
              strokeWidth="0.8"
            />
          ) : (
            <path
              d="M12 3.8C16.2 7 16.2 14 12 19.2C7.8 14 7.8 7 12 3.8Z"
              fill="#FFD1E0"
              stroke="#B84B73"
              strokeWidth="0.8"
            />
          )}
        </svg>
      );

    case 'wanita-kartini-ibu':
      return (
        <svg
          width={size + 1}
          height={size + 1}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          {variant === 0 || variant === 1 ? (
            <>
              <g
                fill={variant === 0 ? '#FFFFFF' : '#FFD4E5'}
                stroke={variant === 0 ? '#B57D95' : '#A84870'}
                strokeWidth="0.85"
              >
                <ellipse cx="12" cy="6.2" rx="2.5" ry="4" />
                <ellipse cx="12" cy="17.8" rx="2.5" ry="4" />
                <ellipse cx="6.2" cy="12" rx="4" ry="2.5" />
                <ellipse cx="17.8" cy="12" rx="4" ry="2.5" />
              </g>
              <circle cx="12" cy="12" r="2.2" fill="#F2C96B" stroke="#9B7218" strokeWidth="0.6" />
            </>
          ) : (
            <path
              d="M12 3.8C15.8 7 16.5 14 12 19.6C7.5 14 8.2 7 12 3.8Z"
              fill="#E975A2"
              stroke="#9C2A5A"
              strokeWidth="0.8"
            />
          )}
        </svg>
      );

    case 'batik-bumi':
    default:
      return (
        <svg
          width={size + 1}
          height={size + 1}
          viewBox="0 0 24 24"
          fill="none"
          className="atelier-hol-svg-shadow"
          aria-hidden="true"
        >
          {variant === 0 ? (
            <>
              <ellipse cx="12" cy="7.5" rx="2.4" ry="4" fill="#D4A045" stroke="#7A4C16" strokeWidth="0.7" />
              <ellipse cx="12" cy="16.5" rx="2.4" ry="4" fill="#D4A045" stroke="#7A4C16" strokeWidth="0.7" />
              <ellipse cx="7.5" cy="12" rx="4" ry="2.4" fill="#B57A29" stroke="#6E4212" strokeWidth="0.7" />
              <ellipse cx="16.5" cy="12" rx="4" ry="2.4" fill="#B57A29" stroke="#6E4212" strokeWidth="0.7" />
              <circle cx="12" cy="12" r="1.9" fill="#FFF3D1" stroke="#7A4C16" strokeWidth="0.6" />
            </>
          ) : (
            <path
              d="M18.5 4.5C11.5 4.8 6.5 9.2 5.5 17.5C13.8 16.5 18.2 11.5 18.5 4.5Z"
              fill={variant === 1 ? '#5CA468' : '#E2B45A'}
              stroke={variant === 1 ? '#2B5B33' : '#7D4A1D'}
              strokeWidth="0.85"
            />
          )}
        </svg>
      );
  }
}

function renderCornerOrnaments(themeId: HolidayAnimationThemeId, contained: boolean) {
  const hangClass = contained ? 'w-8 h-12' : 'w-11 h-16 md:w-14 md:h-20';
  const ribbonClass = contained ? 'w-20 h-14' : 'w-28 h-20 md:w-36 md:h-24';

  switch (themeId) {
    case 'imlek':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="14" stroke="#F4C44E" strokeWidth="2" />
              <rect x="17" y="14" width="14" height="5" rx="2" fill="#F4C44E" />
              <ellipse cx="24" cy="36" rx="16" ry="18" fill="#D62828" stroke="#F4C44E" strokeWidth="1.6" />
              <path d="M16 19C19 28 19 44 16 53M32 19C29 28 29 44 32 53" stroke="#F4C44E" strokeWidth="1.2" />
              <rect x="17" y="52" width="14" height="5" rx="2" fill="#F4C44E" />
              <line x1="24" y1="57" x2="24" y2="73" stroke="#F4C44E" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-1.8s' }}
          >
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="14" stroke="#F4C44E" strokeWidth="2" />
              <rect x="17" y="14" width="14" height="5" rx="2" fill="#F4C44E" />
              <ellipse cx="24" cy="36" rx="16" ry="18" fill="#D62828" stroke="#F4C44E" strokeWidth="1.6" />
              <path d="M16 19C19 28 19 44 16 53M32 19C29 28 29 44 32 53" stroke="#F4C44E" strokeWidth="1.2" />
              <rect x="17" y="52" width="14" height="5" rx="2" fill="#F4C44E" />
              <line x1="24" y1="57" x2="24" y2="73" stroke="#F4C44E" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </>
      );

    case 'idul-fitri':
    case 'islamic-lantern': {
      const fillMain = themeId === 'idul-fitri' ? '#1B6B48' : '#E5BA5E';
      const fillBorder = themeId === 'idul-fitri' ? '#F3D27A' : '#18574A';
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="16" stroke="#D4A03E" strokeWidth="2" />
              <path d="M24 16L38 30L24 44L10 30L24 16Z" fill={fillMain} stroke={fillBorder} strokeWidth="1.6" />
              <path d="M17 23L31 37M31 23L17 37" stroke={fillBorder} strokeWidth="1.2" />
              <path d="M21 44L19 56M27 44L29 56" stroke="#D4A03E" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-2.1s' }}
          >
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="16" stroke="#D4A03E" strokeWidth="2" />
              <path d="M24 16L38 30L24 44L10 30L24 16Z" fill={fillMain} stroke={fillBorder} strokeWidth="1.6" />
              <path d="M17 23L31 37M31 23L17 37" stroke={fillBorder} strokeWidth="1.2" />
              <path d="M21 44L19 56M27 44L29 56" stroke="#D4A03E" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
        </>
      );
    }

    case 'kemerdekaan':
      return (
        <>
          <div className={`absolute top-0 left-0 pointer-events-none atelier-hol-wave-left ${ribbonClass}`}>
            <svg viewBox="0 0 120 80" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M0 0H92C70 18 46 30 0 42V0Z" fill="#CE1126" opacity="0.9" />
              <path d="M0 42C46 30 70 18 92 0H110C82 26 52 44 0 58V42Z" fill="#FFFFFF" stroke="#B6A3A6" strokeWidth="0.6" opacity="0.94" />
            </svg>
          </div>
          <div className={`absolute top-0 right-0 pointer-events-none atelier-hol-wave-right ${ribbonClass}`}>
            <svg viewBox="0 0 120 80" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M120 0H28C50 18 74 30 120 42V0Z" fill="#CE1126" opacity="0.9" />
              <path d="M120 42C74 30 50 18 28 0H10C38 26 68 44 120 58V42Z" fill="#FFFFFF" stroke="#B6A3A6" strokeWidth="0.6" opacity="0.94" />
            </svg>
          </div>
        </>
      );

    case 'natal':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="18" stroke="#E9C46A" strokeWidth="1.8" />
              <rect x="20" y="16" width="8" height="4" rx="1" fill="#E9C46A" />
              <circle cx="24" cy="34" r="13" fill="#C5293E" stroke="#E9C46A" strokeWidth="1.6" />
              <path d="M24 26L25.8 31.2L31.2 31.4L27 34.8L28.4 40L24 37L19.6 40L21 34.8L16.8 31.4L22.2 31.2L24 26Z" fill="#F6DF9F" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-2s' }}
          >
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="18" stroke="#E9C46A" strokeWidth="1.8" />
              <rect x="20" y="16" width="8" height="4" rx="1" fill="#E9C46A" />
              <circle cx="24" cy="34" r="13" fill="#1D5E43" stroke="#E9C46A" strokeWidth="1.6" />
              <path d="M24 26L25.8 31.2L31.2 31.4L27 34.8L28.4 40L24 37L19.6 40L21 34.8L16.8 31.4L22.2 31.2L24 26Z" fill="#F6DF9F" />
            </svg>
          </div>
        </>
      );

    case 'new-year':
      return (
        <>
          <div className={`absolute top-1 left-3 md:left-6 atelier-hol-twinkle ${contained ? 'w-11 h-11' : 'w-14 h-14 md:w-16 md:h-16'}`}>
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M24 4L27 19L42 22L27 25L24 40L21 25L6 22L21 19L24 4Z" fill="#E9B949" stroke="#9C7114" strokeWidth="1" />
              <circle cx="38" cy="10" r="2.2" fill="#FF84AE" />
              <circle cx="10" cy="36" r="2" fill="#FFF3C4" />
            </svg>
          </div>
          <div
            className={`absolute top-1 right-3 md:right-6 atelier-hol-twinkle ${contained ? 'w-11 h-11' : 'w-14 h-14 md:w-16 md:h-16'}`}
            style={{ animationDelay: '-1.4s' }}
          >
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M24 4L27 19L42 22L27 25L24 40L21 25L6 22L21 19L24 4Z" fill="#F3CE68" stroke="#9C7114" strokeWidth="1" />
              <circle cx="10" cy="10" r="2.2" fill="#FF84AE" />
              <circle cx="38" cy="36" r="2" fill="#FFF3C4" />
            </svg>
          </div>
        </>
      );

    case 'waisak':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="14" stroke="#D97B29" strokeWidth="1.8" />
              <path d="M12 28C12 18 17.5 14 24 14C30.5 14 36 18 36 28L33 48H15L12 28Z" fill="#FFD07F" stroke="#B85C16" strokeWidth="1.5" />
              <circle cx="24" cy="35" r="5" fill="#FFF9E6" opacity="0.85" />
              <line x1="24" y1="48" x2="24" y2="62" stroke="#D97B29" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-2.2s' }}
          >
            <svg viewBox="0 0 48 76" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="14" stroke="#D97B29" strokeWidth="1.8" />
              <path d="M12 28C12 18 17.5 14 24 14C30.5 14 36 18 36 28L33 48H15L12 28Z" fill="#FFB78A" stroke="#B85C16" strokeWidth="1.5" />
              <circle cx="24" cy="35" r="5" fill="#FFF9E6" opacity="0.85" />
              <line x1="24" y1="48" x2="24" y2="62" stroke="#D97B29" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </>
      );

    case 'nyepi':
      return (
        <>
          <div className={`absolute top-2 left-3 md:left-6 atelier-hol-twinkle ${contained ? 'w-10 h-10' : 'w-12 h-12 md:w-14 md:h-14'}`}>
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <circle cx="24" cy="24" r="18" stroke="#E5B95C" strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
              <path d="M29 10A14 14 0 1 0 36 33A11 11 0 1 1 29 10Z" fill="#F5DFBB" stroke="#5A668A" strokeWidth="1" />
            </svg>
          </div>
          <div
            className={`absolute top-2 right-3 md:right-6 atelier-hol-twinkle ${contained ? 'w-10 h-10' : 'w-12 h-12 md:w-14 md:h-14'}`}
            style={{ animationDelay: '-1.8s' }}
          >
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <circle cx="24" cy="24" r="18" stroke="#A7B8D9" strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
              <path d="M24 11L26.5 21.5L37 24L26.5 26.5L24 37L21.5 26.5L11 24L21.5 21.5L24 11Z" fill="#E5B95C" stroke="#5A668A" strokeWidth="0.9" />
            </svg>
          </div>
        </>
      );

    case 'paskah':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M24 0V20" stroke="#D2B679" strokeWidth="1.6" />
              <path d="M24 20C32 28 34 40 24 52C14 40 16 28 24 20Z" fill="#FFFFFF" stroke="#9C84B0" strokeWidth="1.2" />
              <circle cx="24" cy="36" r="3" fill="#E9D39D" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-1.9s' }}
          >
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <path d="M24 0V20" stroke="#D2B679" strokeWidth="1.6" />
              <path d="M24 20C32 28 34 40 24 52C14 40 16 28 24 20Z" fill="#FFF7E0" stroke="#9C84B0" strokeWidth="1.2" />
              <circle cx="24" cy="36" r="3" fill="#E9D39D" />
            </svg>
          </div>
        </>
      );

    case 'kasih-sayang':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="20" stroke="#D64576" strokeWidth="1.6" />
              <path d="M24 48C12 37 10 27 16 22C19.6 19 23 22 24 25C25 22 28.4 19 32 22C38 27 36 37 24 48Z" fill="#D64576" stroke="#F7C2D5" strokeWidth="1.4" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-1.7s' }}
          >
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="20" stroke="#D64576" strokeWidth="1.6" />
              <path d="M24 48C12 37 10 27 16 22C19.6 19 23 22 24 25C25 22 28.4 19 32 22C38 27 36 37 24 48Z" fill="#F48FB1" stroke="#9C2250" strokeWidth="1.2" />
            </svg>
          </div>
        </>
      );

    case 'wanita-kartini-ibu':
      return (
        <>
          <div className={`absolute top-0 left-3 md:left-6 atelier-hol-sway ${hangClass}`}>
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="18" stroke="#B8336A" strokeWidth="1.5" />
              <g fill="#FFFFFF" stroke="#B57D95" strokeWidth="1">
                <ellipse cx="24" cy="22" rx="4.5" ry="7.5" />
                <ellipse cx="24" cy="42" rx="4.5" ry="7.5" />
                <ellipse cx="14" cy="32" rx="7.5" ry="4.5" />
                <ellipse cx="34" cy="32" rx="7.5" ry="4.5" />
              </g>
              <circle cx="24" cy="32" r="4" fill="#F2C96B" stroke="#9B7218" strokeWidth="0.8" />
            </svg>
          </div>
          <div
            className={`absolute top-0 right-3 md:right-6 atelier-hol-sway ${hangClass}`}
            style={{ animationDelay: '-2.1s' }}
          >
            <svg viewBox="0 0 48 64" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <line x1="24" y1="0" x2="24" y2="18" stroke="#B8336A" strokeWidth="1.5" />
              <g fill="#FFD4E5" stroke="#A84870" strokeWidth="1">
                <ellipse cx="24" cy="22" rx="4.5" ry="7.5" />
                <ellipse cx="24" cy="42" rx="4.5" ry="7.5" />
                <ellipse cx="14" cy="32" rx="7.5" ry="4.5" />
                <ellipse cx="34" cy="32" rx="7.5" ry="4.5" />
              </g>
              <circle cx="24" cy="32" r="4" fill="#F2C96B" stroke="#9B7218" strokeWidth="0.8" />
            </svg>
          </div>
        </>
      );

    case 'batik-bumi':
    default:
      return (
        <>
          <div className={`absolute top-1 left-3 md:left-6 atelier-hol-twinkle ${contained ? 'w-10 h-10' : 'w-12 h-12 md:w-14 md:h-14'}`}>
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <g fill="#D4A045" stroke="#7A4C16" strokeWidth="1">
                <ellipse cx="24" cy="13" rx="5.2" ry="8.5" />
                <ellipse cx="24" cy="35" rx="5.2" ry="8.5" />
                <ellipse cx="13" cy="24" rx="8.5" ry="5.2" />
                <ellipse cx="35" cy="24" rx="8.5" ry="5.2" />
              </g>
              <circle cx="24" cy="24" r="3.6" fill="#FFF3D1" stroke="#7A4C16" strokeWidth="0.9" />
            </svg>
          </div>
          <div
            className={`absolute top-1 right-3 md:right-6 atelier-hol-twinkle ${contained ? 'w-10 h-10' : 'w-12 h-12 md:w-14 md:h-14'}`}
            style={{ animationDelay: '-1.6s' }}
          >
            <svg viewBox="0 0 48 48" fill="none" className="w-full h-full atelier-hol-svg-shadow" aria-hidden="true">
              <g fill="#E2B45A" stroke="#7A4C16" strokeWidth="1">
                <ellipse cx="24" cy="13" rx="5.2" ry="8.5" />
                <ellipse cx="24" cy="35" rx="5.2" ry="8.5" />
                <ellipse cx="13" cy="24" rx="8.5" ry="5.2" />
                <ellipse cx="35" cy="24" rx="8.5" ry="5.2" />
              </g>
              <circle cx="24" cy="24" r="3.6" fill="#FFF3D1" stroke="#7A4C16" strokeWidth="0.9" />
            </svg>
          </div>
        </>
      );
  }
}

function resolveParticleMotion(
  themeId: HolidayAnimationThemeId,
  variant: 0 | 1 | 2
): {
  mode: 'stationary' | 'fall' | 'rise';
  laneClass: string;
  spriteClass: string;
} {
  if (themeId === 'new-year') {
    return {
      mode: 'stationary',
      laneClass: '',
      spriteClass: 'atelier-hol-burst',
    };
  }
  if (themeId === 'nyepi') {
    return {
      mode: 'stationary',
      laneClass: '',
      spriteClass: 'atelier-hol-firefly',
    };
  }
  if (themeId === 'waisak') {
    if (variant === 2) {
      return {
        mode: 'fall',
        laneClass: 'atelier-hol-lane-fall',
        spriteClass: 'atelier-hol-sprite-petal',
      };
    }
    return {
      mode: 'rise',
      laneClass: 'atelier-hol-lane-rise',
      spriteClass: 'atelier-hol-sprite-lantern',
    };
  }
  if (themeId === 'imlek' && variant === 0) {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: 'atelier-hol-sprite-lantern',
    };
  }
  if (themeId === 'idul-fitri') {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: variant === 2 ? 'atelier-hol-sprite-twinkle-drift' : 'atelier-hol-sprite-lantern',
    };
  }
  if (themeId === 'islamic-lantern') {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: variant === 0 ? 'atelier-hol-sprite-lantern' : 'atelier-hol-sprite-twinkle-drift',
    };
  }
  if (themeId === 'kemerdekaan') {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: variant === 2 ? 'atelier-hol-sprite-twinkle-drift' : 'atelier-hol-sprite-ribbon',
    };
  }
  if (themeId === 'natal') {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: variant === 2 ? 'atelier-hol-sprite-twinkle-drift' : 'atelier-hol-sprite-petal',
    };
  }
  if (themeId === 'kasih-sayang' && variant !== 2) {
    return {
      mode: 'fall',
      laneClass: 'atelier-hol-lane-fall',
      spriteClass: 'atelier-hol-sprite-lantern',
    };
  }
  return {
    mode: 'fall',
    laneClass: 'atelier-hol-lane-fall',
    spriteClass: 'atelier-hol-sprite-petal',
  };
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
        ? 14
        : 8
      : effectiveIntensity === 'meriah'
        ? 22
        : 12;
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
        data-holiday-anim={themeId}
        className={`${
          contained ? 'absolute inset-0 z-[5]' : 'fixed inset-0 z-30'
        } pointer-events-none overflow-hidden select-none`}
      >
        {renderCornerOrnaments(themeId, contained)}

        {particles.map((p) => {
          const motion = resolveParticleMotion(themeId, p.variant);
          const effectiveDur = contained
            ? Math.max(4.6, p.durationSec * 0.62)
            : p.durationSec;
          const scaledDur =
            themeId === 'new-year'
              ? Math.max(2.6, Math.min(4.8, effectiveDur * 0.42))
              : themeId === 'nyepi'
                ? Math.max(3.6, Math.min(6.4, effectiveDur * 0.56))
                : effectiveDur;

          if (motion.mode === 'stationary') {
            const style: React.CSSProperties & Record<string, string | number> = {
              left: `${p.leftPct}%`,
              top: `${p.topPct}%`,
              '--hol-dur': `${scaledDur}s`,
              '--hol-delay': `${(p.delaySec * 0.45).toFixed(2)}s`,
              '--hol-drift': `${contained ? Math.round(p.driftPx * 0.65) : p.driftPx}px`,
              '--hol-opacity': p.opacity,
            };
            return (
              <div
                key={`${themeId}-${p.id}`}
                style={style}
                className={`absolute will-change-transform atelier-hol-lane ${motion.spriteClass}`}
              >
                {renderThemeParticleSvg(themeId, p.variant, contained ? Math.max(12, Math.round(p.size * 0.85)) : p.size)}
              </div>
            );
          }

          const laneStyle: React.CSSProperties & Record<string, string | number> = {
            left: `${p.leftPct}%`,
            '--hol-dur': `${scaledDur}s`,
            '--hol-delay': `${p.delaySec.toFixed(2)}s`,
            '--hol-opacity': p.opacity,
          };

          const spriteStyle: React.CSSProperties & Record<string, string | number> = {
            '--hol-sway-dur': `${p.swaySec}s`,
            '--hol-sway-delay': `${(-p.id * 0.65).toFixed(2)}s`,
            '--hol-drift': `${contained ? Math.round(p.driftPx * 0.6) : p.driftPx}px`,
          };

          return (
            <div
              key={`${themeId}-${p.id}`}
              style={laneStyle}
              className={`absolute inset-y-0 w-0 overflow-visible will-change-transform atelier-hol-lane ${motion.laneClass}`}
            >
              <div
                style={spriteStyle}
                className={`absolute top-0 left-0 will-change-transform ${motion.spriteClass}`}
              >
                {renderThemeParticleSvg(themeId, p.variant, contained ? Math.max(12, Math.round(p.size * 0.84)) : p.size)}
              </div>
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
