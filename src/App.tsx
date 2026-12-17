import React, { Suspense, lazy, useEffect, useState } from 'react';
import { DesktopTopNav } from './components/DesktopTopNav';
import { HolidayAnimationOverlay } from './components/HolidayAnimationOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SilhouetteLoader } from './components/SilhouetteLoader';
import { StylistStandbyController } from './components/StylistStandbyController';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { useLongPressStandby } from './hooks/useLongPressStandby';
import { useScreenWakeLock } from './hooks/useScreenWakeLock';
import { HomeShowcaseScreen } from './screens/HomeShowcaseScreen';
import { buildStandbyGreetingText, prefetchBalqisTts } from './utils/stylistSpeech';

const Atelier3DScreen = lazy(() =>
  import('./screens/Atelier3DScreen').then((m) => ({ default: m.Atelier3DScreen }))
);
const DaftarPemesanScreen = lazy(() =>
  import('./screens/DaftarPemesanScreen').then((m) => ({ default: m.DaftarPemesanScreen }))
);
const DasborAdminScreen = lazy(() =>
  import('./screens/DasborAdminScreen').then((m) => ({ default: m.DasborAdminScreen }))
);
const DetailProdukScreen = lazy(() =>
  import('./screens/DetailProdukScreen').then((m) => ({ default: m.DetailProdukScreen }))
);
const DownloadApkScreen = lazy(() =>
  import('./screens/DownloadApkScreen').then((m) => ({ default: m.DownloadApkScreen }))
);
const EtalaseScreen = lazy(() =>
  import('./screens/EtalaseScreen').then((m) => ({ default: m.EtalaseScreen }))
);
const HalamanBookingScreen = lazy(() =>
  import('./screens/HalamanBookingScreen').then((m) => ({ default: m.HalamanBookingScreen }))
);
const HiburanScreen = lazy(() =>
  import('./screens/HiburanScreen').then((m) => ({ default: m.HiburanScreen }))
);
const InfoDataPemesanScreen = lazy(() =>
  import('./screens/InfoDataPemesanScreen').then((m) => ({ default: m.InfoDataPemesanScreen }))
);
const KalenderScreen = lazy(() =>
  import('./screens/KalenderScreen').then((m) => ({ default: m.KalenderScreen }))
);
const KeranjangScreen = lazy(() =>
  import('./screens/KeranjangScreen').then((m) => ({ default: m.KeranjangScreen }))
);
const KolomKomentarScreen = lazy(() =>
  import('./screens/KolomKomentarScreen').then((m) => ({ default: m.KolomKomentarScreen }))
);
const LiveStreamingScreen = lazy(() =>
  import('./screens/LiveStreamingScreen').then((m) => ({ default: m.LiveStreamingScreen }))
);
const LoginAdminScreen = lazy(() =>
  import('./screens/LoginAdminScreen').then((m) => ({ default: m.LoginAdminScreen }))
);
const MapNavScreen = lazy(() =>
  import('./screens/MapNavScreen').then((m) => ({ default: m.MapNavScreen }))
);
const MyAiAssistantScreen = lazy(() =>
  import('./screens/MyAiAssistantScreen').then((m) => ({ default: m.MyAiAssistantScreen }))
);
const MyDiaryScreen = lazy(() =>
  import('./screens/MyDiaryScreen').then((m) => ({ default: m.MyDiaryScreen }))
);
const MyTripScreen = lazy(() =>
  import('./screens/MyTripScreen').then((m) => ({ default: m.MyTripScreen }))
);
const PemesananJastipScreen = lazy(() =>
  import('./screens/PemesananJastipScreen').then((m) => ({ default: m.PemesananJastipScreen }))
);
const PostTripMapScreen = lazy(() =>
  import('./screens/PostTripMapScreen').then((m) => ({ default: m.PostTripMapScreen }))
);
const PrelovedScreen = lazy(() =>
  import('./screens/PrelovedScreen').then((m) => ({ default: m.PrelovedScreen }))
);
const TermsNoticeModal = lazy(() =>
  import('./components/TermsNoticeModal').then((m) => ({ default: m.TermsNoticeModal }))
);

