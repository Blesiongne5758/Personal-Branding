import React, { useEffect, useState } from 'react';
import { DesktopTopNav } from './components/DesktopTopNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StylistStandbyController } from './components/StylistStandbyController';
import { TermsNoticeModal } from './components/TermsNoticeModal';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { Atelier3DScreen } from './screens/Atelier3DScreen';
import { DaftarPemesanScreen } from './screens/DaftarPemesanScreen';
import { DasborAdminScreen } from './screens/DasborAdminScreen';
import { DetailProdukScreen } from './screens/DetailProdukScreen';
import { DownloadApkScreen } from './screens/DownloadApkScreen';
import { EtalaseScreen } from './screens/EtalaseScreen';
import { HalamanBookingScreen } from './screens/HalamanBookingScreen';
import { HiburanScreen } from './screens/HiburanScreen';
import { HomeShowcaseScreen } from './screens/HomeShowcaseScreen';
import { InfoDataPemesanScreen } from './screens/InfoDataPemesanScreen';
import { KalenderScreen } from './screens/KalenderScreen';
import { KeranjangScreen } from './screens/KeranjangScreen';
import { KolomKomentarScreen } from './screens/KolomKomentarScreen';
import { LoginAdminScreen } from './screens/LoginAdminScreen';
import { MyAiAssistantScreen } from './screens/MyAiAssistantScreen';
import { MyDiaryScreen } from './screens/MyDiaryScreen';
import { MyTripScreen } from './screens/MyTripScreen';
import { PemesananJastipScreen } from './screens/PemesananJastipScreen';
import { PostTripMapScreen } from './screens/PostTripMapScreen';
import { PrelovedScreen } from './screens/PrelovedScreen';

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

function AtelierStage() {
  const { screen, isAdminAuthed, toastMessage } = useAtelier();
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [hasAckedTerms, setHasAckedTerms] = useState<boolean>(readTermsAck);
  const [showTermsModal, setShowTermsModal] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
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
      case 'komentar':
        return <KolomKomentarScreen />;
      case 'hiburan':
        return <HiburanScreen />;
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
        <div className="flex-1 w-full">{renderScreen()}</div>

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

        <StylistStandbyController />
        <OfflineIndicator />
        <TermsNoticeModal open={showTermsModal} onAcknowledge={handleAcknowledgeTerms} />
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
