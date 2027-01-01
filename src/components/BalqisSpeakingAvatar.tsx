import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
import {
  AvatarHandoffState,
  AvatarPersonaId,
  BalqisAnimeViseme,
  BalqisSpeechUiState,
  buildStandbyGreetingText,
  cancelAllBrowserSpeech,
  clearAvatarHandoffShowcase,
  getAvatarHandoffState,
  getBalqisSpeechTelemetry,
  getBalqisSpeechUiState,
  speakWithGeminiOrBrowser,
  subscribeAvatarHandoff,
  subscribeBalqisSpeechState,
  unlockBrowserSpeech,
} from '../utils/stylistSpeech';

export const BUNA_PORTRAIT_IMG = '/assets/aistudio/file_00000000f71092119b4d0cd5cf9b28cc_5a291c8b.png';
export const BALQIS_PORTRAIT_IMG = '/assets/aistudio/Screenshot_20270101_194628_ChatGPT_c791344e.jpg';

const GRACE_HOLD_MS = 220;
const EXIT_TRANSITION_MS = 360;

interface AnimeEyeMetric {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tiltRad: number;
  lidColor: string;
}

interface CalibratedAnimeRig {
  hasKitten: boolean;
  leftEye: AnimeEyeMetric;
  rightEye: AnimeEyeMetric;
  kittenLeftEye: AnimeEyeMetric;
  kittenRightEye: AnimeEyeMetric;
  mouth: {
    cx: number;
    cy: number;
    halfW: number;
    tiltRad: number;
  };
  cheekLeftCenter: [number, number, number, number];
  cheekRightCenter: [number, number, number, number];
  chinCenter: [number, number, number, number];
  pivotXNorm: number;
  pivotYNorm: number;
  centerBiasX: number;
  sparkleAnchors: Array<[number, number]>;
  skinUpper: string;
  skinLeft: string;
  skinRight: string;
  skinLower: string;
  lipUpperTint: string;
  lipLowerTint: string;
  lipShadow: string;
  lipDarkLine: string;
  chinPatch: HTMLCanvasElement | null;
  leftCheekPatch: HTMLCanvasElement | null;
  rightCheekPatch: HTMLCanvasElement | null;
}

interface VisemeTargets {
  openY: number;
  widthScale: number;
  roundness: number;
  cornerLift: number;
  teeth: number;
  tongue: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  bornAt: number;
  lifeMs: number;
  phase: number;
  pink: boolean;
}

const VISEME_TARGETS: Record<BalqisAnimeViseme, VisemeTargets> = {
  rest: { openY: 0, widthScale: 1.0, roundness: 0.0, cornerLift: 0.46, teeth: 0.14, tongue: 0.0 },
  mbp: { openY: 0.02, widthScale: 0.92, roundness: 0.0, cornerLift: 0.36, teeth: 0.0, tongue: 0.0 },
  a: { openY: 0.78, widthScale: 0.96, roundness: 0.40, cornerLift: 0.38, teeth: 0.52, tongue: 0.66 },
  i: { openY: 0.36, widthScale: 1.14, roundness: 0.06, cornerLift: 0.62, teeth: 0.88, tongue: 0.16 },
  u: { openY: 0.34, widthScale: 0.60, roundness: 0.82, cornerLift: 0.28, teeth: 0.06, tongue: 0.30 },
  e: { openY: 0.50, widthScale: 1.06, roundness: 0.18, cornerLift: 0.54, teeth: 0.68, tongue: 0.40 },
  o: { openY: 0.60, widthScale: 0.70, roundness: 0.78, cornerLift: 0.30, teeth: 0.18, tongue: 0.48 },
};

function rgbTupleToCss(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

function sampleRegionAverageRgb(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  nx: number,
  ny: number,
  radiusPx = 2
): string {
  const cx = Math.max(radiusPx, Math.min(w - 1 - radiusPx, Math.round(nx * w)));
  const cy = Math.max(radiusPx, Math.min(h - 1 - radiusPx, Math.round(ny * h)));
  let rs = 0;
  let gs = 0;
  let bs = 0;
  let count = 0;
  for (let dy = -radiusPx; dy <= radiusPx; dy++) {
    for (let dx = -radiusPx; dx <= radiusPx; dx++) {
      const idx = ((cy + dy) * w + (cx + dx)) * 4;
      rs += data[idx];
      gs += data[idx + 1];
      bs += data[idx + 2];
      count += 1;
    }
  }
  return count > 0 ? rgbTupleToCss(rs / count, gs / count, bs / count) : 'rgb(238,188,162)';
}

function buildFeatheredPatch(
  img: HTMLImageElement,
  normCx: number,
  normCy: number,
  normW: number,
  normH: number,
  innerAlpha = 0.92,
  midStop = 0.58
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const sx = Math.max(0, Math.round(img.naturalWidth * (normCx - normW * 0.5)));
  const sy = Math.max(0, Math.round(img.naturalHeight * (normCy - normH * 0.5)));
  const sw = Math.min(img.naturalWidth - sx, Math.round(img.naturalWidth * normW));
  const sh = Math.min(img.naturalHeight - sy, Math.round(img.naturalHeight * normH));
  if (sw <= 4 || sh <= 4) return null;

  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  ctx.globalCompositeOperation = 'destination-in';
  const maskGrad = ctx.createRadialGradient(
    sw * 0.5,
    sh * 0.5,
    Math.min(sw, sh) * 0.12,
    sw * 0.5,
    sh * 0.5,
    Math.max(sw, sh) * 0.49
  );
  maskGrad.addColorStop(0, `rgba(0,0,0,${innerAlpha.toFixed(2)})`);
  maskGrad.addColorStop(midStop, `rgba(0,0,0,${(innerAlpha * 0.62).toFixed(2)})`);
  maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, sw, sh);
  ctx.globalCompositeOperation = 'source-over';
  return off;
}

function sampleCleanSkinRgb(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  candidates: Array<[number, number]>,
  fallback: string,
  minLum = 155
): string {
  for (const [nx, ny] of candidates) {
    const cx = Math.max(2, Math.min(w - 3, Math.round(nx * w)));
    const cy = Math.max(2, Math.min(h - 3, Math.round(ny * h)));
    let rs = 0;
    let gs = 0;
    let bs = 0;
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = ((cy + dy) * w + (cx + dx)) * 4;
        rs += data[idx];
        gs += data[idx + 1];
        bs += data[idx + 2];
        count += 1;
      }
    }
    const r = rs / count;
    const g = gs / count;
    const b = bs / count;
    const lum = r * 0.3 + g * 0.5 + b * 0.2;
    if (lum >= minLum) {
      return rgbTupleToCss(r, g, b);
    }
  }
  return fallback;
}

function calibrateBalqisSalesPortraitRig(img: HTMLImageElement): CalibratedAnimeRig {
  // Exact eye/mouth tilt & coordinates measured from uploaded BALQIS portrait (1080x1103)
  const tilt = 0.083;
  const defaults: CalibratedAnimeRig = {
    hasKitten: false,
    leftEye: { cx: 0.465, cy: 0.347, rx: 0.036, ry: 0.0145, tiltRad: tilt, lidColor: 'rgb(228,176,148)' },
    rightEye: { cx: 0.600, cy: 0.358, rx: 0.034, ry: 0.0150, tiltRad: tilt, lidColor: 'rgb(230,178,150)' },
    kittenLeftEye: { cx: 0.653, cy: 0.678, rx: 0.025, ry: 0.015, tiltRad: 0.19, lidColor: 'rgb(232,226,220)' },
    kittenRightEye: { cx: 0.736, cy: 0.696, rx: 0.025, ry: 0.016, tiltRad: 0.19, lidColor: 'rgb(226,220,214)' },
    mouth: { cx: 0.517, cy: 0.463, halfW: 0.047, tiltRad: tilt },
    cheekLeftCenter: [0.432, 0.415, 0.105, 0.070],
    cheekRightCenter: [0.602, 0.422, 0.095, 0.065],
    chinCenter: [0.515, 0.512, 0.130, 0.055],
    pivotXNorm: 0.52,
    pivotYNorm: 0.58,
    centerBiasX: 0.52,
    sparkleAnchors: [
      [0.36, 0.28],
      [0.69, 0.29],
      [0.35, 0.44],
      [0.71, 0.46],
      [0.52, 0.14],
    ],
    skinUpper: 'rgb(232,184,154)',
    skinLeft: 'rgb(238,192,162)',
    skinRight: 'rgb(224,174,144)',
    skinLower: 'rgb(236,188,158)',
    lipUpperTint: 'rgb(184,96,82)',
    lipLowerTint: 'rgb(206,110,94)',
    lipShadow: 'rgb(138,62,52)',
    lipDarkLine: 'rgb(74,34,28)',
    chinPatch: null,
    leftCheekPatch: null,
    rightCheekPatch: null,
  };

  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) {
    return defaults;
  }

  try {
    const sw = 300;
    const sh = Math.round((img.naturalHeight / img.naturalWidth) * sw) || 306;
    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = sw;
    scanCanvas.height = sh;
    const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return defaults;

    sctx.drawImage(img, 0, 0, sw, sh);
    const { data } = sctx.getImageData(0, 0, sw, sh);

    const leftLid = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.465, 0.326],
        [0.452, 0.328],
        [0.478, 0.324],
      ],
      defaults.leftEye.lidColor,
      140
    );
    const rightLid = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.600, 0.336],
        [0.588, 0.338],
        [0.612, 0.334],
      ],
      defaults.rightEye.lidColor,
      140
    );

    const skinUpper = sampleRegionAverageRgb(data, sw, sh, 0.517, 0.436, 2);
    const skinLeft = sampleRegionAverageRgb(data, sw, sh, 0.456, 0.462, 2);
    const skinRight = sampleRegionAverageRgb(data, sw, sh, 0.576, 0.468, 2);
    const skinLower = sampleRegionAverageRgb(data, sw, sh, 0.515, 0.494, 2);
    const lipUpperTint = sampleRegionAverageRgb(data, sw, sh, 0.517, 0.454, 2);
    const lipLowerTint = sampleRegionAverageRgb(data, sw, sh, 0.517, 0.474, 2);

    return {
      ...defaults,
      leftEye: { ...defaults.leftEye, lidColor: leftLid },
      rightEye: { ...defaults.rightEye, lidColor: rightLid },
      skinUpper,
      skinLeft,
      skinRight,
      skinLower,
      lipUpperTint,
      lipLowerTint,
      chinPatch: buildFeatheredPatch(img, 0.515, 0.512, 0.130, 0.055, 0.94, 0.62),
      leftCheekPatch: buildFeatheredPatch(img, 0.432, 0.415, 0.105, 0.070, 0.88, 0.55),
      rightCheekPatch: buildFeatheredPatch(img, 0.602, 0.422, 0.095, 0.065, 0.88, 0.55),
    };
  } catch {
    return defaults;
  }
}

