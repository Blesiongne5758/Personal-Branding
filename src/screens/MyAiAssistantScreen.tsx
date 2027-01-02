import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { BALQIS_PORTRAIT_IMG, BUNA_PORTRAIT_IMG } from '../components/BalqisSpeakingAvatar';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, MAP_PROVIDER_PRESETS } from '../data/initialData';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
import { buildAtelierCatalogSummary } from '../lib/buildCatalogSummary';
import { matchRecommendedProducts } from '../lib/productRecommendationMatcher';
import { getFrameScaleClass } from '../utils/imageTransform';
import {
  ACTIVITY_PRESETS,
  buildOutfitConsultationPrompt,
  EMPTY_STYLE_PROFILE,
  formatStyleProfileContext,
  hasAnyStyleProfileData,
  loadSavedStyleProfile,
  saveStyleProfile,
  SKIN_TONE_OPTIONS,
  StyleFitProfile,
} from '../lib/styleProfile';
import { AiChatMessage, AiChatSource, Product, ScreenId, ScreenParams } from '../types/atelier';
import {
  detectBalqisToBunaHandoffText,
  detectBunaToBalqisHandoffText,
  detectUserCallBalqisText,
  detectUserCallBunaText,
  dispatchBalqisUiAction,
  extractBalqisActionsFromReply,
  extractPostCallRemainder,
  subscribeBalqisUiAction,
} from '../utils/balqisActions';
import {
  acquireResilientMicrophoneStream,
  AudioRouteState,
  BrowserSpeechRecognition,
  cancelAllBrowserSpeech,
  classifySpeechRecognitionError,
  cleanSpeechText,
  createResilientAudioContext,
  createVadVoiceTurnCapture,
  detectBalqisSpeechMood,
  detectPlatformAudioCapabilities,
  ensureDeviceAccessPreflight,
  getAudioRouteState,
  getPatientTurnWaitMs,
  getRecommendedMicRestartDelayMs,
  getSpeechRecognitionCtor,
  handoffFromBalqisToBuna,
  handoffFromBunaToBalqis,
  isSingingReply,
  isSingingRequest,
  notifyMicReleasedForBluetooth,
  pickSupportedRecorderMimeType,
  setExternalBalqisAudioAnalyser,
  setExternalBalqisSpeechState,
  setPreferredAudioInputDevice,
  setPreferredAudioOutputDevice,
  SpeakBrowserHandle,
  speakWithGeminiOrBrowser,
  subscribeAudioRouteChange,
  subscribeAvatarHandoff,
  toggleBluetoothAudioMode,
  unlockBrowserSpeech,
  VadTurnCaptureHandle,
} from '../utils/stylistSpeech';
import {
  FeatureNavigationSuggestion,
  inferFeatureLinkFromQuestion,
  parseStylistVoiceCommand,
} from '../utils/voiceCommands';

const AI_HISTORY_STORAGE_KEY = 'bunawan-ai-chat-v1';

