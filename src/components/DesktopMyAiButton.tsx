import React from 'react';
import { useAtelier } from '../context/AtelierContext';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
import { buildStandbyGreetingText, prefetchBalqisTts } from '../utils/stylistSpeech';

/**
 * Floating desktop/tablet My AI launcher moved out of DesktopTopNav.
 * Tap to open My AI chat; press and hold 3 seconds to toggle Balqis always-standby voice.
 */
export function DesktopMyAiButton() {
  const {
    screen,
    navigate,
    aiSettings,
    aiStandbyActive,
    aiStandbySpeaking,
    toggleAiStandby,
  } = useAtelier();

  const myAiHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onHoldWarmup: () => {
      if (!aiStandbyActive) {
        prefetchBalqisTts({
          text: buildStandbyGreetingText(aiSettings.assistantName),
          voiceName: aiSettings.voiceName || 'Zephyr',
        });
      }
    },
    onLongPress: toggleAiStandby,
  });

  const holdStepWidthClass =
    myAiHold.holdProgress >= 85
      ? 'w-full'
      : myAiHold.holdProgress >= 60
        ? 'w-3/4'
        : myAiHold.holdProgress >= 35
          ? 'w-1/2'
          : myAiHold.holdProgress > 0
            ? 'w-1/4'
            : 'w-0';

  if (
    !aiSettings.enabled ||
    screen === 'admin' ||
    screen === 'login-admin' ||
    screen === 'ai-assistant'
  ) {
    return null;
  }

  const isHome = screen === 'home';

  return (
    <button
      type="button"
      {...myAiHold.bind}
      onClick={myAiHold.wrapClick(() => navigate('ai-assistant'))}
      aria-label={`${aiSettings.assistantName} — ketuk untuk buka atau tahan 3 detik untuk Standby Suara`}
      title="Ketuk: Buka My AI · Tahan 3 detik: Standby Suara Balqis (ucapkan off/selesai untuk berhenti)"
      className={`hidden md:inline-flex fixed bottom-6 right-6 z-[65] h-11 items-center gap-2 px-4 rounded-full font-body text-label-lg whitespace-nowrap select-none touch-none border shadow-xl backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne-cream ${
        myAiHold.isHolding
          ? 'bg-pink-600/95 text-white border-pink-300 atelier-pink-neon-hold'
          : aiStandbyActive && aiStandbySpeaking
            ? 'bg-pink-600/95 text-white border-pink-200 atelier-pink-neon-speaking'
            : aiStandbyActive
              ? 'bg-glass-surface/95 text-pink-200 border-pink-400/80 atelier-pink-neon-standby'
              : isHome
                ? 'bg-glass-surface/90 text-champagne-cream border-champagne-cream/55 hover:bg-glass-surface'
                : 'bg-light-primary text-light-on-primary border-light-primary hover:bg-light-primary-container hover:text-light-on-primary-container'
      }`}
    >
      {(myAiHold.isHolding || (aiStandbyActive && aiStandbySpeaking)) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-pink-400/75 atelier-pink-neon-ring"
        />
      )}
      {myAiHold.isHolding && (
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <span
            aria-hidden="true"
            className={`block h-full bg-gradient-to-r from-pink-400/55 to-fuchsia-200/55 transition-all duration-75 ${holdStepWidthClass}`}
          />
        </span>
      )}
      <span className="relative z-10 inline-flex items-center gap-2">
        {aiStandbyActive && (
          <span
            className={`w-2 h-2 rounded-full ${
              aiStandbySpeaking ? 'bg-pink-200 animate-ping' : 'bg-pink-400 animate-pulse'
            }`}
            aria-hidden="true"
          />
        )}
        {aiStandbyActive && aiStandbySpeaking ? (
          <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
            <span className="w-0.5 h-2 rounded-full bg-white atelier-pink-voice-bar" />
            <span className="w-0.5 h-3.5 rounded-full bg-pink-100 atelier-pink-voice-bar [animation-delay:0.16s]" />
            <span className="w-0.5 h-2.5 rounded-full bg-white atelier-pink-voice-bar [animation-delay:0.32s]" />
          </span>
        ) : (
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {myAiHold.isHolding ? 'mic' : aiStandbyActive ? 'graphic_eq' : 'auto_awesome'}
          </span>
        )}
        <span>
          {myAiHold.isHolding
            ? `Standby ${Math.max(1, Math.ceil((3000 * (100 - myAiHold.holdProgress)) / 100000))}d...`
            : aiStandbyActive && aiStandbySpeaking
              ? 'Balqis Bicara'
              : aiStandbyActive
                ? 'AI Standby'
                : 'My AI'}
        </span>
      </span>
    </button>
  );
}
