import React, { useEffect, useRef, useState } from 'react';
import balqisPortraitImg from '../assets/images/balqis_stylist_portrait_1797589885593.jpg';
import { useAtelier } from '../context/AtelierContext';
import {
  BalqisSpeechUiState,
  cancelAllBrowserSpeech,
  getBalqisSpeechTelemetry,
  getBalqisSpeechUiState,
  subscribeBalqisSpeechState,
} from '../utils/stylistSpeech';

const GRACE_HOLD_MS = 220;
const EXIT_TRANSITION_MS = 380;

// Exact normalized landmarks calibrated from balqis_stylist_portrait_1797589885593.jpg (896x1200)
const LANDMARKS = {
  leftEye: { cx: 0.4228, cy: 0.2923, rx: 0.036, ry: 0.0135, lidSrcY: 0.2735 },
  rightEye: { cx: 0.5981, cy: 0.2903, rx: 0.038, ry: 0.0135, lidSrcY: 0.2715 },
  mouth: {
    cx: 0.5089,
    leftX: 0.443,
    rightX: 0.574,
    upperLipBottomY: 0.4205,
    partingY: 0.4315,
    lowerLipBottomY: 0.448,
  },
  jawPatch: {
    x: 0.402,
    y: 0.425,
    w: 0.214,
    h: 0.106,
  },
  upperLipPatch: {
    x: 0.438,
    y: 0.398,
    w: 0.142,
    h: 0.031,
  },
} as const;

function buildFeatheredJawPatch(img: HTMLImageElement): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const sw = Math.round(img.naturalWidth * LANDMARKS.jawPatch.w);
  const sh = Math.round(img.naturalHeight * LANDMARKS.jawPatch.h);
  const sx = Math.round(img.naturalWidth * LANDMARKS.jawPatch.x);
  const sy = Math.round(img.naturalHeight * LANDMARKS.jawPatch.y);
  if (sw <= 4 || sh <= 4) return null;

  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  // Soft anatomical feather mask so moving lower lip & chin blends invisibly into cheeks/neck
  ctx.globalCompositeOperation = 'destination-in';
  const maskGrad = ctx.createRadialGradient(
    sw * 0.5,
    sh * 0.46,
    sw * 0.22,
    sw * 0.5,
    sh * 0.5,
    Math.max(sw, sh) * 0.54
  );
  maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
  maskGrad.addColorStop(0.58, 'rgba(0,0,0,0.94)');
  maskGrad.addColorStop(0.84, 'rgba(0,0,0,0.42)');
  maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, sw, sh);

  // Keep clean crisp top edge right at the lower-lip inner rim
  const topFade = ctx.createLinearGradient(0, 0, 0, sh * 0.18);
  topFade.addColorStop(0, 'rgba(0,0,0,0.18)');
  topFade.addColorStop(0.35, 'rgba(0,0,0,0.92)');
  topFade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, sw, sh * 0.2);

  ctx.globalCompositeOperation = 'source-over';
  return off;
}

