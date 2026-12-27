import { useCallback, useEffect, useRef, useState } from 'react';
import { unlockBrowserSpeech } from '../utils/stylistSpeech';

interface UseLongPressStandbyOptions {
  durationMs?: number;
  disabled?: boolean;
  onLongPress: () => void;
  onHoldWarmup?: () => void;
}

export function useLongPressStandby({
  durationMs = 3000,
  disabled = false,
  onLongPress,
  onHoldWarmup,
}: UseLongPressStandbyOptions) {
  const [isHolding, setIsHolding] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);

  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const warmupTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const suppressNextClickRef = useRef(false);
  const onLongPressRef = useRef(onLongPress);
  const onHoldWarmupRef = useRef(onHoldWarmup);

  useEffect(() => {
    onLongPressRef.current = onLongPress;
  }, [onLongPress]);

  useEffect(() => {
    onHoldWarmupRef.current = onHoldWarmup;
  }, [onHoldWarmup]);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (warmupTimerRef.current !== null) {
      window.clearTimeout(warmupTimerRef.current);
      warmupTimerRef.current = null;
    }
    setIsHolding(false);
    setHoldProgress(0);
  }, []);

  useEffect(() => {
    const handleWindowBlur = () => clearTimers();
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      clearTimers();
    };
  }, [clearTimers]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      clearTimers();
      suppressNextClickRef.current = false;
      startTimeRef.current = Date.now();
      unlockBrowserSpeech();

      revealTimerRef.current = window.setTimeout(() => {
        setIsHolding(true);
      }, 100);

      warmupTimerRef.current = window.setTimeout(() => {
        try {
          onHoldWarmupRef.current?.();
        } catch {
          // ignore warmup errors
        }
      }, 380);

      intervalRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startTimeRef.current;
        const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
        setHoldProgress(pct);
      }, 50);

      timerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = true;
        clearTimers();
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(60);
          }
        } catch {
          // ignore vibration unsupported
        }
        onLongPressRef.current();
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 400);
      }, durationMs);
    },
    [clearTimers, disabled, durationMs]
  );

  const handlePointerUp = useCallback(() => {
    if (!suppressNextClickRef.current) {
      unlockBrowserSpeech();
    }
    clearTimers();
  }, [clearTimers]);

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent) => {
      // On touchscreens and styluses a tiny 1px drift can fire pointerleave prematurely during a 3s hold
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
      clearTimers();
    },
    [clearTimers]
  );

  const handlePointerCancel = useCallback(() => {
    clearTimers();
  }, [clearTimers]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (isHolding || suppressNextClickRef.current) {
        e.preventDefault();
      }
    },
    [isHolding]
  );

  const wrapClick = useCallback(
    (normalAction: () => void) => () => {
      unlockBrowserSpeech();
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      normalAction();
    },
    []
  );

  return {
    isHolding,
    holdProgress,
    wrapClick,
    bind: {
      onPointerDown: handlePointerDown,
      onPointerUp: handlePointerUp,
      onPointerLeave: handlePointerLeave,
      onPointerCancel: handlePointerCancel,
      onContextMenu: handleContextMenu,
    },
  };
}
