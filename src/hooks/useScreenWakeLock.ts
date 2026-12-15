import { useCallback, useEffect, useRef, useState } from 'react';

export type WakeLockStatus = 'inactive' | 'native' | 'fallback';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Keeps the device screen awake while active (e.g. turn-by-turn navigation).
 * Uses the standard Screen Wake Lock API with automatic visibility-change re-acquisition
 * and falls back cleanly on browsers/WebViews where WakeLock is restricted.
 */
export function useScreenWakeLock(active: boolean) {
  const [status, setStatus] = useState<WakeLockStatus>('inactive');
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const keepAliveTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const stopFallbackKeepAlive = useCallback(() => {
    if (keepAliveTimerRef.current !== null) {
      window.clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore close errors
      }
      audioCtxRef.current = null;
    }
  }, []);

  const releaseLock = useCallback(async () => {
    stopFallbackKeepAlive();
    const sentinel = sentinelRef.current;
    sentinelRef.current = null;
    if (sentinel) {
      try {
        await sentinel.release();
      } catch {
        // ignore release errors
      }
    }
    setStatus('inactive');
  }, [stopFallbackKeepAlive]);

  const startFallbackKeepAlive = useCallback(() => {
    setStatus('fallback');
    if (keepAliveTimerRef.current === null) {
      // Gentle heartbeat + zero-gain oscillator fallback for mobile WebViews lacking Screen Wake Lock
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && !audioCtxRef.current) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.00001;
          osc.frequency.value = 1;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          audioCtxRef.current = ctx;
        }
      } catch {
        // Autoplay/audio context restricted; periodic micro keep-alive still active
      }

      keepAliveTimerRef.current = window.setInterval(() => {
        if (!activeRef.current) return;
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => {});
        }
      }, 15000);
    }
  }, []);

  const requestLock = useCallback(async () => {
    if (typeof window === 'undefined' || !activeRef.current) return;

    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
      try {
        const existing = sentinelRef.current;
        if (existing && !existing.released) {
          setStatus('native');
          return;
        }
        const sentinel = await nav.wakeLock.request('screen');
        if (!activeRef.current) {
          void sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setStatus('native');

        const handleRelease = () => {
          sentinelRef.current = null;
          if (activeRef.current && document.visibilityState === 'visible') {
            void requestLock();
          } else if (!activeRef.current) {
            setStatus('inactive');
          }
        };
        sentinel.addEventListener?.('release', handleRelease);
        return;
      } catch {
        // Battery saver / iframe permission policy fallback
      }
    }

    startFallbackKeepAlive();
  }, [startFallbackKeepAlive]);

  useEffect(() => {
    if (!active) {
      void releaseLock();
      return;
    }

    void requestLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeRef.current) {
        void requestLock();
      }
    };

    const handleUserInteraction = () => {
      if (!activeRef.current) return;
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      if (!sentinelRef.current || sentinelRef.current.released) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);
    window.addEventListener('pageshow', handleVisibilityChange);
    window.addEventListener('pointerdown', handleUserInteraction, { passive: true });
    window.addEventListener('touchstart', handleUserInteraction, { passive: true });
    window.addEventListener('keydown', handleUserInteraction, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      window.removeEventListener('pageshow', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleUserInteraction);
      window.removeEventListener('touchstart', handleUserInteraction);
      window.removeEventListener('keydown', handleUserInteraction);
      void releaseLock();
    };
  }, [active, requestLock, releaseLock]);

  return {
    wakeLockStatus: status,
    isScreenAwake: status !== 'inactive',
    retryWakeLock: requestLock,
  };
}
