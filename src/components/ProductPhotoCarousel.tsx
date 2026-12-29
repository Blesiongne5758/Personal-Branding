import React, { useEffect, useRef, useState } from 'react';
import { AtelierImage } from './AtelierImage';
import { ProductPhotoLightbox } from './ProductPhotoLightbox';

export const MAX_PRODUCT_IMAGES = 3;

export function getProductImages(product: { img?: string; images?: string[] }): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  const pushUnique = (raw?: string) => {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean || seen.has(clean) || list.length >= MAX_PRODUCT_IMAGES) return;
    seen.add(clean);
    list.push(clean);
  };
  if (Array.isArray(product.images)) {
    product.images.forEach(pushUnique);
  }
  if (product.img) {
    pushUnique(product.img);
  }
  return list;
}

interface ProductPhotoCarouselProps {
  images: string[];
  alt: string;
  scaleClass?: string;
  autoPlayMs?: number;
  staggerIndex?: number;
  showDots?: boolean;
  showArrows?: boolean;
  showCounter?: boolean;
  dotsPositionClass?: string;
  slidePaddingClass?: string;
  imageClassName?: string;
  className?: string;
  onClickImage?: (index: number) => void;
  activeIndex?: number;
  onActiveIndexChange?: (idx: number) => void;
  enableFullPreview?: boolean;
  previewActionLabel?: string;
  onPreviewAction?: () => void;
}

export function ProductPhotoCarousel({
  images,
  alt,
  scaleClass = 'w-full h-full object-contain',
  autoPlayMs = 2800,
  staggerIndex = 0,
  showDots = true,
  showArrows = false,
  showCounter = false,
  dotsPositionClass = 'bottom-1.5',
  slidePaddingClass = '',
  imageClassName = 'rounded-sm',
  className = '',
  onClickImage,
  activeIndex: controlledIndex,
  onActiveIndexChange,
  enableFullPreview = true,
  previewActionLabel,
  onPreviewAction,
}: ProductPhotoCarouselProps) {
  const slides = images.slice(0, MAX_PRODUCT_IMAGES).filter(Boolean);
  const count = slides.length;
  const [internalIndex, setInternalIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const isControlled = typeof controlledIndex === 'number';
  const activeIndex = isControlled
    ? Math.max(0, Math.min(controlledIndex, Math.max(0, count - 1)))
    : internalIndex;

  const setSlide = (nextOrFn: number | ((prev: number) => number)) => {
    const resolved = typeof nextOrFn === 'function' ? nextOrFn(activeIndex) : nextOrFn;
    const bounded = count > 0 ? ((resolved % count) + count) % count : 0;
    if (!isControlled) setInternalIndex(bounded);
    onActiveIndexChange?.(bounded);
  };

  useEffect(() => {
    if (!isControlled && internalIndex >= count) setInternalIndex(0);
  }, [isControlled, internalIndex, count]);

  useEffect(() => {
    if (count <= 1 || paused || autoPlayMs <= 0) return;
    let intervalId: number | null = null;
    const delayMs = Math.max(0, (staggerIndex % 5) * 450);
    const startTimer = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        if (isControlled) {
          onActiveIndexChange?.((activeIndex + 1) % count);
        } else {
          setInternalIndex((prev) => (prev + 1) % count);
        }
      }, autoPlayMs);
    }, delayMs);
    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [count, paused, autoPlayMs, staggerIndex, isControlled, activeIndex, onActiveIndexChange]);

  if (count === 0) {
    return null;
  }

  const handleImageClick = (e: React.MouseEvent) => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      e.stopPropagation();
      return;
    }
    if (onClickImage) {
      e.stopPropagation();
      onClickImage(activeIndex);
      return;
    }
    if (enableFullPreview) {
      e.stopPropagation();
      setLightboxOpen(true);
    }
  };

  if (count === 1) {
    return (
      <>
        <div
          className={`relative w-full h-full flex items-center justify-center overflow-hidden ${
            enableFullPreview || onClickImage ? 'cursor-zoom-in' : ''
          } ${slidePaddingClass} ${className}`}
          onClick={handleImageClick}
        >
          <AtelierImage
            src={slides[0]}
            alt={alt}
            className={`${scaleClass} ${imageClassName}`}
          />
        </div>
        {enableFullPreview && !onClickImage && (
          <ProductPhotoLightbox
            open={lightboxOpen}
            images={slides}
            initialIndex={0}
            title={alt}
            actionLabel={previewActionLabel}
            onAction={onPreviewAction}
            onClose={() => setLightboxOpen(false)}
          />
        )}
      </>
    );
  }

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSlide((prev) => (prev - 1 + count) % count);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSlide((prev) => (prev + 1) % count);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    didSwipeRef.current = false;
    setPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    setPaused(false);
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;
    if (Math.abs(delta) > 36) {
      didSwipeRef.current = true;
      if (delta < 0) {
        setSlide((prev) => (prev + 1) % count);
      } else {
        setSlide((prev) => (prev - 1 + count) % count);
      }
    }
  };

  return (
    <>
      <div
        className={`relative w-full h-full overflow-hidden select-none ${
          enableFullPreview || onClickImage ? 'cursor-zoom-in' : ''
        } ${className}`}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={handleImageClick}
      >
      <div
        className="flex h-full w-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {slides.map((src, idx) => (
          <div
            key={`${idx}-${src.slice(0, 48)}`}
            className={`w-full h-full shrink-0 flex items-center justify-center ${slidePaddingClass}`}
          >
            <AtelierImage
              src={src}
              alt={`${alt} - foto ${idx + 1}`}
              className={`${scaleClass} ${imageClassName}`}
            />
          </div>
        ))}
      </div>

      {showArrows && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Foto sebelumnya"
            className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-light-surface/85 backdrop-blur-sm border border-light-outline-variant/60 text-light-on-surface flex items-center justify-center shadow hover:bg-light-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Foto berikutnya"
            className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-light-surface/85 backdrop-blur-sm border border-light-outline-variant/60 text-light-on-surface flex items-center justify-center shadow hover:bg-light-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </>
      )}

      {showCounter && (
        <span className="absolute bottom-3 left-3 z-10 px-2 py-0.5 rounded-full bg-black/55 text-white font-mono text-[10px] backdrop-blur-sm tabular-nums">
          {activeIndex + 1}/{count}
        </span>
      )}

      {showDots && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/35 backdrop-blur-sm ${dotsPositionClass}`}
        >
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Lihat foto ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setSlide(idx);
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}
    </div>
      {enableFullPreview && !onClickImage && (
        <ProductPhotoLightbox
          open={lightboxOpen}
          images={slides}
          initialIndex={activeIndex}
          title={alt}
          actionLabel={previewActionLabel}
          onAction={onPreviewAction}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}
