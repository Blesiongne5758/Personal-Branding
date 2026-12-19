import React, { useEffect, useRef, useState } from 'react';
import balqisAnimePortraitImg from '../assets/images/balqis_anime_portrait_1797622211474.jpg';
import { useAtelier } from '../context/AtelierContext';
import {
  BalqisAnimeViseme,
  BalqisSpeechUiState,
  cancelAllBrowserSpeech,
  getBalqisSpeechTelemetry,
  getBalqisSpeechUiState,
  subscribeBalqisSpeechState,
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
  chinPatch: HTMLCanvasElement | null;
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
  rest: { openY: 0, widthScale: 0.96, roundness: 0.0, cornerLift: 0.16, teeth: 0.0, tongue: 0.0 },
  mbp: { openY: 0.05, widthScale: 0.86, roundness: 0.0, cornerLift: 0.03, teeth: 0.0, tongue: 0.0 },
  a: { openY: 1.0, widthScale: 0.92, roundness: 0.54, cornerLift: -0.04, teeth: 0.58, tongue: 0.85 },
  i: { openY: 0.42, widthScale: 1.18, roundness: 0.14, cornerLift: 0.24, teeth: 0.96, tongue: 0.25 },
  u: { openY: 0.46, widthScale: 0.48, roundness: 0.95, cornerLift: 0.0, teeth: 0.10, tongue: 0.45 },
  e: { openY: 0.62, widthScale: 1.06, roundness: 0.28, cornerLift: 0.15, teeth: 0.74, tongue: 0.56 },
  o: { openY: 0.84, widthScale: 0.62, roundness: 0.92, cornerLift: -0.02, teeth: 0.26, tongue: 0.68 },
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
  const normX = Math.max(0.36, mouthCx - 0.088);
  const normY = Math.min(0.495, partingY + 0.017);
  const normW = 0.176;
  const normH = 0.072;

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

function calibrateAnimePortraitRig(img: HTMLImageElement): CalibratedAnimeRig {
  const defaults: CalibratedAnimeRig = {
    leftEye: { cx: 0.402, cy: 0.327, rx: 0.052, ry: 0.025, lidColor: 'rgb(236,195,168)' },
    rightEye: { cx: 0.598, cy: 0.327, rx: 0.052, ry: 0.025, lidColor: 'rgb(236,195,168)' },
    mouth: { cx: 0.500, leftX: 0.435, rightX: 0.563, partingY: 0.455 },
    skinUpper: 'rgb(236,194,167)',
    skinLeft: 'rgb(235,191,164)',
    skinRight: 'rgb(235,191,164)',
    skinLower: 'rgb(231,186,158)',
    lipTint: 'rgb(228,136,118)',
    chinPatch: null,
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

    // 1. Locate exact mouth parting dark lineart near vertical center (y = 0.432..0.475)
    const midX = Math.round(sw * 0.5);
    let bestY = Math.round(sh * 0.455);
    let darkestScore = Infinity;
    for (let y = Math.round(sh * 0.432); y <= Math.round(sh * 0.475); y++) {
      let rowLum = 0;
      for (let dx = -3; dx <= 3; dx++) {
        const idx = (y * sw + (midX + dx)) * 4;
        rowLum += data[idx] * 0.3 + data[idx + 1] * 0.5 + data[idx + 2] * 0.2;
      }
      if (rowLum < darkestScore) {
        darkestScore = rowLum;
        bestY = y;
      }
    }
    const partingY = Math.max(0.436, Math.min(0.470, bestY / sh));

    // Scan horizontally along partingY ± 2px to detect left/right mouth corners
    let minMouthX = Math.round(sw * 0.435);
    let maxMouthX = Math.round(sw * 0.563);
    const yScan0 = Math.max(0, bestY - 2);
    const yScan1 = Math.min(sh - 1, bestY + 2);
    let foundLeft = false;
    for (let x = Math.round(sw * 0.422); x <= Math.round(sw * 0.485); x++) {
      for (let y = yScan0; y <= yScan1; y++) {
        const idx = (y * sw + x) * 4;
        const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        if (lum < 140) {
          minMouthX = x;
          foundLeft = true;
          break;
        }
      }
      if (foundLeft) break;
    }
    let foundRight = false;
    for (let x = Math.round(sw * 0.578); x >= Math.round(sw * 0.515); x--) {
      for (let y = yScan0; y <= yScan1; y++) {
        const idx = (y * sw + x) * 4;
        const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        if (lum < 140) {
          maxMouthX = x;
          foundRight = true;
          break;
        }
      }
      if (foundRight) break;
    }

    const leftX = Math.max(0.422, Math.min(0.465, minMouthX / sw));
    const rightX = Math.max(0.535, Math.min(0.578, maxMouthX / sw));
    const mouthCx = (leftX + rightX) * 0.5;

    // 2. Locate exact upper/lower bounds of each anime eye (strictly below eyebrow gap at y=0.300)
    const scanEye = (xMin: number, xMax: number, fallbackCx: number): AnimeEyeMetric => {
      const px0 = Math.round(sw * xMin);
      const px1 = Math.round(sw * xMax);
      const py0 = Math.round(sh * 0.300);
      const py1 = Math.round(sh * 0.356);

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
          if (lum < 125) {
            sumX += x;
            darkCount += 1;
            if (y < topDarkY) topDarkY = y;
            if (y > bottomDarkY) bottomDarkY = y;
            if (x < leftDarkX) leftDarkX = x;
            if (x > rightDarkX) rightDarkX = x;
          }
        }
      }

      if (darkCount < 16) {
        return {
          cx: fallbackCx,
          cy: 0.327,
          rx: 0.052,
          ry: 0.025,
          lidColor: sampleRegionAverageRgb(data, sw, sh, fallbackCx, 0.296, 2),
        };
      }

      const cx = Math.max(xMin + 0.02, Math.min(xMax - 0.02, sumX / darkCount / sw));
      const cy = Math.max(0.312, Math.min(0.338, ((topDarkY + bottomDarkY) * 0.5) / sh));
      const rx = Math.max(0.044, Math.min(0.058, ((rightDarkX - leftDarkX) * 0.52) / sw));
      const ry = Math.max(0.021, Math.min(0.029, ((bottomDarkY - topDarkY) * 0.54) / sh));
      const lidSampleY = Math.max(0.294, Math.min(0.304, topDarkY / sh - 0.008));
      const lidColor = sampleRegionAverageRgb(data, sw, sh, cx, lidSampleY, 2);
      return { cx, cy, rx, ry, lidColor };
    };

    const leftEye = scanEye(0.342, 0.460, 0.402);
    const rightEye = scanEye(0.540, 0.658, 0.598);

    const skinUpper = sampleRegionAverageRgb(data, sw, sh, mouthCx, partingY - 0.016, 2);
    const skinLeft = sampleRegionAverageRgb(data, sw, sh, leftX - 0.014, partingY + 0.002, 2);
    const skinRight = sampleRegionAverageRgb(data, sw, sh, rightX + 0.014, partingY + 0.002, 2);
    const skinLower = sampleRegionAverageRgb(data, sw, sh, mouthCx, partingY + 0.022, 2);
    const lipTint = sampleRegionAverageRgb(data, sw, sh, mouthCx, partingY + 0.006, 1);

    return {
      leftEye,
      rightEye,
      mouth: { cx: mouthCx, leftX, rightX, partingY },
      skinUpper,
      skinLeft,
      skinRight,
      skinLower,
      lipTint,
      chinPatch: buildFeatheredChinPatch(img, mouthCx, partingY),
    };
  } catch {
    return defaults;
  }
}