function buildFeatheredLidPatch(
  img: HTMLImageElement,
  eye: { cx: number; rx: number; lidSrcY: number }
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const pw = Math.round(img.naturalWidth * eye.rx * 2.25);
  const ph = Math.round(img.naturalHeight * 0.026);
  const sx = Math.round(img.naturalWidth * (eye.cx - eye.rx * 1.125));
  const sy = Math.round(img.naturalHeight * eye.lidSrcY);
  if (pw <= 4 || ph <= 4) return null;

  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, sx, sy, pw, ph, 0, 0, pw, ph);
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(
    pw * 0.5,
    ph * 0.5,
    pw * 0.24,
    pw * 0.5,
    ph * 0.5,
    pw * 0.52
  );
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0.88)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, pw, ph);
  ctx.globalCompositeOperation = 'source-over';
  return off;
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
  const jawPatchRef = useRef<HTMLCanvasElement | null>(null);
  const leftLidPatchRef = useRef<HTMLCanvasElement | null>(null);
  const rightLidPatchRef = useRef<HTMLCanvasElement | null>(null);
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    return subscribeBalqisSpeechState(setSpeechState);
  }, []);

  // Preload crisp master portrait & build photographic facial patches once
  useEffect(() => {
    let disposed = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (disposed) return;
      portraitImgRef.current = img;
      jawPatchRef.current = buildFeatheredJawPatch(img);
      leftLidPatchRef.current = buildFeatheredLidPatch(img, LANDMARKS.leftEye);
      rightLidPatchRef.current = buildFeatheredLidPatch(img, LANDMARKS.rightEye);
      setImageError(false);
      setImageReady(true);
    };
    img.onerror = () => {
      if (disposed) return;
      setImageError(true);
    };
    img.src = balqisPortraitImg;
    return () => {
      disposed = true;
    };
  }, []);

  // Smooth debounced entrance & exit lifecycle (no flicker between back-to-back sentences)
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

    // Hold briefly before closing so sequential clauses don't flash closed & open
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

  // High-precision 60fps photographic facial animation loop synced directly to vocal telemetry
  useEffect(() => {
    if (!mounted || !imageReady || imageError) return;
    const canvas = canvasRef.current;
    const img = portraitImgRef.current;
    if (!canvas || !img) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothedOpen = 0;
    let smoothedSpread = 0;
    let nextBlinkAt = performance.now() + 1800 + Math.random() * 2000;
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

      // Compute object-cover crop matching exact natural aspect ratio
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxAspect = targetW / Math.max(1, targetH);
      let drawW = targetW;
      let drawH = targetH;
      let drawX = 0;
      let drawY = 0;
      if (boxAspect > imgAspect) {
        drawW = targetW;
        drawH = targetW / imgAspect;
        drawX = 0;
        drawY = 0; // object-top anchor
      } else {
        drawH = targetH;
        drawW = targetH * imgAspect;
        drawX = (targetW - drawW) * 0.5;
        drawY = 0;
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

      // Smooth jaw & mouth shape: rest smile when paused or finished speaking
      const targetOpen =
        telemetry.speaking && !telemetry.paused
          ? Math.min(
              1,
              telemetry.level * (isSinging ? 1.05 : 0.88) + telemetry.syllablePulse * 0.14
            )
          : 0;
      const attack = targetOpen > smoothedOpen ? 0.42 : 0.24;
      smoothedOpen += (targetOpen - smoothedOpen) * attack;

      const targetSpread =
        telemetry.speaking && !telemetry.paused ? (telemetry.vowelBias - 0.55) * 0.22 : 0;
      smoothedSpread += (targetSpread - smoothedSpread) * 0.22;

      // Organic conversational breathing & slight expressive head poise
      const breatheY = Math.sin(tSec * 1.75) * drawH * 0.0022;
      const vocalLiftY = -smoothedOpen * drawH * 0.0014;
      const headTiltRad =
        (Math.sin(tSec * 0.92) * 0.0075 + Math.cos(tSec * 0.53) * 0.0045) *
        (telemetry.speaking ? 1 + smoothedOpen * 0.45 : 0.4);
      const subtleZoom = 1.016 + Math.sin(tSec * 1.35) * 0.003;

      ctx.save();
      const pivotX = drawX + drawW * 0.5;
      const pivotY = drawY + drawH * 0.72;
      ctx.translate(pivotX, pivotY + breatheY + vocalLiftY);
      ctx.rotate(headTiltRad);
      ctx.scale(subtleZoom, subtleZoom);
      ctx.translate(-pivotX, -pivotY);

      // 1. Crisp studio portrait base
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // 2. Photographic anatomical jaw & oral articulation when speaking
      if (smoothedOpen > 0.015 && jawPatchRef.current) {
        const mCx = drawX + drawW * LANDMARKS.mouth.cx;
        const upperLipBottomY = drawY + drawH * LANDMARKS.mouth.upperLipBottomY;
        const partingY = drawY + drawH * LANDMARKS.mouth.partingY;
        const baseHalfW = drawW * (LANDMARKS.mouth.rightX - LANDMARKS.mouth.leftX) * 0.48;
        const cavityHalfW = baseHalfW * (0.86 + smoothedSpread * 0.35);

        // Realistic physical jaw displacement (~0..1.35% portrait height)
        const jawDropPx = smoothedOpen * drawH * (isSinging ? 0.0165 : 0.0128);
        const lowerEdgeY = partingY + jawDropPx + drawH * 0.004;

        // Draw warm-dark contoured inner mouth cavity behind upper teeth & moving lower lip
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(mCx - cavityHalfW, upperLipBottomY + drawH * 0.002);
        ctx.quadraticCurveTo(
          mCx,
          upperLipBottomY + drawH * 0.006,
          mCx + cavityHalfW,
          upperLipBottomY + drawH * 0.002
        );
        ctx.quadraticCurveTo(mCx + cavityHalfW * 0.78, lowerEdgeY + drawH * 0.004, mCx, lowerEdgeY);
        ctx.quadraticCurveTo(
          mCx - cavityHalfW * 0.78,
          lowerEdgeY + drawH * 0.004,
          mCx - cavityHalfW,
          upperLipBottomY + drawH * 0.002
        );
        ctx.closePath();
        ctx.clip();

        const cavityGrad = ctx.createLinearGradient(0, upperLipBottomY, 0, lowerEdgeY);
        cavityGrad.addColorStop(0, 'rgba(38, 12, 16, 0.92)');
        cavityGrad.addColorStop(0.55, 'rgba(72, 22, 28, 0.90)');
        cavityGrad.addColorStop(1, 'rgba(116, 44, 52, 0.85)');
        ctx.fillStyle = cavityGrad;
        ctx.fillRect(mCx - cavityHalfW - 2, upperLipBottomY, cavityHalfW * 2 + 4, lowerEdgeY - upperLipBottomY + 4);

        // Preserve subtle upper teeth row from the original photo clipped softly near upper rim
        ctx.globalAlpha = 0.95;
        ctx.drawImage(
          img,
          img.naturalWidth * 0.445,
          img.naturalHeight * 0.415,
          img.naturalWidth * 0.125,
          img.naturalHeight * 0.0155,
          mCx - cavityHalfW * 0.92,
          upperLipBottomY - drawH * 0.001,
          cavityHalfW * 1.84,
          drawH * 0.0155
        );
        ctx.restore();

        // Draw feathered real-skin lower-lip + chin patch shifted cleanly down by jawDropPx
        const jp = jawPatchRef.current;
        const dx = drawX + drawW * LANDMARKS.jawPatch.x;
        const dy = drawY + drawH * LANDMARKS.jawPatch.y + jawDropPx;
        const dw = drawW * LANDMARKS.jawPatch.w;
        const dh = drawH * LANDMARKS.jawPatch.h * (1 + smoothedOpen * 0.035);
        ctx.drawImage(jp, dx, dy, dw, dh);

        // Subtle soft upper-lip lift on wide vowels so top lip feels alive too
        const upLiftPx = -smoothedOpen * drawH * 0.0018;
        ctx.save();
        ctx.globalAlpha = Math.min(0.65, smoothedOpen * 0.65);
        ctx.beginPath();
        ctx.ellipse(
          mCx,
          drawY + drawH * 0.411 + upLiftPx,
          cavityHalfW * 0.96,
          drawH * 0.011,
          0,
          0,
          Math.PI * 2
        );
        ctx.clip();
        ctx.drawImage(
          img,
          img.naturalWidth * LANDMARKS.upperLipPatch.x,
          img.naturalHeight * LANDMARKS.upperLipPatch.y,
          img.naturalWidth * LANDMARKS.upperLipPatch.w,
          img.naturalHeight * LANDMARKS.upperLipPatch.h,
          drawX + drawW * LANDMARKS.upperLipPatch.x,
          drawY + drawH * LANDMARKS.upperLipPatch.y + upLiftPx,
          drawW * LANDMARKS.upperLipPatch.w,
          drawH * LANDMARKS.upperLipPatch.h
        );
        ctx.restore();
      }

      // 3. Natural organic blinking (real upper-eyelid skin patch + subtle lash fold)
      let blinkAmount = 0;
      const blinkElapsed = now - nextBlinkAt;
      const BLINK_DURATION = 155;
      if (blinkElapsed >= 0 && blinkElapsed <= BLINK_DURATION) {
        // Fast close (0..0.42), smooth open (0.42..1)
        const p = blinkElapsed / BLINK_DURATION;
        blinkAmount = p < 0.42 ? Math.sin((p / 0.42) * (Math.PI / 2)) : Math.cos(((p - 0.42) / 0.58) * (Math.PI / 2));
      } else if (blinkElapsed > BLINK_DURATION) {
        if (!doubleBlinkQueued && Math.random() < 0.22) {
          doubleBlinkQueued = true;
          nextBlinkAt = now + 180;
        } else {
          doubleBlinkQueued = false;
          nextBlinkAt = now + 2900 + Math.random() * 2600;
        }
      }

      if (blinkAmount > 0.02) {
        const renderEyeBlink = (
          eye: { cx: number; cy: number; rx: number; ry: number },
          lidPatch: HTMLCanvasElement | null
        ) => {
          if (!lidPatch) return;
          const ecx = drawX + drawW * eye.cx;
          const ecy = drawY + drawH * eye.cy;
          const erx = drawW * eye.rx;
          const ery = drawH * eye.ry;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ecx, ecy, erx * 1.05, ery * 1.08, 0, 0, Math.PI * 2);
          ctx.clip();

          const lidW = erx * 2.25;
          const lidH = ery * 2.25 * blinkAmount;
          const lidTop = ecy - ery * 1.05;
          ctx.drawImage(lidPatch, ecx - lidW * 0.5, lidTop, lidW, Math.max(1, lidH));

          // Subtle natural eyelash crease following descending lid edge
          ctx.strokeStyle = `rgba(34, 20, 18, ${(0.55 * blinkAmount).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, drawW * 0.0042);
          ctx.beginPath();
          ctx.moveTo(ecx - erx * 0.92, lidTop + lidH * 0.88);
          ctx.quadraticCurveTo(ecx, lidTop + lidH * 1.08, ecx + erx * 0.92, lidTop + lidH * 0.88);
          ctx.stroke();
          ctx.restore();
        };

        renderEyeBlink(LANDMARKS.leftEye, leftLidPatchRef.current);
        renderEyeBlink(LANDMARKS.rightEye, rightLidPatchRef.current);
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

        {/* Animated Portrait Viewport (3:4 editorial framing) */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-glass-surface">
          {!imageError ? (
            <>
              {!imageReady && (
                <img
                  src={balqisPortraitImg}
                  alt={`${assistantName} AI Stylist Bunawan Atelier sedang berbicara`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-top select-none pointer-events-none"
                />
              )}
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`${assistantName} AI Stylist Bunawan Atelier sedang berbicara`}
                className={`w-full h-full block select-none pointer-events-none ${imageReady ? 'opacity-100' : 'opacity-0'}`}
              />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-glass-surface via-light-primary/60 to-glass-surface">
              <span className="font-headline text-2xl text-champagne-cream font-semibold">
                {assistantName}
              </span>
              <span className="font-body text-xs text-on-glass-surface/80 mt-1">
                Personal Stylist
              </span>
            </div>
          )}

          {/* Measured Gradient Scrim for WCAG AA Legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
          />

          {/* Top Action: Quick Mute / Dismiss */}
          <button
            type="button"
            onClick={handleMuteVoice}
            aria-label={`Hentikan suara ${assistantName}`}
            title={`Hentikan suara ${assistantName}`}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/25 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne-cream"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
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
