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

// Shared reference-counted global wake-lock coordinator so multiple hooks
// (e.g., App-wide Balqis Standby + MapNavScreen navigation) never cancel each other.
const activeHolders = new Set<symbol>();
const statusSubscribers = new Set<(status: WakeLockStatus) => void>();

let globalStatus: WakeLockStatus = 'inactive';
let globalSentinel: WakeLockSentinelLike | null = null;
let globalWatchdogTimer: number | null = null;
let globalAudioCtx: AudioContext | null = null;
let globalSilentVideoEl: HTMLVideoElement | null = null;
let globalListenersAttached = false;

function notifyStatus(next: WakeLockStatus) {
  if (globalStatus === next) return;
  globalStatus = next;
  statusSubscribers.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

function stopSilentVideoFallback() {
  if (!globalSilentVideoEl) return;
  try {
    globalSilentVideoEl.pause();
    const stream = globalSilentVideoEl.srcObject as MediaStream | null;
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    globalSilentVideoEl.srcObject = null;
  } catch {
    // ignore cleanup errors
  }
}

function ensureSilentVideoFallback(onlyPrime = false): boolean {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') return false;
  try {
    if (!globalSilentVideoEl) {
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.style.position = 'fixed';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0.001';
      video.style.pointerEvents = 'none';
      video.style.bottom = '0';
      video.style.right = '0';
      video.style.zIndex = '-1';
      document.body?.appendChild(video);
      globalSilentVideoEl = video;
    }

    if (!globalSilentVideoEl.srcObject) {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        ctx2d.fillStyle = '#000000';
        ctx2d.fillRect(0, 0, 2, 2);
      }
      const capturable = canvas as HTMLCanvasElement & {
        captureStream?: (frameRate?: number) => MediaStream;
        mozCaptureStream?: (frameRate?: number) => MediaStream;
      };
      const stream =
        typeof capturable.captureStream === 'function'
          ? capturable.captureStream(1)
          : typeof capturable.mozCaptureStream === 'function'
            ? capturable.mozCaptureStream(1)
            : null;
      if (stream) {
        globalSilentVideoEl.srcObject = stream;
      }
    }

    if (globalSilentVideoEl.srcObject) {
      const playPromise = globalSilentVideoEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            if (onlyPrime && activeHolders.size === 0) {
              globalSilentVideoEl?.pause();
            }
          })
          .catch(() => {});
      }
      return true;
    }
  } catch {
    // ignore media fallback errors
  }
  return false;
}

/**
 * Primes the silent screen wake-lock fallback synchronously inside a user pointer gesture
 * so iOS Safari, Android Chrome, and installed PWAs allow keep-awake playback without
 * autoplay blocking when Balqis Standby activates after a 3-second hold.
 */
export function primeScreenWakeLockMedia(): void {
  if (typeof window === 'undefined') return;
  ensureSilentVideoFallback(activeHolders.size === 0);
}

function stopFallbackKeepAlive() {
  if (globalWatchdogTimer !== null) {
    window.clearInterval(globalWatchdogTimer);
    globalWatchdogTimer = null;
  }
  stopSilentVideoFallback();
  if (globalAudioCtx) {
    try {
      void globalAudioCtx.close();
    } catch {
      // ignore close errors
    }
    globalAudioCtx = null;
  }
}

function startFallbackKeepAlive() {
  if (activeHolders.size === 0) return;
  ensureSilentVideoFallback(false);

  if (!globalAudioCtx) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.00001;
        osc.frequency.value = 1;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        globalAudioCtx = ctx;
      }
    } catch {
      // Autoplay/audio context restricted; silent video + watchdog remain active
    }
  }

  if (!globalSentinel || globalSentinel.released) {
    notifyStatus('fallback');
  }
}