export function BalqisSpeakingAvatar() {
  const { aiSettings, setAiStandbySpeaking, screen } = useAtelier();
  const [speechState, setSpeechState] = useState<BalqisSpeechUiState>(() => getBalqisSpeechUiState());
  const [imageError, setImageError] = useState(false);

  const isActiveSpeaking = Boolean(aiSettings.enabled && speechState.speaking);

  const [mounted, setMounted] = useState(isActiveSpeaking);
  const [visible, setVisible] = useState(isActiveSpeaking);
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

    if (isActiveSpeaking) {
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
  }, [isActiveSpeaking]);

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
          ? Math.min(1.12, 0.58 + telemetry.level * (isSinging ? 0.62 : 0.48) + telemetry.syllablePulse * 0.14)
          : 0;

      const targetOpen = activeViseme === 'rest' ? 0 : Math.min(1.08, goal.openY * gain);
      const speed = targetOpen > curMouth.openY ? 0.54 : 0.36;

      curMouth.openY += (targetOpen - curMouth.openY) * speed;
      curMouth.widthScale += (goal.widthScale - curMouth.widthScale) * 0.42;
      curMouth.roundness += (goal.roundness - curMouth.roundness) * 0.42;
      curMouth.cornerLift += (goal.cornerLift - curMouth.cornerLift) * 0.38;
      curMouth.teeth += ((activeViseme === 'rest' ? 0 : goal.teeth) - curMouth.teeth) * 0.45;
      curMouth.tongue += ((activeViseme === 'rest' ? 0 : goal.tongue) - curMouth.tongue) * 0.42;

      // Subtle animated breathing & expressive head sway synchronized with speech cadence
      const breatheY = Math.sin(tSec * 1.85) * drawH * 0.0022;
      const headSway =
        (Math.sin(tSec * (isSinging ? 1.55 : 0.95)) * 0.008 + Math.cos(tSec * 0.55) * 0.004) *
        (telemetry.speaking ? 1 + curMouth.openY * 0.45 : 0.4);
      const subtleZoom = 1.014 + Math.sin(tSec * 1.4) * 0.003;

      ctx.save();
      const pivotX = drawX + drawW * 0.5;
      const pivotY = drawY + drawH * 0.72;
      ctx.translate(pivotX, pivotY + breatheY - curMouth.openY * drawH * 0.0012);
      ctx.rotate(headSway);
      ctx.scale(subtleZoom, subtleZoom);
      ctx.translate(-pivotX, -pivotY);

      // 1. Master Anime Portrait
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // 2. Cel-Shaded Anime Lip-Sync Mouth & Responsive Chin Shift
      const blendOverlay = Math.min(1, curMouth.openY * 5.2 + (activeViseme === 'mbp' ? 0.85 : 0));
      if (blendOverlay > 0.03) {
        const mCx = drawX + drawW * rig.mouth.cx;
        const partingY = drawY + drawH * rig.mouth.partingY;
        const baseHalfW = drawW * (rig.mouth.rightX - rig.mouth.leftX) * 0.5;
        const mouthHalfW = baseHalfW * curMouth.widthScale;
        const maxOpenPx = drawH * (isSinging ? 0.029 : 0.024);
        const openPx = Math.max(drawH * 0.0018, curMouth.openY * maxOpenPx);
        const jawShiftPx = curMouth.openY * drawH * 0.0068;

        // Slight anime chin movement on wider vowels so the jaw looks truly articulated
        if (rig.chinPatch && jawShiftPx > 0.25) {
          const cpX = drawX + drawW * Math.max(0.36, rig.mouth.cx - 0.088);
          const cpY = drawY + drawH * Math.min(0.495, rig.mouth.partingY + 0.017) + jawShiftPx;
          ctx.drawImage(rig.chinPatch, cpX, cpY, drawW * 0.176, drawH * 0.072);
        }

        // Smooth skin-matched backing oval erasing static closed smile underneath animated viseme
        const eraseHalfW = Math.max(baseHalfW * 1.18, mouthHalfW * 1.16);
        const eraseTopY = partingY - drawH * 0.013;
        const eraseBotY = partingY + Math.max(drawH * 0.021, openPx + drawH * 0.015);
        const eraseMidY = (eraseTopY + eraseBotY) * 0.5;
        const eraseRx = eraseHalfW * 1.12;
        const eraseRy = (eraseBotY - eraseTopY) * 0.52;

        ctx.save();
        ctx.globalAlpha = blendOverlay;
        ctx.beginPath();
        ctx.ellipse(mCx, eraseMidY, eraseRx, eraseRy, 0, 0, Math.PI * 2);
        ctx.clip();

        const skinGrad = ctx.createLinearGradient(mCx, eraseTopY, mCx, eraseBotY);
        skinGrad.addColorStop(0, rig.skinUpper);
        skinGrad.addColorStop(0.55, rig.skinLeft);
        skinGrad.addColorStop(1, rig.skinLower);
        ctx.fillStyle = skinGrad;
        ctx.fillRect(mCx - eraseRx - 2, eraseTopY - 2, eraseRx * 2 + 4, eraseRy * 2 + 4);

        // Soft feathered horizontal cheek blend on left & right corners
        const edgeGrad = ctx.createRadialGradient(
          mCx,
          eraseMidY,
          eraseRx * 0.45,
          mCx,
          eraseMidY,
          eraseRx
        );
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(1, rig.skinRight);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(mCx - eraseRx, eraseTopY, eraseRx * 2, eraseRy * 2);
        ctx.restore();

        // Draw crisp anime cel-shaded mouth contour, cavity, upper teeth & tongue
        const topBowY = partingY - drawH * 0.0028 - curMouth.openY * drawH * 0.0014;
        const cornerY = partingY - curMouth.cornerLift * drawH * 0.0055;
        const botApexY = topBowY + openPx + drawH * 0.0032;

        ctx.save();
        ctx.globalAlpha = blendOverlay;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (curMouth.openY <= 0.08) {
          // Bilabial M/B/P compressed anime lip line
          ctx.strokeStyle = '#3C1B19';
          ctx.lineWidth = Math.max(1.2, drawW * 0.0046);
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW, cornerY);
          ctx.quadraticCurveTo(mCx, partingY + drawH * 0.0015, mCx + mouthHalfW, cornerY);
          ctx.stroke();
        } else {
          // Build anime mouth silhouette blending rounded (U/O) & wide parted (A/I/E)
          const round = curMouth.roundness;
          const topCtrlX = mouthHalfW * (0.58 + round * 0.25);
          const botCtrlX = mouthHalfW * (0.62 + round * 0.34);

          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW, cornerY);
          ctx.bezierCurveTo(
            mCx - topCtrlX,
            topBowY - round * openPx * 0.14,
            mCx + topCtrlX,
            topBowY - round * openPx * 0.14,
            mCx + mouthHalfW,
            cornerY
          );
          ctx.bezierCurveTo(
            mCx + botCtrlX,
            botApexY,
            mCx - botCtrlX,
            botApexY,
            mCx - mouthHalfW,
            cornerY
          );
          ctx.closePath();

          // Deep cel-shaded oral cavity
          ctx.save();
          ctx.clip();
          const cavityGrad = ctx.createLinearGradient(mCx, topBowY, mCx, botApexY);
          cavityGrad.addColorStop(0, '#46151E');
          cavityGrad.addColorStop(0.55, '#68212C');
          cavityGrad.addColorStop(1, '#8F3442');
          ctx.fillStyle = cavityGrad;
          ctx.fillRect(mCx - mouthHalfW - 2, topBowY - 4, mouthHalfW * 2 + 4, openPx + 12);

          // Crisp anime tongue arch at lower interior
          if (curMouth.tongue > 0.08 && openPx > drawH * 0.0065) {
            ctx.fillStyle = '#E06E7B';
            ctx.beginPath();
            ctx.ellipse(
              mCx,
              botApexY + drawH * 0.0015,
              mouthHalfW * 0.68,
              Math.max(drawH * 0.0045, openPx * 0.44 * curMouth.tongue),
              0,
              Math.PI,
              Math.PI * 2
            );
            ctx.fill();

            ctx.fillStyle = 'rgba(255, 198, 204, 0.32)';
            ctx.beginPath();
            ctx.ellipse(
              mCx,
              botApexY - openPx * 0.18 * curMouth.tongue,
              mouthHalfW * 0.32,
              drawH * 0.0022,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }

          // Clean anime upper teeth band (white with subtle top gum shadow)
          if (curMouth.teeth > 0.12 && openPx > drawH * 0.0042) {
            const teethDrop = Math.min(openPx * 0.38, drawH * 0.0062) * curMouth.teeth;
            ctx.fillStyle = '#FFFDF9';
            ctx.beginPath();
            ctx.moveTo(mCx - mouthHalfW * 0.88, topBowY - 1);
            ctx.lineTo(mCx + mouthHalfW * 0.88, topBowY - 1);
            ctx.quadraticCurveTo(
              mCx,
              topBowY + teethDrop * 1.12,
              mCx - mouthHalfW * 0.88,
              topBowY + teethDrop * 0.72
            );
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();

          // Clean dark anime mouth ink lineart around cavity (thicker top lash rim, delicate bottom arc)
          ctx.strokeStyle = '#3B1A19';
          ctx.lineWidth = Math.max(1.3, drawW * 0.0045);
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW, cornerY);
          ctx.bezierCurveTo(
            mCx - topCtrlX,
            topBowY - round * openPx * 0.14,
            mCx + topCtrlX,
            topBowY - round * openPx * 0.14,
            mCx + mouthHalfW,
            cornerY
          );
          ctx.stroke();

          ctx.lineWidth = Math.max(1.0, drawW * 0.0033);
          ctx.beginPath();
          ctx.moveTo(mCx - mouthHalfW * 0.94, cornerY);
          ctx.bezierCurveTo(
            mCx - botCtrlX,
            botApexY,
            mCx + botCtrlX,
            botApexY,
            mCx + mouthHalfW * 0.94,
            cornerY
          );
          ctx.stroke();
        }

        // Delicate anime coral lower-lip gloss highlight + tiny under-lip cel shadow
        ctx.strokeStyle = rig.lipTint;
        ctx.globalAlpha = blendOverlay * 0.55;
        ctx.lineWidth = Math.max(1.2, drawW * 0.0048);
        ctx.beginPath();
        ctx.moveTo(mCx - mouthHalfW * 0.42, botApexY + drawH * 0.0035);
        ctx.quadraticCurveTo(mCx, botApexY + drawH * 0.0055, mCx + mouthHalfW * 0.42, botApexY + drawH * 0.0035);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 240, 232, 0.55)';
        ctx.lineWidth = Math.max(0.9, drawW * 0.0028);
        ctx.beginPath();
        ctx.moveTo(mCx - mouthHalfW * 0.22, botApexY + drawH * 0.0042);
        ctx.lineTo(mCx + mouthHalfW * 0.22, botApexY + drawH * 0.0042);
        ctx.stroke();

        ctx.restore();
      }

      // 3. Natural Anime Eye Blinks (upper eyelid skin sweep + expressive arched anime eyelash stroke)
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

  return (
    <aside
      aria-label={`${assistantName} sedang berbicara`}
      aria-live="off"
      className={`fixed z-[75] pointer-events-none transition-all duration-300 ease-out ${
        isMapScreen
          ? 'bottom-[136px] left-3 md:bottom-6 md:left-5'
          : 'top-[68px] right-3 md:top-[84px] md:right-5'
      } ${
        visible
          ? 'opacity-100 translate-y-0 scale-100'
          : 'opacity-0 translate-y-3 scale-95'
      }`}
    >
      <div className="pointer-events-auto relative w-[156px] sm:w-[178px] md:w-[208px] rounded-2xl overflow-hidden bg-glass-surface/95 border border-champagne-cream/50 shadow-2xl backdrop-blur-md">
        {/* Soft Acoustic Halo Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-t from-royal-glow/20 via-transparent to-champagne-cream/20 atelier-balqis-aura"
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
              <path d="M48 320 Q58 218 120 218 Q182 218 192 320 Z" fill="#8C2B4D" stroke="#2D0B18" strokeWidth="3" />
              <ellipse cx="120" cy="126" rx="64" ry="82" fill="#EBD0A4" stroke="#3C2318" strokeWidth="3" />
              <ellipse cx="120" cy="134" rx="44" ry="54" fill="#F0C7A8" stroke="#3C2318" strokeWidth="2.5" />
              <circle cx="101" cy="126" r="7" fill="#5D3218" />
              <circle cx="139" cy="126" r="7" fill="#5D3218" />
              <circle cx="99" cy="123" r="2.2" fill="#FFFFFF" />
              <circle cx="137" cy="123" r="2.2" fill="#FFFFFF" />
              <path d="M108 158 Q120 168 132 158" stroke="#3B1A19" strokeWidth="2.5" fill="#7D2430" />
            </svg>
          )}

          {/* Measured Gradient Scrim for WCAG AA Legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
          />

          {/* Top Action: Quick Mute / Dismiss (40px hit target) */}
          <button
            type="button"
            onClick={handleMuteVoice}
            aria-label={`Hentikan suara ${assistantName}`}
            title={`Hentikan suara ${assistantName}`}
            className="absolute top-2 right-2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/25 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne-cream"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              volume_off
            </span>
          </button>

          {/* Bottom Spoken Caption & Equalizer */}
          <div className="absolute inset-x-0 bottom-0 p-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-sm font-semibold text-champagne-cream tracking-tight truncate">
                {assistantName} · {isSinging ? 'Bernyanyi' : 'Berbicara'}
              </span>
              <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
                <span className="w-[2.5px] h-2 rounded-full bg-champagne-cream atelier-pink-voice-bar" />
                <span className="w-[2.5px] h-3.5 rounded-full bg-royal-glow atelier-pink-voice-bar [animation-delay:0.15s]" />
                <span className="w-[2.5px] h-2.5 rounded-full bg-champagne-cream atelier-pink-voice-bar [animation-delay:0.3s]" />
              </span>
            </div>
            {speechState.text && (
              <p className="font-body text-[10.5px] sm:text-[11px] leading-snug text-white/95 line-clamp-2">
                {speechState.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