function calibrateAnimePortraitRig(img: HTMLImageElement): CalibratedAnimeRig {
  const defaultTilt = -0.252; // Measured -14.4° gentle head tilt of the new portrait
  const defaults: CalibratedAnimeRig = {
    hasKitten: true,
    leftEye: { cx: 0.391, cy: 0.236, rx: 0.041, ry: 0.017, tiltRad: defaultTilt, lidColor: 'rgb(228,174,149)' },
    rightEye: { cx: 0.519, cy: 0.200, rx: 0.040, ry: 0.0165, tiltRad: defaultTilt, lidColor: 'rgb(232,178,153)' },
    kittenLeftEye: { cx: 0.653, cy: 0.678, rx: 0.025, ry: 0.015, tiltRad: 0.19, lidColor: 'rgb(232,226,220)' },
    kittenRightEye: { cx: 0.736, cy: 0.696, rx: 0.025, ry: 0.016, tiltRad: 0.19, lidColor: 'rgb(226,220,214)' },
    mouth: { cx: 0.4865, cy: 0.328, halfW: 0.0485, tiltRad: defaultTilt },
    cheekLeftCenter: [0.378, 0.284, 0.125, 0.088],
    cheekRightCenter: [0.548, 0.246, 0.118, 0.082],
    chinCenter: [0.498, 0.382, 0.165, 0.068],
    pivotXNorm: 0.47,
    pivotYNorm: 0.62,
    centerBiasX: 0.46,
    sparkleAnchors: [
      [0.34, 0.21],
      [0.57, 0.16],
      [0.36, 0.31],
      [0.58, 0.27],
      [0.64, 0.61],
    ],
    skinUpper: 'rgb(226,172,148)',
    skinLeft: 'rgb(238,186,160)',
    skinRight: 'rgb(238,190,162)',
    skinLower: 'rgb(246,200,178)',
    lipUpperTint: 'rgb(193,108,94)',
    lipLowerTint: 'rgb(212,110,101)',
    lipShadow: 'rgb(144,68,58)',
    lipDarkLine: 'rgb(78,36,30)',
    chinPatch: null,
    leftCheekPatch: null,
    rightCheekPatch: null,
  };

  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) {
    return defaults;
  }

  try {
    const sw = 300;
    const sh = Math.round((img.naturalHeight / img.naturalWidth) * sw) || 328;
    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = sw;
    scanCanvas.height = sh;
    const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return defaults;

    sctx.drawImage(img, 0, 0, sw, sh);
    const { data } = sctx.getImageData(0, 0, sw, sh);

    // Sample skin & natural rosy-coral lip colors directly from the loaded portrait
    const leftLid = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.390, 0.212],
        [0.378, 0.214],
        [0.402, 0.208],
      ],
      defaults.leftEye.lidColor
    );
    const rightLid = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.512, 0.178],
        [0.502, 0.180],
        [0.526, 0.176],
      ],
      defaults.rightEye.lidColor
    );
    const kittenLidL = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.654, 0.656],
        [0.642, 0.658],
      ],
      defaults.kittenLeftEye.lidColor,
      180
    );
    const kittenLidR = sampleCleanSkinRgb(
      data,
      sw,
      sh,
      [
        [0.736, 0.674],
        [0.722, 0.676],
      ],
      defaults.kittenRightEye.lidColor,
      180
    );

    // Refine mouth tilt angle from rosy-lip/dark corner pixels within the calibrated box
    let minMouthX = 1;
    let maxMouthX = 0;
    const cornerPts: Array<[number, number]> = [];
    for (let y = Math.round(sh * 0.306); y <= Math.round(sh * 0.352); y++) {
      for (let x = Math.round(sw * 0.432); x <= Math.round(sw * 0.542); x++) {
        const idx = (y * sw + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = r * 0.3 + g * 0.5 + b * 0.2;
        if (lum < 95 || (r > 125 && r - g > 64 && g < 130)) {
          const nx = x / sw;
          const ny = y / sh;
          cornerPts.push([nx, ny]);
          if (nx < minMouthX) minMouthX = nx;
          if (nx > maxMouthX) maxMouthX = nx;
        }
      }
    }

    let mouthTilt = defaultTilt;
    let mouthCx = defaults.mouth.cx;
    let mouthCy = defaults.mouth.cy;
    let mouthHalfW = defaults.mouth.halfW;
    if (cornerPts.length >= 20 && maxMouthX - minMouthX > 0.06) {
      const ls = cornerPts.filter(([px]) => px < minMouthX + 0.010);
      const rs = cornerPts.filter(([px]) => px > maxMouthX - 0.010);
      if (ls.length > 0 && rs.length > 0) {
        const lcx = ls.reduce((s, p) => s + p[0], 0) / ls.length;
        const lcy = ls.reduce((s, p) => s + p[1], 0) / ls.length;
        const rcx = rs.reduce((s, p) => s + p[0], 0) / rs.length;
        const rcy = rs.reduce((s, p) => s + p[1], 0) / rs.length;
        const dxPx = (rcx - lcx) * img.naturalWidth;
        const dyPx = (rcy - lcy) * img.naturalHeight;
        const computedTilt = Math.atan2(dyPx, dxPx);
        if (computedTilt > -0.45 && computedTilt < 0.05) {
          mouthTilt = computedTilt;
          mouthCx = (lcx + rcx) * 0.5;
          mouthCy = (lcy + rcy) * 0.5;
          mouthHalfW = Math.max(0.042, Math.min(0.056, (Math.hypot(dxPx, dyPx) * 0.5) / img.naturalWidth));
        }
      }
    }

    const skinUpper = sampleRegionAverageRgb(data, sw, sh, 0.482, 0.304, 2);
    const skinLeft = sampleRegionAverageRgb(data, sw, sh, 0.422, 0.338, 2);
    const skinRight = sampleRegionAverageRgb(data, sw, sh, 0.552, 0.312, 2);
    const skinLower = sampleRegionAverageRgb(data, sw, sh, 0.494, 0.372, 2);
    const lipUpperTint = sampleRegionAverageRgb(data, sw, sh, 0.486, 0.320, 2);
    const lipLowerTint = sampleRegionAverageRgb(data, sw, sh, 0.492, 0.352, 2);

    return {
      ...defaults,
      leftEye: { ...defaults.leftEye, tiltRad: mouthTilt, lidColor: leftLid },
      rightEye: { ...defaults.rightEye, tiltRad: mouthTilt, lidColor: rightLid },
      kittenLeftEye: { ...defaults.kittenLeftEye, lidColor: kittenLidL },
      kittenRightEye: { ...defaults.kittenRightEye, lidColor: kittenLidR },
      mouth: { cx: mouthCx, cy: mouthCy, halfW: mouthHalfW, tiltRad: mouthTilt },
      skinUpper,
      skinLeft,
      skinRight,
      skinLower,
      lipUpperTint,
      lipLowerTint,
      lipShadow: defaults.lipShadow,
      lipDarkLine: defaults.lipDarkLine,
      chinPatch: buildFeatheredPatch(img, 0.498, 0.382, 0.165, 0.068, 0.94, 0.62),
      leftCheekPatch: buildFeatheredPatch(img, 0.378, 0.284, 0.125, 0.088, 0.88, 0.55),
      rightCheekPatch: buildFeatheredPatch(img, 0.548, 0.246, 0.118, 0.082, 0.88, 0.55),
    };
  } catch {
    return defaults;
  }
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: string
) {
  if (alpha <= 0.02 || radius <= 0.6) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.quadraticCurveTo(radius * 0.18, -radius * 0.18, radius, 0);
  ctx.quadraticCurveTo(radius * 0.18, radius * 0.18, 0, radius);
  ctx.quadraticCurveTo(-radius * 0.18, radius * 0.18, -radius, 0);
  ctx.quadraticCurveTo(-radius * 0.18, -radius * 0.18, 0, -radius);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export interface BalqisSpeakingAvatarProps {
  embeddedVariant?: 'mobile-hero' | 'desktop-hero';
  onOpenAi?: () => void;
  personaOverride?: AvatarPersonaId;
}

export function BalqisSpeakingAvatar({
  embeddedVariant,
  onOpenAi,
  personaOverride,
}: BalqisSpeakingAvatarProps = {}) {
  const {
    aiSettings,
    aiStandbyActive,
    aiStandbySpeaking,
    toggleAiStandby,
    setAiStandbySpeaking,
    showToast,
    screen,
  } = useAtelier();
  const [speechState, setSpeechState] = useState<BalqisSpeechUiState>(() => getBalqisSpeechUiState());
  const [handoffState, setHandoffState] = useState<AvatarHandoffState>(() => getAvatarHandoffState());
  const [imageError, setImageError] = useState(false);

  const isEmbedded = Boolean(embeddedVariant);
  const effectivePersona: AvatarPersonaId = personaOverride
    ? personaOverride
    : isEmbedded
      ? 'buna'
      : handoffState.persona;
  const isBalqisPersona = effectivePersona === 'balqis';
  const activePortraitSrc = isBalqisPersona ? BALQIS_PORTRAIT_IMG : BUNA_PORTRAIT_IMG;
  const activePersonaRef = useRef<AvatarPersonaId>(effectivePersona);
  activePersonaRef.current = effectivePersona;

  // Interactive animation refs (60fps smooth with zero React re-renders)
  const isHoveredRef = useRef(false);
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const smileBoostUntilRef = useRef<number>(0);
  const happyBounceAtRef = useRef<number>(0);
  const winkStartedAtRef = useRef<number>(0);
  const holdProgressRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);
  const standbyActiveRef = useRef<boolean>(aiStandbyActive);
  const sparklesRef = useRef<SparkleParticle[]>([]);
  const lastSparkleBurstRef = useRef<number>(0);

  const spawnSparkles = useCallback((count: number, now = performance.now()) => {
    const arr = sparklesRef.current;
    const anchors: Array<[number, number]> =
      activePersonaRef.current === 'balqis'
        ? [
            [0.36, 0.28],
            [0.69, 0.29],
            [0.35, 0.44],
            [0.71, 0.46],
            [0.52, 0.14],
          ]
        : [
            [0.34, 0.21],
            [0.57, 0.16],
            [0.36, 0.31],
            [0.58, 0.27],
            [0.64, 0.61],
          ];
    for (let i = 0; i < count; i++) {
      const [ax, ay] = anchors[Math.floor(Math.random() * anchors.length)];
      arr.push({
        x: ax + (Math.random() - 0.5) * 0.08,
        y: ay + (Math.random() - 0.5) * 0.06,
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.022 - Math.random() * 0.020,
        size: 0.010 + Math.random() * 0.011,
        bornAt: now,
        lifeMs: 900 + Math.random() * 550,
        phase: Math.random() * Math.PI * 2,
        pink: Math.random() < 0.55,
      });
    }
    if (arr.length > 22) arr.splice(0, arr.length - 22);
  }, []);

  const triggerHappyReaction = useCallback(
    (withWink = false) => {
      const now = performance.now();
      smileBoostUntilRef.current = Math.max(smileBoostUntilRef.current, now + 2600);
      happyBounceAtRef.current = now;
      if (withWink) {
        winkStartedAtRef.current = now;
      }
      if (now - lastSparkleBurstRef.current > 320) {
        lastSparkleBurstRef.current = now;
        spawnSparkles(withWink ? 6 : 3, now);
      }
    },
    [spawnSparkles]
  );

  const balqisHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onHoldWarmup: () => {
      triggerHappyReaction(false);
      unlockBrowserSpeech();
    },
    onLongPress: () => {
      triggerHappyReaction(true);
      spawnSparkles(8);
      unlockBrowserSpeech();
      toggleAiStandby();
    },
  });

  useEffect(() => {
    holdProgressRef.current = balqisHold.holdProgress;
    isHoldingRef.current = balqisHold.isHolding;
  }, [balqisHold.holdProgress, balqisHold.isHolding]);

  useEffect(() => {
    if (aiStandbyActive && !standbyActiveRef.current) {
      triggerHappyReaction(true);
    }
    standbyActiveRef.current = aiStandbyActive;
  }, [aiStandbyActive, triggerHappyReaction]);

  const handleCardPointerEnter = useCallback(() => {
    isHoveredRef.current = true;
    triggerHappyReaction(false);
  }, [triggerHappyReaction]);

  const handleCardPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerNormRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
  }, []);

  const handleCardPointerLeave = useCallback(() => {
    isHoveredRef.current = false;
    pointerNormRef.current = { x: 0, y: 0 };
  }, []);

  const holdStepWidthClass =
    balqisHold.holdProgress >= 95
      ? 'w-full'
      : balqisHold.holdProgress >= 85
        ? 'w-[90%]'
        : balqisHold.holdProgress >= 75
          ? 'w-[80%]'
          : balqisHold.holdProgress >= 65
            ? 'w-[70%]'
            : balqisHold.holdProgress >= 55
              ? 'w-[60%]'
              : balqisHold.holdProgress >= 45
                ? 'w-1/2'
                : balqisHold.holdProgress >= 35
                  ? 'w-[40%]'
                  : balqisHold.holdProgress >= 25
                    ? 'w-[30%]'
                    : balqisHold.holdProgress >= 15
                      ? 'w-[20%]'
                      : balqisHold.holdProgress > 0
                        ? 'w-[10%]'
                        : 'w-0';
  const holdCountdownSec = Math.max(
    1,
    Math.ceil((3000 * (100 - balqisHold.holdProgress)) / 100000)
  );

  const isSpeakingNow = Boolean(aiSettings.enabled && (speechState.speaking || aiStandbySpeaking));

  // Floating frame drag-anywhere & double-tap-to-hide (non-home pages only)
  const FLOATING_POS_KEY = 'bunawan-buna-avatar-pos-v1';
  const [dismissedUntilSpeak, setDismissedUntilSpeak] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const floatingAsideRef = useRef<HTMLElement | null>(null);
  const floatingPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const dragSuppressClickRef = useRef(false);
  const lastTapAtRef = useRef(0);
  const hiddenAtRef = useRef(0);
  const prevSpeakingRef = useRef(isSpeakingNow);
  const prevStandbyForVisibilityRef = useRef(aiStandbyActive);

  const clampFloatingPos = useCallback((x: number, y: number, el: HTMLElement | null) => {
    const margin = 8;
    const width = el?.offsetWidth || 180;
    const height = el?.offsetHeight || 240;
    const maxX = Math.max(margin, window.innerWidth - width - margin);
    const maxY = Math.max(margin, window.innerHeight - height - margin);
    return {
      x: Math.round(Math.max(margin, Math.min(maxX, x))),
      y: Math.round(Math.max(margin, Math.min(maxY, y))),
    };
  }, []);

  const applyFloatingPos = useCallback((pos: { x: number; y: number } | null) => {
    const el = floatingAsideRef.current;
    if (!el || !pos) return;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }, []);

  // Load saved custom position once
  useEffect(() => {
    if (isEmbedded) return;
    try {
      const raw = localStorage.getItem(FLOATING_POS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          floatingPosRef.current = { x: parsed.x, y: parsed.y };
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [isEmbedded]);

  // Reappear automatically when Buna starts speaking again or a fresh Live Voice call begins
  useEffect(() => {
    if (isEmbedded) return;
    const wasSpeaking = prevSpeakingRef.current;
    prevSpeakingRef.current = isSpeakingNow;
    const wasStandby = prevStandbyForVisibilityRef.current;
    prevStandbyForVisibilityRef.current = aiStandbyActive;

    if (dismissedUntilSpeak) {
      const elapsedSinceHide = performance.now() - hiddenAtRef.current;
      if ((!wasSpeaking && isSpeakingNow && elapsedSinceHide > 600) || (!wasStandby && aiStandbyActive)) {
        setDismissedUntilSpeak(false);
      }
    }
  }, [aiStandbyActive, dismissedUntilSpeak, isEmbedded, isSpeakingNow]);

  const isActiveVisible = isEmbedded
    ? true
    : Boolean(
        aiSettings.enabled &&
          screen !== 'home' &&
          !dismissedUntilSpeak &&
          (speechState.speaking || aiStandbyActive || handoffState.handoffActive)
      );

  const [mounted, setMounted] = useState(isActiveVisible);
  const [visible, setVisible] = useState(isActiveVisible);
  const graceTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);

  // Re-apply and clamp saved position whenever floating frame mounts or viewport resizes
  useEffect(() => {
    if (isEmbedded || !mounted) return;
    const syncPos = () => {
      if (!floatingPosRef.current || !floatingAsideRef.current) return;
      const clamped = clampFloatingPos(
        floatingPosRef.current.x,
        floatingPosRef.current.y,
        floatingAsideRef.current
      );
      floatingPosRef.current = clamped;
      applyFloatingPos(clamped);
    };
    syncPos();
    window.addEventListener('resize', syncPos);
    return () => window.removeEventListener('resize', syncPos);
  }, [applyFloatingPos, clampFloatingPos, isEmbedded, mounted]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bunaImgRef = useRef<HTMLImageElement | null>(null);
  const bunaRigRef = useRef<CalibratedAnimeRig | null>(null);
  const balqisImgRef = useRef<HTMLImageElement | null>(null);
  const balqisRigRef = useRef<CalibratedAnimeRig | null>(null);
  const portraitImgRef = useRef<HTMLImageElement | null>(null);
  const animeRigRef = useRef<CalibratedAnimeRig | null>(null);
  const lastHandoffAtRef = useRef<number>(0);
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    return subscribeBalqisSpeechState(setSpeechState);
  }, []);

  useEffect(() => {
    return subscribeAvatarHandoff((next) => {
      setHandoffState(next);
      if (next.triggeredAt > 0 && next.triggeredAt !== lastHandoffAtRef.current) {
        lastHandoffAtRef.current = next.triggeredAt;
        if (next.handoffActive) {
          setDismissedUntilSpeak(false);
        }
        triggerHappyReaction(true);
        spawnSparkles(8);
      }
    });
  }, [spawnSparkles, triggerHappyReaction]);

  // Dual-preload BOTH BUNA and BALQIS portraits & calibrate head-tilt-aware facial rigs once
  useEffect(() => {
    let disposed = false;

    const markReadyIfActive = () => {
      if (disposed) return;
      const wantsBalqis = activePersonaRef.current === 'balqis';
      const preferredImg = wantsBalqis ? balqisImgRef.current : bunaImgRef.current;
      const preferredRig = wantsBalqis ? balqisRigRef.current : bunaRigRef.current;
      const fallbackImg = bunaImgRef.current || balqisImgRef.current;
      const fallbackRig = bunaRigRef.current || balqisRigRef.current;
      if (preferredImg && preferredRig) {
        portraitImgRef.current = preferredImg;
        animeRigRef.current = preferredRig;
        setImageError(false);
        setImageReady(true);
      } else if (fallbackImg && fallbackRig) {
        portraitImgRef.current = fallbackImg;
        animeRigRef.current = fallbackRig;
        setImageError(false);
        setImageReady(true);
      }
    };

    const bunaImg = new Image();
    bunaImg.referrerPolicy = 'no-referrer';
    bunaImg.onload = () => {
      if (disposed) return;
      bunaImgRef.current = bunaImg;
      bunaRigRef.current = calibrateAnimePortraitRig(bunaImg);
      markReadyIfActive();
      smileBoostUntilRef.current = performance.now() + 2400;
    };
    bunaImg.onerror = () => {
      if (disposed) return;
      if (!balqisImgRef.current && activePersonaRef.current !== 'balqis') {
        setImageError(true);
      }
    };
    bunaImg.src = BUNA_PORTRAIT_IMG;

    const balqisImg = new Image();
    balqisImg.referrerPolicy = 'no-referrer';
    balqisImg.onload = () => {
      if (disposed) return;
      balqisImgRef.current = balqisImg;
      balqisRigRef.current = calibrateBalqisSalesPortraitRig(balqisImg);
      markReadyIfActive();
    };
    balqisImg.onerror = () => {
      if (disposed) return;
      if (!bunaImgRef.current && activePersonaRef.current === 'balqis') {
        setImageError(true);
      }
    };
    balqisImg.src = BALQIS_PORTRAIT_IMG;

    return () => {
      disposed = true;
    };
  }, []);

  // Switch active portrait/rig immediately on persona handoff with zero flash
  useEffect(() => {
    const targetImg = effectivePersona === 'balqis' ? balqisImgRef.current : bunaImgRef.current;
    const targetRig = effectivePersona === 'balqis' ? balqisRigRef.current : bunaRigRef.current;
    if (targetImg && targetRig) {
      portraitImgRef.current = targetImg;
      animeRigRef.current = targetRig;
      setImageError(false);
      setImageReady(true);
      triggerHappyReaction(true);
      spawnSparkles(6);
    }
  }, [effectivePersona, spawnSparkles, triggerHappyReaction]);

  // Smooth debounced entrance & exit lifecycle (no flicker between sequential clauses)
  useEffect(() => {
    if (graceTimerRef.current !== null) {
      window.clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (enterRafRef.current !== null) {
      window.cancelAnimationFrame(enterRafRef.current);
      enterRafRef.current = null;
    }

    if (isActiveVisible) {
      setMounted(true);
      enterRafRef.current = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return;
    }

    graceTimerRef.current = window.setTimeout(() => {
      graceTimerRef.current = null;
      setVisible(false);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        setMounted(false);
      }, EXIT_TRANSITION_MS);
    }, GRACE_HOLD_MS);
  }, [isActiveVisible]);

  useEffect(() => {
    return () => {
      if (graceTimerRef.current !== null) window.clearTimeout(graceTimerRef.current);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (enterRafRef.current !== null) window.cancelAnimationFrame(enterRafRef.current);
    };
  }, []);

  // 60fps tilt-aligned anime lip-sync, expressive smiling, wink, blinking, pointer parallax & kitten blink
  useEffect(() => {
    if (!mounted || !imageReady || imageError) return;
    const canvas = canvasRef.current;
    const img = portraitImgRef.current;
    const rig = animeRigRef.current;
    if (!canvas || !img || !rig) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const curMouth: VisemeTargets = { ...VISEME_TARGETS.rest };
    let mouthRigBlend = 0;
    let smileAmount = 0.25;
    let browLift = 0;
    let nodOffset = 0;
    let gazeX = 0;
    let gazeY = 0;
    let nextBlinkAt = performance.now() + 1300 + Math.random() * 1700;
    let doubleBlinkQueued = false;
    let nextKittenBlinkAt = performance.now() + 2600 + Math.random() * 3200;
    let nextAutoSmileAt = performance.now() + 5200 + Math.random() * 3000;
    let autoSmileEndAt = 0;
    let lastAmbientSparkleAt = performance.now();

    const drawFrame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const targetW = Math.max(120, Math.round(rect.width * dpr));
      const targetH = Math.max(160, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const activeIsBalqis = activePersonaRef.current === 'balqis';
      const frameImg =
        (activeIsBalqis ? balqisImgRef.current : bunaImgRef.current) ||
        portraitImgRef.current ||
        bunaImgRef.current ||
        balqisImgRef.current;
      const frameRig =
        (activeIsBalqis ? balqisRigRef.current : bunaRigRef.current) ||
        animeRigRef.current ||
        bunaRigRef.current ||
        balqisRigRef.current;
      if (!frameImg || !frameRig) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }
      const activeImg = frameImg;
      const activeRig = frameRig;

      const imgAspect = activeImg.naturalWidth / Math.max(1, activeImg.naturalHeight);
      const boxAspect = targetW / Math.max(1, targetH);
      let drawW = targetW;
      let drawH = targetH;
      let drawX = 0;
      const drawY = 0;
      if (boxAspect > imgAspect) {
        drawW = targetW;
        drawH = targetW / imgAspect;
      } else {
        drawH = targetH;
        drawW = targetH * imgAspect;
        // Center horizontally using calibrated persona center bias
        drawX = (targetW - drawW) * activeRig.centerBiasX;
      }

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (prefersReducedMotion) {
        ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
        return;
      }

      const tSec = now / 1000;
      const telemetry = getBalqisSpeechTelemetry();
      const isSinging = telemetry.mood === 'singing';
      const isHolding = isHoldingRef.current;
      const holdRatio = isHolding ? Math.min(1, holdProgressRef.current / 100) : 0;
      const isHovered = isHoveredRef.current;
      const isStandby = standbyActiveRef.current;

      // Gentle periodic friendly idle smile so Balqis feels alive even without hovering
      if (now >= nextAutoSmileAt) {
        autoSmileEndAt = now + 2200 + Math.random() * 1100;
        nextAutoSmileAt = autoSmileEndAt + 4200 + Math.random() * 3600;
      }
      const isAutoSmiling = now < autoSmileEndAt;
      const isBoostSmiling = now < smileBoostUntilRef.current;

      // Smooth pointer gaze/head parallax
      const targetGazeX = pointerNormRef.current.x;
      const targetGazeY = pointerNormRef.current.y;
      gazeX += (targetGazeX - gazeX) * 0.10;
      gazeY += (targetGazeY - gazeY) * 0.10;

      // Happy spring bounce when tapped / greeted / activated
      let bounceY = 0;
      let bounceScale = 0;
      const bounceElapsed = now - happyBounceAtRef.current;
      if (happyBounceAtRef.current > 0 && bounceElapsed >= 0 && bounceElapsed < 560) {
        const bp = bounceElapsed / 560;
        const env = Math.pow(1 - bp, 1.8);
        bounceY = -Math.sin(bp * Math.PI * 2.2) * env * drawH * 0.011;
        bounceScale = Math.sin(bp * Math.PI) * env * 0.018;
      }

      // Speech viseme tracking
      const activeViseme: BalqisAnimeViseme =
        telemetry.speaking && !telemetry.paused ? telemetry.viseme : 'rest';
      const goal = VISEME_TARGETS[activeViseme] || VISEME_TARGETS.rest;
      const speechGain =
        telemetry.speaking && !telemetry.paused
          ? Math.min(1.12, 0.72 + telemetry.level * (isSinging ? 0.50 : 0.42) + telemetry.syllablePulse * 0.18)
          : 0;

      const targetOpen = activeViseme === 'rest' ? 0 : Math.min(1.0, goal.openY * speechGain);
      const openSpeed = targetOpen > curMouth.openY ? 0.62 : 0.36;

      curMouth.openY += (targetOpen - curMouth.openY) * openSpeed;
      curMouth.widthScale += (goal.widthScale - curMouth.widthScale) * 0.48;
      curMouth.roundness += (goal.roundness - curMouth.roundness) * 0.46;
      curMouth.cornerLift += (goal.cornerLift - curMouth.cornerLift) * 0.44;
      curMouth.teeth += ((activeViseme === 'rest' ? 0.14 : goal.teeth) - curMouth.teeth) * 0.48;
      curMouth.tongue += ((activeViseme === 'rest' ? 0 : goal.tongue) - curMouth.tongue) * 0.42;

      // Expressive smiling level (responds to speech, hover, tap, standby, hold & periodic idle smiles)
      const smileTarget = telemetry.speaking
        ? Math.min(1, 0.66 + Math.max(0, curMouth.cornerLift) * 0.58 + telemetry.level * 0.14)
        : isHolding
          ? Math.min(1, 0.65 + holdRatio * 0.35)
          : isBoostSmiling
            ? 0.92
            : isHovered
              ? 0.80
              : isAutoSmiling
                ? 0.72
                : isStandby
                  ? 0.52
                  : 0.24;
      smileAmount += (smileTarget - smileAmount) * (smileTarget > smileAmount ? 0.18 : 0.10);

      // Keep mouth overlay engaged cleanly during speech, and blend softly for happy wide smiles
      // (while letting the crisp hand-drawn portrait shine untouched at low resting smile!)
      const smileOverlayGoal =
        smileAmount > 0.56 ? Math.min(0.42, (smileAmount - 0.56) * 0.95) : 0;
      const targetBlend = telemetry.speaking
        ? 0.98
        : curMouth.openY > 0.03
          ? Math.min(1, curMouth.openY * 4.2)
          : smileOverlayGoal;
      mouthRigBlend += (targetBlend - mouthRigBlend) * (targetBlend > mouthRigBlend ? 0.38 : 0.16);

      // Subtle eyebrow lift synced with spoken vowels, cheerful smile, or excited hold
      const vowelEmphasis =
        telemetry.speaking && !telemetry.paused && (activeViseme === 'a' || activeViseme === 'e' || activeViseme === 'i')
          ? 0.30
          : 0;
      const browTarget = telemetry.speaking
        ? Math.min(1, telemetry.syllablePulse * 0.66 + vowelEmphasis + (isSinging ? 0.24 : 0))
        : isHolding
          ? 0.35 + holdRatio * 0.40
          : isBoostSmiling || isHovered
            ? 0.28
            : isAutoSmiling
              ? 0.18
              : 0.04;
      browLift += (browTarget - browLift) * (browTarget > browLift ? 0.28 : 0.12);

      // Conversational nod synced with spoken syllables
      const nodTarget = telemetry.speaking
        ? telemetry.syllablePulse * 0.0052 + curMouth.openY * 0.0024
        : 0;
      nodOffset += (nodTarget - nodOffset) * 0.22;

      // Ambient sparkles while actively speaking warmly, holding, or smiling brightly
      if (
        (telemetry.speaking || isHolding || isBoostSmiling) &&
        now - lastAmbientSparkleAt > (isHolding ? 280 : telemetry.speaking ? 540 : 880)
      ) {
        lastAmbientSparkleAt = now;
        spawnSparkles(1, now);
      }

      // Natural breathing, gentle head sway & pointer parallax tilt
      const breatheY = Math.sin(tSec * 1.80) * drawH * (telemetry.speaking ? 0.0028 : 0.0022);
      const swayBase =
        (Math.sin(tSec * (isSinging ? 1.65 : 0.92)) * 0.011 + Math.cos(tSec * 0.54) * 0.006) *
        (telemetry.speaking ? 1 + curMouth.openY * 0.36 : isHovered || isHolding ? 0.85 : 0.50);
      const headRotate = swayBase + gazeX * 0.022 + (isHolding ? Math.sin(tSec * 6.5) * 0.006 * holdRatio : 0);
      const parallaxShiftX = gazeX * drawW * 0.008;
      const parallaxShiftY = gazeY * drawH * 0.006;
      const subtleZoom =
        1.028 +
        Math.sin(tSec * 1.40) * 0.004 +
        bounceScale +
        (isHovered ? 0.012 : 0) +
        holdRatio * 0.018;

      ctx.save();
      const pivotX = drawX + drawW * activeRig.pivotXNorm;
      const pivotY = drawY + drawH * activeRig.pivotYNorm;
      ctx.translate(
        pivotX + parallaxShiftX,
        pivotY + breatheY + bounceY + parallaxShiftY + nodOffset * drawH - curMouth.openY * drawH * 0.0014
      );
      ctx.rotate(headRotate);
      ctx.scale(subtleZoom, subtleZoom);
      ctx.translate(-pivotX, -pivotY);

      // 1. Master Active Portrait (BUNA or BALQIS)
      ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);

      // 1b. Soft lifted cheeks & warm rose-peach blush bloom responsive to smiling/hover/holding
      if (smileAmount > 0.14) {
        const liftNorm = Math.max(0, smileAmount - 0.14);
        const cheekLiftY = -liftNorm * drawH * 0.0085 - curMouth.openY * drawH * 0.0012;
        const cheekShiftX = liftNorm * drawW * 0.0038;
        const cheekScaleX = 1 + liftNorm * 0.028;
        const cheekScaleY = 1 - liftNorm * 0.018;

        const renderAnimatedCheek = (
          patch: HTMLCanvasElement | null,
          nx: number,
          ny: number,
          nw: number,
          nh: number,
          side: -1 | 1
        ) => {
          const targetCx = drawX + drawW * nx + side * cheekShiftX;
          const targetCy = drawY + drawH * ny + cheekLiftY;
          if (patch && liftNorm > 0.15) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.82, liftNorm * 0.78);
            ctx.translate(targetCx, targetCy);
            ctx.rotate(activeRig.mouth.tiltRad);
            ctx.scale(cheekScaleX, cheekScaleY);
            ctx.drawImage(patch, -(drawW * nw) * 0.5, -(drawH * nh) * 0.5, drawW * nw, drawH * nh);
            ctx.restore();
          }

          // Soft warm sakura-peach blush glow matching the portrait's rosy aesthetic
          ctx.save();
          const blushRx = drawW * 0.056;
          const blushRy = drawH * 0.028;
          ctx.translate(targetCx, targetCy - drawH * 0.003);
          ctx.rotate(activeRig.mouth.tiltRad);
          ctx.scale(1, blushRy / blushRx);
          const blushAlpha = Math.min(0.24, 0.03 + liftNorm * 0.16 + holdRatio * 0.06);
          const blushGrad = ctx.createRadialGradient(0, 0, blushRx * 0.08, 0, 0, blushRx);
          blushGrad.addColorStop(0, `rgba(246, 128, 132, ${blushAlpha.toFixed(3)})`);
          blushGrad.addColorStop(0.58, `rgba(248, 158, 158, ${(blushAlpha * 0.45).toFixed(3)})`);
          blushGrad.addColorStop(1, 'rgba(248, 158, 158, 0)');
          ctx.fillStyle = blushGrad;
          ctx.beginPath();
          ctx.arc(0, 0, blushRx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        const [lcx, lcy, lcw, lch] = activeRig.cheekLeftCenter;
        const [rcx, rcy, rcw, rch] = activeRig.cheekRightCenter;
        renderAnimatedCheek(activeRig.leftCheekPatch, lcx, lcy, lcw, lch, -1);
        renderAnimatedCheek(activeRig.rightCheekPatch, rcx, rcy, rcw, rch, 1);
      }

      // 2. Tilt-Aligned Glossy Rosy-Coral Lips, Cupid's Bow, Cavity, Teeth & Subtle Chin Displacement
      const blendOverlay = Math.min(1, mouthRigBlend);
      if (blendOverlay > 0.03) {
        const mCx = drawX + drawW * activeRig.mouth.cx;
        const mCy = drawY + drawH * activeRig.mouth.cy;
        const baseHalfW = drawW * activeRig.mouth.halfW;
        const smileExtraW = Math.max(0, smileAmount - 0.35) * 0.12;
        const mouthHalfW = baseHalfW * (curMouth.widthScale + smileExtraW);
        const maxOpenPx = drawH * (isSinging ? 0.030 : 0.024);
        const smileOpenHint = !telemetry.speaking && smileAmount > 0.58 ? (smileAmount - 0.58) * drawH * 0.011 : 0;
        const openPx = Math.max(drawH * 0.0014, curMouth.openY * maxOpenPx + smileOpenHint);
        const jawShiftPx = curMouth.openY * drawH * 0.0056;
        const upperLipThick = drawH * (0.0068 - curMouth.roundness * 0.0004);
        const lowerLipThick = drawH * (0.0098 + curMouth.roundness * 0.0008);

        // Move chin patch softly downward along her tilted head axis on wider vowels
        if (activeRig.chinPatch && jawShiftPx > 0.22) {
          const dx = -Math.sin(activeRig.mouth.tiltRad) * jawShiftPx;
          const dy = Math.cos(activeRig.mouth.tiltRad) * jawShiftPx;
          const [chx, chy, chw, chh] = activeRig.chinCenter;
          const cw = drawW * chw;
          const ch = drawH * chh;
          ctx.drawImage(
            activeRig.chinPatch,
            drawX + drawW * chx - cw * 0.5 + dx,
            drawY + drawH * chy - ch * 0.5 + dy,
            cw,
            ch
          );
        }

        // Everything inside mouth rendering runs in Balqis's exact head-tilt local coordinates!
        ctx.save();
        ctx.translate(mCx, mCy);
        ctx.rotate(activeRig.mouth.tiltRad);
        ctx.globalAlpha = blendOverlay;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Soft feathered skin-matched oval underneath to blend smoothly over static lips
        const eraseRx = Math.max(baseHalfW * 1.24, mouthHalfW * 1.18);
        const eraseRy = Math.max(drawH * 0.024, openPx * 0.95 + drawH * 0.018);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, drawH * 0.003, eraseRx, eraseRy, 0, 0, Math.PI * 2);
        ctx.clip();

        const skinGrad = ctx.createLinearGradient(0, -eraseRy, 0, eraseRy);
        skinGrad.addColorStop(0, activeRig.skinUpper);
        skinGrad.addColorStop(0.46, activeRig.skinLeft);
        skinGrad.addColorStop(1, activeRig.skinLower);
        ctx.fillStyle = skinGrad;
        ctx.fillRect(-eraseRx - 2, -eraseRy - 2, eraseRx * 2 + 4, eraseRy * 2 + 4);

        const edgeGrad = ctx.createRadialGradient(0, 0, eraseRx * 0.34, 0, 0, eraseRx * 1.04);
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(1, activeRig.skinRight);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(-eraseRx, -eraseRy, eraseRx * 2, eraseRy * 2);
        ctx.restore();

        // Lip geometry aligned with origin at (0, 0) = center of Balqis's lips
        const smileCornerLiftPx = (curMouth.cornerLift * 0.62 + smileAmount * 0.68) * drawH * 0.0066;
        const topInnerY = -openPx * 0.32 - drawH * 0.0008;
        const cornerY = -smileCornerLiftPx * 0.85;
        const isClosed = openPx <= drawH * 0.0028;
        const botInnerY = isClosed ? topInnerY + drawH * 0.0014 : topInnerY + openPx + drawH * 0.0012;
        const round = curMouth.roundness;
        const topCtrlX = mouthHalfW * (0.50 + round * 0.24);
        const botCtrlX = mouthHalfW * (0.54 + round * 0.28);

        const bowDipY = topInnerY - upperLipThick * 0.68;
        const bowPeakY = topInnerY - upperLipThick * 1.15 - round * drawH * 0.0010;
        const lowerOuterY = botInnerY + lowerLipThick * 1.10;

        const traceUpperLip = () => {
          ctx.beginPath();
          ctx.moveTo(-mouthHalfW * 0.96, cornerY);
          ctx.bezierCurveTo(
            -mouthHalfW * 0.56,
            bowPeakY - drawH * 0.0005,
            -mouthHalfW * 0.22,
            bowPeakY,
            0,
            bowDipY
          );
          ctx.bezierCurveTo(
            mouthHalfW * 0.22,
            bowPeakY,
            mouthHalfW * 0.56,
            bowPeakY - drawH * 0.0005,
            mouthHalfW * 0.96,
            cornerY
          );
          ctx.bezierCurveTo(
            topCtrlX,
            topInnerY - round * openPx * 0.10,
            -topCtrlX,
            topInnerY - round * openPx * 0.10,
            -mouthHalfW * 0.96,
            cornerY
          );
          ctx.closePath();
        };

        const traceLowerLip = () => {
          ctx.beginPath();
          ctx.moveTo(-mouthHalfW * 0.92, cornerY);
          ctx.bezierCurveTo(-botCtrlX, botInnerY, botCtrlX, botInnerY, mouthHalfW * 0.92, cornerY);
          ctx.bezierCurveTo(
            mouthHalfW * 0.62,
            lowerOuterY,
            -mouthHalfW * 0.62,
            lowerOuterY,
            -mouthHalfW * 0.92,
            cornerY
          );
          ctx.closePath();
        };

        // 2a. Warm mouth interior, tongue & clean anime teeth
        if (!isClosed) {
          ctx.beginPath();
          ctx.moveTo(-mouthHalfW * 0.94, cornerY);
          ctx.bezierCurveTo(
            -topCtrlX,
            topInnerY - round * openPx * 0.10,
            topCtrlX,
            topInnerY - round * openPx * 0.10,
            mouthHalfW * 0.94,
            cornerY
          );
          ctx.bezierCurveTo(botCtrlX, botInnerY, -botCtrlX, botInnerY, -mouthHalfW * 0.94, cornerY);
          ctx.closePath();

          ctx.save();
          ctx.clip();
          const cavityGrad = ctx.createLinearGradient(0, topInnerY, 0, botInnerY);
          cavityGrad.addColorStop(0, '#4F1F1D');
          cavityGrad.addColorStop(0.54, '#7E3234');
          cavityGrad.addColorStop(1, '#A4484B');
          ctx.fillStyle = cavityGrad;
          ctx.fillRect(-mouthHalfW - 2, topInnerY - 4, mouthHalfW * 2 + 4, openPx + 12);

          if (curMouth.tongue > 0.08 && openPx > drawH * 0.0052) {
            ctx.fillStyle = '#E47E82';
            ctx.beginPath();
            ctx.ellipse(
              0,
              botInnerY + drawH * 0.0008,
              mouthHalfW * 0.60,
              Math.max(drawH * 0.0036, openPx * 0.42 * curMouth.tongue),
              0,
              Math.PI,
              Math.PI * 2
            );
            ctx.fill();
          }

          if ((curMouth.teeth > 0.10 || (!telemetry.speaking && smileAmount > 0.58)) && openPx > drawH * 0.0032) {
            const teethStrength = telemetry.speaking ? curMouth.teeth : Math.max(0.55, curMouth.teeth);
            const teethDrop = Math.min(openPx * 0.48, drawH * 0.0058) * teethStrength;
            ctx.fillStyle = '#FFFDF9';
            ctx.beginPath();
            ctx.moveTo(-mouthHalfW * 0.78, topInnerY - 1);
            ctx.lineTo(mouthHalfW * 0.78, topInnerY - 1);
            ctx.quadraticCurveTo(0, topInnerY + teethDrop * 1.12, -mouthHalfW * 0.78, topInnerY + teethDrop * 0.78);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        // 2b. Soft glossy rosy-coral upper lip matching portrait tone
        const upperLipGrad = ctx.createLinearGradient(0, bowPeakY, 0, topInnerY);
        upperLipGrad.addColorStop(0, activeRig.lipUpperTint);
        upperLipGrad.addColorStop(0.65, activeRig.lipShadow);
        upperLipGrad.addColorStop(1, '#7D322E');
        ctx.fillStyle = upperLipGrad;
        traceUpperLip();
        ctx.fill();

        // Delicate cupid's bow sheen
        ctx.strokeStyle = 'rgba(255, 224, 218, 0.40)';
        ctx.lineWidth = Math.max(0.65, drawW * 0.0018);
        ctx.beginPath();
        ctx.moveTo(-mouthHalfW * 0.30, bowPeakY + drawH * 0.0014);
        ctx.quadraticCurveTo(0, bowDipY + drawH * 0.0012, mouthHalfW * 0.30, bowPeakY + drawH * 0.0014);
        ctx.stroke();

        // 2c. Soft glossy peach-rose lower lip matching portrait tone
        const lowerLipGrad = ctx.createLinearGradient(0, botInnerY, 0, lowerOuterY);
        lowerLipGrad.addColorStop(0, '#A54840');
        lowerLipGrad.addColorStop(0.32, activeRig.lipLowerTint);
        lowerLipGrad.addColorStop(0.84, '#E08276');
        lowerLipGrad.addColorStop(1, activeRig.lipShadow);
        ctx.fillStyle = lowerLipGrad;
        traceLowerLip();
        ctx.fill();

        // Natural satin lip gloss highlight on lower lip
        ctx.fillStyle = 'rgba(255, 240, 236, 0.80)';
        ctx.beginPath();
        ctx.ellipse(
          -mouthHalfW * 0.14,
          botInnerY + lowerLipThick * 0.48,
          Math.max(1.6, mouthHalfW * 0.24),
          Math.max(0.8, lowerLipThick * 0.18),
          -0.05,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 246, 244, 0.62)';
        ctx.beginPath();
        ctx.ellipse(
          mouthHalfW * 0.24,
          botInnerY + lowerLipThick * 0.44,
          Math.max(1.0, mouthHalfW * 0.10),
          Math.max(0.6, lowerLipThick * 0.13),
          0.08,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Fine delicate anime ink lip contour
        ctx.strokeStyle = activeRig.lipDarkLine;
        ctx.lineWidth = Math.max(0.8, drawW * 0.0022);
        traceUpperLip();
        ctx.stroke();
        ctx.lineWidth = Math.max(0.75, drawW * 0.0020);
        traceLowerLip();
        ctx.stroke();

        if (isClosed) {
          ctx.strokeStyle = 'rgba(88, 42, 34, 0.82)';
          ctx.lineWidth = Math.max(0.9, drawW * 0.0026);
          ctx.beginPath();
          ctx.moveTo(-mouthHalfW * 0.94, cornerY);
          ctx.quadraticCurveTo(0, drawH * 0.0014, mouthHalfW * 0.94, cornerY);
          ctx.stroke();
        }

        // Cute subtle smiling corner dimples
        if (smileAmount > 0.34) {
          const dimpleAlpha = Math.min(0.28, (smileAmount - 0.34) * 0.42) * blendOverlay;
          ctx.strokeStyle = `rgba(148, 82, 72, ${dimpleAlpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.65, drawW * 0.0018);
          ctx.beginPath();
          ctx.moveTo(-mouthHalfW - drawW * 0.002, cornerY);
          ctx.quadraticCurveTo(
            -mouthHalfW - drawW * 0.008,
            cornerY - drawH * 0.003,
            -mouthHalfW - drawW * 0.006,
            cornerY - drawH * 0.007
          );
          ctx.moveTo(mouthHalfW + drawW * 0.002, cornerY);
          ctx.quadraticCurveTo(
            mouthHalfW + drawW * 0.008,
            cornerY - drawH * 0.003,
            mouthHalfW + drawW * 0.006,
            cornerY - drawH * 0.007
          );
          ctx.stroke();
        }

        ctx.restore();
      }

      // 3. Natural Anime Eye Blinks + Playful Wink + Happy Crescent Lower-Cheek Push
      let blinkAmount = 0;
      const blinkElapsed = now - nextBlinkAt;
      const BLINK_DURATION = 152;
      if (blinkElapsed >= 0 && blinkElapsed <= BLINK_DURATION) {
        const p = blinkElapsed / BLINK_DURATION;
        blinkAmount =
          p < 0.40
            ? Math.sin((p / 0.40) * (Math.PI / 2))
            : Math.cos(((p - 0.40) / 0.60) * (Math.PI / 2));
      } else if (blinkElapsed > BLINK_DURATION) {
        if (!doubleBlinkQueued && Math.random() < 0.26) {
          doubleBlinkQueued = true;
          nextBlinkAt = now + 185;
        } else {
          doubleBlinkQueued = false;
          nextBlinkAt = now + 2400 + Math.random() * 2500;
        }
      }

      // Playful wink on right eye triggered by tap or standby activation
      let rightWinkAmount = 0;
      const winkElapsed = now - winkStartedAtRef.current;
      const WINK_DURATION = 380;
      if (winkStartedAtRef.current > 0 && winkElapsed >= 0 && winkElapsed <= WINK_DURATION) {
        const wp = winkElapsed / WINK_DURATION;
        if (wp < 0.25) {
          rightWinkAmount = Math.sin((wp / 0.25) * (Math.PI / 2));
        } else if (wp < 0.68) {
          rightWinkAmount = 1;
        } else {
          rightWinkAmount = Math.cos(((wp - 0.68) / 0.32) * (Math.PI / 2));
        }
      }

      const leftEyeClose = blinkAmount;
      const rightEyeClose = Math.max(blinkAmount, rightWinkAmount);

      const renderTiltedHappyEyeCheek = (eye: AnimeEyeMetric, closeAmt: number) => {
        const happyLift = smileAmount > 0.34 ? (smileAmount - 0.34) * 0.24 : 0;
        if (happyLift <= 0.01 || closeAmt >= 0.35) return;
        const ecx = drawX + drawW * eye.cx;
        const ecy = drawY + drawH * eye.cy;
        const erx = drawW * eye.rx;
        const ery = drawH * eye.ry;
        ctx.save();
        ctx.translate(ecx, ecy);
        ctx.rotate(eye.tiltRad);
        ctx.beginPath();
        ctx.ellipse(0, ery * 0.90, erx * 0.96, ery * 0.56, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = eye.lidColor;
        ctx.globalAlpha = Math.min(0.76, happyLift * 3.4);
        ctx.beginPath();
        ctx.ellipse(0, ery * (1.28 - happyLift * 1.15), erx * 0.95, ery * 0.52, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      const renderTiltedEyeBlink = (eye: AnimeEyeMetric, closeAmt: number, isSmilingWink: boolean) => {
        if (closeAmt <= 0.03) return;
        const ecx = drawX + drawW * eye.cx;
        const ecy = drawY + drawH * eye.cy;
        const erx = drawW * eye.rx;
        const ery = drawH * eye.ry;

        ctx.save();
        ctx.translate(ecx, ecy);
        ctx.rotate(eye.tiltRad);
        ctx.beginPath();
        ctx.ellipse(0, 0, erx * 1.18, ery * 1.32, 0, 0, Math.PI * 2);
        ctx.clip();

        const lidBottom = -ery * 1.15 + ery * 2.40 * closeAmt;
        ctx.fillStyle = eye.lidColor;
        ctx.fillRect(-erx * 1.28, -ery * 1.38, erx * 2.56, Math.max(2, lidBottom + ery * 1.38));

        // Sweeping dark anime eyelash arc (curves happily upward when winking!)
        ctx.strokeStyle = `rgba(38, 22, 20, ${Math.min(0.95, 0.45 + closeAmt * 0.55).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.4, drawW * 0.0052);
        ctx.lineCap = 'round';
        ctx.beginPath();
        const lashEdgeY = Math.min(ery * 0.30, lidBottom);
        if (isSmilingWink) {
          ctx.moveTo(-erx * 0.92, lashEdgeY + ery * 0.16 * closeAmt);
          ctx.quadraticCurveTo(0, lashEdgeY - ery * 0.58 * closeAmt, erx * 0.92, lashEdgeY + ery * 0.16 * closeAmt);
        } else {
          ctx.moveTo(-erx * 0.94, lashEdgeY - ery * 0.14 * closeAmt);
          ctx.quadraticCurveTo(0, lashEdgeY + ery * 0.38 * closeAmt, erx * 0.94, lashEdgeY - ery * 0.14 * closeAmt);
        }
        ctx.stroke();

        ctx.restore();
      };

      renderTiltedHappyEyeCheek(activeRig.leftEye, leftEyeClose);
      renderTiltedHappyEyeCheek(activeRig.rightEye, rightEyeClose);
      renderTiltedEyeBlink(activeRig.leftEye, leftEyeClose, false);
      renderTiltedEyeBlink(activeRig.rightEye, rightEyeClose, rightWinkAmount > 0.2);

      // 4. Cute Independent Slow Blink on the Tabby Kitten (only on portraits with a kitten!)
      let kittenBlink = 0;
      const kElapsed = now - nextKittenBlinkAt;
      const KITTEN_BLINK_MS = 230;
      if (kElapsed >= 0 && kElapsed <= KITTEN_BLINK_MS) {
        const kp = kElapsed / KITTEN_BLINK_MS;
        kittenBlink = Math.sin(kp * Math.PI);
      } else if (kElapsed > KITTEN_BLINK_MS) {
        nextKittenBlinkAt = now + 3600 + Math.random() * 4400;
      }
      if (activeRig.hasKitten && kittenBlink > 0.04) {
        const renderKittenBlink = (eye: AnimeEyeMetric) => {
          const ecx = drawX + drawW * eye.cx;
          const ecy = drawY + drawH * eye.cy;
          const erx = drawW * eye.rx;
          const ery = drawH * eye.ry;
          ctx.save();
          ctx.translate(ecx, ecy);
          ctx.rotate(eye.tiltRad);
          ctx.beginPath();
          ctx.ellipse(0, 0, erx * 1.15, ery * 1.25, 0, 0, Math.PI * 2);
          ctx.clip();
          const lidBottom = -ery * 1.05 + ery * 2.15 * kittenBlink;
          ctx.fillStyle = eye.lidColor;
          ctx.fillRect(-erx * 1.2, -ery * 1.2, erx * 2.4, Math.max(2, lidBottom + ery * 1.2));
          ctx.strokeStyle = `rgba(54, 42, 34, ${(kittenBlink * 0.78).toFixed(2)})`;
          ctx.lineWidth = Math.max(1.2, drawW * 0.0042);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-erx * 0.85, Math.min(ery * 0.22, lidBottom));
          ctx.quadraticCurveTo(0, Math.min(ery * 0.50, lidBottom + ery * 0.24), erx * 0.85, Math.min(ery * 0.22, lidBottom));
          ctx.stroke();
          ctx.restore();
        };
        renderKittenBlink(activeRig.kittenLeftEye);
        renderKittenBlink(activeRig.kittenRightEye);
      }

      // 5. Delicate Eye Sparkle Glint & Graceful Brow Lift
      const renderEyeGlintAndBrow = (eye: AnimeEyeMetric, closeAmt: number, side: -1 | 1) => {
        if (closeAmt >= 0.30) return;
        const ecx = drawX + drawW * eye.cx;
        const ecy = drawY + drawH * eye.cy;
        const erx = drawW * eye.rx;
        const ery = drawH * eye.ry;

        ctx.save();
        ctx.translate(ecx, ecy);
        ctx.rotate(eye.tiltRad);

        const twinkle = 0.52 + 0.48 * Math.sin(tSec * 4.4 + side * 0.8);
        const glintAlpha = (telemetry.speaking || isBoostSmiling ? 0.68 : isHovered ? 0.56 : 0.34) * twinkle;
        ctx.fillStyle = `rgba(255, 252, 248, ${glintAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(
          -side * erx * 0.14,
          -ery * 0.24,
          Math.max(1.0, drawW * 0.0042 * (0.9 + telemetry.level * 0.22 + (isBoostSmiling ? 0.18 : 0))),
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Subtle arched eyebrow lift highlight on speech vowels, smiles & holds
        if (browLift > 0.08) {
          const browY = -ery * 1.65 - browLift * drawH * 0.0040;
          ctx.strokeStyle = `rgba(92, 56, 48, ${(browLift * 0.24).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, drawW * 0.0022);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-erx * 0.68, browY + ery * 0.14);
          ctx.quadraticCurveTo(0, browY - ery * 0.28 * (1 + browLift * 0.25), erx * 0.68, browY + ery * 0.14);
          ctx.stroke();
        }
        ctx.restore();
      };
      renderEyeGlintAndBrow(activeRig.leftEye, leftEyeClose, -1);
      renderEyeGlintAndBrow(activeRig.rightEye, rightEyeClose, 1);

      // 6. Floating Star Sparkles (pink/champagne for BUNA, royal violet/champagne for BALQIS)
      const sparkles = sparklesRef.current;
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        const age = now - sp.bornAt;
        if (age >= sp.lifeMs) {
          sparkles.splice(i, 1);
          continue;
        }
        const p = age / sp.lifeMs;
        const fade = p < 0.2 ? p / 0.2 : Math.pow(1 - (p - 0.2) / 0.8, 1.4);
        const sx = drawX + drawW * (sp.x + sp.vx * (age / 1000));
        const sy = drawY + drawH * (sp.y + sp.vy * (age / 1000));
        const sRad = drawW * sp.size * (0.65 + 0.35 * Math.sin(tSec * 9 + sp.phase));
        const sparkleColor = activeIsBalqis
          ? sp.pink
            ? 'rgba(196, 181, 253, 0.95)'
            : 'rgba(255, 248, 228, 0.95)'
          : sp.pink
            ? 'rgba(255, 198, 224, 0.95)'
            : 'rgba(255, 248, 228, 0.95)';
        drawFourPointSparkle(ctx, sx, sy, sRad, fade * 0.92, sparkleColor);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mounted, imageReady, imageError, spawnSparkles]);

  if (!mounted) return null;

  const isSinging = speechState.mood === 'singing';
  const assistantName = isBalqisPersona ? 'BALQIS' : aiSettings.assistantName?.trim() || 'Buna';
  const isMapScreen = screen === 'map-nav';

  const handleMuteVoice = () => {
    cancelAllBrowserSpeech();
    setAiStandbySpeaking(false);
  };

  const handlePlayGreeting = () => {
    triggerHappyReaction(true);
    unlockBrowserSpeech();
    const greetingText = isBalqisPersona
      ? 'Halo! Aku BALQIS, AI Sales Assistant Bunawan AI. Senang bisa membantu kamu menemukan produk yang tepat. Ada produk tertentu yang sedang kamu cari atau ingin aku bantu rekomendasikan?'
      : buildStandbyGreetingText(assistantName);
    speakWithGeminiOrBrowser({
      text: greetingText,
      voiceName: isBalqisPersona ? 'Kore' : aiSettings.voiceName || 'Zephyr',
      rate: 0.95,
      onStart: () => setAiStandbySpeaking(true),
      onEnd: () => setAiStandbySpeaking(false),
    });
  };

  if (isEmbedded) {
    const isDesktopHero = embeddedVariant === 'desktop-hero';
    return (
      <div
        className={`relative select-none ${
          isDesktopHero ? 'w-[116px] lg:w-[138px] shrink-0' : 'w-full'
        }`}
      >
        <div className="relative atelier-balqis-float">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1 rounded-[18px] border ${
              balqisHold.isHolding
                ? 'border-pink-400/95 border-2 atelier-pink-neon-ring'
                : isSpeakingNow
                  ? 'border-pink-300/85 atelier-balqis-ripple'
                  : aiStandbyActive
                    ? 'border-pink-400/80 atelier-pink-neon-standby'
                    : 'border-champagne-cream/55 atelier-balqis-aura'
            }`}
          />
          <div
            {...balqisHold.bind}
            onPointerEnter={handleCardPointerEnter}
            onPointerMove={handleCardPointerMove}
            onPointerLeave={(e) => {
              balqisHold.bind.onPointerLeave(e);
              handleCardPointerLeave();
            }}
            onClick={balqisHold.wrapClick(() => {
              triggerHappyReaction(true);
              onOpenAi?.();
            })}
            role={onOpenAi ? 'button' : undefined}
            tabIndex={onOpenAi ? 0 : undefined}
            onKeyDown={
              onOpenAi
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenAi();
                    }
                  }
                : undefined
            }
            aria-label={
              aiStandbyActive
                ? `Panggilan suara 2 arah ${assistantName} aktif. Tahan 3 detik atau ucapkan tutup ${assistantName} untuk mengakhiri`
                : `Tahan gambar ${assistantName} 3 detik untuk memulai panggilan suara 2 arah tanpa pindah halaman atau ketuk untuk buka chat`
            }
            title={
              aiStandbyActive
                ? `Panggilan aktif · Tahan 3 detik atau ucapkan "tutup ${assistantName.toLowerCase()}" untuk menutup`
                : `Tahan 3 detik: Panggilan suara 2 arah · Ketuk: Buka chat`
            }
            className={`relative rounded-2xl overflow-hidden bg-glass-surface/95 border shadow-xl transition-all duration-200 select-none touch-none ${
              onOpenAi ? 'cursor-pointer hover:border-champagne-cream' : ''
            } ${
              balqisHold.isHolding
                ? 'border-pink-300 scale-[1.03] atelier-pink-neon-hold shadow-[0_10px_32px_rgba(255,82,168,0.5)]'
                : isSpeakingNow
                  ? 'border-pink-300/85 shadow-[0_10px_30px_rgba(255,82,168,0.42)]'
                  : aiStandbyActive
                    ? 'border-pink-400/85 shadow-[0_10px_28px_rgba(255,82,168,0.34)]'
                    : 'border-champagne-cream/65 shadow-[0_8px_24px_rgba(0,0,0,0.38)]'
            }`}
          >
            <div className="relative aspect-[3/4] w-full overflow-hidden bg-glass-surface">
              {!imageError ? (
                <>
                  {!imageReady && (
                    <img
                      src={activePortraitSrc}
                      alt={`Animasi ${assistantName} di hero Bunawan Atelier`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() => setImageError(true)}
                      className="w-full h-full object-cover object-top select-none pointer-events-none"
                    />
                  )}
                  <canvas
                    ref={canvasRef}
                    role="img"
                    aria-label={`Animasi ${assistantName} ${isBalqisPersona ? 'AI Sales Agent' : 'AI Stylist'}`}
                    className={`w-full h-full block select-none pointer-events-none ${
                      imageReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </>
              ) : (
                <img
                  src={activePortraitSrc}
                  alt={`Animasi ${assistantName}`}
                  draggable={false}
                  className="w-full h-full object-cover object-top pointer-events-none"
                />
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
              />

              {balqisHold.isHolding && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute inset-0 bg-pink-600/20 flex items-center justify-center p-2"
                >
                  <div className="px-2.5 py-1 rounded-full bg-pink-600/95 border border-pink-200 text-white shadow-lg flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] animate-pulse" aria-hidden="true">
                      mic
                    </span>
                    <span className="font-body text-[11px] font-semibold leading-none whitespace-nowrap">
                      {aiStandbyActive ? `Tutup ${holdCountdownSec}d` : `Panggil ${holdCountdownSec}d`}
                    </span>
                  </div>
                </div>
              )}

              {aiSettings.enabled && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isSpeakingNow) {
                      handleMuteVoice();
                    } else {
                      handlePlayGreeting();
                    }
                  }}
                  aria-label={
                    isSpeakingNow
                      ? `Hentikan suara ${assistantName}`
                      : `Putar sapaan suara ${assistantName}`
                  }
                  className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full border flex items-center justify-center transition-colors z-10 ${
                    isSpeakingNow
                      ? 'bg-black/60 hover:bg-black/85 text-white border-white/30'
                      : 'bg-pink-500/85 hover:bg-pink-500 text-white border-pink-200/75 shadow-md'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {isSpeakingNow ? 'volume_off' : 'volume_up'}
                  </span>
                </button>
              )}

              <div className="absolute inset-x-0 bottom-0 px-2 py-1.5 flex items-center justify-between gap-1">
                <span className="font-headline text-[11px] lg:text-xs font-semibold text-champagne-cream leading-none truncate drop-shadow-sm">
                  {balqisHold.isHolding
                    ? aiStandbyActive
                      ? `Tutup ${holdCountdownSec}d...`
                      : `Panggil ${holdCountdownSec}d...`
                    : isSpeakingNow
                      ? `${assistantName} · Bicara`
                      : aiStandbyActive
                        ? `${assistantName} · Live`
                        : assistantName}
                </span>
                {isSpeakingNow ? (
                  <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                    <span className="w-[2px] h-1.5 rounded-full bg-champagne-cream atelier-pink-voice-bar" />
                    <span className="w-[2px] h-3 rounded-full bg-pink-300 atelier-pink-voice-bar [animation-delay:0.15s]" />
                    <span className="w-[2px] h-2 rounded-full bg-champagne-cream atelier-pink-voice-bar [animation-delay:0.3s]" />
                  </span>
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      aiStandbyActive ? 'bg-pink-400 animate-ping' : 'bg-emerald-300 animate-pulse'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>

              {balqisHold.isHolding && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/35 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className={`h-full bg-gradient-to-r from-pink-400 via-fuchsia-300 to-white transition-all duration-75 ${holdStepWidthClass}`}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleFloatingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const aside = floatingAsideRef.current;
    if (aside) {
      const rect = aside.getBoundingClientRect();
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: rect.left,
        origY: rect.top,
        moved: false,
      };
      dragSuppressClickRef.current = false;
    }
    balqisHold.bind.onPointerDown(e);
  };

  const handleFloatingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    handleCardPointerMove(e);
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      dragSuppressClickRef.current = true;
      balqisHold.cancel();
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture unsupported
      }
    }
    if (drag.moved && floatingAsideRef.current) {
      const clamped = clampFloatingPos(drag.origX + dx, drag.origY + dy, floatingAsideRef.current);
      floatingPosRef.current = clamped;
      applyFloatingPos(clamped);
    }
  };

  const finishFloatingDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      if (drag.moved) {
        setIsDragging(false);
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        if (floatingPosRef.current) {
          try {
            localStorage.setItem(FLOATING_POS_KEY, JSON.stringify(floatingPosRef.current));
          } catch {
            // ignore storage errors
          }
        }
        window.setTimeout(() => {
          dragSuppressClickRef.current = false;
        }, 250);
      }
      dragStateRef.current = null;
    }
  };

  const handleFloatingClick = balqisHold.wrapClick(() => {
    if (dragSuppressClickRef.current) {
      dragSuppressClickRef.current = false;
      return;
    }
    const now = performance.now();
    if (now - lastTapAtRef.current < 340) {
      lastTapAtRef.current = 0;
      hiddenAtRef.current = now;
      setDismissedUntilSpeak(true);
      showToast(`Frame ${assistantName} disembunyikan — muncul lagi saat ${assistantName} bicara`);
      return;
    }
    lastTapAtRef.current = now;
    triggerHappyReaction(true);
  });

  return (
    <aside
      ref={floatingAsideRef}
      aria-label={isSpeakingNow ? `${assistantName} sedang berbicara` : `${assistantName} siap mendengarkan`}
      aria-live="off"
      className={`fixed z-[75] pointer-events-none ${
        isDragging ? 'transition-none' : 'transition-[opacity,transform] duration-300 ease-out'
      } ${
        isMapScreen
          ? 'bottom-[136px] left-3 md:bottom-6 md:left-5'
          : 'top-[68px] right-3 md:top-[84px] md:right-5'
      } ${
        visible
          ? 'opacity-100 atelier-balqis-enter'
          : 'opacity-0 translate-y-4 scale-90'
      }`}
    >
      <div className="pointer-events-auto relative atelier-balqis-float">
        {/* Soft Radiant Ripple Ring when speaking, holding, or handoff */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-[20px] border-2 ${
            balqisHold.isHolding
              ? isBalqisPersona
                ? 'border-indigo-400/95 atelier-balqis-ripple'
                : 'border-pink-400/95 atelier-pink-neon-ring'
              : isSpeakingNow || handoffState.handoffActive
                ? isBalqisPersona
                  ? 'border-violet-300/85 atelier-balqis-ripple'
                  : 'border-pink-300/75 atelier-balqis-ripple'
                : isBalqisPersona
                  ? 'border-indigo-300/60 atelier-balqis-aura'
                  : 'border-champagne-cream/40 atelier-balqis-aura'
          }`}
        />
        <div
          onPointerDown={handleFloatingPointerDown}
          onPointerUp={(e) => {
            finishFloatingDrag(e);
            balqisHold.bind.onPointerUp();
          }}
          onPointerCancel={(e) => {
            finishFloatingDrag(e);
            balqisHold.bind.onPointerCancel();
          }}
          onContextMenu={balqisHold.bind.onContextMenu}
          onPointerEnter={handleCardPointerEnter}
          onPointerMove={handleFloatingPointerMove}
          onPointerLeave={(e) => {
            if (!dragStateRef.current?.moved) {
              balqisHold.bind.onPointerLeave(e);
            }
            handleCardPointerLeave();
          }}
          onClick={handleFloatingClick}
          title={`Tahan & geser untuk pindah · Ketuk 2x untuk sembunyikan · Tahan diam 3 detik untuk panggilan suara`}
          className={`relative w-[156px] sm:w-[178px] md:w-[208px] rounded-2xl overflow-hidden bg-glass-surface/95 border shadow-2xl backdrop-blur-md transition-colors duration-200 select-none touch-none ${
            isDragging ? 'cursor-grabbing scale-[1.02]' : 'cursor-grab'
          } ${
            balqisHold.isHolding
              ? isBalqisPersona
                ? 'border-violet-300 scale-[1.03] shadow-[0_14px_42px_rgba(99,102,241,0.52)]'
                : 'border-pink-300 scale-[1.03] atelier-pink-neon-hold shadow-[0_14px_42px_rgba(255,82,168,0.48)]'
              : isSpeakingNow || handoffState.handoffActive
                ? isBalqisPersona
                  ? 'border-indigo-300/90 shadow-[0_14px_42px_rgba(79,70,229,0.46)]'
                  : 'border-pink-300/80 shadow-[0_14px_40px_rgba(255,82,168,0.38)]'
                : isBalqisPersona
                  ? 'border-indigo-300/65 shadow-[0_14px_34px_rgba(30,27,75,0.5)]'
                  : 'border-champagne-cream/55 shadow-[0_14px_34px_rgba(0,0,0,0.4)]'
          }`}
        >
          {/* Soft Acoustic Halo Glow */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-t ${
              isBalqisPersona
                ? 'from-indigo-500/30 via-transparent to-violet-300/25'
                : isSpeakingNow
                  ? 'from-pink-400/25 via-transparent to-champagne-cream/25'
                  : 'from-royal-glow/20 via-transparent to-champagne-cream/20'
            } atelier-balqis-aura`}
          />

        {/* Animated Portrait Viewport (3:4 editorial framing) */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-glass-surface">
          {!imageError ? (
            <>
              {!imageReady && (
                <img
                  src={activePortraitSrc}
                  alt={`Animasi ${assistantName} ${isBalqisPersona ? 'AI Sales Agent' : 'AI Stylist'} Bunawan Atelier`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-top select-none pointer-events-none"
                />
              )}
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Animasi ${assistantName} ${isBalqisPersona ? 'AI Sales Agent' : 'AI Stylist'} sedang berbicara`}
                className={`w-full h-full block select-none pointer-events-none ${imageReady ? 'opacity-100' : 'opacity-0'}`}
              />
            </>
          ) : (
            <svg
              viewBox="0 0 240 320"
              role="img"
              aria-label={`Animasi anime ${assistantName}`}
              className="w-full h-full block"
            >
              <defs>
                <linearGradient id="animeFallbackBg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B1024" />
                  <stop offset="100%" stopColor="#1B0812" />
                </linearGradient>
              </defs>
              <rect width="240" height="320" fill="url(#animeFallbackBg)" />
              {/* Wavy dark chestnut hair (non-hijab stylist) */}
              <path d="M56 122 Q54 44 120 42 Q186 44 184 122 Q196 186 176 226 L64 226 Q44 186 56 122 Z" fill="#3B231A" stroke="#1E0E0A" strokeWidth="3" />
              <path d="M48 320 Q58 218 120 218 Q182 218 192 320 Z" fill="#7D2443" stroke="#2D0B18" strokeWidth="3" />
              <path d="M98 220 L120 278 L142 220 Z" fill="#F2DEC6" stroke="#2D0B18" strokeWidth="2" />
              <ellipse cx="120" cy="142" rx="44" ry="54" fill="#F0C7A8" stroke="#3C2318" strokeWidth="2.5" />
              {/* Soft curtain bangs */}
              <path d="M74 124 Q84 74 120 74 Q112 108 82 132 Z" fill="#4A2D22" stroke="#1E0E0A" strokeWidth="2" />
              <path d="M166 124 Q156 74 120 74 Q128 108 158 132 Z" fill="#4A2D22" stroke="#1E0E0A" strokeWidth="2" />
              <circle cx="77" cy="150" r="4.5" fill="#FFFDF9" stroke="#3C2318" strokeWidth="1.2" />
              <circle cx="163" cy="150" r="4.5" fill="#FFFDF9" stroke="#3C2318" strokeWidth="1.2" />
              <circle cx="100" cy="136" r="7" fill="#5D3218" />
              <circle cx="140" cy="136" r="7" fill="#5D3218" />
              <circle cx="98" cy="133" r="2.2" fill="#FFFFFF" />
              <circle cx="138" cy="133" r="2.2" fill="#FFFFFF" />
              <path d="M107 168 Q120 179 133 168 Q120 172 107 168 Z" fill="#C81D31" stroke="#4A0912" strokeWidth="1.6" />
              <path d="M107 168 Q120 163 133 168" stroke="#8F1022" strokeWidth="2.4" fill="#A91427" />
              <ellipse cx="117" cy="172.5" rx="3.5" ry="1.1" fill="rgba(255,238,240,0.85)" />
            </svg>
          )}

          {/* Measured Gradient Scrim for WCAG AA Legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
          />

          {balqisHold.isHolding && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute inset-0 bg-pink-600/20 flex items-center justify-center p-2 z-10"
            >
              <div className="px-3 py-1.5 rounded-full bg-pink-600/95 border border-pink-200 text-white shadow-lg flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] animate-pulse" aria-hidden="true">
                  mic
                </span>
                <span className="font-body text-xs font-semibold leading-none whitespace-nowrap">
                  {aiStandbyActive ? `Tutup ${holdCountdownSec}d` : `Panggil ${holdCountdownSec}d`}
                </span>
              </div>
            </div>
          )}

          {/* Handoff Pill Badge when BUNA hands off to BALQIS (or back) */}
          {handoffState.handoffActive && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                clearAvatarHandoffShowcase();
              }}
              aria-label="Tutup label handoff"
              title={handoffState.reason || 'Handoff aktif'}
              className={`absolute top-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-body font-semibold shadow-md backdrop-blur-sm transition-opacity hover:opacity-90 ${
                isBalqisPersona
                  ? 'bg-indigo-600/90 border-violet-200/80 text-white'
                  : 'bg-pink-600/90 border-pink-200/80 text-white'
              }`}
            >
              <span>{isBalqisPersona ? 'BUNA → BALQIS' : 'BALQIS → BUNA'}</span>
            </button>
          )}

          {/* Top Action: Quick Mute (when speaking) or Replay Greeting (when idle in standby) */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (isSpeakingNow) {
                handleMuteVoice();
              } else {
                handlePlayGreeting();
              }
            }}
            aria-label={
              isSpeakingNow
                ? `Hentikan suara ${assistantName}`
                : `Putar sapaan suara ${assistantName}`
            }
            title={
              isSpeakingNow
                ? `Hentikan suara ${assistantName}`
                : `Putar sapaan ${assistantName}`
            }
            className={`absolute top-2 right-2 w-9 h-9 rounded-full border flex items-center justify-center transition-colors z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne-cream ${
              isSpeakingNow
                ? 'bg-black/55 hover:bg-black/80 text-white border-white/25'
                : isBalqisPersona
                  ? 'bg-indigo-500/90 hover:bg-indigo-500 text-white border-violet-200/75 shadow-lg'
                  : 'bg-pink-500/85 hover:bg-pink-500 text-white border-pink-200/70 shadow-lg'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isSpeakingNow ? 'volume_off' : 'volume_up'}
            </span>
          </button>

          {/* Bottom Spoken Caption & Equalizer */}
          <div className="absolute inset-x-0 bottom-0 p-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-sm font-semibold text-champagne-cream tracking-tight truncate">
                {assistantName} ·{' '}
                {isSpeakingNow
                  ? isSinging
                    ? 'Bernyanyi'
                    : 'Berbicara'
                  : isBalqisPersona
                    ? 'Sales Agent'
                    : 'Hadir'}
              </span>
              {isSpeakingNow ? (
                <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
                  <span className="w-[2.5px] h-2 rounded-full bg-champagne-cream atelier-pink-voice-bar" />
                  <span
                    className={`w-[2.5px] h-3.5 rounded-full atelier-pink-voice-bar [animation-delay:0.15s] ${
                      isBalqisPersona ? 'bg-violet-300' : 'bg-royal-glow'
                    }`}
                  />
                  <span className="w-[2.5px] h-2.5 rounded-full bg-champagne-cream atelier-pink-voice-bar [animation-delay:0.3s]" />
                </span>
              ) : (
                <span
                  className={`w-2.5 h-2.5 rounded-full animate-pulse shrink-0 ${
                    isBalqisPersona ? 'bg-violet-300' : 'bg-pink-300'
                  }`}
                  aria-hidden="true"
                />
              )}
            </div>
            {speechState.text ? (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/95 line-clamp-2">
                {speechState.text}
              </p>
            ) : handoffState.handoffActive && isBalqisPersona ? (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/95 line-clamp-2">
                Siap bantu pembelian, cek stok & checkout kamu!
              </p>
            ) : (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/90 line-clamp-2">
                {aiStandbyActive
                  ? `Geser pindah · Ketuk 2x sembunyikan · “tutup ${assistantName.toLowerCase()}”`
                  : `Geser pindah · Ketuk 2x sembunyikan · Tahan diam 3d panggil`}
              </p>
            )}
          </div>

          {balqisHold.isHolding && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-black/35 overflow-hidden z-20">
              <div
                aria-hidden="true"
                className={`h-full bg-gradient-to-r from-pink-400 via-fuchsia-300 to-white transition-all duration-75 ${holdStepWidthClass}`}
              />
            </div>
          )}
        </div>
        </div>
      </div>
    </aside>
  );
}
