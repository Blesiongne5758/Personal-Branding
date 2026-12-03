import React, { useEffect, useState } from 'react';
import { DesktopTopNav } from './components/DesktopTopNav';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { AuthProvider } from './context/AuthContext';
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
import { KeranjangScreen } from './screens/KeranjangScreen';
import { KolomKomentarScreen } from './screens/KolomKomentarScreen';
import { LoginAdminScreen } from './screens/LoginAdminScreen';
import { MyAiAssistantScreen } from './screens/MyAiAssistantScreen';
import { MyTripScreen } from './screens/MyTripScreen';
import { PemesananJastipScreen } from './screens/PemesananJastipScreen';
import { PrelovedScreen } from './screens/PrelovedScreen';

function AtelierStage() {
  const { screen, navigate, isAdminAuthed, toastMessage, aiSettings } = useAtelier();
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const showDesktopTopNav = screen !== 'admin' && screen !== 'login-admin';
  const showFloatingAi =
    aiSettings.enabled &&
    aiSettings.showFloatingLauncher &&
    screen !== 'ai-assistant' &&
    screen !== '3d-showroom' &&
    screen !== 'admin' &&
    screen !== 'login-admin';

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
      case 'komentar':
        return <KolomKomentarScreen />;
      case 'hiburan':
        return <HiburanScreen />;
      case '3d-showroom':
        return <Atelier3DScreen />;
      case 'ai-assistant':
        return <MyAiAssistantScreen />;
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

        {showFloatingAi && (
          <button
            type="button"
            onClick={() => navigate('ai-assistant')}
            aria-label={`Buka ${aiSettings.assistantName}`}
            className="hidden md:inline-flex fixed bottom-6 right-6 z-30 items-center gap-2 px-4 py-2.5 rounded-full bg-glass-surface/95 text-on-glass-surface border border-champagne-cream/70 shadow-2xl backdrop-blur-md hover:bg-light-primary-container transition-all hover:scale-[1.02]"
          >
            <span
              className="material-symbols-outlined material-symbols-filled text-[18px] text-champagne-cream"
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="font-body text-label-lg">{aiSettings.assistantName}</span>
          </button>
        )}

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
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AtelierProvider>
        <AtelierStage />
      </AtelierProvider>
    </AuthProvider>
  );
}
