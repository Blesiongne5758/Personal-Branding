import React, { useEffect, useRef, useState } from 'react';

export interface AnimatedKpiCounterProps {
  /** Target numeric value to count toward */
  value: number;
  /** Optional formatter (e.g. formatRp, percent, locale string) */
  format?: (current: number) => string;
  /** Optional prefix rendered before the formatted number */
  prefix?: string;
  /** Optional suffix rendered after the formatted number */
  suffix?: string;
  /** Number of decimal places when no custom format function is passed */
  decimals?: number;
  /** Animation duration in milliseconds (default 950ms) */
  durationMs?: number;
  /** If true (default), viewport trigger animates once; subsequent value changes ease from previous value */
  once?: boolean;
  /** Extra classes applied to the wrapper span */
  className?: string;
}

function defaultFormat(val: number, decimals: number): string {
  if (decimals > 0) {
    return val.toLocaleString('id-ID', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return Math.round(val).toLocaleString('id-ID');
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AnimatedKpiCounter({
  value,
  format,
  prefix = '',
  suffix = '',
  decimals = 0,
  durationMs = 950,
  once = true,
  className = '',
}: AnimatedKpiCounterProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const hasEnteredRef = useRef(false);
  const currentDisplayedRef = useRef(prefersReducedMotion() ? safeTarget : 0);

  const [inView, setInView] = useState(false);
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? safeTarget : 0
  );

  // Observe when the KPI counter enters the viewport
  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (once) {
            observer.disconnect();
          }
        } else if (!once) {
          setInView(false);
          currentDisplayedRef.current = 0;
          setDisplayValue(0);
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -16px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [once]);

  // Smooth requestAnimationFrame count-up on reveal and smooth tween on subsequent updates
  useEffect(() => {
    if (!inView) return;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (prefersReducedMotion()) {
      currentDisplayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      hasEnteredRef.current = true;
      return;
    }

    const fromValue = hasEnteredRef.current ? currentDisplayedRef.current : 0;
    const delta = safeTarget - fromValue;
    hasEnteredRef.current = true;

    if (Math.abs(delta) < 0.001) {
      currentDisplayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const duration = Math.max(250, Math.min(2500, durationMs));
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / duration);
      // Smooth ease-out curve so numbers accelerate quickly and settle gracefully
      const eased = 1 - Math.pow(1 - progress, 3.2);
      const next = fromValue + delta * eased;
      currentDisplayedRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        currentDisplayedRef.current = safeTarget;
        setDisplayValue(safeTarget);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [inView, safeTarget, durationMs]);

  const roundedForFormat =
    decimals > 0 ? Number(displayValue.toFixed(decimals)) : Math.round(displayValue);
  const formatted = format
    ? format(roundedForFormat)
    : defaultFormat(displayValue, decimals);

  return (
    <span
      ref={spanRef}
      className={`tabular-nums inline-block ${className}`.trim()}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