type AiMode = 'text' | 'live';
type LiveVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function downsampleTo16kPcm(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.round(input.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0;
    result[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export function MyAiAssistantScreen() {
  const {
    goBack,
    navigate,
    executeBalqisAction,
    params,
    isAdminAuthed,
    activeAdminSession,
    orders,
    aiSettings,
    products,
    preloved,
    trips,
    branches,
    movies,
    tvChannels,
    diaryPosts,
    calendarEvents,
    activeTheme,
    activeHolidayCelebration,
    mapSettings,
    apkSettings,
    customMapDestinations,
    cart,
    promoCode,
    discountVouchers,
    shippingCouriers,
    shippingSettings,
    getAccountAuthHeaders,
    addComment,
    addToCart,
    paymentSettings,
    showToast,
    trackVisitorEvent,
    aiStandbyActive,
    aiStandbySpeaking,
    setAiStandbyActive,
    toggleAiStandby,
    bookingSettings,
  } = useAtelier();

  const [audioRoute, setAudioRoute] = useState<AudioRouteState>(() => getAudioRouteState());
  useEffect(() => subscribeAudioRouteChange(setAudioRoute), []);

  const standbyHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onLongPress: toggleAiStandby,
  });

  const [mode, setMode] = useState<AiMode>(() => (params.aiMode === 'live' ? 'live' : 'text'));
  const [activePersona, setActivePersona] = useState<'stylist' | 'customer-care'>('stylist');
  const activePersonaRef = useRef<'stylist' | 'customer-care'>('stylist');
  activePersonaRef.current = activePersona;
  const lastAvatarHandoffSyncRef = useRef<number>(0);

  useEffect(() => {
    return subscribeAvatarHandoff((next) => {
      if (next.triggeredAt > 0 && next.triggeredAt !== lastAvatarHandoffSyncRef.current) {
        lastAvatarHandoffSyncRef.current = next.triggeredAt;
        const desired: 'stylist' | 'customer-care' = next.persona === 'balqis' ? 'customer-care' : 'stylist';
        if (activePersonaRef.current !== desired) {
          setActivePersona(desired);
        }
      }
    });
  }, []);

  const handleSelectPersonaTab = (next: 'stylist' | 'customer-care') => {
    setActivePersona(next);
    if (next === 'customer-care') {
      handoffFromBunaToBalqis('Beralih ke BALQIS · AI Sales Agent');
    } else {
      handoffFromBalqisToBuna('Kembali ke BUNA · AI Stylist');
    }
  };
  const BALQIS_CS_QUICK_PROMPTS = [
    'Rekomendasikan produk sesuai kebutuhan dan budget saya',
    'Bantu bandingkan produk beserta harga aktual, varian, dan stoknya',
    'Bagaimana langkah tambah ke keranjang dan checkout Transfer Bank / QRIS?',
    'Bagaimana cara cek status pesanan atau booking Private Fitting?',
  ];
  const activeQuickPrompts =
    activePersona === 'customer-care' ? BALQIS_CS_QUICK_PROMPTS : aiSettings.quickPrompts;
  const [messages, setMessages] = useState<AiChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(AI_HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AiChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage error
    }
    return [
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: aiSettings.welcomeMessage,
        time: formatNowTime(),
      },
    ];
  });
  const [input, setInput] = useState('');
  const [fitProfile, setFitProfile] = useState<StyleFitProfile>(() => loadSavedStyleProfile());
  const [fitPanelOpen, setFitPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [shortcutsPanelOpen, setShortcutsPanelOpen] = useState<boolean>(true);
  const chatStageRef = useRef<HTMLElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceAutoSend, setVoiceAutoSend] = useState<boolean>(true);
  const [autoSpeakVoice, setAutoSpeakVoice] = useState<boolean>(true);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [previewVariant, setPreviewVariant] = useState<string>('');
  const [commandActions, setCommandActions] = useState<
    Record<string, { screen: ScreenId; params?: ScreenParams; label: string }>
  >({});

  // Server AI capability status
  const [aiStatus, setAiStatus] = useState<{
    checked: boolean;
    chatAvailable: boolean;
    transcribeAvailable: boolean;
    ttsAvailable: boolean;
    liveAvailable: boolean;
  }>({
    checked: false,
    chatAvailable: true,
    transcribeAvailable: false,
    ttsAvailable: false,
    liveAvailable: false,
  });

  // Voice dictation (gemini-3.5-transcribe or Web Speech API)
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [dictationNotice, setDictationNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const dictationBaseRef = useRef<string>('');
  const spokenTranscriptRef = useRef<string>('');
  const voiceAutoSendRef = useRef<boolean>(true);
  const pendingNavTimerRef = useRef<number | null>(null);
  const preserveSpeechOnUnmountRef = useRef<boolean>(false);
  voiceAutoSendRef.current = voiceAutoSend;

  // TTS playback (gemini-3.8-flash-lite-tts or chunked browser SpeechSynthesis)
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const browserSpeechHandleRef = useRef<SpeakBrowserHandle | null>(null);

  // Real-time Live Voice (suara dikontrol eksklusif dari Pengaturan Admin)
  const voiceName: LiveVoiceName = aiSettings.voiceName || 'Zephyr';
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [livePhase, setLivePhase] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveInterimText, setLiveInterimText] = useState('');
  const [liveWaitingFinish, setLiveWaitingFinish] = useState(false);
  const [devicePanelOpen, setDevicePanelOpen] = useState(false);
  const [deviceCheckBusy, setDeviceCheckBusy] = useState(false);
  const [bluetoothBusy, setBluetoothBusy] = useState(false);
  const platformCaps = useMemo(() => detectPlatformAudioCapabilities(), []);
  const [liveTranscripts, setLiveTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [liveMatchedProducts, setLiveMatchedProducts] = useState<Product[]>([]);
  const [liveSuggestedAction, setLiveSuggestedAction] = useState<FeatureNavigationSuggestion | null>(null);
  const [liveTextInput, setLiveTextInput] = useState('');

  const liveWsRef = useRef<WebSocket | null>(null);
  const liveSpeechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveVadHandleRef = useRef<VadTurnCaptureHandle | null>(null);
  const liveUseVadFallbackRef = useRef(false);
  const livePendingUtteranceRef = useRef('');
  const liveCommitTimerRef = useRef<number | null>(null);
  const liveSpeechRestartRef = useRef<number | null>(null);
  const liveSpeechHandleRef = useRef<SpeakBrowserHandle | null>(null);
  const liveSpeakingRef = useRef(false);
  const liveProcessingRef = useRef(false);
  const liveConsecutiveNetErrRef = useRef(0);
  const liveProcessedIdxRef = useRef(0);
  const liveTranscriptsRef = useRef<LiveTranscriptItem[]>([]);
  const liveWsOutputBufRef = useRef('');
  const liveActiveRef = useRef(false);
  const liveMutedRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const liveAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const prevLiveSpeakingStateRef = useRef(false);
  liveMutedRef.current = liveMuted;
  liveTranscriptsRef.current = liveTranscripts;
  const isBalqisSpeaking =
    aiStandbySpeaking || ttsPlayingId !== null || livePhase === 'speaking';

  useEffect(() => {
    const isLiveWsSpeaking = livePhase === 'speaking' && liveSpeechHandleRef.current === null;
    if (isLiveWsSpeaking && !prevLiveSpeakingStateRef.current) {
      prevLiveSpeakingStateRef.current = true;
      setExternalBalqisSpeechState(true, liveWsOutputBufRef.current || 'Sedang berbicara...');
    } else if (!isLiveWsSpeaking && prevLiveSpeakingStateRef.current) {
      prevLiveSpeakingStateRef.current = false;
      setExternalBalqisSpeechState(false);
    }
  }, [livePhase]);

  useEffect(() => {
    return () => {
      if (prevLiveSpeakingStateRef.current) {
        prevLiveSpeakingStateRef.current = false;
        setExternalBalqisSpeechState(false);
      }
    };
  }, []);

  const liveAutoStartedRef = useRef(false);
  useEffect(() => {
    if (params.aiMode === 'live' || params.aiMode === 'text') {
      setMode(params.aiMode);
    }
    if (!params.autoStartLive) {
      liveAutoStartedRef.current = false;
    }
  }, [params.aiMode, params.autoStartLive]);

  useEffect(() => {
    if (
      params.aiMode !== 'live' ||
      !params.autoStartLive ||
      !aiSettings.enabled ||
      liveAutoStartedRef.current
    ) {
      return;
    }
    liveAutoStartedRef.current = true;
    setMode('live');
    const timerId = window.setTimeout(() => {
      void startLiveVoice();
    }, 120);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [params.aiMode, params.autoStartLive, aiSettings.enabled]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/ai/status');
        if (!res.ok) throw new Error('status error');
        const data = (await res.json()) as {
          configured?: boolean;
          chatAvailable?: boolean;
          transcribeAvailable?: boolean;
          ttsAvailable?: boolean;
          liveAvailable?: boolean;
        };
        if (cancelled) return;
        setAiStatus({
          checked: true,
          chatAvailable: Boolean(data.chatAvailable ?? data.configured ?? true),
          transcribeAvailable: Boolean(data.transcribeAvailable),
          ttsAvailable: Boolean(data.ttsAvailable),
          liveAvailable: Boolean(data.liveAvailable),
        });
      } catch {
        if (!cancelled) {
          setAiStatus({
            checked: true,
            chatAvailable: true,
            transcribeAvailable: false,
            ttsAvailable: false,
            liveAvailable: false,
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-msg') {
        return [{ ...prev[0], text: aiSettings.welcomeMessage }];
      }
      return prev;
    });
  }, [aiSettings.welcomeMessage]);

  // Persist local personal fit profile
  useEffect(() => {
    saveStyleProfile(fitProfile);
  }, [fitProfile]);

  // Persist local AI chat history without requiring authentication
  useEffect(() => {
    try {
      const nonError = messages.filter((m) => !m.error).slice(-30);
      if (nonError.length === 0 || (nonError.length === 1 && nonError[0].id === 'welcome-msg')) {
        localStorage.removeItem(AI_HISTORY_STORAGE_KEY);
      } else {
        localStorage.setItem(AI_HISTORY_STORAGE_KEY, JSON.stringify(nonError));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, liveTranscripts]);

  const stopLiveSpeechOnly = () => {
    if (liveSpeechRestartRef.current !== null) {
      window.clearTimeout(liveSpeechRestartRef.current);
      liveSpeechRestartRef.current = null;
    }
    if (liveCommitTimerRef.current !== null) {
      window.clearTimeout(liveCommitTimerRef.current);
      liveCommitTimerRef.current = null;
    }
    livePendingUtteranceRef.current = '';
    setLiveWaitingFinish(false);
    if (liveVadHandleRef.current) {
      try {
        liveVadHandleRef.current.stop();
      } catch {
        // ignore
      }
      liveVadHandleRef.current = null;
    }
    if (liveSpeechRecRef.current) {
      const rec = liveSpeechRecRef.current;
      liveSpeechRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
      notifyMicReleasedForBluetooth();
    }
  };

  const stopLiveVoice = (preserveActiveSpeech = false) => {
    liveActiveRef.current = false;
    liveSpeakingRef.current = false;
    liveProcessingRef.current = false;
    liveConsecutiveNetErrRef.current = 0;
    stopLiveSpeechOnly();
    setLiveInterimText('');
    setLivePhase('idle');
    if (!preserveActiveSpeech) {
      liveSpeechHandleRef.current?.cancel();
      liveSpeechHandleRef.current = null;
      cancelAllBrowserSpeech();
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current.clear();
    if (liveAnalyserRef.current) {
      try {
        liveAnalyserRef.current.disconnect();
      } catch {
        // ignore
      }
      liveAnalyserRef.current = null;
    }
    setExternalBalqisAudioAnalyser(null);
    if (!preserveActiveSpeech) {
      setExternalBalqisSpeechState(false);
    }
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    nextPlayTimeRef.current = 0;

    if (liveWsRef.current) {
      try {
        liveWsRef.current.close();
      } catch {
        // ignore
      }
      liveWsRef.current = null;
    }
    setLiveStatus('idle');
    setLiveMuted(false);
  };

  useEffect(() => {
    return () => {
      if (pendingNavTimerRef.current !== null) {
        window.clearTimeout(pendingNavTimerRef.current);
        pendingNavTimerRef.current = null;
      }
      const keepVoiceConfirmation = preserveSpeechOnUnmountRef.current;
      stopLiveVoice(keepVoiceConfirmation);
      if (!keepVoiceConfirmation) {
        if (ttsAudioRef.current) {
          ttsAudioRef.current.pause();
          ttsAudioRef.current = null;
        }
        browserSpeechHandleRef.current?.cancel();
        browserSpeechHandleRef.current = null;
        cancelAllBrowserSpeech();
      }
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!aiStandbyActive) return;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setIsRecording(false);
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
    }
  }, [aiStandbyActive]);

  const catalogSummary = useMemo(
    () =>
      buildAtelierCatalogSummary({
        includeCatalogContext: aiSettings.includeCatalogContext,
        products,
        preloved,
        trips,
        branches,
        diaryPosts,
        calendarEvents,
        movies,
        tvChannels,
        customMapDestinations,
        activeTheme,
        activeHolidayCelebration,
        mapSettings,
        apkSettings,
        paymentSettings,
        mapProviderLabel: MAP_PROVIDER_PRESETS[mapSettings.provider]?.label,
        isAdminAuthed,
        orders,
        activeRoleLabel: activeAdminSession?.role,
        cart,
        promoCode,
        discountVouchers,
        shippingCouriers,
        shippingSettings,
        formatRp,
      }),
    [
      aiSettings.includeCatalogContext,
      products,
      preloved,
      trips,
      branches,
      diaryPosts,
      calendarEvents,
      movies,
      tvChannels,
      customMapDestinations,
      activeTheme,
      activeHolidayCelebration,
      mapSettings,
      apkSettings,
      paymentSettings,
      isAdminAuthed,
      orders,
      activeAdminSession?.role,
      cart,
      promoCode,
      discountVouchers,
      shippingCouriers,
      shippingSettings,
    ]
  );

  const sendMessage = async (textOverride?: string, options?: { fromVoice?: boolean }) => {
    const clean = (textOverride ?? input).trim();
    if (!clean || loading || !aiSettings.enabled) return;

    const wantsToSing = isSingingRequest(clean);
    if (wantsToSing || options?.fromVoice || autoSpeakVoice) {
      unlockBrowserSpeech();
    }

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      time: formatNowTime(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');

    // Direct user call to summon BALQIS or return to BUNA
    let requestPersona: 'stylist' | 'customer-care' = activePersona;
    let requestText = clean;
    if (detectUserCallBalqisText(clean)) {
      handoffFromBunaToBalqis('Dipanggil oleh pengguna');
      setActivePersona('customer-care');
      requestPersona = 'customer-care';
      const afterCall = extractPostCallRemainder(clean, 'balqis');
      if (!afterCall) {
        const balqisGreeting =
          'Halo! Aku BALQIS, AI Sales Assistant Bunawan AI menggantikan Buna sementara. Ada produk yang sedang kamu cari, cek stok, atau ingin langsung dibantu checkout?';
        const greetId = `handoff-balqis-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: greetId,
            role: 'assistant',
            text: balqisGreeting,
            time: formatNowTime(),
            agentRole: 'customer-care',
            agentName: 'BALQIS',
          },
        ]);
        if (options?.fromVoice || autoSpeakVoice) {
          void handlePlayTts(greetId, balqisGreeting, { persona: 'balqis' });
        }
        return;
      }
      requestText = afterCall;
    } else if (detectUserCallBunaText(clean) && activePersona === 'customer-care') {
      handoffFromBalqisToBuna('Dipanggil kembali oleh pengguna');
      setActivePersona('stylist');
      requestPersona = 'stylist';
      const afterBuna = extractPostCallRemainder(clean, 'buna');
      if (!afterBuna) {
        const bunaName = aiSettings.assistantName?.trim() || 'Buna';
        const bunaGreeting = `Hai! Aku ${bunaName}, kembali siap membantu styling dan rekomendasi outfit kamu. Mau cari gaya apa sekarang?`;
        const greetId = `handoff-buna-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: greetId,
            role: 'assistant',
            text: bunaGreeting,
            time: formatNowTime(),
            agentRole: 'stylist',
            agentName: bunaName,
          },
        ]);
        if (options?.fromVoice || autoSpeakVoice) {
          void handlePlayTts(greetId, bunaGreeting, { persona: 'buna' });
        }
        return;
      }
      requestText = afterBuna;
    }

    // Check deterministic voice/app action command across ALL pages & buttons
    const voiceCommand = parseStylistVoiceCommand(requestText, {
      products,
      movies,
      tvChannels,
      preloved,
      trips,
      isAdminAuthed,
      orders,
      cart,
      promoCode,
      discountVouchers,
      shippingCouriers,
      shippingSettings,
    });

    if (voiceCommand) {
      if (voiceCommand.kind === 'add-comment') {
        const modRes = addComment(
          voiceCommand.showcaseKey,
          voiceCommand.authorName,
          voiceCommand.commentText
        );
        if (!modRes.allowed) {
          const blockedId = `a-${Date.now()}`;
          const blockedText =
            modRes.reason ||
            'Komentar ditahan oleh filter moderasi Balqis karena mengandung bahasa yang tidak pantas.';
          setMessages((prev) => [
            ...prev,
            {
              id: blockedId,
              role: 'assistant',
              text: blockedText,
              time: formatNowTime(),
              modelUsed: 'balqis-moderation',
              error: true,
            },
          ]);
          if (options?.fromVoice || autoSpeakVoice) {
            void handlePlayTts(blockedId, blockedText);
          }
          return;
        }
        showToast('Komentar publik berhasil ditambahkan');
      }

      const aiMsgId = `a-${Date.now()}`;
      const matchedIds =
        voiceCommand.kind === 'search-product' || voiceCommand.kind === 'app-action'
          ? voiceCommand.matchedProductIds
          : undefined;
      const aiMsg: AiChatMessage = {
        id: aiMsgId,
        role: 'assistant',
        text: voiceCommand.replyText,
        time: formatNowTime(),
        modelUsed: 'voice-command',
        recommendedProductIds: matchedIds,
      };
      setMessages((prev) => [...prev, aiMsg]);
      setCommandActions((prev) => ({
        ...prev,
        [aiMsgId]: {
          screen: voiceCommand.screen,
          params: voiceCommand.params,
          label: voiceCommand.actionLabel,
        },
      }));
      trackVisitorEvent('ai_chat', {
        screen: voiceCommand.screen,
        label: `Perintah Suara AI: "${clean.slice(0, 60)}"`,
      });

      const shouldStayInChatForPreview =
        (voiceCommand.kind === 'search-product' && Boolean(voiceCommand.preferInlinePreview)) ||
        (voiceCommand.kind === 'app-action' && Boolean(voiceCommand.stayOnCurrentScreen));

      if (!shouldStayInChatForPreview && (options?.fromVoice || autoSpeakVoice)) {
        preserveSpeechOnUnmountRef.current = true;
      }

      if (options?.fromVoice || autoSpeakVoice) {
        void handlePlayTts(aiMsgId, voiceCommand.replyText);
      }

      if (voiceCommand.kind === 'app-action') {
        const immediateNoNav =
          shouldStayInChatForPreview ||
          voiceCommand.appAction.type === 'set-theme' ||
          voiceCommand.appAction.type === 'toggle-bottom-nav' ||
          voiceCommand.appAction.type === 'toggle-standby' ||
          (voiceCommand.appAction.type === 'add-to-cart' && !voiceCommand.appAction.openCart) ||
          (voiceCommand.appAction.type === 'apply-promo' && !voiceCommand.appAction.openCart);

        if (immediateNoNav) {
          executeBalqisAction(voiceCommand.appAction);
          return;
        }
        if (pendingNavTimerRef.current !== null) {
          window.clearTimeout(pendingNavTimerRef.current);
        }
        pendingNavTimerRef.current = window.setTimeout(() => {
          executeBalqisAction(voiceCommand.appAction);
        }, options?.fromVoice ? 750 : 600);
        return;
      }

      if (!shouldStayInChatForPreview) {
        if (pendingNavTimerRef.current !== null) {
          window.clearTimeout(pendingNavTimerRef.current);
        }
        pendingNavTimerRef.current = window.setTimeout(() => {
          if (voiceCommand.screen === 'ai-assistant' && voiceCommand.params?.aiMode) {
            setMode(voiceCommand.params.aiMode);
            preserveSpeechOnUnmountRef.current = false;
            return;
          }
          navigate(voiceCommand.screen, voiceCommand.params);
        }, options?.fromVoice ? 850 : 650);
      }
      return;
    }

    setLoading(true);
    trackVisitorEvent('ai_chat', {
      screen: 'ai-assistant',
      label: `Tanya My AI: "${clean.slice(0, 60)}"`,
    });

    try {
      const apiMessages = nextMessages
        .filter((m) => m.id !== 'welcome-msg' && !m.error)
        .slice(-10)
        .map((m, idx, arr) =>
          idx === arr.length - 1 && m.role === 'user'
            ? { role: m.role, text: requestText }
            : { role: m.role, text: m.text }
        );

      const profileContext = formatStyleProfileContext(fitProfile);
      const effectiveSystemPrompt = [aiSettings.systemPrompt, profileContext].filter(Boolean).join('\n');

      const chatCtrl = new AbortController();
      const chatTimer = window.setTimeout(() => chatCtrl.abort(), 15_000);
      let res: Response;
      try {
        res = await fetch('/api/ai/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getAccountAuthHeaders(),
          },
          signal: chatCtrl.signal,
          body: JSON.stringify({
            agentRole: requestPersona,
            messages: apiMessages,
            settings: {
              assistantName:
                requestPersona === 'customer-care'
                  ? 'Balqis'
                  : aiSettings.assistantName?.trim() || 'Buna',
              model:
                requestPersona === 'customer-care' ? 'openrouter' : 'gemini-4-hydrogen',
              thinkingLevel: aiSettings.thinkingLevel,
              personaTone: aiSettings.personaTone,
              systemPrompt: effectiveSystemPrompt,
              includeCatalogContext: aiSettings.includeCatalogContext,
            },
            catalogSummary,
          }),
        });
      } finally {
        window.clearTimeout(chatTimer);
      }

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        modelUsed?: string;
        agentRole?: 'stylist' | 'customer-care' | 'admin';
        agentName?: string;
        engineProvider?: string;
        sources?: AiChatSource[];
        recommendedProductIds?: number[];
        recommendedPrelovedIds?: number[];
        error?: string;
      };

      const rawReply = data.reply;
      if (!res.ok || !rawReply) {
        const errText =
          res.status === 503
            ? 'Respon otomatis AI Agent Stylist sedang tidak aktif. Anda tetap dapat menggunakan Perintah Suara untuk membuka halaman atau mencari produk.'
            : data.error || 'Terjadi kendala saat menghubungi layanan My AI Stylist.';
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: errText,
            time: formatNowTime(),
            error: true,
          },
        ]);
        return;
      }

      const { cleanText, actions: aiActions } = extractBalqisActionsFromReply(rawReply, {
        products,
        preloved,
        movies,
        tvChannels,
      });
      const replyText = cleanText || rawReply;

      const matched = matchRecommendedProducts(clean, replyText, products, preloved, 4);
      const serverProdIds = Array.isArray(data.recommendedProductIds)
        ? data.recommendedProductIds.filter((id): id is number => typeof id === 'number')
        : [];
      const serverPrelovedIds = Array.isArray(data.recommendedPrelovedIds)
        ? data.recommendedPrelovedIds.filter((id): id is number => typeof id === 'number')
        : [];
      const mergedProdIds = Array.from(new Set([...matched.productIds, ...serverProdIds])).slice(0, 4);
      const mergedPrelovedIds = Array.from(new Set([...matched.prelovedIds, ...serverPrelovedIds])).slice(0, 2);
      const featureLink = inferFeatureLinkFromQuestion(clean, { trips, isAdminAuthed });
      const validSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
        : [];

      const aiMsgId = `a-${Date.now()}`;
      const aiMsg: AiChatMessage = {
        id: aiMsgId,
        role: 'assistant',
        text: replyText,
        time: formatNowTime(),
        modelUsed: data.modelUsed,
        agentRole: data.agentRole || requestPersona,
        agentName:
          data.agentName ||
          (requestPersona === 'customer-care'
            ? 'BALQIS'
            : aiSettings.assistantName?.trim() || 'BUNA'),
        engineProvider: data.engineProvider,
        recommendedProductIds: mergedProdIds.length > 0 ? mergedProdIds : undefined,
        recommendedPrelovedIds: mergedPrelovedIds.length > 0 ? mergedPrelovedIds : undefined,
        sources: validSources.length > 0 ? validSources : undefined,
      };
      setMessages((prev) => [...prev, aiMsg]);

      const navAct = aiActions.find((a) => a.type === 'navigate' || (a.type === 'ui-event' && a.screen));
      if (navAct && navAct.type === 'navigate') {
        setCommandActions((prev) => ({
          ...prev,
          [aiMsgId]: {
            screen: navAct.screen,
            params: navAct.params,
            label: navAct.label || 'Buka Halaman Terkait',
          },
        }));
      } else if (featureLink) {
        setCommandActions((prev) => ({
          ...prev,
          [aiMsgId]: {
            screen: featureLink.screen,
            params: featureLink.params,
            label: featureLink.label,
          },
        }));
      }

      const shouldSing = wantsToSing || isSingingReply(replyText);
      const willNavigateAway = aiActions.some(
        (a) => a.type === 'navigate' || a.type === 'go-back' || (a.type === 'ui-event' && Boolean(a.screen))
      );
      if (willNavigateAway && (options?.fromVoice || autoSpeakVoice || shouldSing)) {
        preserveSpeechOnUnmountRef.current = true;
      }

      const hasHandoffToBalqis = aiActions.some((a) => a.type === 'handoff-to-balqis');
      const hasHandoffToBuna = aiActions.some((a) => a.type === 'handoff-to-buna');
      const shouldHandoffToBalqis =
        requestPersona === 'stylist' && (hasHandoffToBalqis || detectBunaToBalqisHandoffText(replyText));
      const shouldHandoffToBuna =
        requestPersona === 'customer-care' && (hasHandoffToBuna || detectBalqisToBunaHandoffText(replyText));
      const shouldSpeakReply = Boolean(options?.fromVoice || autoSpeakVoice || shouldSing);
      const replyPersona: 'buna' | 'balqis' =
        requestPersona === 'customer-care' ? 'balqis' : 'buna';

      if (shouldHandoffToBalqis) {
        const handoffGreetId = `handoff-balqis-${Date.now()}`;
        const handoffGreetText =
          'Halo! Aku BALQIS, AI Sales Assistant Bunawan AI. Senang bisa membantu kamu menemukan produk yang tepat. Ada produk tertentu yang sudah kamu pilih atau ingin langsung aku bantu cek stok, varian, dan proses checkout?';
        setActivePersona('customer-care');
        handoffFromBunaToBalqis('Handoff pembelian & checkout ke BALQIS');
        setMessages((prev) => [
          ...prev,
          {
            id: handoffGreetId,
            role: 'assistant',
            text: handoffGreetText,
            time: formatNowTime(),
            agentRole: 'customer-care',
            agentName: 'BALQIS',
          },
        ]);
        if (shouldSpeakReply) {
          void handlePlayTts(aiMsg.id, replyText, {
            singing: shouldSing,
            persona: replyPersona,
            onEnd: () => {
              void handlePlayTts(handoffGreetId, handoffGreetText, { persona: 'balqis' });
            },
          });
        }
      } else {
        if (shouldSpeakReply) {
          void handlePlayTts(aiMsg.id, replyText, {
            singing: shouldSing,
            persona: replyPersona,
          });
        }
        if (shouldHandoffToBuna) {
          setActivePersona('stylist');
          handoffFromBalqisToBuna('Kembali ke BUNA · AI Stylist');
        }
      }

      if (aiActions.length > 0) {
        window.setTimeout(() => {
          aiActions.forEach((act) => executeBalqisAction(act));
        }, willNavigateAway ? 220 : 30);
      }
    } catch (err: unknown) {
      const errText =
        err instanceof Error && err.message
          ? err.message
          : 'Koneksi ke layanan AI Stylist terganggu. Silakan coba lagi sebentar lagi.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: errText,
          time: formatNowTime(),
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const stopActiveTtsPlayback = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    browserSpeechHandleRef.current?.cancel();
    browserSpeechHandleRef.current = null;
    cancelAllBrowserSpeech();
    setTtsPlayingId(null);
  };

  const startBrowserSpeechDictation = (): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

    // Ensure Balqis finishes/stops speaking so microphone doesn't record speaker output
    stopActiveTtsPlayback();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.interimResults = true;
      recognition.continuous = false;
      dictationBaseRef.current = voiceAutoSendRef.current ? '' : input.trim();
      spokenTranscriptRef.current = '';
      setDictationNotice(null);

      recognition.onresult = (event) => {
        let finalSeg = '';
        let interimSeg = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalSeg += ` ${text}`;
          } else {
            interimSeg += ` ${text}`;
          }
        }
        const combined = `${finalSeg} ${interimSeg}`.replace(/\s+/g, ' ').trim();
        spokenTranscriptRef.current = combined;
        const base = dictationBaseRef.current;
        setInput(base ? `${base} ${combined}`.trim() : combined);
      };

      recognition.onerror = (evt) => {
        setIsRecording(false);
        recognitionRef.current = null;
        spokenTranscriptRef.current = '';
        const errInfo = classifySpeechRecognitionError(evt.error);
        if (errInfo.silent) return;
        setDictationNotice(errInfo.userMessage);
        showToast(errInfo.userMessage);
      };

      recognition.onend = () => {
        setIsRecording(false);
        recognitionRef.current = null;
        const finalSpoken = spokenTranscriptRef.current.trim();
        spokenTranscriptRef.current = '';
        if (finalSpoken && voiceAutoSendRef.current) {
          setInput('');
          void sendMessage(finalSpoken, { fromVoice: true });
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
      return true;
    } catch {
      recognitionRef.current = null;
      setIsRecording(false);
      return false;
    }
  };

  const handleToggleDictation = async () => {
    setDictationNotice(null);

    if (aiStandbyActive) {
      setAiStandbyActive(false);
      return;
    }

    if (isRecording) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
        notifyMicReleasedForBluetooth();
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        notifyMicReleasedForBluetooth();
      }
      setIsRecording(false);
      return;
    }

    // Stop active speech cleanly when starting mic
    stopActiveTtsPlayback();

    // Prefer instant native browser SpeechRecognition first (fast turnaround + Bluetooth SCO/HFP friendly)
    if (getSpeechRecognitionCtor() && startBrowserSpeechDictation()) {
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      if (!startBrowserSpeechDictation()) {
        const msg =
          'Browser ini belum mendukung rekaman mikrofon. Silakan gunakan Chrome/Edge atau ketik langsung.';
        setDictationNotice(msg);
        showToast(msg);
      }
      return;
    }

    try {
      const stream = await acquireResilientMicrophoneStream(audioRoute.selectedInputDeviceId);
      recordStreamRef.current = stream;
      audioChunksRef.current = [];
      const chosenMime = pickSupportedRecorderMimeType();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        notifyMicReleasedForBluetooth();
        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;

        setIsTranscribing(true);
        try {
          const buffer = await blob.arrayBuffer();
          const audioBase64 = arrayBufferToBase64(buffer);

          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            transcript?: string;
            error?: string;
          };

          if (res.ok && data.transcript) {
            if (voiceAutoSendRef.current) {
              setInput('');
              void sendMessage(data.transcript, { fromVoice: true });
            } else {
              setInput((prev) => (prev.trim() ? `${prev.trim()} ${data.transcript}` : data.transcript!));
            }
          } else if (res.status === 503) {
            setAiStatus((prev) => ({ ...prev, transcribeAvailable: false }));
            const msg = 'Mode suara beralih ke pengenalan suara browser. Ketuk mikrofon sekali lagi untuk berbicara.';
            setDictationNotice(msg);
            showToast(msg);
          } else {
            const msg = data.error || 'Suara kurang jelas, silakan ulangi dikte suara Anda.';
            setDictationNotice(msg);
            showToast(msg);
          }
        } catch (err: unknown) {
          showToast(
            err instanceof Error && err.message
              ? err.message
              : 'Koneksi transkripsi suara bermasalah'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      if (!startBrowserSpeechDictation()) {
        showToast('Izin mikrofon diperlukan untuk berbicara dengan Balqis');
        setIsRecording(false);
      }
    }
  };

  const handlePlayTts = async (
    msgId: string,
    text: string,
    opts?: { singing?: boolean; persona?: 'buna' | 'balqis'; onEnd?: () => void }
  ) => {
    if (ttsPlayingId === msgId) {
      stopActiveTtsPlayback();
      return;
    }

    stopActiveTtsPlayback();
    unlockBrowserSpeech();

    const mood = detectBalqisSpeechMood(text, { singing: opts?.singing });
    const shouldSing = mood === 'singing' || Boolean(opts?.singing || isSingingReply(text));
    const clean = cleanSpeechText(text);
    if (!clean) {
      opts?.onEnd?.();
      return;
    }

    const msgPersona =
      opts?.persona ||
      (messages.find((m) => m.id === msgId)?.agentRole === 'customer-care'
        ? 'balqis'
        : activePersonaRef.current === 'customer-care'
          ? 'balqis'
          : 'buna');
    const effectiveVoiceName =
      msgPersona === 'balqis'
        ? aiSettings.agentProfiles?.balqis?.voiceName || 'Kore'
        : voiceName || 'Zephyr';

    const preferGeminiTts = !(aiStatus.checked && !aiStatus.ttsAvailable);
    setTtsPlayingId(msgId);
    const handle = speakWithGeminiOrBrowser({
      text: clean,
      voiceName: effectiveVoiceName,
      persona: msgPersona,
      singing: shouldSing,
      mood,
      rate: 0.98,
      preferGemini: preferGeminiTts,
      onStart: () => {
        setTtsLoadingId(null);
        setTtsPlayingId(msgId);
      },
      onPlaybackBlocked: () => {
        setTtsLoadingId(null);
        showToast('Ketuk tombol dengarkan sekali lagi jika audio ditahan browser');
      },
      onEnd: () => {
        setTtsLoadingId(null);
        browserSpeechHandleRef.current = null;
        setTtsPlayingId((curr) => (curr === msgId ? null : curr));
        opts?.onEnd?.();
      },
    });
    if (!handle.supported) {
      setTtsLoadingId(null);
      setTtsPlayingId(null);
      showToast('Fitur suara perangkat tidak tersedia di browser ini');
      opts?.onEnd?.();
      return;
    }
    browserSpeechHandleRef.current = handle;
  };

  const appendLiveTranscript = (role: 'user' | 'assistant', chunkText: string) => {
    const clean = chunkText.trim();
    if (!clean) return;
    setLiveTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `lt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          role,
          text: clean,
          time: formatNowTime(),
        },
      ];
    });
  };

  const playLivePcmChunk = (base64Pcm: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const bytes = base64ToUint8Array(base64Pcm);
    const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    if (!liveAnalyserRef.current || liveAnalyserRef.current.context !== ctx) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.45;
      analyser.connect(ctx.destination);
      liveAnalyserRef.current = analyser;
      setExternalBalqisAudioAnalyser(analyser);
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(liveAnalyserRef.current);

    const now = ctx.currentTime;
    const queued = Number.isFinite(nextPlayTimeRef.current) ? nextPlayTimeRef.current : now;
    const startAt = queued < now || queued - now > 8 ? now : queued;
    source.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setExternalBalqisSpeechState(true, liveWsOutputBufRef.current || 'Sedang berbicara...');
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0 && !liveSpeakingRef.current) {
            setExternalBalqisSpeechState(false);
          }
        }, 160);
      }
    };
  };

  const speakInteractiveCallReply = (rawText: string, resumeListening: () => void) => {
    liveSpeechHandleRef.current?.cancel();
    liveSpeechHandleRef.current = null;
    liveSpeakingRef.current = true;
    setLivePhase('speaking');
    stopLiveSpeechOnly();

    const interactivePersona: 'buna' | 'balqis' =
      activePersonaRef.current === 'customer-care' ? 'balqis' : 'buna';
    const interactiveVoice =
      interactivePersona === 'balqis'
        ? aiSettings.agentProfiles?.balqis?.voiceName || 'Kore'
        : voiceName || 'Zephyr';
    const handle = speakWithGeminiOrBrowser({
      text: rawText,
      voiceName: interactiveVoice,
      persona: interactivePersona,
      rate: 0.98,
      singing: isSingingReply(rawText),
      onEnd: () => {
        liveSpeechHandleRef.current = null;
        liveSpeakingRef.current = false;
        if (liveActiveRef.current) {
          setLivePhase('listening');
          liveSpeechRestartRef.current = window.setTimeout(() => {
            resumeListening();
          }, getRecommendedMicRestartDelayMs());
        } else {
          setLivePhase('idle');
        }
      },
    });
    if (!handle.supported) {
      liveSpeakingRef.current = false;
      resumeListening();
      return;
    }
    liveSpeechHandleRef.current = handle;
  };

  const processLiveUtterance = async (cleanUtterance: string) => {
    const trimmed = cleanUtterance.trim();
    if (!trimmed) return;

    liveProcessingRef.current = true;
    setLiveInterimText('');
    setLiveError(null);
    appendLiveTranscript('user', trimmed);

    try {
      const voiceCmd = parseStylistVoiceCommand(trimmed, {
        products,
        movies,
        tvChannels,
        preloved,
        trips,
        isAdminAuthed,
        orders,
        cart,
        promoCode,
        discountVouchers,
        shippingCouriers,
        shippingSettings,
      });
      if (voiceCmd) {
        if (voiceCmd.kind === 'add-comment') {
          const modRes = addComment(
            voiceCmd.showcaseKey,
            voiceCmd.authorName,
            voiceCmd.commentText
          );
          if (!modRes.allowed) {
            const blockedMsg =
              modRes.reason ||
              'Maaf, Balqis menahan komentar tersebut karena mengandung bahasa yang tidak pantas.';
            appendLiveTranscript('assistant', blockedMsg);
            speakInteractiveCallReply(blockedMsg, startInteractiveBrowserVoiceLoop);
            return;
          }
          showToast('Komentar suara dipublikasikan');
        }
        if ((voiceCmd.kind === 'search-product' || voiceCmd.kind === 'app-action') && voiceCmd.matchedProductIds) {
          const hits = products.filter((p) => voiceCmd.matchedProductIds?.includes(p.id));
          if (hits.length > 0) setLiveMatchedProducts(hits);
        }
        setLiveSuggestedAction({
          screen: voiceCmd.screen,
          params: voiceCmd.params,
          label: voiceCmd.actionLabel,
        });
        appendLiveTranscript('assistant', voiceCmd.replyText);

        const stayForPreview =
          (voiceCmd.kind === 'search-product' && Boolean(voiceCmd.preferInlinePreview)) ||
          (voiceCmd.kind === 'app-action' && Boolean(voiceCmd.stayOnCurrentScreen));
        const selfLiveModeSwitch =
          voiceCmd.screen === 'ai-assistant' && voiceCmd.params?.aiMode === 'text';

        if (!stayForPreview && !selfLiveModeSwitch) {
          preserveSpeechOnUnmountRef.current = true;
        }
        speakInteractiveCallReply(voiceCmd.replyText, () => {
          if (selfLiveModeSwitch) {
            stopLiveVoice();
            setMode('text');
            return;
          }
          if (voiceCmd.kind === 'app-action') {
            executeBalqisAction(voiceCmd.appAction);
            if (stayForPreview && liveActiveRef.current) {
              startInteractiveBrowserVoiceLoop();
            }
            return;
          }
          if (!stayForPreview && !(voiceCmd.screen === 'ai-assistant' && voiceCmd.params?.aiMode === 'live')) {
            navigate(voiceCmd.screen, voiceCmd.params);
          } else if (liveActiveRef.current) {
            startInteractiveBrowserVoiceLoop();
          }
        });
        return;
      }

      setLivePhase('thinking');
      stopLiveSpeechOnly();

      const recentHistory = liveTranscriptsRef.current.slice(-8).map((item) => ({
        role: item.role,
        text: item.text,
      }));
      const profileContext = formatStyleProfileContext(fitProfile);
      const effectiveSystemPrompt = [aiSettings.systemPrompt, profileContext]
        .filter(Boolean)
        .join('\n');

      const liveChatCtrl = new AbortController();
      const liveChatTimer = window.setTimeout(() => liveChatCtrl.abort(), 14_000);
      let res: Response;
      try {
        res = await fetch('/api/ai/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getAccountAuthHeaders(),
          },
          signal: liveChatCtrl.signal,
          body: JSON.stringify({
            agentRole: 'stylist',
            fastMode: true,
            messages: [...recentHistory, { role: 'user', text: trimmed }],
            settings: {
              assistantName: aiSettings.assistantName?.trim() || 'Buna',
              model: 'gemini-4-hydrogen',
              thinkingLevel: aiSettings.thinkingLevel,
              personaTone: aiSettings.personaTone,
              systemPrompt: effectiveSystemPrompt,
              includeCatalogContext: aiSettings.includeCatalogContext,
            },
            catalogSummary,
          }),
        });
      } finally {
        window.clearTimeout(liveChatTimer);
      }

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        recommendedProductIds?: number[];
        error?: string;
      };
      const rawReply =
        data.reply?.trim() ||
        data.error ||
        'Maaf, silakan ulangi pertanyaan Anda.';

      const { cleanText, actions: aiActions } = extractBalqisActionsFromReply(rawReply, {
        products,
        preloved,
        movies,
        tvChannels,
      });
      const replyText = cleanText || rawReply;

      const matched = matchRecommendedProducts(trimmed, replyText, products, preloved, 3);
      const liveServerProdIds = Array.isArray(data.recommendedProductIds)
        ? data.recommendedProductIds.filter((id): id is number => typeof id === 'number')
        : [];
      const liveMergedIds = Array.from(new Set([...matched.productIds, ...liveServerProdIds])).slice(0, 3);
      if (liveMergedIds.length > 0) {
        setLiveMatchedProducts(products.filter((p) => liveMergedIds.includes(p.id)));
      }
      const guideLink = inferFeatureLinkFromQuestion(trimmed, { trips, isAdminAuthed });
      setLiveSuggestedAction(guideLink);

      appendLiveTranscript('assistant', replyText);
      const willNavigate = aiActions.some(
        (a) => a.type === 'navigate' || a.type === 'go-back' || (a.type === 'ui-event' && Boolean(a.screen))
      );
      if (willNavigate) {
        preserveSpeechOnUnmountRef.current = true;
      }
      if (
        !aiActions.some((a) => a.type === 'handoff-to-balqis') &&
        detectBunaToBalqisHandoffText(replyText)
      ) {
        handoffFromBunaToBalqis('Handoff pembelian & checkout ke BALQIS');
        setActivePersona('customer-care');
      }
      speakInteractiveCallReply(replyText, () => {
        if (aiActions.length > 0) {
          aiActions.forEach((act) => executeBalqisAction(act));
        }
        if (!willNavigate) {
          startInteractiveBrowserVoiceLoop();
        }
      });
    } catch {
      const errReply = 'Koneksi sedang sibuk. Silakan ucapkan pertanyaan Anda kembali.';
      appendLiveTranscript('assistant', errReply);
      speakInteractiveCallReply(errReply, startInteractiveBrowserVoiceLoop);
    } finally {
      liveProcessingRef.current = false;
    }
  };

  const flushLivePendingUtteranceNow = () => {
    if (liveCommitTimerRef.current !== null) {
      window.clearTimeout(liveCommitTimerRef.current);
      liveCommitTimerRef.current = null;
    }
    const ready = livePendingUtteranceRef.current.trim();
    livePendingUtteranceRef.current = '';
    setLiveWaitingFinish(false);
    if (!ready || !liveActiveRef.current || liveProcessingRef.current) return;
    void processLiveUtterance(ready);
  };

  const startVadLiveVoiceLoop = () => {
    if (
      !liveActiveRef.current ||
      liveSpeakingRef.current ||
      liveProcessingRef.current ||
      liveMutedRef.current
    ) {
      return;
    }

    stopLiveSpeechOnly();
    setLivePhase('listening');
    setLiveInterimText('');

    liveVadHandleRef.current = createVadVoiceTurnCapture({
      preferredDeviceId: audioRoute.selectedInputDeviceId,
      silenceStopMs: 780,
      maxTurnMs: 15000,
      onSpeechDetected: () => {
        if (!liveActiveRef.current || liveSpeakingRef.current) return;
        setLiveInterimText('Mendengarkan suara Anda...');
      },
      onTranscript: (transcript) => {
        liveVadHandleRef.current = null;
        setLiveInterimText('');
        if (
          !liveActiveRef.current ||
          liveSpeakingRef.current ||
          liveProcessingRef.current ||
          liveMutedRef.current
        ) {
          return;
        }
        void processLiveUtterance(transcript);
      },
      onEmpty: () => {
        liveVadHandleRef.current = null;
        setLiveInterimText('');
        if (
          liveActiveRef.current &&
          !liveSpeakingRef.current &&
          !liveProcessingRef.current &&
          !liveMutedRef.current
        ) {
          liveSpeechRestartRef.current = window.setTimeout(() => {
            startInteractiveBrowserVoiceLoop();
          }, 160);
        }
      },
      onError: (reason, fatal) => {
        liveVadHandleRef.current = null;
        setLiveInterimText('');
        if (fatal) {
          setLiveError(reason);
          setLivePhase('idle');
          return;
        }
        if (
          liveActiveRef.current &&
          !liveSpeakingRef.current &&
          !liveProcessingRef.current &&
          !liveMutedRef.current
        ) {
          liveSpeechRestartRef.current = window.setTimeout(() => {
            startInteractiveBrowserVoiceLoop();
          }, 600);
        }
      },
    });
  };

  const startInteractiveBrowserVoiceLoop = () => {
    if (
      !liveActiveRef.current ||
      liveSpeakingRef.current ||
      liveProcessingRef.current ||
      liveMutedRef.current
    ) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || liveUseVadFallbackRef.current) {
      if (typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices)) {
        startVadLiveVoiceLoop();
        return;
      }
      setLiveError(
        'Mikrofon browser tidak didukung. Anda tetap dapat mengetik pesan di bawah untuk mendengar jawaban suara Balqis.'
      );
      setLivePhase('idle');
      return;
    }

    stopLiveSpeechOnly();
    liveProcessedIdxRef.current = 0;

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (
          !liveActiveRef.current ||
          liveSpeakingRef.current ||
          liveProcessingRef.current ||
          liveMutedRef.current
        ) {
          return;
        }
        liveConsecutiveNetErrRef.current = 0;

        let interim = '';
        let finalText = '';
        for (let i = Math.max(event.resultIndex, liveProcessedIdxRef.current); i < event.results.length; i++) {
          const item = event.results[i];
          const t = item?.[0]?.transcript || '';
          if (item?.isFinal) {
            finalText += ` ${t}`;
            liveProcessedIdxRef.current = i + 1;
          } else {
            interim += ` ${t}`;
          }
        }

        if (liveCommitTimerRef.current !== null) {
          window.clearTimeout(liveCommitTimerRef.current);
          liveCommitTimerRef.current = null;
        }

        const cleanFinal = finalText.trim();
        if (cleanFinal) {
          livePendingUtteranceRef.current = `${livePendingUtteranceRef.current} ${cleanFinal}`
            .replace(/\s+/g, ' ')
            .trim();
        }

        const preview = `${livePendingUtteranceRef.current} ${interim}`.replace(/\s+/g, ' ').trim();
        setLiveInterimText(preview);

        if (interim.trim()) {
          // User is still mid-sentence; wait patiently until they finish pausing
          setLiveWaitingFinish(false);
          return;
        }

        if (livePendingUtteranceRef.current) {
          setLiveWaitingFinish(true);
          const waitMs = getPatientTurnWaitMs(livePendingUtteranceRef.current);
          liveCommitTimerRef.current = window.setTimeout(() => {
            liveCommitTimerRef.current = null;
            flushLivePendingUtteranceNow();
          }, waitMs);
        }
      };

      recognition.onerror = (evt) => {
        if (evt.error === 'audio-capture' && liveConsecutiveNetErrRef.current < 2) {
          liveConsecutiveNetErrRef.current += 1;
          stopLiveSpeechOnly();
          if (liveActiveRef.current && !liveSpeakingRef.current && !liveMutedRef.current) {
            liveSpeechRestartRef.current = window.setTimeout(() => {
              startInteractiveBrowserVoiceLoop();
            }, getRecommendedMicRestartDelayMs() + 180);
          }
          return;
        }
        if (
          evt.error === 'service-not-allowed' &&
          typeof MediaRecorder !== 'undefined' &&
          Boolean(navigator.mediaDevices)
        ) {
          liveUseVadFallbackRef.current = true;
          stopLiveSpeechOnly();
          startVadLiveVoiceLoop();
          return;
        }
        const errInfo = classifySpeechRecognitionError(evt.error);
        if (errInfo.fatal) {
          setLiveError(errInfo.userMessage);
          setLivePhase('idle');
          return;
        }
        if (evt.error === 'network') {
          liveConsecutiveNetErrRef.current += 1;
          if (liveConsecutiveNetErrRef.current >= 3) {
            if (typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices)) {
              liveUseVadFallbackRef.current = true;
              stopLiveSpeechOnly();
              startVadLiveVoiceLoop();
              return;
            }
            setLiveError(errInfo.userMessage);
            setLivePhase('idle');
          }
        }
      };

      recognition.onend = () => {
        liveSpeechRecRef.current = null;
        if (livePendingUtteranceRef.current.trim() && liveCommitTimerRef.current === null) {
          setLiveWaitingFinish(true);
          const waitMs = getPatientTurnWaitMs(livePendingUtteranceRef.current);
          liveCommitTimerRef.current = window.setTimeout(() => {
            liveCommitTimerRef.current = null;
            flushLivePendingUtteranceNow();
          }, waitMs);
        }
        if (
          liveActiveRef.current &&
          !liveSpeakingRef.current &&
          !liveProcessingRef.current &&
          !liveMutedRef.current
        ) {
          liveSpeechRestartRef.current = window.setTimeout(() => {
            startInteractiveBrowserVoiceLoop();
          }, getRecommendedMicRestartDelayMs() + 30);
        }
      };

      liveSpeechRecRef.current = recognition;
      setLivePhase('listening');
      recognition.start();
    } catch {
      if (liveActiveRef.current) {
        liveSpeechRestartRef.current = window.setTimeout(() => {
          startInteractiveBrowserVoiceLoop();
        }, 600);
      }
    }
  };

  const startBrowserInteractiveCallSession = () => {
    const canCaptureVoice =
      Boolean(getSpeechRecognitionCtor()) ||
      (typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia));
    if (!canCaptureVoice) {
      setLiveError(
        'Browser ini belum mendukung mikrofon suara langsung. Anda dapat mengetik pesan di bawah agar Balqis menjawab lewat suara.'
      );
      setLiveStatus('error');
      return;
    }

    liveUseVadFallbackRef.current = false;
    liveActiveRef.current = true;
    liveConsecutiveNetErrRef.current = 0;
    setLiveStatus('connected');
    setLiveMatchedProducts([]);
    setLiveSuggestedAction(null);
    const welcomeVoice =
      aiSettings.assistantName.trim().toLowerCase() === 'balqis'
        ? `Halo! Aku BALQIS, AI Sales Assistant Bunawan AI. Senang bisa membantu kamu menemukan produk yang tepat. Ada produk tertentu yang sedang kamu cari atau ingin aku bantu rekomendasikan?`
        : `Hai! Aku ${aiSettings.assistantName || 'BUNA'}, personal AI Stylist dari Bunawan AI. Aku siap bantu kamu menemukan kombinasi outfit yang paling cocok untuk setiap momen. Tell me your style!`;
    appendLiveTranscript('assistant', welcomeVoice);
    speakInteractiveCallReply(welcomeVoice, startInteractiveBrowserVoiceLoop);
  };

  const startLiveVoice = async () => {
    if (liveStatus === 'connecting' || liveStatus === 'connected') return;

    if (aiStandbyActive) {
      setAiStandbyActive(false);
    }

    stopActiveTtsPlayback();
    setLiveError(null);
    setLiveStatus('connecting');

    let serverLiveReady = aiStatus.liveAvailable;
    if (!aiStatus.checked) {
      try {
        const res = await fetch('/api/ai/status');
        if (res.ok) {
          const data = (await res.json()) as {
            chatAvailable?: boolean;
            transcribeAvailable?: boolean;
            ttsAvailable?: boolean;
            liveAvailable?: boolean;
          };
          serverLiveReady = Boolean(data.liveAvailable);
          setAiStatus({
            checked: true,
            chatAvailable: Boolean(data.chatAvailable ?? true),
            transcribeAvailable: Boolean(data.transcribeAvailable),
            ttsAvailable: Boolean(data.ttsAvailable),
            liveAvailable: serverLiveReady,
          });
        }
      } catch {
        serverLiveReady = false;
      }
    }

    if (!serverLiveReady) {
      startBrowserInteractiveCallSession();
      return;
    }

    try {
      const stream = await acquireResilientMicrophoneStream(audioRoute.selectedInputDeviceId);
      micStreamRef.current = stream;

      const playbackCtx = createResilientAudioContext(24000);
      if (!playbackCtx) {
        throw new Error('AudioContext tidak tersedia');
      }
      await playbackCtx.resume().catch(() => {});
      playbackCtxRef.current = playbackCtx;
      nextPlayTimeRef.current = playbackCtx.currentTime;
      liveWsOutputBufRef.current = '';

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const livePersona: 'buna' | 'balqis' =
        activePersonaRef.current === 'customer-care' ? 'balqis' : 'buna';
      const liveVoice =
        livePersona === 'balqis'
          ? aiSettings.agentProfiles?.balqis?.voiceName || 'Kore'
          : voiceName || 'Zephyr';
      const liveName =
        livePersona === 'balqis'
          ? aiSettings.agentProfiles?.balqis?.displayName || 'BALQIS'
          : aiSettings.assistantName || 'Buna';
      const qs = new URLSearchParams({
        persona: livePersona,
        name: liveName,
        voice: liveVoice,
        tone: aiSettings.personaTone,
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/api/ai/live?${qs.toString()}`);
      liveWsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            ready?: boolean;
            error?: string;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            turnComplete?: boolean;
            interrupted?: boolean;
          };

          if (msg.error) {
            if (
              !liveActiveRef.current &&
              (getSpeechRecognitionCtor() || typeof MediaRecorder !== 'undefined')
            ) {
              stopLiveVoice(true);
              startBrowserInteractiveCallSession();
              return;
            }
            setLiveError(msg.error);
            setLiveStatus('error');
            stopLiveVoice();
            return;
          }

          if (msg.ready) {
            liveActiveRef.current = true;
            setLiveStatus('connected');

            const inputCtx = createResilientAudioContext(16000);
            if (!inputCtx) return;
            void inputCtx.resume().catch(() => {});
            inputAudioCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;
            processorRef.current = processor;

            processor.onaudioprocess = (audioEvt) => {
              if (!liveActiveRef.current || liveMutedRef.current) return;
              if (!liveWsRef.current || liveWsRef.current.readyState !== WebSocket.OPEN) return;
              const samples = audioEvt.inputBuffer.getChannelData(0);
              const pcm16 = downsampleTo16kPcm(samples, inputCtx.sampleRate);
              const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);
              liveWsRef.current.send(JSON.stringify({ audio: base64 }));
            };

            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
          }

          if (msg.inputTranscript) {
            appendLiveTranscript('user', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            liveWsOutputBufRef.current = `${liveWsOutputBufRef.current} ${msg.outputTranscript}`.trim();
            const parsedOut = extractBalqisActionsFromReply(liveWsOutputBufRef.current, {
              products,
              preloved,
              movies,
              tvChannels,
            });
            if (parsedOut.actions.length > 0) {
              liveWsOutputBufRef.current = '';
              parsedOut.actions.forEach((act) => executeBalqisAction(act));
            }
            const cleanedOut = msg.outputTranscript.replace(/\[\[BALQIS_ACTION:[\s\S]*?\]\]/gi, '').trim();
            if (
              activePersonaRef.current === 'stylist' &&
              !parsedOut.actions.some((a) => a.type === 'handoff-to-balqis') &&
              detectBunaToBalqisHandoffText(liveWsOutputBufRef.current)
            ) {
              handoffFromBunaToBalqis('Handoff pembelian & checkout ke BALQIS');
              setActivePersona('customer-care');
            }
            appendLiveTranscript('assistant', cleanedOut);
          }
          if (msg.turnComplete) {
            liveWsOutputBufRef.current = '';
          }
          if (msg.interrupted) {
            liveWsOutputBufRef.current = '';
            activeSourcesRef.current.forEach((src) => {
              try {
                src.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current.clear();
            setExternalBalqisSpeechState(false);
            if (playbackCtxRef.current) {
              nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
            }
          }
          if (msg.audio) {
            playLivePcmChunk(msg.audio);
          }
        } catch {
          // Ignore invalid socket packet
        }
      };

      ws.onerror = () => {
        if (
          !liveActiveRef.current &&
          (getSpeechRecognitionCtor() || typeof MediaRecorder !== 'undefined')
        ) {
          stopLiveVoice(true);
          startBrowserInteractiveCallSession();
          return;
        }
        setLiveError('Koneksi suara real-time gagal dijangkau.');
        setLiveStatus('error');
        stopLiveVoice();
      };

      ws.onclose = () => {
        if (liveActiveRef.current) {
          stopLiveVoice();
        }
      };
    } catch {
      if (getSpeechRecognitionCtor() || typeof MediaRecorder !== 'undefined') {
        stopLiveVoice(true);
        startBrowserInteractiveCallSession();
        return;
      }
      setLiveError('Izin mikrofon diperlukan untuk percakapan suara dengan Balqis.');
      setLiveStatus('error');
      stopLiveVoice();
    }
  };

  const clearingSelfRef = useRef(false);

  const performClearChatHistory = (opts?: { fromEvent?: boolean; preserveSpeech?: boolean }) => {
    const initialMsgs: AiChatMessage[] = [
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: aiSettings.welcomeMessage,
        time: formatNowTime(),
      },
    ];
    if (!opts?.preserveSpeech && !aiStandbySpeaking) {
      stopActiveTtsPlayback();
    }
    setMessages(initialMsgs);
    setLiveTranscripts([]);
    setLiveMatchedProducts([]);
    setLiveSuggestedAction(null);
    setLiveInterimText('');
    setCommandActions({});
    setDictationNotice(null);
    try {
      localStorage.removeItem(AI_HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (!opts?.fromEvent) {
      clearingSelfRef.current = true;
      dispatchBalqisUiAction({ type: 'ai-control', action: 'clear-chat' });
      clearingSelfRef.current = false;
    }
    showToast('Riwayat chat dengan Balqis berhasil dihapus');
  };

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type === 'ai-control' && evt.action === 'clear-chat') {
        if (clearingSelfRef.current) return;
        performClearChatHistory({ fromEvent: true, preserveSpeech: true });
      }
    });
  });

  const handleClearChat = () => {
    performClearChatHistory();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard fallback
    }
  };

  const handleToggleBluetooth = async () => {
    if (bluetoothBusy) return;
    setBluetoothBusy(true);
    try {
      const res = await toggleBluetoothAudioMode();
      showToast(res.message);
      if (
        liveActiveRef.current &&
        !liveSpeakingRef.current &&
        !liveProcessingRef.current &&
        !liveMutedRef.current &&
        !liveWsRef.current
      ) {
        stopLiveSpeechOnly();
        window.setTimeout(() => startInteractiveBrowserVoiceLoop(), 220);
      }
    } finally {
      setBluetoothBusy(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) & Sub-Toolbar (Tablet/Desktop) */}
      <header className="sticky md:static top-2 md:top-0 z-40 mx-2.5 md:mx-0 mt-2 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/92 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-3 md:px-6 py-2 md:py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="hidden sm:block font-body text-label-sm text-light-primary truncate">
                {activePersona === 'customer-care'
                  ? 'AI Sales Agent · Rekomendasi, Harga, Stok, Keranjang & Checkout'
                  : (aiSettings.tagline || '').replace(/\s*\((?:google\s+gemini|gemini[^)]*|openrouter(?:\.ai)?[^)]*)\)\s*/gi, ' ').trim()}
              </p>
              <h1 className="font-headline text-title-lg sm:text-headline-md md:text-headline-lg text-light-on-surface truncate">
                {activePersona === 'customer-care'
                  ? 'BALQIS · AI Sales Agent'
                  : aiSettings.assistantName?.trim() || 'Buna'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {aiSettings.enabled && (
              <button
                type="button"
                {...standbyHold.bind}
                onClick={standbyHold.wrapClick(toggleAiStandby)}
                title="Ketuk atau tahan 3 detik: Standby Suara Balqis (ucapkan off/selesai untuk berhenti)"
                className={`relative overflow-visible select-none touch-none whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full font-body text-label-sm border transition-all ${
                  standbyHold.isHolding
                    ? 'bg-pink-600/90 text-white border-pink-300 atelier-pink-neon-hold'
                    : aiStandbyActive && isBalqisSpeaking
                      ? 'bg-pink-600/95 text-white border-pink-200 atelier-pink-neon-speaking'
                      : aiStandbyActive
                        ? 'bg-glass-surface text-pink-200 border-pink-400/80 atelier-pink-neon-standby'
                        : isBalqisSpeaking
                          ? 'bg-pink-600/90 text-white border-pink-300 atelier-pink-neon-speaking'
                          : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant hover:border-pink-400'
                }`}
              >
                {(standbyHold.isHolding || isBalqisSpeaking) && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-full border-2 border-pink-400/80 atelier-pink-neon-ring"
                  />
                )}
                {isBalqisSpeaking ? (
                  <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                    <span className="w-0.5 h-2 rounded-full bg-white atelier-pink-voice-bar" />
                    <span className="w-0.5 h-3.5 rounded-full bg-pink-100 atelier-pink-voice-bar [animation-delay:0.16s]" />
                    <span className="w-0.5 h-2.5 rounded-full bg-white atelier-pink-voice-bar [animation-delay:0.32s]" />
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {standbyHold.isHolding || aiStandbyActive ? 'graphic_eq' : 'mic'}
                  </span>
                )}
                <span>
                  {standbyHold.isHolding
                    ? `Tahan ${Math.max(1, Math.ceil((3000 * (100 - standbyHold.holdProgress)) / 100000))}d`
                    : isBalqisSpeaking
                      ? 'Bicara'
                      : aiStandbyActive
                        ? 'Standby'
                        : 'Standby'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClearChat}
              aria-label="Hapus semua riwayat chat dengan Balqis"
              title="Hapus semua riwayat chat & live transcript dengan Balqis"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                delete_sweep
              </span>
              <span className="hidden min-[380px]:inline">Clear</span>
              <span className="hidden sm:inline">Chat</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-4 md:px-6 pt-2 md:pt-5 pb-36 md:pb-6 grid grid-cols-1 md:grid-cols-12 gap-3.5 md:gap-5 lg:gap-7 items-stretch">
        {/* Left Sidebar on Tablet/Desktop, Below Chat Frame on Mobile */}
        <aside className="order-2 md:order-1 md:col-span-5 lg:col-span-4 flex flex-col gap-3.5 min-w-0 md:max-h-[clamp(500px,calc(100dvh-176px),780px)] md:overflow-y-auto md:pr-1">
          <section className="shrink-0 rounded-xl bg-glass-surface text-on-glass-surface p-4 shadow-md flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-champagne-cream text-on-champagne-cream flex items-center justify-center shrink-0 shadow-md">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[22px]"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-body text-title-md text-on-glass-surface truncate">
                  {aiSettings.assistantName}
                </h2>
                <p className="font-body text-label-sm text-champagne-cream truncate">
                  Asisten Personal &amp; Voice Stylist
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-sm">
                {aiSettings.includeCatalogContext ? 'Sinkron Katalog Live' : 'Mode Umum'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                {aiSettings.enabled ? 'Aktif' : 'Nonaktif'}
              </span>
              <button
                type="button"
                disabled={bluetoothBusy}
                onClick={() => void handleToggleBluetooth()}
                aria-pressed={audioRoute.isBluetooth}
                aria-label={
                  audioRoute.isBluetooth
                    ? 'Nonaktifkan mode audio Bluetooth'
                    : 'Aktifkan mode audio Bluetooth'
                }
                title={
                  audioRoute.isBluetooth
                    ? `Bluetooth Aktif (${audioRoute.outputLabel}) — ketuk untuk menonaktifkan`
                    : 'Ketuk untuk mengaktifkan audio Bluetooth'
                }
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-body text-label-sm transition-colors disabled:opacity-60 ${
                  audioRoute.isBluetooth
                    ? 'bg-sky-500/25 border-sky-300/60 text-sky-100 hover:bg-sky-500/35'
                    : 'bg-on-glass-surface/15 border-on-glass-surface/30 text-on-glass-surface/85 hover:bg-on-glass-surface/25'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {audioRoute.isBluetooth ? 'bluetooth_audio' : 'bluetooth'}
                </span>
                <span>
                  {bluetoothBusy
                    ? 'Bluetooth...'
                    : audioRoute.isBluetooth
                      ? 'Bluetooth Aktif'
                      : 'Bluetooth Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDevicePanelOpen((v) => !v)}
                aria-expanded={devicePanelOpen}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 border border-champagne-cream/40 text-champagne-cream font-body text-label-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  settings_voice
                </span>
                <span>Perangkat ({platformCaps.osLabel})</span>
              </button>
            </div>

            {devicePanelOpen && (
              <div className="mt-1 rounded-xl bg-on-glass-surface/10 border border-champagne-cream/30 p-3 flex flex-col gap-2 text-on-glass-surface">
                <div className="flex items-center justify-between gap-2 text-[11px] font-body text-champagne-cream/90">
                  <span>
                    {platformCaps.osLabel} · {platformCaps.browserLabel}
                  </span>
                  <span className="font-semibold">
                    {audioRoute.micPermission === 'granted'
                      ? 'Mic Siap'
                      : audioRoute.micPermission === 'denied'
                        ? 'Mic Diblokir'
                        : 'Mic Publik'}
                  </span>
                </div>
                {audioRoute.availableInputs.length > 0 && (
                  <label className="flex flex-col gap-0.5">
                    <span className="font-body text-[10px] text-champagne-cream/85">
                      Mikrofon Input
                    </span>
                    <select
                      aria-label="Pilih mikrofon input Balqis"
                      value={audioRoute.selectedInputDeviceId || ''}
                      onChange={(e) => setPreferredAudioInputDevice(e.target.value || null)}
                      className="w-full rounded-lg bg-light-surface text-light-on-surface px-2 py-1 font-body text-[11px]"
                    >
                      <option value="">Otomatis ({audioRoute.inputLabel})</option>
                      {audioRoute.availableInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {audioRoute.availableOutputs.length > 0 && platformCaps.supportsOutputSelection && (
                  <label className="flex flex-col gap-0.5">
                    <span className="font-body text-[10px] text-champagne-cream/85">
                      Speaker Output
                    </span>
                    <select
                      aria-label="Pilih speaker output Balqis"
                      value={audioRoute.selectedOutputDeviceId || ''}
                      onChange={(e) => setPreferredAudioOutputDevice(e.target.value || null)}
                      className="w-full rounded-lg bg-light-surface text-light-on-surface px-2 py-1 font-body text-[11px]"
                    >
                      <option value="">Otomatis ({audioRoute.outputLabel})</option>
                      {audioRoute.availableOutputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  disabled={deviceCheckBusy}
                  onClick={async () => {
                    setDeviceCheckBusy(true);
                    const res = await ensureDeviceAccessPreflight();
                    setDeviceCheckBusy(false);
                    if (res.ok) {
                      showToast(`Mic & speaker siap (${res.route.inputLabel})`);
                    } else if (res.reason) {
                      showToast(res.reason);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    mic_external_on
                  </span>
                  <span>
                    {deviceCheckBusy ? 'Memeriksa Perangkat...' : 'Izinkan & Uji Mic + Speaker'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Personal Body Fit & Activity Profile */}
          {aiSettings.enabled && (
            <section
              aria-label="Profil Ukuran Tubuh dan Aktivitas"
              className="shrink-0 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFitPanelOpen((v) => !v)}
                  aria-expanded={fitPanelOpen}
                  className="flex items-center gap-2 text-left min-w-0 flex-1"
                >
                  <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
                    straighten
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-body text-title-md text-light-on-surface truncate">
                      Profil Ukuran &amp; Outfit
                    </h2>
                    <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                      Sesuaikan tinggi, berat, pinggang, kulit &amp; sepatu
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {hasAnyStyleProfileData(fitProfile) && (
                    <button
                      type="button"
                      onClick={() => setFitProfile(EMPTY_STYLE_PROFILE)}
                      className="font-body text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFitPanelOpen((v) => !v)}
                    aria-label={fitPanelOpen ? 'Tutup form profil ukuran' : 'Buka form profil ukuran'}
                    className="w-8 h-8 rounded-lg bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {fitPanelOpen ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                </div>
              </div>

              {fitPanelOpen && (
                <div className="flex flex-col gap-2.5 pt-1 border-t border-light-outline-variant/50">
                  <div className="grid grid-cols-3 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Tinggi (cm)
                      </span>
                      <input
                        type="number"
                        min={100}
                        max={230}
                        inputMode="numeric"
                        placeholder="160"
                        value={fitProfile.heightCm}
                        onChange={(e) =>
                          setFitProfile((prev) => ({ ...prev, heightCm: e.target.value }))
                        }
                        className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-label-md tabular-nums text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Berat (kg)
                      </span>
                      <input
                        type="number"
                        min={25}
                        max={250}
                        inputMode="numeric"
                        placeholder="54"
                        value={fitProfile.weightKg}
                        onChange={(e) =>
                          setFitProfile((prev) => ({ ...prev, weightKg: e.target.value }))
                        }
                        className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-label-md tabular-nums text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Pinggang (cm)
                      </span>
                      <input
                        type="number"
                        min={40}
                        max={180}
                        inputMode="numeric"
                        placeholder="70"
                        value={fitProfile.waistCm}
                        onChange={(e) =>
                          setFitProfile((prev) => ({ ...prev, waistCm: e.target.value }))
                        }
                        className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-label-md tabular-nums text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <label className="sm:col-span-3 flex flex-col gap-1">
                      <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Warna Kulit
                      </span>
                      <select
                        value={fitProfile.skinTone}
                        onChange={(e) =>
                          setFitProfile((prev) => ({ ...prev, skinTone: e.target.value }))
                        }
                        className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        {SKIN_TONE_OPTIONS.map((opt) => (
                          <option key={opt.label} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Ukuran Sepatu
                      </span>
                      <input
                        type="text"
                        placeholder="38 / 24 cm"
                        value={fitProfile.shoeSize}
                        onChange={(e) =>
                          setFitProfile((prev) => ({ ...prev, shoeSize: e.target.value }))
                        }
                        className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-label-md tabular-nums text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                      Preferensi Gaya
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-light-surface-container-high">
                      {(
                        [
                          { id: 'bebas', label: 'Bebas' },
                          { id: 'non-hijab', label: 'Non-Hijab' },
                          { id: 'hijab', label: 'Hijab' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setFitProfile((prev) => ({ ...prev, hijabPreference: opt.id }))
                          }
                          className={`px-2 py-1 rounded-md font-body text-[11px] font-medium whitespace-nowrap transition-colors ${
                            fitProfile.hijabPreference === opt.id
                              ? 'bg-light-primary text-light-on-primary shadow-sm'
                              : 'text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[11px] font-medium text-light-on-surface-variant">
                      Kegiatan / Aktivitas
                    </span>
                    <input
                      type="text"
                      list="atelier-activity-presets"
                      placeholder="Contoh: Kerja kantor, kondangan, gym, travelling..."
                      value={fitProfile.activity}
                      onChange={(e) =>
                        setFitProfile((prev) => ({ ...prev, activity: e.target.value }))
                      }
                      className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <datalist id="atelier-activity-presets">
                      {ACTIVITY_PRESETS.map((act) => (
                        <option key={act} value={act} />
                      ))}
                    </datalist>
                  </label>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (mode !== 'text') setMode('text');
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        chatStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                      void sendMessage(buildOutfitConsultationPrompt(fitProfile));
                    }}
                    className="w-full mt-0.5 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-55 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      checkroom
                    </span>
                    <span>Rekomendasikan Outfit</span>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Quick Prompts */}
          {aiSettings.enabled && activeQuickPrompts.length > 0 && mode === 'text' && (
            <section
              aria-label="Pertanyaan Cepat"
              className="shrink-0 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  {activePersona === 'customer-care'
                    ? 'Tanya BALQIS · AI Sales Agent'
                    : 'Saran Cepat · BUNA Stylist'}
                </h2>
                <span className="font-body text-label-sm text-light-primary">Ketuk tanya</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {activeQuickPrompts.map((prompt, idx) => (
                  <button
                    key={`${idx}-${prompt}`}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        chatStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                      void sendMessage(prompt);
                    }}
                    className="text-left px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface transition-colors flex items-center justify-between gap-2 disabled:opacity-60"
                  >
                    <span className="leading-snug">{prompt}</span>
                    <span
                      className="material-symbols-outlined text-[15px] text-light-primary shrink-0"
                      aria-hidden="true"
                    >
                      send
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Direct Store & All Features Shortcuts (Roll Open / Roll Close Frame) */}
          <section
            aria-label="Pintasan Buka Semua Halaman dan Fitur"
            className="shrink-0 flex flex-col gap-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShortcutsPanelOpen((v) => !v)}
                aria-expanded={shortcutsPanelOpen}
                className="flex items-center gap-2 text-left min-w-0 flex-1 min-h-[40px]"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-light-primary shrink-0"
                  aria-hidden="true"
                >
                  apps
                </span>
                <div className="min-w-0">
                  <h2 className="font-body text-title-md text-light-on-surface leading-tight">
                    Buka Halaman &amp; Fitur
                  </h2>
                  <p className="font-body text-[11px] text-light-on-surface-variant leading-tight mt-0.5">
                    {shortcutsPanelOpen
                      ? 'Ketuk shortcut untuk langsung membuka halaman'
                      : '20 pintasan halaman · Ketuk untuk buka'}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setShortcutsPanelOpen((v) => !v)}
                aria-expanded={shortcutsPanelOpen}
                aria-label={
                  shortcutsPanelOpen
                    ? 'Tutup daftar shortcut halaman & fitur'
                    : 'Buka daftar shortcut halaman & fitur'
                }
                className="w-9 h-9 rounded-lg bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:text-light-primary shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {shortcutsPanelOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            </div>

            {shortcutsPanelOpen && (
              <div className="pt-2 border-t border-light-outline-variant/50 grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2 md:max-h-[260px] md:overflow-y-auto md:pr-0.5">
                {(
                  [
                    { label: 'Beranda & Tema', icon: 'home', screen: 'home' },
                    { label: 'Map & Filter Tujuan', icon: 'map', screen: 'map-nav' },
                    { label: 'Navigasi Penuh', icon: 'navigation', screen: 'map-nav', params: { navAutoStart: true } },
                    { label: 'Etalase Produk', icon: 'storefront', screen: 'etalase', params: { cat: 'all' } },
                    { label: 'Koleksi Preloved', icon: 'shopping_bag', screen: 'preloved' },
                    { label: 'High Value 3D', icon: 'view_in_ar', screen: '3d-showroom' },
                    { label: 'Pemesanan Jastip', icon: 'flight_takeoff', screen: 'jastip' },
                    { label: 'My Trip & Jadwal', icon: 'luggage', screen: 'mytrip' },
                    { label: 'Post Trip Map', icon: 'share_location', screen: 'post-trip' },
                    { label: 'Private Fitting', icon: 'checkroom', screen: 'booking' },
                    { label: 'Keranjang & Promo', icon: 'shopping_cart', screen: 'cart' },
                    { label: 'Checkout & QRIS', icon: 'qr_code_2', screen: 'checkout' },
                    { label: 'Daftar Pemesan', icon: 'receipt_long', screen: 'pemesan' },
                    { label: 'My Diary', icon: 'auto_stories', screen: 'my-diary' },
                    { label: 'Kalender & Libur', icon: 'calendar_month', screen: 'kalender' },
                    { label: 'Kolom Komentar', icon: 'forum', screen: 'komentar' },
                    { label: 'My Channel YouTube', icon: 'smart_display', screen: 'hiburan', params: { hiburanMode: 'movies' } },
                    { label: 'Free TV Live', icon: 'live_tv', screen: 'hiburan', params: { hiburanMode: 'tv' } },
                    { label: 'Game 4 Fun', icon: 'sports_esports', screen: 'hiburan', params: { hiburanMode: 'games' } },
                    { label: 'Download APK & iOS', icon: 'install_mobile', screen: 'download-apk' },
                  ] as Array<{ label: string; icon: string; screen: ScreenId; params?: ScreenParams }>
                )
                  .filter((item) => item.label !== 'Private Fitting' || bookingSettings.privateFittingEnabled)
                  .map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate(item.screen, item.params)}
                    className="min-h-[42px] px-2.5 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary active:bg-light-primary-container/30 font-body text-[12px] font-medium text-light-on-surface text-left leading-snug flex items-center gap-2 transition-colors"
                  >
                    <span
                      className="material-symbols-outlined text-[16px] text-light-primary shrink-0"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 break-words">{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>

        {/* Right Chat Stage (First Above-the-Fold on Mobile) */}
        <section
          ref={chatStageRef}
          aria-label="Ruang Percakapan My AI Assistant"
          className="order-1 md:order-2 md:col-span-7 lg:col-span-8 rounded-2xl md:rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 shadow-sm flex flex-col min-h-0 h-[clamp(420px,calc(100dvh-204px),680px)] md:h-[clamp(500px,calc(100dvh-176px),780px)] overflow-hidden scroll-mt-20"
        >
          {/* Mode Bar: Text + Dictate/TTS vs Real-Time Voice Call */}
          {aiSettings.enabled && (
            <div className="border-b border-light-outline-variant/60 bg-light-surface-container-lowest px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
              <div className="inline-flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-full bg-light-surface-container-high min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (liveStatus === 'connected') stopLiveVoice();
                    setMode('text');
                  }}
                  className={`px-2.5 lg:px-3 py-1 rounded-full font-body text-[11.5px] sm:text-label-sm whitespace-nowrap inline-flex items-center gap-1 sm:gap-1.5 transition-colors ${
                    mode === 'text'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] sm:text-[15px]" aria-hidden="true">
                    chat
                  </span>
                  <span>Chat &amp; Dikte</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`px-2.5 lg:px-3 py-1 rounded-full font-body text-[11.5px] sm:text-label-sm whitespace-nowrap inline-flex items-center gap-1 sm:gap-1.5 transition-colors ${
                    mode === 'live'
                      ? 'bg-glass-surface text-champagne-cream shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] sm:text-[15px]" aria-hidden="true">
                    graphic_eq
                  </span>
                  <span>Live Voice</span>
                  <span className="hidden sm:inline">Call</span>
                </button>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden lg:inline font-body text-label-sm text-light-on-surface-variant">
                  {mode === 'live' ? 'Percakapan Suara 2 Arah' : 'Suara & Teks'}
                </span>
                <button
                  type="button"
                  onClick={handleClearChat}
                  aria-label="Clear chat history dengan Balqis"
                  title="Hapus riwayat chat & transkrip percakapan Balqis"
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full bg-light-surface-container-high hover:bg-rose-500/15 border border-light-outline-variant/70 hover:border-rose-400/60 text-light-on-surface hover:text-rose-700 font-body text-[11px] font-medium transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    delete_sweep
                  </span>
                  <span className="hidden sm:inline">Clear Chat</span>
                </button>
              </div>
            </div>
          )}

          {/* Persona Switcher: Buna (Gemini AI Stylist) vs Balqis (OpenRouter.ai Customer Care) */}
          {aiSettings.enabled && mode === 'text' && (
            <div className="border-b border-light-outline-variant/50 bg-light-surface-container-low px-2.5 sm:px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div
                role="tablist"
                aria-label="Pilih Asisten AI Bunawan Atelier"
                className="inline-flex items-center gap-1 p-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant/50"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePersona === 'stylist'}
                  onClick={() => handleSelectPersonaTab('stylist')}
                  className={`px-2.5 py-1 rounded-full font-body text-[11.5px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    activePersona === 'stylist'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <img
                    src={BUNA_PORTRAIT_IMG}
                    alt="BUNA"
                    className="w-4 h-4 rounded-full object-cover object-top border border-white/50 shrink-0"
                  />
                  <span>Buna · AI Stylist</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePersona === 'customer-care'}
                  onClick={() => handleSelectPersonaTab('customer-care')}
                  className={`px-2.5 py-1 rounded-full font-body text-[11.5px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    activePersona === 'customer-care'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <img
                    src={BALQIS_PORTRAIT_IMG}
                    alt="BALQIS"
                    className="w-4 h-4 rounded-full object-cover object-top border border-violet-200/70 shrink-0"
                  />
                  <span>BALQIS · AI Sales Agent</span>
                </button>
              </div>
              <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                {activePersona === 'customer-care'
                  ? 'Rekomendasi, Stok, Keranjang, Checkout & Pesanan'
                  : 'Styling A–F, Suara, Map Lunea & YouTube'}
              </span>
            </div>
          )}

          {!aiSettings.enabled ? (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-3">
              <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
                smart_toy
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                My AI Assistant Sedang Dinonaktifkan
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                Fitur asisten AI saat ini sedang dijeda dari pengaturan Admin. Anda tetap dapat menjelajahi katalog produk dan layanan kami.
              </p>
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
              >
                Jelajahi Produk
              </button>
            </div>
          ) : mode === 'live' ? (
            <div className="flex-1 min-h-0 flex flex-col justify-between p-2.5 sm:p-4 md:p-5 gap-2.5 sm:gap-4 overflow-y-auto">
              <div className="rounded-xl bg-glass-surface text-on-glass-surface p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 border-2 ${
                      liveStatus === 'connected'
                        ? 'bg-champagne-cream text-on-champagne-cream border-white'
                        : 'bg-on-glass-surface/15 text-champagne-cream border-champagne-cream/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]" aria-hidden="true">
                      {liveStatus === 'connected' ? 'record_voice_over' : 'mic'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-headline text-title-sm sm:text-title-md text-champagne-cream truncate">
                      {aiSettings.assistantName?.trim() || 'Buna'} Live Voice — Panggilan Suara 2 Arah
                    </h3>
                    <p className="font-body text-[11.5px] sm:text-label-sm text-on-glass-surface/85 leading-snug">
                      {liveStatus === 'connected'
                        ? livePhase === 'speaking'
                          ? 'AI Stylist sedang menjawab lewat suara...'
                          : livePhase === 'thinking'
                            ? 'Menyiapkan rekomendasi & pratinjau...'
                            : liveMuted
                              ? 'Mikrofon sedang dibisukan'
                              : 'Tersambung — silakan berbicara langsung dalam Bahasa Indonesia'
                        : liveStatus === 'connecting'
                          ? 'Menghubungkan sesi suara...'
                          : 'Mulai panggilan suara untuk berbicara langsung & lihat pratinjau produk'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:shrink-0">
                  <button
                    type="button"
                    disabled={bluetoothBusy}
                    onClick={() => void handleToggleBluetooth()}
                    aria-pressed={audioRoute.isBluetooth}
                    title={
                      audioRoute.isBluetooth
                        ? 'Bluetooth Aktif — ketuk untuk menonaktifkan'
                        : 'Ketuk untuk mengaktifkan audio Bluetooth'
                    }
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-body text-label-sm transition-colors disabled:opacity-60 ${
                      audioRoute.isBluetooth
                        ? 'bg-sky-500/25 border-sky-300/60 text-sky-100 hover:bg-sky-500/35'
                        : 'bg-on-glass-surface/15 border-champagne-cream/40 text-champagne-cream/85 hover:bg-on-glass-surface/25'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {audioRoute.isBluetooth ? 'bluetooth_audio' : 'bluetooth'}
                    </span>
                    <span>{audioRoute.isBluetooth ? 'BT Aktif' : 'BT Off'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={deviceCheckBusy}
                    onClick={async () => {
                      setDeviceCheckBusy(true);
                      const res = await ensureDeviceAccessPreflight();
                      setDeviceCheckBusy(false);
                      if (res.ok) {
                        setLiveError(null);
                        showToast(`Mic & speaker siap (${res.route.inputLabel})`);
                      } else if (res.reason) {
                        setLiveError(res.reason);
                        showToast(res.reason);
                      }
                    }}
                    title="Izinkan & uji mikrofon/speaker lintas perangkat & OS"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 border border-champagne-cream/40 text-champagne-cream font-body text-label-sm transition-colors disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      settings_voice
                    </span>
                    <span>{deviceCheckBusy ? 'Uji...' : 'Uji Mic'}</span>
                  </button>
                </div>
              </div>

              {liveError && (
                <div className="rounded-lg bg-light-error-container text-light-on-error-container px-3.5 py-2 font-body text-label-sm flex flex-wrap items-center justify-between gap-2">
                  <span>{liveError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={deviceCheckBusy}
                      onClick={async () => {
                        setDeviceCheckBusy(true);
                        const res = await ensureDeviceAccessPreflight();
                        setDeviceCheckBusy(false);
                        if (res.ok) {
                          setLiveError(null);
                          liveConsecutiveNetErrRef.current = 0;
                          if (liveActiveRef.current) {
                            startInteractiveBrowserVoiceLoop();
                          }
                          showToast(`Perangkat siap (${res.route.inputLabel})`);
                        } else if (res.reason) {
                          showToast(res.reason);
                        }
                      }}
                      className="px-3 py-1 rounded-full bg-light-surface text-light-on-surface border border-light-outline-variant font-body text-[11px] font-semibold"
                    >
                      Izinkan &amp; Uji Mic
                    </button>
                    {liveStatus === 'connected' && (
                      <button
                        type="button"
                        onClick={() => {
                          setLiveError(null);
                          liveConsecutiveNetErrRef.current = 0;
                          startInteractiveBrowserVoiceLoop();
                        }}
                        className="px-3 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px] font-semibold"
                      >
                        Hubungkan Mic Ulang
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Live Transcriptions Feed */}
              <div className="flex-1 min-h-[150px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 sm:p-3.5 overflow-y-auto flex flex-col gap-2.5">
                {liveTranscripts.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 text-light-on-surface-variant py-6 sm:py-8">
                    <span className="material-symbols-outlined text-[28px] sm:text-[30px] text-light-primary" aria-hidden="true">
                      hearing
                    </span>
                    <p className="font-body text-label-lg text-light-on-surface">
                      Transkrip Percakapan Suara Langsung
                    </p>
                    <p className="font-body text-label-sm max-w-sm">
                      Ketuk <strong>Mulai Panggilan Suara</strong> lalu ngobrol santai soal gosip lokal, berita viral, joke receh, film layar lebar Indonesia, atau belanja &amp; buka fitur Bunawan Atelier.
                    </p>
                  </div>
                ) : (
                  liveTranscripts.map((item) => (
                    <div
                      key={item.id}
                      className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-3 sm:px-3.5 py-2 font-body text-[14px] sm:text-body-md break-words [overflow-wrap:anywhere] ${
                        item.role === 'user'
                          ? 'self-end bg-light-primary text-light-on-primary rounded-br-sm'
                          : 'self-start bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface rounded-bl-sm'
                      }`}
                    >
                      <p>{item.text}</p>
                      <span className="block text-[10px] opacity-75 mt-0.5">
                        {item.role === 'user' ? 'Anda' : aiSettings.assistantName} · {item.time}
                      </span>
                    </div>
                  ))
                )}

                {liveInterimText && (
                  <div className="self-end max-w-[85%] rounded-2xl rounded-br-sm bg-light-primary/20 text-light-on-surface px-3.5 py-2 font-body text-label-sm flex flex-wrap items-center gap-2">
                    <span>“{liveInterimText}”</span>
                    {liveWaitingFinish && (
                      <button
                        type="button"
                        onClick={flushLivePendingUtteranceNow}
                        className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[10px] font-semibold"
                      >
                        Kirim Sekarang
                      </button>
                    )}
                  </div>
                )}

                {liveMatchedProducts.length > 0 && (
                  <div className="pt-2 border-t border-light-outline-variant/50 flex flex-col gap-2">
                    <p className="font-body text-label-sm font-semibold text-light-primary">
                      Pratinjau Produk Direkomendasikan:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {liveMatchedProducts.map((prod) => (
                        <div
                          key={prod.id}
                          className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2 flex items-center gap-2.5"
                        >
                          <div className="w-14 h-14 rounded-md shrink-0 bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-0.5 overflow-hidden">
                            <AtelierImage
                              src={prod.img}
                              alt={prod.name}
                              className={`${getFrameScaleClass(prod.photoScaleMode)} rounded-sm`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                              {prod.name}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-light-primary">
                              {formatRp(prod.price)}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewProduct(prod);
                                  setPreviewVariant(prod.variants[0] || 'Standard');
                                }}
                                className="font-body text-[11px] font-semibold text-light-primary hover:underline"
                              >
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('detail', { productId: prod.id })}
                                className="font-body text-[11px] text-light-on-surface-variant hover:underline"
                              >
                                Detail
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {liveSuggestedAction && (
                  <div className="pt-2 border-t border-light-outline-variant/40">
                    <button
                      type="button"
                      onClick={() => navigate(liveSuggestedAction.screen, liveSuggestedAction.params)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                    >
                      <span>{liveSuggestedAction.label}</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {liveStatus === 'connected' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = liveTextInput.trim();
                    if (!q || liveProcessingRef.current) return;
                    setLiveTextInput('');
                    if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
                      appendLiveTranscript('user', q);
                      liveWsRef.current.send(JSON.stringify({ text: q }));
                    } else {
                      liveSpeechHandleRef.current?.cancel();
                      liveSpeechHandleRef.current = null;
                      cancelAllBrowserSpeech();
                      liveSpeakingRef.current = false;
                      void processLiveUtterance(q);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={liveTextInput}
                    onChange={(e) => setLiveTextInput(e.target.value)}
                    placeholder={`Ketik ke ${aiSettings.assistantName}...`}
                    aria-label="Kirim pesan suara alternatif di mode panggilan suara"
                    className="flex-1 min-w-0 rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-[16px] md:text-label-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!liveTextInput.trim()}
                    className="px-3.5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm disabled:opacity-50 shrink-0"
                  >
                    Kirim
                  </button>
                </form>
              )}

              {/* Call Controls */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {liveStatus === 'connected' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveMuted((prev) => {
                          const next = !prev;
                          if (next) {
                            stopLiveSpeechOnly();
                          } else if (!liveSpeakingRef.current && !liveProcessingRef.current) {
                            window.setTimeout(() => startInteractiveBrowserVoiceLoop(), 200);
                          }
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full font-body text-label-lg border transition-colors ${
                        liveMuted
                          ? 'bg-champagne-cream text-on-champagne-cream border-light-primary'
                          : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {liveMuted ? 'mic_off' : 'mic'}
                      </span>
                      <span>{liveMuted ? 'Suara Dibisukan' : 'Bisukan Mikrofon'}</span>
                    </button>
                    {livePhase === 'speaking' && (
                      <button
                        type="button"
                        onClick={() => {
                          liveSpeechHandleRef.current?.cancel();
                          liveSpeechHandleRef.current = null;
                          cancelAllBrowserSpeech();
                          liveSpeakingRef.current = false;
                          setLivePhase('listening');
                          if (!liveMutedRef.current) {
                            startInteractiveBrowserVoiceLoop();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-high text-light-on-surface border border-light-outline-variant font-body text-label-lg"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          stop_circle
                        </span>
                        <span>Jeda &amp; Bicara</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => stopLiveVoice(false)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-error text-light-on-error font-body text-label-lg shadow-sm hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        call_end
                      </span>
                      <span>Akhiri Panggilan</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={liveStatus === 'connecting'}
                    onClick={() => void startLiveVoice()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container disabled:opacity-55"
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                      call
                    </span>
                    <span>
                      {liveStatus === 'connecting' ? 'Menghubungkan...' : 'Mulai Panggilan Suara'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="hidden sm:flex border-b border-light-outline-variant/50 bg-light-surface-container-lowest/90 px-3.5 py-2 items-center gap-2 shrink-0">
                <span className="material-symbols-outlined text-[16px] text-light-primary shrink-0" aria-hidden="true">
                  auto_awesome
                </span>
                <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                  Ngobrol &amp; riset terkini: <strong className="text-light-on-surface">Gosip Lokal &amp; Viral</strong> · <strong className="text-light-on-surface">Kejadian Unik &amp; Jokes</strong> · <strong className="text-light-on-surface">Film Bioskop Indonesia</strong> · <strong className="text-light-on-surface">Fashion, Culinary &amp; Fitur Atelier</strong>
                </p>
              </div>
              {/* Messages Feed */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3.5 md:p-5 flex flex-col gap-2.5 sm:gap-3">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isSpeaking = ttsPlayingId === msg.id;
                  const isSynthLoading = ttsLoadingId === msg.id;
                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col min-w-0 max-w-[90%] sm:max-w-[85%] md:max-w-[80%] ${
                        isUser ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3 sm:px-3.5 py-2 sm:py-2.5 shadow-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full font-body text-[14px] sm:text-body-md leading-relaxed ${
                          isUser
                            ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                            : msg.error
                              ? 'bg-light-error-container text-light-on-error-container border border-light-error/30 rounded-bl-sm'
                              : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant/60 rounded-bl-sm'
                        }`}
                      >
                        {!isUser && !msg.error && (msg.agentName || msg.agentRole) && (
                          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-body text-light-on-surface-variant">
                            <img
                              src={msg.agentRole === 'customer-care' ? BALQIS_PORTRAIT_IMG : BUNA_PORTRAIT_IMG}
                              alt={msg.agentRole === 'customer-care' ? 'BALQIS' : 'BUNA'}
                              className={`w-5 h-5 rounded-full object-cover object-top border shrink-0 ${
                                msg.agentRole === 'customer-care'
                                  ? 'border-indigo-400/70'
                                  : 'border-pink-400/60'
                              }`}
                            />
                            <span
                              className={`font-semibold ${
                                msg.agentRole === 'customer-care'
                                  ? 'text-indigo-700 dark:text-violet-300'
                                  : 'text-light-primary'
                              }`}
                            >
                              {msg.agentName ||
                                (msg.agentRole === 'customer-care'
                                  ? 'BALQIS'
                                  : aiSettings.assistantName?.trim() || 'BUNA')}
                            </span>
                          </div>
                        )}
                        <p>{msg.text}</p>
                        {!isUser && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-light-outline-variant/40 flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1 font-body text-[11px] font-semibold text-light-primary">
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                travel_explore
                              </span>
                              <span>
                                Sumber Referensi{' '}
                                {msg.agentName ||
                                  (msg.agentRole === 'customer-care'
                                    ? 'BALQIS'
                                    : aiSettings.assistantName?.trim() || 'BUNA')}
                                :
                              </span>
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, sIdx) => (
                                <a
                                  key={`${src.url}-${sIdx}`}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 hover:border-light-primary font-body text-[11px] text-light-primary max-w-full"
                                >
                                  <span className="truncate max-w-[200px]">{src.title}</span>
                                  <span className="material-symbols-outlined text-[12px] shrink-0" aria-hidden="true">
                                    open_in_new
                                  </span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        {!isUser && commandActions[msg.id] && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(commandActions[msg.id].screen, commandActions[msg.id].params)
                            }
                            className="mt-2.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                          >
                            <span>{commandActions[msg.id].label}</span>
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              arrow_forward
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Inline Recommended / Searched Product Previews */}
                      {!isUser &&
                        Array.isArray(msg.recommendedProductIds) &&
                        msg.recommendedProductIds.length > 0 && (
                          <div className="mt-2 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {msg.recommendedProductIds
                              .map((pid) => products.find((p) => p.id === pid && p.active))
                              .filter((p): p is Product => Boolean(p))
                              .map((prod) => (
                                <div
                                  key={prod.id}
                                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 flex items-center gap-2.5 shadow-sm"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewProduct(prod);
                                      setPreviewVariant(prod.variants[0] || 'Standard');
                                    }}
                                    aria-label={`Lihat pratinjau ${prod.name}`}
                                    className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-0.5"
                                  >
                                    <AtelierImage
                                      src={prod.img}
                                      alt={prod.name}
                                      className={`${getFrameScaleClass(prod.photoScaleMode)} rounded`}
                                    />
                                  </button>
                                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                                    <span className="font-body text-[10px] text-light-on-surface-variant truncate">
                                      {prod.catLabel} ·{' '}
                                      {prod.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'}
                                    </span>
                                    <h3 className="font-body text-label-md font-semibold text-light-on-surface truncate">
                                      {prod.name}
                                    </h3>
                                    <p className="font-mono text-label-sm font-semibold tabular-nums text-light-primary">
                                      {formatRp(prod.price)}
                                    </p>
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPreviewProduct(prod);
                                          setPreviewVariant(prod.variants[0] || 'Standard');
                                        }}
                                        className="px-2.5 py-1 rounded-md bg-light-surface-container-high hover:bg-light-primary-container text-light-on-surface font-body text-[11px] font-medium whitespace-nowrap transition-colors"
                                      >
                                        Preview
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          addToCart({
                                            productId: prod.id,
                                            name: prod.name,
                                            variant: prod.variants[0] || 'Standard',
                                            price: prod.price,
                                            qty: 1,
                                            img: prod.img,
                                          });
                                          showToast(`${prod.name} ditambahkan ke keranjang`);
                                        }}
                                        className="px-2.5 py-1 rounded-md bg-light-primary hover:bg-light-primary-container text-light-on-primary font-body text-[11px] font-medium whitespace-nowrap transition-colors"
                                      >
                                        + Keranjang
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                      {/* Inline Preloved Previews when queried */}
                      {!isUser &&
                        Array.isArray(msg.recommendedPrelovedIds) &&
                        msg.recommendedPrelovedIds.length > 0 && (
                          <div className="mt-2 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {msg.recommendedPrelovedIds
                              .map((pid) => preloved.find((p) => p.id === pid && !p.sold))
                              .filter((p): p is NonNullable<typeof p> => Boolean(p))
                              .map((item) => (
                                <div
                                  key={item.id}
                                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 flex items-center gap-2.5 shadow-sm"
                                >
                                  <div className="w-14 h-14 rounded-lg shrink-0 bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-0.5 overflow-hidden">
                                    <AtelierImage
                                      src={item.img}
                                      alt={item.name}
                                      className={`${getFrameScaleClass(item.photoScaleMode)} rounded`}
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="font-body text-[10px] text-light-on-surface-variant block truncate">
                                      Preloved · {item.cond}
                                    </span>
                                    <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                                      {item.name}
                                    </p>
                                    <p className="font-mono text-[11px] tabular-nums text-light-primary">
                                      {formatRp(item.price)}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => navigate('preloved')}
                                      className="mt-1 font-body text-[11px] font-semibold text-light-primary hover:underline"
                                    >
                                      Lihat Koleksi Preloved
                                    </button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                      <div className="flex items-center gap-2.5 mt-1 px-1">
                        <span className="font-body text-[10px] text-light-on-surface-variant">
                          {isUser ? 'Anda' : aiSettings.assistantName} · {msg.time}
                        </span>
                        {!isUser && !msg.error && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handlePlayTts(msg.id, msg.text)}
                              disabled={isSynthLoading}
                              className="inline-flex items-center gap-0.5 font-body text-[10px] text-light-primary hover:underline disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                {isSpeaking
                                  ? 'stop_circle'
                                  : isSingingReply(msg.text)
                                    ? 'music_note'
                                    : 'volume_up'}
                              </span>
                              <span>
                                {isSynthLoading
                                  ? 'Memuat...'
                                  : isSpeaking
                                    ? 'Berhenti'
                                    : isSingingReply(msg.text)
                                      ? 'Nyanyikan'
                                      : 'Dengarkan'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.text)}
                              className="font-body text-[10px] text-light-primary hover:underline"
                            >
                              {copiedId === msg.id ? 'Tersalin' : 'Salin'}
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}

                {loading && (
                  <div className="self-start flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-light-surface-container-lowest border border-light-outline-variant/60">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-primary animate-spin"
                      aria-hidden="true"
                    >
                      progress_activity
                    </span>
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      {aiSettings.assistantName} sedang menyiapkan jawaban...
                    </span>
                  </div>
                )}

                <div ref={scrollBottomRef} />
              </div>

              {dictationNotice && (
                <div className="border-t border-light-outline-variant/40 bg-champagne-cream/25 px-3.5 py-1.5 font-body text-label-sm text-light-on-surface">
                  {dictationNotice}
                </div>
              )}

              {/* Voice Command Quick Strip & Always-Visible Voice Toggles */}
              <div className="border-t border-light-outline-variant/40 bg-light-surface-container-low/80 px-2.5 sm:px-3 py-1.5 sm:py-2 flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-1.5 overflow-x-auto">
                  <span className="hidden sm:inline font-body text-[11px] font-semibold text-light-primary whitespace-nowrap shrink-0">
                    Perintah Cepat:
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAutoSpeakVoice((v) => !v)}
                      aria-pressed={autoSpeakVoice}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full font-body text-[10.5px] sm:text-[11px] font-medium border whitespace-nowrap transition-colors ${
                        autoSpeakVoice
                          ? 'bg-emerald-600/15 text-emerald-700 border-emerald-500/40'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant'
                      }`}
                    >
                      <span className="sm:hidden">{autoSpeakVoice ? 'Suara: Aktif' : 'Suara: Manual'}</span>
                      <span className="hidden sm:inline">
                        {autoSpeakVoice ? 'Suara Balasan: Aktif' : 'Suara Balasan: Manual'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceAutoSend((v) => !v)}
                      aria-pressed={voiceAutoSend}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full font-body text-[10.5px] sm:text-[11px] font-medium border whitespace-nowrap transition-colors ${
                        voiceAutoSend
                          ? 'bg-light-primary/15 text-light-primary border-light-primary/40'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant'
                      }`}
                    >
                      <span className="sm:hidden">{voiceAutoSend ? 'Auto-Kirim: Aktif' : 'Auto-Kirim: Manual'}</span>
                      <span className="hidden sm:inline">
                        {voiceAutoSend ? 'Auto-Kirim Suara: Aktif' : 'Auto-Kirim Suara: Manual'}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {[
                    'Cara memilih produk, pesan & bayar',
                    'Petunjuk semua fitur',
                    'Buka Map & Navigasi',
                    'Mulai navigasi ke Plaza Indonesia',
                    'Tunjukkan preview tas',
                    'Buka My Diary',
                    'Buka Kalender',
                    'Putar playlist YouTube',
                    'Buka Game 4 Fun',
                    'Buka Free TV Live',
                  ].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(cmd, { fromVoice: true })}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[11px] text-light-on-surface whitespace-nowrap shrink-0 transition-colors"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Composer with Voice Command & Dictation */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-2.5 sm:px-3 py-2 sm:py-2.5 flex items-center gap-1.5 sm:gap-2 shrink-0"
              >
                <button
                  type="button"
                  {...standbyHold.bind}
                  onClick={standbyHold.wrapClick(() => void handleToggleDictation())}
                  disabled={loading || isTranscribing}
                  aria-label={
                    aiStandbyActive
                      ? 'Mode Standby aktif — ucapkan off/selesai atau ketuk untuk berbicara'
                      : isRecording
                        ? 'Hentikan rekaman perintah suara'
                        : 'Ucapkan perintah suara atau tahan 3 detik untuk Standby'
                  }
                  title="Ketuk: Dikte Suara · Tahan 3 detik: Standby Terus-Menerus Balqis"
                  className={`relative w-10 h-10 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 transition-all select-none touch-none border ${
                    standbyHold.isHolding
                      ? 'bg-pink-600/95 text-white border-pink-300 scale-105 atelier-pink-neon-hold'
                      : isBalqisSpeaking
                        ? 'bg-pink-600/95 text-white border-pink-200 atelier-pink-neon-speaking'
                        : aiStandbyActive
                          ? 'bg-glass-surface text-pink-200 border-pink-400/80 atelier-pink-neon-standby'
                          : isRecording
                            ? 'bg-light-error text-light-on-error border-red-300 animate-pulse'
                            : 'bg-light-surface-container-high text-light-primary border-transparent hover:bg-light-primary-container hover:text-light-on-primary-container'
                  } disabled:opacity-50`}
                >
                  {(standbyHold.isHolding || isBalqisSpeaking) && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1 rounded-full border-2 border-pink-400/80 atelier-pink-neon-ring"
                    />
                  )}
                  {isBalqisSpeaking && !isTranscribing ? (
                    <span className="relative z-10 inline-flex items-end gap-0.5 h-4" aria-hidden="true">
                      <span className="w-0.5 h-2.5 rounded-full bg-white atelier-pink-voice-bar" />
                      <span
                        className="w-0.5 h-4 rounded-full bg-pink-100 atelier-pink-voice-bar"
                        style={{ animationDelay: '0.16s' }}
                      />
                      <span
                        className="w-0.5 h-3 rounded-full bg-white atelier-pink-voice-bar"
                        style={{ animationDelay: '0.32s' }}
                      />
                    </span>
                  ) : (
                    <span
                      className={`relative z-10 material-symbols-outlined text-[19px] ${isTranscribing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    >
                      {isTranscribing
                        ? 'progress_activity'
                        : standbyHold.isHolding
                          ? 'mic'
                          : aiStandbyActive
                            ? 'graphic_eq'
                            : isRecording
                              ? 'stop'
                              : 'mic'}
                    </span>
                  )}
                </button>

                <input
                  type="text"
                  enterKeyHint="send"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                  placeholder={
                    isRecording
                      ? 'Mendengarkan suara...'
                      : isTranscribing
                        ? 'Mengubah suara ke teks...'
                        : `Tanya ${aiSettings.assistantName}...`
                  }
                  aria-label="Tulis pesan atau perintah untuk My AI Assistant"
                  className="flex-1 min-w-0 rounded-full bg-light-surface-container-low border border-light-outline-variant px-3.5 sm:px-4 py-2 font-body text-[16px] md:text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Kirim pesan ke Balqis"
                  className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-4 sm:py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-50 shrink-0"
                >
                  <span className="hidden sm:inline">Kirim</span>
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    send
                  </span>
                </button>
              </form>
            </>
          )}
        </section>
      </main>

      {/* Quick Product Preview Modal */}
      {previewProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${previewProduct.name}`}
          className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-light-surface border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col">
            <div className="relative aspect-[4/3] w-full bg-light-surface-container-high flex items-center justify-center p-2 overflow-hidden">
              <AtelierImage
                src={previewProduct.img}
                alt={previewProduct.name}
                className={`${getFrameScaleClass(previewProduct.photoScaleMode)} rounded-lg`}
              />
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                aria-label="Tutup pratinjau produk"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-glass-surface/85 text-on-glass-surface flex items-center justify-center hover:bg-glass-surface"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <div className="p-4 flex flex-col gap-3">
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  {previewProduct.catLabel} ·{' '}
                  {previewProduct.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'} · Stok{' '}
                  <span className="tabular-nums">{previewProduct.stock}</span>
                </p>
                <h2 className="font-headline text-headline-sm text-light-on-surface mt-0.5">
                  {previewProduct.name}
                </h2>
                <p className="font-mono text-title-md font-semibold tabular-nums text-light-primary mt-1">
                  {formatRp(previewProduct.price)}
                </p>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed line-clamp-3">
                {previewProduct.desc}
              </p>

              {(previewProduct.material || previewProduct.dimensions) && (
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 px-3 py-2 font-body text-label-sm text-light-on-surface-variant flex flex-col gap-0.5">
                  {previewProduct.material && (
                    <span>
                      <strong className="text-light-on-surface">Bahan:</strong> {previewProduct.material}
                    </span>
                  )}
                  {previewProduct.dimensions && (
                    <span>
                      <strong className="text-light-on-surface">Ukuran:</strong> {previewProduct.dimensions}
                    </span>
                  )}
                </div>
              )}

              {previewProduct.variants.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="font-body text-label-sm font-medium text-light-on-surface">
                    Pilih Varian:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {previewProduct.variants.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setPreviewVariant(v)}
                        className={`px-3 py-1 rounded-lg font-body text-label-sm border transition-colors ${
                          previewVariant === v
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = previewProduct.id;
                    setPreviewProduct(null);
                    navigate('detail', { productId: targetId });
                  }}
                  className="px-4 py-2 rounded-lg bg-light-surface-container-high text-light-on-surface font-body text-label-lg hover:bg-light-surface-container-highest transition-colors whitespace-nowrap"
                >
                  Buka Detail Penuh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addToCart({
                      productId: previewProduct.id,
                      name: previewProduct.name,
                      variant: previewVariant || previewProduct.variants[0] || 'Standard',
                      price: previewProduct.price,
                      qty: 1,
                      img: previewProduct.img,
                    });
                    showToast(`${previewProduct.name} ditambahkan ke keranjang`);
                    setPreviewProduct(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors whitespace-nowrap"
                >
                  + Keranjang
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating Bottom Navigation Below Footer */}
      <MobileFloatingFooterDock activeScreen="ai-assistant" variant="home" />
    </div>
  );
}
