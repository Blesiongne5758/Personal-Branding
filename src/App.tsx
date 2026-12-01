import React from 'react';
import { DesktopTopNav } from './components/DesktopTopNav';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { DaftarPemesanScreen } from './screens/DaftarPemesanScreen';
import { DasborAdminScreen } from './screens/DasborAdminScreen';
import { DetailProdukScreen } from './screens/DetailProdukScreen';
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
  const showDesktopTopNav = screen !== 'admin' && screen !== 'login-admin';
  const showFloatingAi =
    aiSettings.enabled &&
    aiSettings.showFloatingLauncher &&
    screen !== 'ai-assistant' &&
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
      case 'ai-assistant':
        return <MyAiAssistantScreen />;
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
    <AtelierProvider>
      <AtelierStage />
    </AtelierProvider>
  );
}