async function acquireGlobalWakeLock(): Promise<void> {
  if (typeof window === 'undefined' || activeHolders.size === 0) return;

  const nav = navigator as unknown as NavigatorWithWakeLock;
  if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
    try {
      if (globalSentinel && !globalSentinel.released) {
        notifyStatus('native');
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      if (activeHolders.size === 0) {
        void sentinel.release().catch(() => {});
        return;
      }
      globalSentinel = sentinel;
      notifyStatus('native');

      sentinel.addEventListener?.('release', () => {
        globalSentinel = null;
        if (activeHolders.size > 0 && document.visibilityState === 'visible') {
          void acquireGlobalWakeLock();
        } else if (activeHolders.size === 0) {
          notifyStatus('inactive');
        }
      });
      return;
    } catch {
      // Battery saver or iframe permission policy blocks navigator.wakeLock; fall back cleanly
    }
  }

  startFallbackKeepAlive();
}

function ensureGlobalWatchdogAndListeners() {
  if (typeof window === 'undefined') return;

  if (globalWatchdogTimer === null) {
    globalWatchdogTimer = window.setInterval(() => {
      if (activeHolders.size === 0) return;
      if (document.visibilityState === 'visible') {
        if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
          void globalAudioCtx.resume().catch(() => {});
        }
        if (globalSilentVideoEl && globalSilentVideoEl.srcObject && globalSilentVideoEl.paused) {
          void globalSilentVideoEl.play().catch(() => {});
        }
        if (!globalSentinel || globalSentinel.released) {
          void acquireGlobalWakeLock();
        }
      }
    }, 15000);
  }

  if (globalListenersAttached) return;
  globalListenersAttached = true;

  const handleVisibility = () => {
    if (document.visibilityState === 'visible' && activeHolders.size > 0) {
      void acquireGlobalWakeLock();
    }
  };

  const handleUserInteraction = () => {
    if (activeHolders.size === 0) return;
    if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
      void globalAudioCtx.resume().catch(() => {});
    }
    if (globalSilentVideoEl && globalSilentVideoEl.paused && globalSilentVideoEl.srcObject) {
      void globalSilentVideoEl.play().catch(() => {});
    }
    if (!globalSentinel || globalSentinel.released) {
      void acquireGlobalWakeLock();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('focus', handleVisibility);
  window.addEventListener('pageshow', handleVisibility);
  window.addEventListener('pointerdown', handleUserInteraction, { passive: true });
  window.addEventListener('touchstart', handleUserInteraction, { passive: true });
  window.addEventListener('keydown', handleUserInteraction, { passive: true });
}

async function releaseGlobalWakeLockIfUnused(): Promise<void> {
  if (activeHolders.size > 0) return;
  stopFallbackKeepAlive();
  const sentinel = globalSentinel;
  globalSentinel = null;
  if (sentinel) {
    try {
      await sentinel.release();
    } catch {
      // ignore release errors
    }
  }
  notifyStatus('inactive');
}

/**
 * Keeps the device screen awake while `active` is true (e.g. Balqis Standby, Live Voice, Hiburan, Navigation).
 * Reference-counted globally so overlapping screens/controllers never prematurely turn off wake lock.
 */
export function useScreenWakeLock(active: boolean) {
  const [status, setStatus] = useState<WakeLockStatus>(() => (active ? globalStatus : 'inactive'));
  const holderTokenRef = useRef<symbol | null>(null);
  if (!holderTokenRef.current) {
    holderTokenRef.current = Symbol('wake-lock-holder');
  }

  useEffect(() => {
    const onStatus = (next: WakeLockStatus) => {
      setStatus(next);
    };
    statusSubscribers.add(onStatus);
    return () => {
      statusSubscribers.delete(onStatus);
    };
  }, []);

  useEffect(() => {
    const token = holderTokenRef.current!;
    if (!active) {
      activeHolders.delete(token);
      void releaseGlobalWakeLockIfUnused();
      setStatus(activeHolders.size > 0 ? globalStatus : 'inactive');
      return;
    }

    activeHolders.add(token);
    ensureGlobalWatchdogAndListeners();
    void acquireGlobalWakeLock();

    return () => {
      activeHolders.delete(token);
      void releaseGlobalWakeLockIfUnused();
    };
  }, [active]);

  const retryWakeLock = useCallback(async () => {
    if (!active) return;
    ensureSilentVideoFallback(false);
    await acquireGlobalWakeLock();
  }, [active]);

  return {
    wakeLockStatus: active ? status : 'inactive',
    isScreenAwake: active && status !== 'inactive',
    retryWakeLock,
  };
}
