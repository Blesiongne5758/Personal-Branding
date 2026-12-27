import React, { useEffect, useRef, useState } from 'react';
import balqisAnimePortraitImg from '../assets/images/balqis_anime_redlips_1798025915686.jpg';
import { useAtelier } from '../context/AtelierContext';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
import {
  BalqisAnimeViseme,
  BalqisSpeechUiState,
  buildStandbyGreetingText,
  cancelAllBrowserSpeech,
  getBalqisSpeechTelemetry,
  getBalqisSpeechUiState,
  prefetchBalqisTts,
  speakWithGeminiOrBrowser,
  subscribeBalqisSpeechState,
  unlockBrowserSpeech,
} from '../utils/stylistSpeech';

const GRACE_HOLD_MS = 220;
const EXIT_TRANSITION_MS = 360;

interface AnimeEyeMetric {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  lidColor: string;
}

interface CalibratedAnimeRig {
  leftEye: AnimeEyeMetric;
  rightEye: AnimeEyeMetric;
  mouth: {
    cx: number;
    leftX: number;
    rightX: number;
    partingY: number;
  };
  skinUpper: string;
  skinLeft: string;
  skinRight: string;
  skinLower: string;
  lipTint: string;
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

const VISEME_TARGETS: Record<BalqisAnimeViseme, VisemeTargets> = {
  rest: { openY: 0, widthScale: 0.99, roundness: 0.0, cornerLift: 0.42, teeth: 0.0, tongue: 0.0 },
  mbp: { openY: 0.03, widthScale: 0.92, roundness: 0.0, cornerLift: 0.34, teeth: 0.0, tongue: 0.0 },
  a: { openY: 0.78, widthScale: 0.95, roundness: 0.42, cornerLift: 0.34, teeth: 0.46, tongue: 0.68 },
  i: { openY: 0.34, widthScale: 1.12, roundness: 0.08, cornerLift: 0.56, teeth: 0.86, tongue: 0.16 },
  u: { openY: 0.36, widthScale: 0.58, roundness: 0.84, cornerLift: 0.26, teeth: 0.06, tongue: 0.32 },
  e: { openY: 0.50, widthScale: 1.04, roundness: 0.20, cornerLift: 0.48, teeth: 0.66, tongue: 0.42 },
  o: { openY: 0.62, widthScale: 0.68, roundness: 0.80, cornerLift: 0.28, teeth: 0.16, tongue: 0.50 },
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
  return count > 0 ? rgbTupleToCss(rs / count, gs / count, bs / count) : 'rgb(235,193,166)';
}

function buildFeatheredChinPatch(
  img: HTMLImageElement,
  mouthCx: number,
  partingY: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const normX = Math.max(0.35, mouthCx - 0.095);
  const normY = Math.min(0.518, partingY + 0.020);
  const normW = 0.19;
  const normH = 0.076;

  const sx = Math.round(img.naturalWidth * normX);
  const sy = Math.round(img.naturalHeight * normY);
  const sw = Math.round(img.naturalWidth * normW);
  const sh = Math.round(img.naturalHeight * normH);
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
    sh * 0.45,
    sw * 0.18,
    sw * 0.5,
    sh * 0.5,
    Math.max(sw, sh) * 0.52
  );
  maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
  maskGrad.addColorStop(0.65, 'rgba(0,0,0,0.92)');
  maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, sw, sh);
  ctx.globalCompositeOperation = 'source-over';
  return off;
}

function buildFeatheredCheekPatch(
  img: HTMLImageElement,
  normCx: number,
  normCy: number,
  normW = 0.135,
  normH = 0.105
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
    Math.min(sw, sh) * 0.10,
    sw * 0.5,
    sh * 0.5,
    Math.max(sw, sh) * 0.48
  );
  maskGrad.addColorStop(0, 'rgba(0,0,0,0.92)');
  maskGrad.addColorStop(0.58, 'rgba(0,0,0,0.55)');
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
  fallback: string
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
    // Skip eyebrows/hairlines/dark lashes so eyelid blink fill always matches warm skin
    if (lum >= 165 && r > g && g >= b - 8) {
      return rgbTupleToCss(r, g, b);
    }
  }
  return fallback;
}

