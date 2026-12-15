import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let capturedPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled =
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true);

const promptListeners = new Set<() => void>();

function notifyListeners() {
  promptListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber error
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedInstalled = true;
    capturedPrompt = null;
    notifyListeners();
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => capturedInstalled);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const syncState = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      if (standalone) {
        capturedInstalled = true;
      }
      setIsInstalled(capturedInstalled || standalone);
      setDeferredPrompt(capturedPrompt);
    };

    syncState();

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(userAgent) ||
      (navigator.platform === 'MacIntel' &&
        typeof navigator.maxTouchPoints === 'number' &&
        navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);
    setIsAndroid(/android/.test(userAgent));

    promptListeners.add(syncState);

    const media = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => syncState();
    media.addEventListener?.('change', handleDisplayChange);

    return () => {
      promptListeners.delete(syncState);
      media.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const install = async () => {
    const targetPrompt = deferredPrompt || capturedPrompt;
    if (!targetPrompt) return false;
    try {
      await targetPrompt.prompt();
      const { outcome } = await targetPrompt.userChoice;
      if (outcome === 'accepted') {
        capturedInstalled = true;
        capturedPrompt = null;
        setIsInstalled(true);
        setDeferredPrompt(null);
        notifyListeners();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}
