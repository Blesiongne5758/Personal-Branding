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
  const suppressResetTimerRef = useRef<number | null>(null);
  const isPointerDownRef = useRef(false);
  const startCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const onLongPressRef = useRef(onLongPress);
  const onHoldWarmupRef = useRef(onHoldWarmup);

  useEffect(() => {
    onLongPressRef.current = onLongPress;
  }, [onLongPress]);

  useEffect(() => {
    onHoldWarmupRef.current = onHoldWarmup;
  }, [onHoldWarmup]);

  const scheduleSuppressReset = useCallback((delayMs = 450) => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
    }
    suppressResetTimerRef.current = window.setTimeout(() => {
      suppressResetTimerRef.current = null;
      if (!isPointerDownRef.current) {
        suppressNextClickRef.current = false;
      }
    }, delayMs);
  }, []);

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
    const handleWindowBlur = () => {
      isPointerDownRef.current = false;
      clearTimers();
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      clearTimers();
    };
  }, [clearTimers]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      clearTimers();
      isPointerDownRef.current = true;
      startCoordsRef.current = { x: e.clientX, y: e.clientY };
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
        if (!isPointerDownRef.current) {
          scheduleSuppressReset(450);
        }
      }, durationMs);
    },
    [clearTimers, disabled, durationMs, scheduleSuppressReset]
  );

  const handlePointerUp = useCallback(() => {
    isPointerDownRef.current = false;
    if (!suppressNextClickRef.current) {
      unlockBrowserSpeech();
    } else {
      scheduleSuppressReset(450);
    }
    clearTimers();
  }, [clearTimers, scheduleSuppressReset]);

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent) => {
      // On touchscreens and styluses a tiny 1px drift can fire pointerleave prematurely during a 3s hold
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
      isPointerDownRef.current = false;
      if (suppressNextClickRef.current) {
        scheduleSuppressReset(450);
      }
      clearTimers();
    },
    [clearTimers, scheduleSuppressReset]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isPointerDownRef.current || !startCoordsRef.current) return;
      const dx = e.clientX - startCoordsRef.current.x;
      const dy = e.clientY - startCoordsRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        isPointerDownRef.current = false;
        startCoordsRef.current = null;
        clearTimers();
      }
    },
    [clearTimers]
  );

  const handlePointerCancel = useCallback(() => {
    isPointerDownRef.current = false;
    startCoordsRef.current = null;
    if (suppressNextClickRef.current) {
      scheduleSuppressReset(450);
    }
    clearTimers();
  }, [clearTimers, scheduleSuppressReset]);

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
        if (suppressResetTimerRef.current !== null) {
          window.clearTimeout(suppressResetTimerRef.current);
          suppressResetTimerRef.current = null;
        }
        return;
      }
      normalAction();
    },
    []
  );

  return {
    isHolding,
    holdProgress,
    cancel: clearTimers,
    wrapClick,
    bind: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerLeave: handlePointerLeave,
      onPointerCancel: handlePointerCancel,
      onContextMenu: handleContextMenu,
    },
  };
}