function ScreenLoadingFallback() {
  return (
    <div className="w-full min-h-[65vh] flex items-center justify-center bg-light-surface text-light-on-surface">
      <SilhouetteLoader label="Menyiapkan halaman..." />
    </div>
  );
}

const TERMS_NOTICE_SESSION_KEY = 'bunawan_terms_notice_ack_v1';
const TERMS_ELIGIBLE_SCREENS = new Set(['etalase', 'detail', 'jastip', 'mytrip', 'post-trip', 'preloved']);

function readTermsAck(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(TERMS_NOTICE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function GlobalBalqisStandbyLauncher() {
  const {
    screen,
    navigate,
    aiSettings,
    aiStandbyActive,
    toggleAiStandby,
  } = useAtelier();

  const hold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onHoldWarmup: () => {
      if (!aiStandbyActive) {
        prefetchBalqisTts({
          text: buildStandbyGreetingText(aiSettings.assistantName),
          voiceName: 'Zephyr',
        });
      }
    },
    onLongPress: toggleAiStandby,
  });

  if (!aiSettings.enabled || aiStandbyActive || screen === 'ai-assistant') {
    return null;
  }

  const isAdminRoute = screen === 'admin' || screen === 'login-admin';
  const isMobileNoNavRoute = screen === '3d-showroom' || screen === 'map-nav';
  if (!isAdminRoute && !isMobileNoNavRoute) {
    return null;
  }

  const holdStepWidthClass =
    hold.holdProgress >= 85
      ? 'w-full'
      : hold.holdProgress >= 60
        ? 'w-3/4'
        : hold.holdProgress >= 35
          ? 'w-1/2'
          : hold.holdProgress > 0
            ? 'w-1/4'
            : 'w-0';

  return (
    <div
      className={`fixed z-40 pointer-events-auto ${
        isAdminRoute
          ? 'bottom-4 right-4'
          : screen === 'map-nav'
            ? 'md:hidden bottom-4 left-3'
            : 'md:hidden bottom-4 right-3'
      }`}
    >
      <button
        type="button"
        {...hold.bind}
        onClick={hold.wrapClick(() => navigate('ai-assistant'))}
        aria-label={`Buka ${aiSettings.assistantName} atau tahan 3 detik untuk mode Standby Suara`}
        title="Ketuk: Buka My AI · Tahan 3 detik: Standby Suara Balqis"
        className={`relative overflow-visible select-none touch-none inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border backdrop-blur-lg shadow-2xl transition-all duration-300 active:scale-95 ${
          hold.isHolding
            ? 'bg-pink-600/95 border-pink-300 text-white atelier-pink-neon-hold'
            : 'bg-glass-surface/92 border-pink-400/55 text-champagne-cream hover:border-pink-300'
        }`}
      >
        <span
          className={`material-symbols-outlined text-[16px] ${
            hold.isHolding ? 'text-white' : 'text-pink-300'
          }`}
          aria-hidden="true"
        >
          auto_awesome
        </span>
        <span className="font-body text-label-sm font-semibold whitespace-nowrap">
          {hold.isHolding
            ? `Tahan (${Math.ceil((100 - hold.holdProgress) / 33)}s)`
            : 'My AI · 3s'}
        </span>
        {hold.isHolding && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 inset-x-2 h-1 rounded-full bg-white/30 overflow-hidden"
          >
            <span className={`block h-full bg-pink-300 transition-all duration-75 ${holdStepWidthClass}`} />
          </span>
        )}
      </button>
    </div>
  );
}

