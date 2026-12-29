import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtelierImage } from './AtelierImage';

interface ProductPhotoLightboxProps {
  open: boolean;
  images: string[];
  initialIndex?: number;
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}

export function ProductPhotoLightbox({
  open,
  images,
  initialIndex = 0,
  title = 'Foto Produk',
  actionLabel,
  onAction,
  onClose,
}: ProductPhotoLightboxProps) {
  const slides = images.filter(Boolean);
  const count = slides.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState<1 | 1.75 | 2.5>(1);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const bounded = Math.max(0, Math.min(initialIndex, Math.max(0, count - 1)));
    setActiveIndex(bounded);
    setZoom(1);
  }, [open, initialIndex, count]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (count > 1 && e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % count);
        setZoom(1);
      } else if (count > 1 && e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + count) % count);
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, count, onClose]);

  if (!open || count === 0 || typeof document === 'undefined') {
    return null;
  }

  const safeIdx = Math.max(0, Math.min(activeIndex, count - 1));
  const currentSrc = slides[safeIdx];

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + count) % count);
    setZoom(1);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % count);
    setZoom(1);
  };

  const cycleZoom = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setZoom((prev) => (prev === 1 ? 1.75 : prev === 1.75 ? 2.5 : 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoom > 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (zoom > 1) return;
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;
    if (Math.abs(delta) > 40) {
      if (delta < 0) {
        setActiveIndex((prev) => (prev + 1) % count);
      } else {
        setActiveIndex((prev) => (prev - 1 + count) % count);
      }
      setZoom(1);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[140] bg-black/92 backdrop-blur-md flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau penuh ${title}`}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      {/* Top Bar */}
      <header
        className="shrink-0 px-3 sm:px-5 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-white/15 text-white font-mono text-[11px] tabular-nums shrink-0">
            {safeIdx + 1}/{count}
          </span>
          <p className="font-body text-title-md text-white truncate">{title}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={cycleZoom}
            aria-label={zoom === 1 ? 'Perbesar foto' : `Zoom ${Math.round(zoom * 100)}%`}
            className="h-9 px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center gap-1 font-mono text-[11px] transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {zoom > 1 ? 'zoom_out' : 'zoom_in'}
            </span>
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau foto"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </header>

      {/* Main Image Viewport */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-auto px-3 sm:px-14 py-2"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          style={
            zoom > 1
              ? {
                  width: `${zoom * 100}%`,
                  flexShrink: 0,
                }
              : undefined
          }
          className={`flex items-center justify-center transition-all duration-200 ease-out ${
            zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in max-w-full max-h-full w-full h-full'
          }`}
          onClick={(e) => {
            e.stopPropagation();
            cycleZoom();
          }}
        >
          <AtelierImage
            src={currentSrc}
            alt={`${title} - foto ${safeIdx + 1}`}
            loading="eager"
            className={
              zoom > 1
                ? 'w-full h-auto object-contain rounded-lg shadow-2xl'
                : 'max-w-full max-h-[72vh] w-auto h-auto object-contain rounded-lg shadow-2xl'
            }
          />
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Foto sebelumnya"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-sm text-white flex items-center justify-center shadow-lg transition-colors"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Foto berikutnya"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-sm text-white flex items-center justify-center shadow-lg transition-colors"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </>
        )}
      </div>

      {/* Bottom Bar: Thumbnails & Optional Action */}
      <footer
        className="shrink-0 px-3 sm:px-5 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+14px)] flex flex-col items-center gap-2.5 bg-gradient-to-t from-black/75 to-transparent"
        onClick={(e) => e.stopPropagation()}
      >
        {count > 1 && (
          <div className="flex items-center justify-center gap-2">
            {slides.map((src, idx) => (
              <button
                key={`lb-thumb-${idx}`}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setZoom(1);
                }}
                aria-label={`Tampilkan foto ${idx + 1}`}
                className={`w-14 h-14 rounded-lg overflow-hidden border-2 bg-white/10 p-0.5 transition-all ${
                  idx === safeIdx
                    ? 'border-white scale-105 shadow-lg'
                    : 'border-white/30 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={src}
                  alt={`${title} thumbnail ${idx + 1}`}
                  className="w-full h-full object-contain rounded-sm"
                />
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="font-body text-[11px] text-white/65">
            Ketuk foto untuk zoom{count > 1 ? ' • Geser untuk ganti foto' : ''}
          </span>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAction();
              }}
              className="px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-medium shadow hover:opacity-95 transition"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </footer>
    </div>,
    document.body
  );
}
