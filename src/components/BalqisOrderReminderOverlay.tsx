import React, { useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import type { AdminNotificationItem } from '../types/atelier';
import { getBalqisSpeechUiState, speakWithGeminiOrBrowser } from '../utils/stylistSpeech';

function playOrderAlertChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const freqs = [659.25, 880, 1046.5];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.36);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // ignore WebAudio restrictions
  }
}

export function BalqisOrderReminderOverlay() {
  const {
    isAdminAuthed,
    activeAdminSession,
    adminNotifications,
    aiSettings,
    setAiStandbySpeaking,
    navigate,
    markAdminNotificationsRead,
    showToast,
  } = useAtelier();

  const [alertItem, setAlertItem] = useState<AdminNotificationItem | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const seededSessionRef = useRef<string | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const speechQueueTimerRef = useRef<number | null>(null);

  const canReceiveOrderAlerts =
    isAdminAuthed &&
    (!activeAdminSession ||
      activeAdminSession.accountType === 'owner' ||
      activeAdminSession.allowedTabs.includes('orders') ||
      activeAdminSession.allowedTabs.includes('notifications') ||
      activeAdminSession.allowedTabs.includes('kasir-qr'));

  useEffect(() => {
    if (!canReceiveOrderAlerts) {
      seededSessionRef.current = null;
      seenIdsRef.current.clear();
      setAlertItem(null);
      return;
    }

    const sessionKey = activeAdminSession?.email || 'owner-session';
    if (seededSessionRef.current !== sessionKey) {
      // Seed currently loaded notifications once so initial login doesn't replay old orders
      seenIdsRef.current = new Set(adminNotifications.map((n) => n.id));
      seededSessionRef.current = sessionKey;
      return;
    }

    const incomingOrderNotifs = adminNotifications.filter(
      (n) =>
        !n.read &&
        (n.type === 'order' || n.type === 'booking') &&
        !seenIdsRef.current.has(n.id)
    );

    if (incomingOrderNotifs.length === 0) return;

    adminNotifications.forEach((n) => seenIdsRef.current.add(n.id));
    const latest = incomingOrderNotifs[0];

    playOrderAlertChime();
    setAlertItem(latest);
    showToast(`${latest.title}: ${latest.actor}`);

    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      setAlertItem(null);
    }, 16000);

    // Optional native browser notification if permission is already granted
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(`${latest.title} · Bunawan Atelier`, {
          body: latest.message,
        });
      } catch {
        // ignore notification errors in sandboxed iframes
      }
    }

    // Trigger Balqis spoken reminder aloud for Admin & Staff
    if (aiSettings.enabled) {
      const announceText =
        incomingOrderNotifs.length > 1
          ? `Perhatian Admin dan tim staf! Ada ${incomingOrderNotifs.length} orderan baru masuk di Bunawan Atelier. Yang terbaru dari ${latest.actor}. Segera cek halaman pesanan ya!`
          : `Perhatian Admin dan tim staf! Ada ${latest.type === 'booking' ? 'booking baru' : 'orderan baru'} masuk dari ${latest.actor}. Ketuk buka pesanan untuk segera diproses ya!`;

      const speakNowOrSoon = (attemptsLeft: number) => {
        if (getBalqisSpeechUiState().speaking && attemptsLeft > 0) {
          speechQueueTimerRef.current = window.setTimeout(() => {
            speakNowOrSoon(attemptsLeft - 1);
          }, 1500);
          return;
        }
        const balqisVoice = aiSettings.agentProfiles?.balqis?.voiceName || 'Kore';
        speakWithGeminiOrBrowser({
          text: announceText,
          voiceName: balqisVoice,
          persona: 'balqis',
          rate: 1.0,
          onStart: () => setAiStandbySpeaking(true),
          onEnd: () => setAiStandbySpeaking(false),
        });
      };

      if (speechQueueTimerRef.current !== null) {
        window.clearTimeout(speechQueueTimerRef.current);
      }
      speakNowOrSoon(6);
    }
  }, [
    canReceiveOrderAlerts,
    activeAdminSession,
    adminNotifications,
    aiSettings.enabled,
    aiSettings.agentProfiles?.balqis?.voiceName,
    setAiStandbySpeaking,
    showToast,
  ]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
      if (speechQueueTimerRef.current !== null) window.clearTimeout(speechQueueTimerRef.current);
    };
  }, []);

  if (!alertItem || !canReceiveOrderAlerts) return null;

  const handleOpenOrders = () => {
    void markAdminNotificationsRead([alertItem.id]);
    setAlertItem(null);
    const canOpenOrders =
      !activeAdminSession ||
      activeAdminSession.accountType === 'owner' ||
      activeAdminSession.allowedTabs.includes('orders');
    navigate('admin', { adminTab: canOpenOrders ? 'orders' : 'notifications' });
  };

  return (
    <aside
      role="alert"
      aria-live="assertive"
      className="fixed top-4 md:top-6 left-1/2 -translate-x-1/2 z-[88] w-[calc(100%-24px)] max-w-md pointer-events-auto"
    >
      <div className="rounded-2xl bg-glass-surface/95 text-on-glass-surface border border-champagne-cream/70 shadow-2xl backdrop-blur-lg p-3.5 flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-rose-600/25 border border-rose-400/60 flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[20px] text-champagne-cream animate-pulse" aria-hidden="true">
            notifications_active
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-headline text-xs font-semibold text-champagne-cream truncate">
            Pengingat {aiSettings.assistantName || 'Balqis'} · {alertItem.title}
          </p>
          <p className="font-body text-[12px] text-on-glass-surface/90 leading-snug line-clamp-2 mt-0.5">
            {alertItem.message}
          </p>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={handleOpenOrders}
              className="px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold hover:opacity-95 transition-opacity"
            >
              Buka Pesanan
            </button>
            <button
              type="button"
              onClick={() => setAlertItem(null)}
              className="px-3 py-1.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 font-body text-[11px] font-medium transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