function calibrateAnimePortraitRig(img: HTMLImageElement): CalibratedAnimeRig {
  const defaults: CalibratedAnimeRig = {
    leftEye: { cx: 0.392, cy: 0.356, rx: 0.056, ry: 0.024, lidColor: 'rgb(243,182,135)' },
    rightEye: { cx: 0.608, cy: 0.356, rx: 0.056, ry: 0.024, lidColor: 'rgb(243,182,135)' },
    mouth: { cx: 0.499, leftX: 0.427, rightX: 0.570, partingY: 0.494 },
    skinUpper: 'rgb(237,181,132)',
    skinLeft: 'rgb(237,180,129)',
    skinRight: 'rgb(237,180,129)',
    skinLower: 'rgb(236,179,132)',
    lipTint: 'rgb(198,24,42)',
    lipShadow: 'rgb(142,14,28)',
    lipDarkLine: 'rgb(74,9,18)',
    chinPatch: null,
    leftCheekPatch: null,
    rightCheekPatch: null,
  };

  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) {
    return defaults;
  }

  try {
    const sw = 300;
    const sh = Math.round((img.naturalHeight / img.naturalWidth) * sw) || 400;
    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = sw;
    scanCanvas.height = sh;
    const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return defaults;

    sctx.drawImage(img, 0, 0, sw, sh);
    const { data } = sctx.getImageData(0, 0, sw, sh);

    // 1. Locate exact red-lipstick pixels & mouth parting line near vertical center (y = 0.468..0.520)
    let redMinX = sw;
    let redMaxX = 0;
    let redMinY = sh;
    let redMaxY = 0;
    let redCount = 0;
    let lipRSum = 0;
    let lipGSum = 0;
    let lipBSum = 0;

    for (let y = Math.round(sh * 0.468); y <= Math.round(sh * 0.522); y++) {
      for (let x = Math.round(sw * 0.405); x <= Math.round(sw * 0.595); x++) {
        const idx = (y * sw + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const chromaRed = r - Math.max(g, b);
        if (r >= 98 && chromaRed >= 46 && g <= 105 && b <= 115) {
          redCount += 1;
          lipRSum += r;
          lipGSum += g;
          lipBSum += b;
          if (x < redMinX) redMinX = x;
          if (x > redMaxX) redMaxX = x;
          if (y < redMinY) redMinY = y;
          if (y > redMaxY) redMaxY = y;
        }
      }
    }

    const midX = redCount >= 20 ? Math.round((redMinX + redMaxX) * 0.5) : Math.round(sw * 0.5);
    const yPartStart = redCount >= 20 ? Math.max(Math.round(sh * 0.470), redMinY) : Math.round(sh * 0.478);
    const yPartEnd = redCount >= 20 ? Math.min(Math.round(sh * 0.518), redMaxY) : Math.round(sh * 0.510);

    let bestY = redCount >= 20 ? Math.round(redMinY + (redMaxY - redMinY) * 0.46) : Math.round(sh * 0.494);
    let darkestScore = Infinity;
    for (let y = yPartStart; y <= yPartEnd; y++) {
      let rowLum = 0;
      for (let dx = -4; dx <= 4; dx++) {
        const px = Math.max(0, Math.min(sw - 1, midX + dx));
        const idx = (y * sw + px) * 4;
        rowLum += data[idx] * 0.3 + data[idx + 1] * 0.5 + data[idx + 2] * 0.2;
      }
      if (rowLum < darkestScore) {
        darkestScore = rowLum;
        bestY = y;
      }
    }
    const partingY = Math.max(0.478, Math.min(0.508, bestY / sh));

    // Scan horizontally along partingY ± 3px to detect left/right mouth corners
    let minMouthX = redCount >= 20 ? redMinX : Math.round(sw * 0.427);
    let maxMouthX = redCount >= 20 ? redMaxX : Math.round(sw * 0.570);
    const yScan0 = Math.max(0, bestY - 3);
    const yScan1 = Math.min(sh - 1, bestY + 2);
    let foundLeft = false;
    for (let x = Math.round(sw * 0.408); x <= Math.round(sw * 0.482); x++) {
      for (let y = yScan0; y <= yScan1; y++) {
        const idx = (y * sw + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = (r + g + b) / 3;
        if (lum < 125 || (r - Math.max(g, b) >= 48 && g <= 105)) {
          minMouthX = x;
          foundLeft = true;
          break;
        }
      }
      if (foundLeft) break;
    }
    let foundRight = false;
    for (let x = Math.round(sw * 0.592); x >= Math.round(sw * 0.518); x--) {
      for (let y = yScan0; y <= yScan1; y++) {
        const idx = (y * sw + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = (r + g + b) / 3;
        if (lum < 125 || (r - Math.max(g, b) >= 48 && g <= 105)) {
          maxMouthX = x;
          foundRight = true;
          break;
        }
      }
      if (foundRight) break;
    }

    const leftX = Math.max(0.415, Math.min(0.460, minMouthX / sw));
    const rightX = Math.max(0.540, Math.min(0.585, maxMouthX / sw));
    const mouthCx = (leftX + rightX) * 0.5;

    const sampledLipR = redCount >= 20 ? lipRSum / redCount : 198;
    const sampledLipG = redCount >= 20 ? lipGSum / redCount : 24;
    const sampledLipB = redCount >= 20 ? lipBSum / redCount : 42;
    const detectedRedLip = rgbTupleToCss(
      Math.max(168, Math.min(220, sampledLipR * 1.06)),
      Math.max(16, Math.min(46, sampledLipG * 0.85)),
      Math.max(28, Math.min(60, sampledLipB * 0.90))
    );
    const detectedRedShadow = rgbTupleToCss(
      Math.max(110, sampledLipR * 0.72),
      Math.max(8, sampledLipG * 0.55),
      Math.max(18, sampledLipB * 0.65)
    );
    const detectedLipDarkLine = rgbTupleToCss(
      Math.max(58, sampledLipR * 0.36),
      Math.max(6, sampledLipG * 0.32),
      Math.max(14, sampledLipB * 0.42)
    );

    // 2. Locate exact upper/lower bounds of each anime eye (strictly below eyebrow at y=0.336, inside hair bounds)
    const scanEye = (xMin: number, xMax: number, fallbackCx: number): AnimeEyeMetric => {
      const px0 = Math.round(sw * xMin);
      const px1 = Math.round(sw * xMax);
      const py0 = Math.round(sh * 0.337);
      const py1 = Math.round(sh * 0.376);

      let sumX = 0;
      let darkCount = 0;
      let topDarkY = py1;
      let bottomDarkY = py0;
      let leftDarkX = px1;
      let rightDarkX = px0;

      for (let y = py0; y <= py1; y++) {
        for (let x = px0; x <= px1; x++) {
          const idx = (y * sw + x) * 4;
          const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
          if (lum < 115) {
            sumX += x;
            darkCount += 1;
            if (y < topDarkY) topDarkY = y;
            if (y > bottomDarkY) bottomDarkY = y;
            if (x < leftDarkX) leftDarkX = x;
            if (x > rightDarkX) rightDarkX = x;
          }
        }
      }

      const lidColor = sampleCleanSkinRgb(
        data,
        sw,
        sh,
        [
          [fallbackCx, 0.325],
          [fallbackCx + (fallbackCx < 0.5 ? 0.032 : -0.032), 0.325],
          [fallbackCx, 0.382],
        ],
        'rgb(243,182,135)'
      );

      if (darkCount < 18) {
        return { cx: fallbackCx, cy: 0.356, rx: 0.056, ry: 0.024, lidColor };
      }

      const cx = Math.max(xMin + 0.03, Math.min(xMax - 0.03, sumX / darkCount / sw));
      const cy = Math.max(0.348, Math.min(0.365, ((topDarkY + bottomDarkY) * 0.5) / sh));
      const rx = Math.max(0.048, Math.min(0.062, ((rightDarkX - leftDarkX) * 0.54) / sw));
      const ry = Math.max(0.021, Math.min(0.028, ((bottomDarkY - topDarkY) * 0.56) / sh));
      return { cx, cy, rx, ry, lidColor };
    };

    const leftEye = scanEye(0.335, 0.445, 0.392);
    const rightEye = scanEye(0.555, 0.665, 0.608);

    const skinUpper = sampleRegionAverageRgb(data, sw, sh, mouthCx, partingY - 0.022, 2);
    const skinLeft = sampleRegionAverageRgb(data, sw, sh, leftX - 0.018, partingY + 0.002, 2);
    const skinRight = sampleRegionAverageRgb(data, sw, sh, rightX + 0.018, partingY + 0.002, 2);
    const skinLower = sampleRegionAverageRgb(data, sw, sh, mouthCx, partingY + 0.044, 2);
    const lipTint = redCount >= 20 ? detectedRedLip : 'rgb(198,24,42)';
    const lipShadow = redCount >= 20 ? detectedRedShadow : 'rgb(142,14,28)';
    const lipDarkLine = redCount >= 20 ? detectedLipDarkLine : 'rgb(74,9,18)';

    return {
      leftEye,
      rightEye,
      mouth: { cx: mouthCx, leftX, rightX, partingY },
      skinUpper,
      skinLeft,
      skinRight,
      skinLower,
      lipTint,
      lipShadow,
      lipDarkLine,
      chinPatch: buildFeatheredChinPatch(img, mouthCx, partingY),
      leftCheekPatch: buildFeatheredCheekPatch(img, Math.max(0.35, leftEye.cx - 0.015), partingY - 0.056),
      rightCheekPatch: buildFeatheredCheekPatch(img, Math.min(0.65, rightEye.cx + 0.015), partingY - 0.056),
    };
  } catch {
    return defaults;
  }
}

export interface BalqisSpeakingAvatarProps {
  embeddedVariant?: 'mobile-hero' | 'desktop-hero';
  onOpenAi?: () => void;
}

export function BalqisSpeakingAvatar({
  embeddedVariant,
  onOpenAi,
}: BalqisSpeakingAvatarProps = {}) {
  const {
    aiSettings,
    aiStandbyActive,
    aiStandbySpeaking,
    toggleAiStandby,
    setAiStandbySpeaking,
    screen,
  } = useAtelier();
  const [speechState, setSpeechState] = useState<BalqisSpeechUiState>(() => getBalqisSpeechUiState());
  const [imageError, setImageError] = useState(false);

  const balqisHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onHoldWarmup: () => {
      if (!aiStandbyActive) {
        prefetchBalqisTts({
          text: buildStandbyGreetingText(aiSettings.assistantName),
          voiceName: aiSettings.voiceName || 'Zephyr',
          fast: true,
        });
      }
    },
    onLongPress: toggleAiStandby,
  });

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

  const isEmbedded = Boolean(embeddedVariant);
  const isSpeakingNow = Boolean(aiSettings.enabled && (speechState.speaking || aiStandbySpeaking));
  const isActiveVisible = isEmbedded
    ? true
    : Boolean(aiSettings.enabled && screen !== 'home' && (speechState.speaking || aiStandbyActive));

  const [mounted, setMounted] = useState(isActiveVisible);
  const [visible, setVisible] = useState(isActiveVisible);
  const graceTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const portraitImgRef = useRef<HTMLImageElement | null>(null);
  const animeRigRef = useRef<CalibratedAnimeRig | null>(null);
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    return subscribeBalqisSpeechState(setSpeechState);
  }, []);

  // Preload cel-shaded anime portrait & calibrate pixel-accurate facial rig once
  useEffect(() => {
    let disposed = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (disposed) return;
      portraitImgRef.current = img;
      animeRigRef.current = calibrateAnimePortraitRig(img);
      setImageError(false);
      setImageReady(true);
    };
    img.onerror = () => {
      if (disposed) return;
      setImageError(true);
    };
    img.src = balqisAnimePortraitImg;
    return () => {
      disposed = true;
    };
  }, []);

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

  // High-precision 60fps anime lip-sync, chin displacement, blinking & subtle breathing loop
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
    let smileAmount = 0;
    let browLift = 0;
    let nodOffset = 0;
    let nextBlinkAt = performance.now() + 1400 + Math.random() * 1900;
    let doubleBlinkQueued = false;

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

      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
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
        drawX = (targetW - drawW) * 0.5;
      }

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (prefersReducedMotion) {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        return;
      }

      const tSec = now / 1000;
      const telemetry = getBalqisSpeechTelemetry();
      const isSinging = telemetry.mood === 'singing';
      const activeViseme: BalqisAnimeViseme =
        telemetry.speaking && !telemetry.paused ? telemetry.viseme : 'rest';
      const goal = VISEME_TARGETS[activeViseme] || VISEME_TARGETS.rest;

      const gain =
        telemetry.speaking && !telemetry.paused
          ? Math.min(1.12, 0.70 + telemetry.level * (isSinging ? 0.52 : 0.40) + telemetry.syllablePulse * 0.18)
          : 0;

      const targetOpen = activeViseme === 'rest' ? 0 : Math.min(1.02, goal.openY * gain);
      const openSpeed = targetOpen > curMouth.openY ? 0.68 : 0.42;

      curMouth.openY += (targetOpen - curMouth.openY) * openSpeed;
      curMouth.widthScale += (goal.widthScale - curMouth.widthScale) * 0.56;
      curMouth.roundness += (goal.roundness - curMouth.roundness) * 0.54;
      curMouth.cornerLift += (goal.cornerLift - curMouth.cornerLift) * 0.50;
      curMouth.teeth += ((activeViseme === 'rest' ? 0 : goal.teeth) - curMouth.teeth) * 0.56;
      curMouth.tongue += ((activeViseme === 'rest' ? 0 : goal.tongue) - curMouth.tongue) * 0.50;

      // Keep mouth rig continuously engaged during active speech turns so every word (incl. M/B/P closures) articulates cleanly
      const targetBlend = telemetry.speaking ? 1 : curMouth.openY > 0.03 ? Math.min(1, curMouth.openY * 4) : 0;
      mouthRigBlend += (targetBlend - mouthRigBlend) * (targetBlend > mouthRigBlend ? 0.46 : 0.20);

      // Graceful expressive smile & subtle eyebrow lift synced to word emphasis
      const smileTarget = telemetry.speaking
        ? Math.min(1, 0.60 + Math.max(0, curMouth.cornerLift) * 0.75 + telemetry.level * 0.14)
        : 0.40;
      smileAmount += (smileTarget - smileAmount) * (smileTarget > smileAmount ? 0.26 : 0.14);

      const vowelEmphasis =
        telemetry.speaking && !telemetry.paused && (activeViseme === 'a' || activeViseme === 'e' || activeViseme === 'i')
          ? 0.28
          : 0;
      const browTarget = telemetry.speaking
        ? Math.min(1, telemetry.syllablePulse * 0.68 + vowelEmphasis + (isSinging ? 0.25 : 0))
        : 0.06;
      browLift += (browTarget - browLift) * (browTarget > browLift ? 0.34 : 0.16);

      // Subtle conversational nod synced with spoken syllables
      const nodTarget = telemetry.speaking
        ? (telemetry.syllablePulse * 0.0046 + curMouth.openY * 0.0022)
        : 0;
      nodOffset += (nodTarget - nodOffset) * 0.22;

      // Subtle animated breathing & graceful head sway synchronized with speech cadence
      const breatheY = Math.sin(tSec * 1.85) * drawH * (telemetry.speaking ? 0.0026 : 0.0022);
      const headSway =
        (Math.sin(tSec * (isSinging ? 1.65 : 0.96)) * 0.012 + Math.cos(tSec * 0.56) * 0.006) *
        (telemetry.speaking ? 1 + curMouth.openY * 0.38 : 0.52);
      const subtleZoom = 1.016 + Math.sin(tSec * 1.45) * 0.004;

      ctx.save();
      const pivotX = drawX + drawW * 0.5;
      const pivotY = drawY + drawH * 0.72;
      ctx.translate(pivotX, pivotY + breatheY + nodOffset * drawH - curMouth.openY * drawH * 0.0014);
      ctx.rotate(headSway);
      ctx.scale(subtleZoom, subtleZoom);
      ctx.translate(-pivotX, -pivotY);

      // 1. Master Anime Portrait
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // 1b. Dynamic Cheek Movement & Soft Warm Blush Bloom when smiling while speaking
      if (smileAmount > 0.05) {
        const cheekLiftY = -smileAmount * drawH * 0.0082 - curMouth.openY * drawH * 0.0014;
        const cheekShiftX = smileAmount * drawW * 0.0042;
        const cheekScaleX = 1 + smileAmount * 0.028;
        const cheekScaleY = 1 - smileAmount * 0.016;
        const cheekW = drawW * 0.135;
        const cheekH = drawH * 0.105;
        const leftCheekCx = drawX + drawW * Math.max(0.35, rig.leftEye.cx - 0.015);
        const rightCheekCx = drawX + drawW * Math.min(0.65, rig.rightEye.cx + 0.015);
        const cheekCy = drawY + drawH * (rig.mouth.partingY - 0.056);

        const renderAnimatedCheek = (patch: HTMLCanvasElement | null, cx: number, side: -1 | 1) => {
          const targetCx = cx + side * cheekShiftX;
          const targetCy = cheekCy + cheekLiftY;
          if (patch) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.92, smileAmount * 0.90);
            ctx.translate(targetCx, targetCy);
            ctx.scale(cheekScaleX, cheekScaleY);
            ctx.drawImage(patch, -cheekW * 0.5, -cheekH * 0.5, cheekW, cheekH);
            ctx.restore();
          }

          // Subtle warm rose-peach blush bloom lifting softly with smile
          ctx.save();
          const blushRx = drawW * 0.056;
          const blushRy = drawH * 0.024;
          ctx.translate(targetCx, targetCy - drawH * 0.006);
          ctx.scale(1, blushRy / blushRx);
          const blushGrad = ctx.createRadialGradient(0, 0, blushRx * 0.08, 0, 0, blushRx);
          const blushAlpha = Math.min(0.18, 0.05 + smileAmount * 0.12);
          blushGrad.addColorStop(0, `rgba(244, 128, 118, ${blushAlpha.toFixed(3)})`);
          blushGrad.addColorStop(0.6, `rgba(246, 152, 138, ${(blushAlpha * 0.42).toFixed(3)})`);
          blushGrad.addColorStop(1, 'rgba(246, 152, 138, 0)');
          ctx.fillStyle = blushGrad;
          ctx.beginPath();
          ctx.arc(0, 0, blushRx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        renderAnimatedCheek(rig.leftCheekPatch, leftCheekCx, -1);
        renderAnimatedCheek(rig.rightCheekPatch, rightCheekCx, 1);
      }

      // 2. Cel-Shaded Glossy Red-Lipstick Anime Lips, Cupid's Bow, Cavity, Teeth & Responsive Chin Shift
      const blendOverlay = Math.min(1, mouthRigBlend);
      if (blendOverlay > 0.03) {
        const mCx = drawX + drawW * rig.mouth.cx;
        const partingY = drawY + drawH * rig.mouth.partingY;
        const baseHalfW = drawW * (rig.mouth.rightX - rig.mouth.leftX) * 0.5;
        const mouthHalfW = baseHalfW * (curMouth.widthScale + smileAmount * 0.05);
        const maxOpenPx = drawH * (isSinging ? 0.029 : 0.023);
        const openPx = Math.max(drawH * 0.0012, curMouth.openY * maxOpenPx);
        const jawShiftPx = curMouth.openY * drawH * 0.0060;
        const upperLipThickness = drawH * (0.0068 - curMouth.roundness * 0.0005);
        const lowerLipThickness = drawH * (0.0094 + curMouth.roundness * 0.0010);

        // Slight anime chin movement on wider vowels so the jaw looks truly articulated
        if (rig.chinPatch && jawShiftPx > 0.25) {
          const cpX = drawX + drawW * Math.max(0.35, rig.mouth.cx - 0.095);
          const cpY = drawY + drawH * Math.min(0.518, rig.mouth.partingY + 0.020) + jawShiftPx;
          ctx.drawImage(rig.chinPatch, cpX, cpY, drawW * 0.19, drawH * 0.076);
        }

        // Smooth skin-matched backing oval with soft feathered edge erasing the static smile underneath
        const eraseHalfW = Math.max(baseHalfW * 1.24, mouthHalfW * 1.22);
        const eraseTopY = partingY - drawH * 0.020;
        const eraseBotY = partingY + Math.max(drawH * 0.034, openPx + drawH * 0.025);
        const eraseMidY = (eraseTopY + eraseBotY) * 0.5;
        const eraseRx = eraseHalfW * 1.16;
        const eraseRy = (eraseBotY - eraseTopY) * 0.54;

        ctx.save();
        ctx.globalAlpha = blendOverlay;
        ctx.beginPath();
        ctx.ellipse(mCx, eraseMidY, eraseRx, eraseRy, 0, 0, Math.PI * 2);
        ctx.clip();

        const skinGrad = ctx.createLinearGradient(mCx, eraseTopY, mCx, eraseBotY);
        skinGrad.addColorStop(0, rig.skinUpper);
        skinGrad.addColorStop(0.50, rig.skinLeft);
        skinGrad.addColorStop(1, rig.skinLower);
        ctx.fillStyle = skinGrad;
        ctx.fillRect(mCx - eraseRx - 2, eraseTopY - 2, eraseRx * 2 + 4, eraseRy * 2 + 4);

        const edgeGrad = ctx.createRadialGradient(
          mCx,
          eraseMidY,
          eraseRx * 0.36,
          mCx,
          eraseMidY,
          eraseRx * 1.02
        );
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(1, rig.skinRight);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(mCx - eraseRx, eraseTopY, eraseRx * 2, eraseRy * 2);
        ctx.restore();

        // Shared anatomical anchor geometry matching Balqis's anime red-lipstick portrait
        const smileCornerLiftPx = (curMouth.cornerLift * 0.78 + smileAmount * 0.55) * drawH * 0.0072;
        const topInnerY = partingY - drawH * 0.0014 - curMouth.openY * drawH * 0.0010;
        const cornerY = partingY - smileCornerLiftPx;
        const isClosed = curMouth.openY <= 0.075;
        const botInnerY = isClosed ? topInnerY + drawH * 0.0016 : topInnerY + openPx + drawH * 0.0016;
        const round = curMouth.roundness;
        const topCtrlX = mouthHalfW * (0.52 + round * 0.24);
        const botCtrlX = mouthHalfW * (0.56 + round * 0.30);

        const bowDipY = topInnerY - upperLipThickness * 0.72;
        const bowPeakY = topInnerY - upperLipThickness * 1.18 - round * drawH * 0.0012;
        const lowerOuterY = botInnerY + lowerLipThickness * 1.12;

        ctx.save();
        ctx.globalAlpha = blendOverlay;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Helper: painted red upper lip with sculpted cupid's bow
        const traceUpperLip = () => {
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW * 0.96, cornerY);
          ctx.bezierCurveTo(
            mCx - mouthHalfW * 0.56,
            bowPeakY - drawH * 0.0005,
            mCx - mouthHalfW * 0.24,
            bowPeakY,
            mCx,
            bowDipY
          );
          ctx.bezierCurveTo(
            mCx + mouthHalfW * 0.24,
            bowPeakY,
            mCx + mouthHalfW * 0.56,
            bowPeakY - drawH * 0.0005,
            mCx + mouthHalfW * 0.96,
            cornerY
          );
          ctx.bezierCurveTo(
            mCx + topCtrlX,
            topInnerY - round * openPx * 0.10,
            mCx - topCtrlX,
            topInnerY - round * openPx * 0.10,
            mCx - mouthHalfW * 0.96,
            cornerY
          );
          ctx.closePath();
        };

        // Helper: painted glossy red lower lip tracking jaw opening
        const traceLowerLip = () => {
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW * 0.92, cornerY);
          ctx.bezierCurveTo(
            mCx - botCtrlX,
            botInnerY,
            mCx + botCtrlX,
            botInnerY,
            mCx + mouthHalfW * 0.92,
            cornerY
          );
          ctx.bezierCurveTo(
            mCx + mouthHalfW * 0.62,
            lowerOuterY,
            mCx - mouthHalfW * 0.62,
            lowerOuterY,
            mCx - mouthHalfW * 0.92,
            cornerY
          );
          ctx.closePath();
        };

        // 2a. Open oral cavity, anime tongue & clean upper teeth (when speaking open vowels)
        if (!isClosed) {
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW * 0.95, cornerY);
          ctx.bezierCurveTo(
            mCx - topCtrlX,
            topInnerY - round * openPx * 0.10,
            mCx + topCtrlX,
            topInnerY - round * openPx * 0.10,
            mCx + mouthHalfW * 0.95,
            cornerY
          );
          ctx.bezierCurveTo(
            mCx + botCtrlX,
            botInnerY,
            mCx - botCtrlX,
            botInnerY,
            mCx - mouthHalfW * 0.95,
            cornerY
          );
          ctx.closePath();

          ctx.save();
          ctx.clip();
          const cavityGrad = ctx.createLinearGradient(mCx, topInnerY, mCx, botInnerY);
          cavityGrad.addColorStop(0, '#3C0A14');
          cavityGrad.addColorStop(0.52, '#5F1422');
          cavityGrad.addColorStop(1, '#842232');
          ctx.fillStyle = cavityGrad;
          ctx.fillRect(mCx - mouthHalfW - 2, topInnerY - 4, mouthHalfW * 2 + 4, openPx + 12);

          if (curMouth.tongue > 0.08 && openPx > drawH * 0.0052) {
            ctx.fillStyle = '#E06678';
            ctx.beginPath();
            ctx.ellipse(
              mCx,
              botInnerY + drawH * 0.0010,
              mouthHalfW * 0.62,
              Math.max(drawH * 0.0038, openPx * 0.42 * curMouth.tongue),
              0,
              Math.PI,
              Math.PI * 2
            );
            ctx.fill();

            ctx.fillStyle = 'rgba(255, 206, 214, 0.30)';
            ctx.beginPath();
            ctx.ellipse(
              mCx,
              botInnerY - openPx * 0.16 * curMouth.tongue,
              mouthHalfW * 0.26,
              drawH * 0.0018,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }

          if (curMouth.teeth > 0.12 && openPx > drawH * 0.0036) {
            const teethDrop = Math.min(openPx * 0.36, drawH * 0.0056) * curMouth.teeth;
            ctx.fillStyle = '#FFFDF9';
            ctx.beginPath();
            ctx.moveTo(mCx - mouthHalfW * 0.80, topInnerY - 1);
            ctx.lineTo(mCx + mouthHalfW * 0.80, topInnerY - 1);
            ctx.quadraticCurveTo(
              mCx,
              topInnerY + teethDrop * 1.12,
              mCx - mouthHalfW * 0.80,
              topInnerY + teethDrop * 0.70
            );
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        // 2b. Painted glossy red UPPER lip (darker ruby cel-shade matching portrait)
        const upperLipGrad = ctx.createLinearGradient(mCx, bowPeakY, mCx, topInnerY);
        upperLipGrad.addColorStop(0, rig.lipTint);
        upperLipGrad.addColorStop(0.55, rig.lipShadow);
        upperLipGrad.addColorStop(1, '#780B1A');
        ctx.fillStyle = upperLipGrad;
        traceUpperLip();
        ctx.fill();

        // Subtle cupid's bow highlight sheen
        ctx.strokeStyle = 'rgba(255, 210, 216, 0.42)';
        ctx.lineWidth = Math.max(0.7, drawW * 0.0022);
        ctx.beginPath();
        ctx.moveTo(mCx - mouthHalfW * 0.34, bowPeakY + drawH * 0.0016);
        ctx.quadraticCurveTo(mCx, bowDipY + drawH * 0.0014, mCx + mouthHalfW * 0.34, bowPeakY + drawH * 0.0016);
        ctx.stroke();

        // 2c. Painted glossy crimson-red LOWER lip (rich red fill + specular shine)
        const lowerLipGrad = ctx.createLinearGradient(mCx, botInnerY, mCx, lowerOuterY);
        lowerLipGrad.addColorStop(0, '#9E0E22');
        lowerLipGrad.addColorStop(0.32, rig.lipTint);
        lowerLipGrad.addColorStop(0.84, '#D92338');
        lowerLipGrad.addColorStop(1, rig.lipShadow);
        ctx.fillStyle = lowerLipGrad;
        traceLowerLip();
        ctx.fill();

        // Crisp anime satin-gloss white-pink specular highlights on red lower lip
        ctx.fillStyle = 'rgba(255, 236, 239, 0.88)';
        ctx.beginPath();
        ctx.ellipse(
          mCx - mouthHalfW * 0.14,
          botInnerY + lowerLipThickness * 0.50,
          Math.max(1.8, mouthHalfW * 0.24),
          Math.max(0.9, lowerLipThickness * 0.19),
          -0.06,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 244, 246, 0.72)';
        ctx.beginPath();
        ctx.ellipse(
          mCx + mouthHalfW * 0.24,
          botInnerY + lowerLipThickness * 0.44,
          Math.max(1.1, mouthHalfW * 0.09),
          Math.max(0.7, lowerLipThickness * 0.14),
          0.1,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // 2d. Fine crisp dark burgundy-black anime ink contours around lips
        ctx.strokeStyle = rig.lipDarkLine;
        ctx.lineWidth = Math.max(0.9, drawW * 0.0028);
        traceUpperLip();
        ctx.stroke();

        ctx.lineWidth = Math.max(0.85, drawW * 0.0025);
        traceLowerLip();
        ctx.stroke();

        // Soft inner parting smile stroke (graceful M/B/P bilabial closure)
        if (isClosed) {
          ctx.strokeStyle = 'rgba(84, 14, 28, 0.88)';
          ctx.lineWidth = Math.max(1.0, drawW * 0.0031);
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW * 0.96, cornerY);
          ctx.quadraticCurveTo(mCx, partingY + drawH * 0.0018, mCx + mouthHalfW * 0.96, cornerY);
          ctx.stroke();
        }

        // Delicate upturned smiling corner dimples when Balqis speaks with a smile
        if (smileAmount > 0.30) {
          const dimpleAlpha = Math.min(0.24, (smileAmount - 0.30) * 0.34) * blendOverlay;
          ctx.strokeStyle = `rgba(148, 74, 68, ${dimpleAlpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.7, drawW * 0.0020);
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW - drawW * 0.0025, cornerY - drawH * 0.0005);
          ctx.quadraticCurveTo(
            mCx - mouthHalfW - drawW * 0.0085,
            cornerY - drawH * 0.0035,
            mCx - mouthHalfW - drawW * 0.006,
            cornerY - drawH * 0.0075
          );
          ctx.moveTo(mCx + mouthHalfW + drawW * 0.0025, cornerY - drawH * 0.0005);
          ctx.quadraticCurveTo(
            mCx + mouthHalfW + drawW * 0.0085,
            cornerY - drawH * 0.0035,
            mCx + mouthHalfW + drawW * 0.006,
            cornerY - drawH * 0.0075
          );
          ctx.stroke();
        }

        ctx.restore();
      }

      // 3. Natural Anime Eye Blinks + subtle happy lower-cheek push when smiling
      let blinkAmount = 0;
      const blinkElapsed = now - nextBlinkAt;
      const BLINK_DURATION = 148;
      if (blinkElapsed >= 0 && blinkElapsed <= BLINK_DURATION) {
        const p = blinkElapsed / BLINK_DURATION;
        blinkAmount =
          p < 0.40
            ? Math.sin((p / 0.40) * (Math.PI / 2))
            : Math.cos(((p - 0.40) / 0.60) * (Math.PI / 2));
      } else if (blinkElapsed > BLINK_DURATION) {
        if (!doubleBlinkQueued && Math.random() < 0.24) {
          doubleBlinkQueued = true;
          nextBlinkAt = now + 175;
        } else {
          doubleBlinkQueued = false;
          nextBlinkAt = now + 2600 + Math.random() * 2600;
        }
      }

      const happyEyeLift = smileAmount > 0.35 ? (smileAmount - 0.35) * 0.16 : 0;
      if (happyEyeLift > 0.01 && blinkAmount < 0.25) {
        const renderHappyLowerCheek = (eye: AnimeEyeMetric) => {
          const ecx = drawX + drawW * eye.cx;
          const ecy = drawY + drawH * eye.cy;
          const erx = drawW * eye.rx;
          const ery = drawH * eye.ry;
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ecx, ecy + ery * 0.92, erx * 0.95, ery * 0.48, 0, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = eye.lidColor;
          ctx.globalAlpha = Math.min(0.68, happyEyeLift * 3.8);
          ctx.beginPath();
          ctx.ellipse(
            ecx,
            ecy + ery * (1.28 - happyEyeLift * 1.15),
            erx * 0.92,
            ery * 0.46,
            0,
            Math.PI,
            Math.PI * 2
          );
          ctx.fill();
          ctx.restore();
        };
        renderHappyLowerCheek(rig.leftEye);
        renderHappyLowerCheek(rig.rightEye);
      }

      if (blinkAmount > 0.03) {
        const renderAnimeEyeBlink = (eye: AnimeEyeMetric) => {
          const ecx = drawX + drawW * eye.cx;
          const ecy = drawY + drawH * eye.cy;
          const erx = drawW * eye.rx;
          const ery = drawH * eye.ry;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ecx, ecy, erx * 1.12, ery * 1.18, 0, 0, Math.PI * 2);
          ctx.clip();

          // Sweep sampled anime eyelid skin down over the eye opening
          const lidBottom = ecy - ery * 1.05 + ery * 2.25 * blinkAmount;
          ctx.fillStyle = eye.lidColor;
          ctx.fillRect(ecx - erx * 1.2, ecy - ery * 1.25, erx * 2.4, Math.max(2, lidBottom - (ecy - ery * 1.25)));

          // Signature sweeping dark anime eyelash crease during blink
          ctx.strokeStyle = `rgba(38, 19, 18, ${Math.min(0.95, 0.45 + blinkAmount * 0.55).toFixed(2)})`;
          ctx.lineWidth = Math.max(1.5, drawW * 0.0056);
          ctx.lineCap = 'round';
          ctx.beginPath();
          const lashEdgeY = Math.min(ecy + ery * 0.35, lidBottom);
          ctx.moveTo(ecx - erx * 0.94, lashEdgeY - ery * 0.12 * blinkAmount);
          ctx.quadraticCurveTo(ecx, lashEdgeY + ery * 0.42 * blinkAmount, ecx + erx * 0.94, lashEdgeY - ery * 0.12 * blinkAmount);
          ctx.stroke();

          ctx.restore();
        };

        renderAnimeEyeBlink(rig.leftEye);
        renderAnimeEyeBlink(rig.rightEye);
      }

      // 4. Delicate animated eye sparkle glint & graceful brow-lift micro-expression while speaking
      if (blinkAmount < 0.25 && (telemetry.speaking || smileAmount > 0.3)) {
        const twinkle = 0.55 + 0.45 * Math.sin(tSec * 4.2);
        const glintAlpha = (telemetry.speaking ? 0.58 : 0.32) * twinkle;
        const renderEyeGlintAndBrow = (eye: AnimeEyeMetric, side: -1 | 1) => {
          const ecx = drawX + drawW * eye.cx;
          const ecy = drawY + drawH * eye.cy;
          const erx = drawW * eye.rx;
          const ery = drawH * eye.ry;

          // Soft specular sparkle in upper-left iris corner
          ctx.save();
          ctx.fillStyle = `rgba(255, 252, 248, ${glintAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(
            ecx - side * erx * 0.14,
            ecy - ery * 0.22,
            Math.max(0.9, drawW * 0.0044 * (0.9 + telemetry.level * 0.2)),
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.restore();

          // Subtle luminous arch lift synced to emphasized spoken syllables
          if (browLift > 0.08) {
            const browY = ecy - ery * 1.48 - browLift * drawH * 0.0042;
            ctx.save();
            ctx.strokeStyle = `rgba(110, 68, 56, ${(browLift * 0.24).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.85, drawW * 0.0024);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(ecx - erx * 0.68, browY + ery * 0.12);
            ctx.quadraticCurveTo(ecx, browY - ery * 0.26 * (1 + browLift * 0.3), ecx + erx * 0.68, browY + ery * 0.12);
            ctx.stroke();
            ctx.restore();
          }
        };
        renderEyeGlintAndBrow(rig.leftEye, -1);
        renderEyeGlintAndBrow(rig.rightEye, 1);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mounted, imageReady, imageError]);

  if (!mounted) return null;

  const isSinging = speechState.mood === 'singing';
  const assistantName = aiSettings.assistantName?.trim() || 'Balqis';
  const isMapScreen = screen === 'map-nav';

  const handleMuteVoice = () => {
    cancelAllBrowserSpeech();
    setAiStandbySpeaking(false);
  };

  const handlePlayGreeting = () => {
    unlockBrowserSpeech();
    speakWithGeminiOrBrowser({
      text: buildStandbyGreetingText(assistantName),
      voiceName: aiSettings.voiceName || 'Zephyr',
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
            onClick={onOpenAi ? balqisHold.wrapClick(onOpenAi) : undefined}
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
                ? `${assistantName} aktif — tahan 3 detik untuk matikan obrolan suara atau ketuk untuk buka chat`
                : `Tahan gambar ${assistantName} 3 detik untuk aktifkan obrolan suara atau ketuk untuk buka chat`
            }
            title={
              aiStandbyActive
                ? `Tahan 3 detik: Matikan standby ${assistantName} · Ketuk: Buka chat`
                : `Tahan 3 detik: Aktifkan obrolan suara ${assistantName} · Ketuk: Buka chat`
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
                      src={balqisAnimePortraitImg}
                      alt={`Animasi anime ${assistantName} di hero Bunawan Atelier`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() => setImageError(true)}
                      className="w-full h-full object-cover object-top select-none pointer-events-none"
                    />
                  )}
                  <canvas
                    ref={canvasRef}
                    role="img"
                    aria-label={`Animasi anime ${assistantName} AI Stylist`}
                    className={`w-full h-full block select-none pointer-events-none ${
                      imageReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </>
              ) : (
                <img
                  src={balqisAnimePortraitImg}
                  alt={`Animasi anime ${assistantName}`}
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
                      {aiStandbyActive ? `Matikan ${holdCountdownSec}d` : `Aktif ${holdCountdownSec}d`}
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
                    ? `Tahan ${holdCountdownSec}d...`
                    : isSpeakingNow
                      ? `${assistantName} · Bicara`
                      : aiStandbyActive
                        ? `${assistantName} · Aktif`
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

  return (
    <aside
      aria-label={isSpeakingNow ? `${assistantName} sedang berbicara` : `${assistantName} siap mendengarkan`}
      aria-live="off"
      className={`fixed z-[75] pointer-events-none transition-all duration-300 ease-out ${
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
        {/* Soft Radiant Ripple Ring when speaking or holding */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-[20px] border-2 ${
            balqisHold.isHolding
              ? 'border-pink-400/95 atelier-pink-neon-ring'
              : isSpeakingNow
                ? 'border-pink-300/75 atelier-balqis-ripple'
                : 'border-champagne-cream/40 atelier-balqis-aura'
          }`}
        />
        <div
          {...balqisHold.bind}
          title={
            aiStandbyActive
              ? `Tahan 3 detik untuk matikan obrolan suara ${assistantName}`
              : `Tahan 3 detik untuk aktifkan obrolan suara ${assistantName}`
          }
          className={`relative w-[156px] sm:w-[178px] md:w-[208px] rounded-2xl overflow-hidden bg-glass-surface/95 border shadow-2xl backdrop-blur-md transition-all duration-200 select-none touch-none ${
            balqisHold.isHolding
              ? 'border-pink-300 scale-[1.03] atelier-pink-neon-hold shadow-[0_14px_42px_rgba(255,82,168,0.48)]'
              : isSpeakingNow
                ? 'border-pink-300/80 shadow-[0_14px_40px_rgba(255,82,168,0.38)]'
                : 'border-champagne-cream/55 shadow-[0_14px_34px_rgba(0,0,0,0.4)]'
          }`}
        >
          {/* Soft Acoustic Halo Glow */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-t ${
              isSpeakingNow
                ? 'from-pink-400/25 via-transparent to-champagne-cream/25'
                : 'from-royal-glow/20 via-transparent to-champagne-cream/20'
            } atelier-balqis-aura`}
          />

        {/* Animated Anime Portrait Viewport (3:4 editorial framing) */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-glass-surface">
          {!imageError ? (
            <>
              {!imageReady && (
                <img
                  src={balqisAnimePortraitImg}
                  alt={`Animasi anime ${assistantName} AI Stylist Bunawan Atelier sedang berbicara`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-top select-none pointer-events-none"
                />
              )}
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Animasi anime ${assistantName} AI Stylist sedang berbicara`}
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
                  {aiStandbyActive ? `Matikan ${holdCountdownSec}d` : `Aktif ${holdCountdownSec}d`}
                </span>
              </div>
            </div>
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
                  : 'Hadir'}
              </span>
              {isSpeakingNow ? (
                <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
                  <span className="w-[2.5px] h-2 rounded-full bg-champagne-cream atelier-pink-voice-bar" />
                  <span className="w-[2.5px] h-3.5 rounded-full bg-royal-glow atelier-pink-voice-bar [animation-delay:0.15s]" />
                  <span className="w-[2.5px] h-2.5 rounded-full bg-champagne-cream atelier-pink-voice-bar [animation-delay:0.3s]" />
                </span>
              ) : (
                <span className="w-2.5 h-2.5 rounded-full bg-pink-300 animate-pulse shrink-0" aria-hidden="true" />
              )}
            </div>
            {speechState.text ? (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/95 line-clamp-2">
                {speechState.text}
              </p>
            ) : (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/90 line-clamp-2">
                Tahan gambar 3 detik untuk mulai/stop obrolan suara.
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