function AtelierStage() {
  const { screen, isAdminAuthed, toastMessage, aiStandbyActive, aiStandbySpeaking } = useAtelier();
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [hasAckedTerms, setHasAckedTerms] = useState<boolean>(readTermsAck);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const shouldKeepScreenAwake =
    aiStandbyActive ||
    aiStandbySpeaking ||
    screen === 'ai-assistant' ||
    screen === 'hiburan' ||
    screen === 'live-streaming';
  useScreenWakeLock(shouldKeepScreenAwake);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const isMobileViewport = () =>
      window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches;

    const handleGesture = (e: Event) => {
      if (isMobileViewport()) {
        e.preventDefault();
      }
    };

    const handleMultiTouch = (e: TouchEvent) => {
      if (!isMobileViewport() || e.touches.length <= 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.leaflet-container')) return;
      e.preventDefault();
    };

    const handleCtrlWheel = (e: WheelEvent) => {
      if (!isMobileViewport() || !e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.leaflet-container')) return;
      e.preventDefault();
    };

    document.addEventListener('gesturestart', handleGesture, { passive: false });
    document.addEventListener('gesturechange', handleGesture, { passive: false });
    document.addEventListener('gestureend', handleGesture, { passive: false });
    document.addEventListener('touchstart', handleMultiTouch, { passive: false });
    document.addEventListener('touchmove', handleMultiTouch, { passive: false });
    window.addEventListener('wheel', handleCtrlWheel, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', handleGesture);
      document.removeEventListener('gesturechange', handleGesture);
      document.removeEventListener('gestureend', handleGesture);
      document.removeEventListener('touchstart', handleMultiTouch);
      document.removeEventListener('touchmove', handleMultiTouch);
      window.removeEventListener('wheel', handleCtrlWheel);
    };
  }, []);

  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el || typeof el.closest !== 'function') return false;
      return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!hasAckedTerms && TERMS_ELIGIBLE_SCREENS.has(screen)) {
      setShowTermsModal(true);
    }
  }, [screen, hasAckedTerms]);

  const handleAcknowledgeTerms = () => {
    setHasAckedTerms(true);
    setShowTermsModal(false);
    try {
      sessionStorage.setItem(TERMS_NOTICE_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const showDesktopTopNav = screen !== 'admin' && screen !== 'login-admin';

  const renderScreen = () => {
    switch (screen) {
      case 'home':
        return <HomeShowcaseScreen />;
      case 'etalase':
        return <EtalaseScreen />;
      case 'detail':
        return <DetailProdukScreen />;
      case 'preloved':
        return <PrelovedScreen />;
      case 'cart':
        return <KeranjangScreen />;
      case 'checkout':
        return <InfoDataPemesanScreen />;
      case 'pemesan':
        return <DaftarPemesanScreen />;
      case 'booking':
        return <HalamanBookingScreen />;
      case 'jastip':
        return <PemesananJastipScreen />;
      case 'mytrip':
        return <MyTripScreen />;
      case 'post-trip':
        return <PostTripMapScreen />;
      case 'map-nav':
        return <MapNavScreen />;
      case 'komentar':
        return <KolomKomentarScreen />;
      case 'hiburan':
        return <HiburanScreen />;
      case 'live-streaming':
        return <LiveStreamingScreen />;
      case '3d-showroom':
        return <Atelier3DScreen />;
      case 'ai-assistant':
        return <MyAiAssistantScreen />;
      case 'my-diary':
        return <MyDiaryScreen />;
      case 'kalender':
        return <KalenderScreen />;
      case 'download-apk':
        return <DownloadApkScreen />;
      case 'login-admin':
        return <LoginAdminScreen />;
      case 'admin':
        return isAdminAuthed ? <DasborAdminScreen /> : <LoginAdminScreen />;
      default:
        return <HomeShowcaseScreen />;
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-surface">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="relative w-full min-h-screen flex flex-col overflow-x-clip">
        {showDesktopTopNav && <DesktopTopNav />}
        <div className="flex-1 w-full">
          <Suspense fallback={<ScreenLoadingFallback />}>{renderScreen()}</Suspense>
        </div>

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-4 md:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-md pointer-events-none flex justify-center"
          >
            <div className="px-4 py-2 rounded-full bg-glass-surface/95 text-on-glass-surface border border-royal-glow/40 shadow-xl backdrop-blur-md font-body text-label-sm flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-champagne-cream" aria-hidden="true">
                auto_awesome
              </span>
              <span className="truncate">{toastMessage}</span>
            </div>
          </div>
        )}

        {aiStandbyActive && <StylistStandbyController />}
        <GlobalBalqisStandbyLauncher />
        <HolidayAnimationOverlay />
        <OfflineIndicator />
        {showTermsModal && (
          <Suspense fallback={null}>
            <TermsNoticeModal open={showTermsModal} onAcknowledge={handleAcknowledgeTerms} />
          </Suspense>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AtelierProvider>
      <AtelierStage />
    </AtelierProvider>
  );
}
