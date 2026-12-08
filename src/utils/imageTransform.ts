import type { CSSProperties } from 'react';
import { DiaryPhotoRotation, DiaryPhotoScaleMode } from '../types/atelier';

export function getFrameScaleClass(mode?: DiaryPhotoScaleMode): string {
  if (mode === 'full-frame') {
    return 'w-full h-full max-w-full max-h-full object-cover';
  }
  return mode === 'shrink-fit'
    ? 'w-auto h-auto max-w-full max-h-full object-contain'
    : 'w-full h-full max-w-full max-h-full object-contain';
}

export function clampPhotoPercent(val?: number | null, fallback = 50): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(100, Math.max(0, Math.round(val)));
}

export function clampPhotoZoom(val?: number | null, fallback = 100): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(200, Math.max(100, Math.round(val)));
}

export function buildDiaryMediaStyle(options: {
  filterCss: string;
  rotation?: DiaryPhotoRotation;
  allowPanZoom: boolean;
  offsetX?: number;
  offsetY?: number;
  zoom?: number;
}): CSSProperties {
  const x = clampPhotoPercent(options.offsetX, 50);
  const y = clampPhotoPercent(options.offsetY, 50);
  const z = clampPhotoZoom(options.zoom, 100);
  const rot = normalizeRotationDeg(options.rotation);

  const style: CSSProperties = {
    filter: options.filterCss,
  };

  if (options.allowPanZoom) {
    style.objectPosition = `${x}% ${y}%`;
    if (z > 100) {
      style.transformOrigin = `${x}% ${y}%`;
      style.transform = rot ? `rotate(${rot}deg) scale(${z / 100})` : `scale(${z / 100})`;
    }
  }

  return style;
}

export function normalizeRotationDeg(deg?: number | null): DiaryPhotoRotation {
  if (deg === 90 || deg === 180 || deg === 270) return deg;
  return 0;
}

export function stepRotationDeg(current: DiaryPhotoRotation, delta: 90 | -90 | 180): DiaryPhotoRotation {
  const next = (((current + delta) % 360) + 360) % 360;
  return normalizeRotationDeg(next);
}

export function getRotationTailwindClass(deg?: DiaryPhotoRotation): string {
  switch (deg) {
    case 90:
      return 'rotate-90';
    case 180:
      return 'rotate-180';
    case 270:
      return '-rotate-90';
    default:
      return 'rotate-0';
  }
}

/**
 * Rotates an image source via HTML5 Canvas and returns a rotated data URL.
 * Works cleanly for uploaded data URLs and same-origin assets; returns null if
 * blocked by external cross-origin restrictions so callers can fall back to
 * non-destructive rotation metadata cleanly.
 */
export async function rotateImageSource(
  srcUrl: string,
  deltaDeg: 90 | -90 | 180
): Promise<string | null> {
  if (!srcUrl || typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (!srcUrl.startsWith('data:') && !srcUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(null);
          return;
        }

        const norm = (((deltaDeg % 360) + 360) % 360) as 0 | 90 | 180 | 270;
        const swap = norm === 90 || norm === 270;

        // Keep canvas dimensions crisp & capped safely below 1800px so data URL stays lightweight
        const maxDim = 1600;
        const downscale = Math.min(1, maxDim / Math.max(w, h));
        const drawW = Math.max(1, Math.round(w * downscale));
        const drawH = Math.max(1, Math.round(h * downscale));

        const canvas = document.createElement('canvas');
        canvas.width = swap ? drawH : drawW;
        canvas.height = swap ? drawW : drawH;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((norm * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

        const usePng = srcUrl.startsWith('data:image/png');
        const outUrl = usePng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.9);
        resolve(outUrl);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = srcUrl;
  });
}
