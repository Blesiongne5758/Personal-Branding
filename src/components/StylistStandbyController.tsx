import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, MAP_PROVIDER_PRESETS } from '../data/initialData';
import { buildAtelierCatalogSummary } from '../lib/buildCatalogSummary';
import { matchRecommendedProducts } from '../lib/productRecommendationMatcher';
import { formatStyleProfileContext, loadSavedStyleProfile } from '../lib/styleProfile';
import { AiChatSource, Product } from '../types/atelier';
import {
  dispatchBalqisUiAction,
  extractBalqisActionsFromReply,
  subscribeBalqisUiAction,
} from '../utils/balqisActions';
import { getFrameScaleClass } from '../utils/imageTransform';
import {
  AudioRouteState,
  BrowserSpeechRecognition,
  buildStandbyGreetingText,
  cancelAllBrowserSpeech,
  classifySpeechRecognitionError,
  getAudioRouteState,
  getRecommendedMicRestartDelayMs,
  getSpeechRecognitionCtor,
  isSingingReply,
  isSingingRequest,
  notifyMicReleasedForBluetooth,
  SpeakBrowserHandle,
  speakWithGeminiOrBrowser,
  subscribeAudioRouteChange,
  unlockBrowserSpeech,
} from '../utils/stylistSpeech';
import {
  FeatureNavigationSuggestion,
  inferFeatureLinkFromQuestion,
  parseStylistVoiceCommand,
} from '../utils/voiceCommands';
import { AtelierImage } from './AtelierImage';

const STOP_STANDBY_PATTERN =
  /^(?:off|selesai|sudah\s+selesai|matikan|nonaktifkan|tutup|stop|berhenti|cukup(?:\s+dulu)?)(?:\s+(?:balqis|my\s*ai|ai|standby|suara|asisten))?$|(?:\b(?:matikan|nonaktifkan|hentikan|berhenti|tutup|stop|akhiri|selesai)\s+(?:mode\s+)?(?:standby|balqis|my\s*ai|asisten)\b|\b(?:standby|balqis|my\s*ai)\s+(?:off|mati|selesai)\b|\bsudah\s+selesai\b)/i;

export function StylistStandbyController() {
  const {
    aiStandbyActive,
    setAiStandbyActive,
    setAiStandbySpeaking,
    aiSettings,
    products,
    preloved,
    trips,
    movies,
    tvChannels,
    diaryPosts,
    calendarEvents,
    activeTheme,
    activeHolidayCelebration,
    mapSettings,
    apkSettings,
    paymentSettings,
    customMapDestinations,
    getAdminAuthHeaders,
    isAdminAuthed,
    screen,
    navigate,
    executeBalqisAction,
    addComment,
    addToCart,
    showToast,
  } = useAtelier();

  const [standbyPhase, setStandbyPhase] = useState<
    'listening' | 'thinking' | 'speaking' | 'unsupported' | 'denied' | 'error'
  >('listening');
  const [interimText, setInterimText] = useState('');
  const [lastHeardText, setLastHeardText] = useState('');
  const [lastReplyText, setLastReplyText] = useState('');
  const [lastSources, setLastSources] = useState<AiChatSource[]>([]);
  const [matchedProducts, setMatchedProducts] = useState<Product[]>([]);
  const [suggestedAction, setSuggestedAction] = useState<FeatureNavigationSuggestion | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [audioRoute, setAudioRoute] = useState<AudioRouteState>(() => getAudioRouteState());

  useEffect(() => subscribeAudioRouteChange(setAudioRoute), []);

  const activeRef = useRef(aiStandbyActive);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const speechHandleRef = useRef<SpeakBrowserHandle | null>(null);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const consecutiveNetErrorsRef = useRef(0);
  const processedIdxRef = useRef(0);
  const historyRef = useRef<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const clearingSelfRef = useRef(false);

  const resetStandbyHistoryLocal = useCallback(() => {
    historyRef.current = [];
    setInterimText('');
    setLastHeardText('');
    setLastReplyText('');
    setLastSources([]);
    setMatchedProducts([]);
    setSuggestedAction(null);
    try {
      localStorage.removeItem('bunawan-ai-chat-v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleClearStandbyHistory = useCallback(() => {
    resetStandbyHistoryLocal();
    clearingSelfRef.current = true;
    dispatchBalqisUiAction({ type: 'ai-control', action: 'clear-chat' });
    clearingSelfRef.current = false;
    showToast('Riwayat chat dengan Balqis dihapus');
  }, [resetStandbyHistoryLocal, showToast]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type === 'ai-control' && evt.action === 'clear-chat') {
        if (clearingSelfRef.current) return;
        resetStandbyHistoryLocal();
      }
    });
  }, [resetStandbyHistoryLocal]);

  useEffect(() => {
    activeRef.current = aiStandbyActive;
  }, [aiStandbyActive]);

  const catalogSummary = useMemo(
    () =>
      buildAtelierCatalogSummary({
        includeCatalogContext: aiSettings.includeCatalogContext,
        products,
        preloved,
        trips,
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
        formatRp,
      }),
    [
      activeHolidayCelebration,
      activeTheme,
      aiSettings.includeCatalogContext,
      apkSettings,
      calendarEvents,
      customMapDestinations,
      diaryPosts,
      isAdminAuthed,
      mapSettings,
      movies,
      paymentSettings,
      preloved,
      products,
      trips,
      tvChannels,
    ]
  );

  const stopRecognitionOnly = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
      notifyMicReleasedForBluetooth();
    }
  }, []);

  const startRecognitionRef = useRef<() => void>(() => {});

  const speakStandbyReply = useCallback(
    (rawText: string, onDone?: () => void, opts?: { singing?: boolean }) => {
      speechHandleRef.current?.cancel();
      speechHandleRef.current = null;
      isSpeakingRef.current = true;
      setPlaybackBlocked(false);
      setStandbyPhase('speaking');
      setAiStandbySpeaking(true);
      stopRecognitionOnly();

      const handle = speakWithGeminiOrBrowser({
        text: rawText,
        voiceName: 'Zephyr',
        rate: 0.98,
        singing: opts?.singing,
        onStart: () => {
          if (activeRef.current) {
            setPlaybackBlocked(false);
            setAiStandbySpeaking(true);
          }
        },
        onPlaybackBlocked: () => {
          if (activeRef.current) {
            setPlaybackBlocked(true);
          }
        },
        onEnd: () => {
          speechHandleRef.current = null;
          isSpeakingRef.current = false;
          setAiStandbySpeaking(false);
          onDone?.();
          if (activeRef.current && !fatalErrorRef.current) {
            setStandbyPhase('listening');
            restartTimerRef.current = window.setTimeout(() => {
              startRecognitionRef.current();
            }, getRecommendedMicRestartDelayMs());
          }
        },
      });
      if (!handle.supported) {
        restartTimerRef.current = window.setTimeout(() => {
          isSpeakingRef.current = false;
          setAiStandbySpeaking(false);
          onDone?.();
          if (activeRef.current && !fatalErrorRef.current) {
            setStandbyPhase('listening');
            startRecognitionRef.current();
          }
        }, 1800);
        return;
      }
      speechHandleRef.current = handle;
    },
    [setAiStandbySpeaking, stopRecognitionOnly]
  );

  const interruptSpeechAndListen = useCallback(() => {
    speechHandleRef.current?.cancel();
    speechHandleRef.current = null;
    cancelAllBrowserSpeech();
    isSpeakingRef.current = false;
    setAiStandbySpeaking(false);
    fatalErrorRef.current = false;
    consecutiveNetErrorsRef.current = 0;
    setErrorDetail(null);
    if (activeRef.current) {
      setStandbyPhase('listening');
      restartTimerRef.current = window.setTimeout(() => {
        startRecognitionRef.current();
      }, 150);
    }
  }, [setAiStandbySpeaking]);

  const handleSpokenUtterance = useCallback(
    async (utterance: string) => {
      const clean = utterance.trim();
      if (!clean || isProcessingRef.current || !activeRef.current) return;

      isProcessingRef.current = true;
      setLastHeardText(clean);
      setInterimText('');
      setErrorDetail(null);

      try {
        if (STOP_STANDBY_PATTERN.test(clean)) {
          const farewell =
            'Oke siap bestie sayang, makasih udah ngobrol seru dan ketawa bareng Balqis ya! Aku off dulu nih, jangan kangen lama-lama yaa, dadah!';
          setLastReplyText(farewell);
          setLastSources([]);
          setSuggestedAction(null);
          speakStandbyReply(farewell, () => {
            setAiStandbySpeaking(false);
            setAiStandbyActive(false);
          });
          return;
        }

        const voiceCmd = parseStylistVoiceCommand(clean, {
          products,
          movies,
          tvChannels,
          preloved,
          trips,
          isAdminAuthed,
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
              setMatchedProducts([]);
              setSuggestedAction(null);
              setLastReplyText(blockedMsg);
              speakStandbyReply(blockedMsg);
              return;
            }
            showToast('Komentar suara dipublikasikan');
          }
          if (
            (voiceCmd.kind === 'search-product' || voiceCmd.kind === 'app-action') &&
            voiceCmd.matchedProductIds
          ) {
            const hits = products.filter((p) => voiceCmd.matchedProductIds?.includes(p.id));
            setMatchedProducts(hits.slice(0, 2));
          } else {
            setMatchedProducts([]);
          }
          setSuggestedAction({
            screen: voiceCmd.screen,
            params: voiceCmd.params,
            label: voiceCmd.actionLabel,
          });
          if (voiceCmd.kind === 'app-action') {
            executeBalqisAction(voiceCmd.appAction);
          } else {
            const stayInHud =
              voiceCmd.kind === 'search-product' && Boolean(voiceCmd.preferInlinePreview);
            if (!stayInHud) {
              navigate(voiceCmd.screen, voiceCmd.params);
            }
          }
          setLastSources([]);
          setLastReplyText(voiceCmd.replyText);
          speakStandbyReply(voiceCmd.replyText);
          return;
        }

        setStandbyPhase('thinking');
        stopRecognitionOnly();

        const profileCtx = formatStyleProfileContext(loadSavedStyleProfile());
        const effectiveSystemPrompt = [aiSettings.systemPrompt, profileCtx].filter(Boolean).join('\n');

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAdminAuthHeaders(),
          },
          body: JSON.stringify({
            messages: [...historyRef.current.slice(-6), { role: 'user', text: clean }],
            settings: {
              assistantName: aiSettings.assistantName,
              model: aiSettings.model,
              thinkingLevel: aiSettings.thinkingLevel,
              personaTone: aiSettings.personaTone,
              systemPrompt: effectiveSystemPrompt,
              includeCatalogContext: aiSettings.includeCatalogContext,
            },
            catalogSummary,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          sources?: AiChatSource[];
          error?: string;
        };

        const rawReply =
          data.reply?.trim() ||
          data.error ||
          'Ihhh maaf bestie, suaranya agak putus dikit nih. Coba bilang ulang yuk, mau bahas berita viral, film bioskop, joke, atau Bunawan Atelier?';

        const { cleanText, actions: aiActions } = extractBalqisActionsFromReply(rawReply, {
          products,
          preloved,
          movies,
          tvChannels,
        });
        if (aiActions.length > 0) {
          aiActions.forEach((act) => executeBalqisAction(act));
        }

        const replyText = cleanText || rawReply;
        const validSources = Array.isArray(data.sources)
          ? data.sources.filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
          : [];
        setLastSources(validSources.slice(0, 4));

        const prodMatch = matchRecommendedProducts(clean, replyText, products, preloved, 2);
        setMatchedProducts(
          prodMatch.productIds.length > 0
            ? products.filter((p) => prodMatch.productIds.includes(p.id)).slice(0, 2)
            : []
        );
        const guideLink = inferFeatureLinkFromQuestion(clean, { trips, isAdminAuthed });
        setSuggestedAction(guideLink);

        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'user', text: clean },
          { role: 'assistant', text: replyText },
        ];
        setLastReplyText(replyText);
        speakStandbyReply(replyText, undefined, {
          singing: isSingingRequest(clean) || isSingingReply(replyText),
        });
      } catch {
        const fallback = 'Koneksi sedang sibuk. Silakan ucapkan pertanyaan Anda kembali.';
        setLastSources([]);
        setLastReplyText(fallback);
        speakStandbyReply(fallback);
      } finally {
        isProcessingRef.current = false;
      }
    },
    [
      addComment,
      aiSettings.assistantName,
      aiSettings.includeCatalogContext,
      aiSettings.model,
      aiSettings.personaTone,
      aiSettings.systemPrompt,
      aiSettings.thinkingLevel,
      catalogSummary,
      executeBalqisAction,
      getAdminAuthHeaders,
      isAdminAuthed,
      movies,
      navigate,
      preloved,
      products,
      setAiStandbyActive,
      showToast,
      speakStandbyReply,
      stopRecognitionOnly,
      trips,
      tvChannels,
    ]
  );

  const handleSpokenUtteranceRef = useRef(handleSpokenUtterance);
  handleSpokenUtteranceRef.current = handleSpokenUtterance;

  const startRecognition = useCallback(() => {
    if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current || fatalErrorRef.current) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      fatalErrorRef.current = true;
      setStandbyPhase('unsupported');
      setErrorDetail('Browser belum mendukung pengenalan suara langsung.');
      return;
    }

    stopRecognitionOnly();
    processedIdxRef.current = 0;

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current) return;
        consecutiveNetErrorsRef.current = 0;

        let interim = '';
        let newlyFinal = '';

        for (let i = Math.max(event.resultIndex, processedIdxRef.current); i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item?.isFinal) {
            newlyFinal += ` ${text}`;
            processedIdxRef.current = i + 1;
          } else {
            interim += ` ${text}`;
          }
        }

        setInterimText(interim.trim());

        const finalClean = newlyFinal.trim();
        if (finalClean) {
          void handleSpokenUtteranceRef.current(finalClean);
        }
      };

      recognition.onerror = (evt) => {
        if (evt.error === 'audio-capture' && consecutiveNetErrorsRef.current < 2) {
          consecutiveNetErrorsRef.current += 1;
          stopRecognitionOnly();
          if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
            restartTimerRef.current = window.setTimeout(() => {
              startRecognitionRef.current();
            }, getRecommendedMicRestartDelayMs() + 340);
          }
          return;
        }
        const info = classifySpeechRecognitionError(evt.error);
        if (info.fatal) {
          fatalErrorRef.current = true;
          setStandbyPhase(evt.error === 'audio-capture' ? 'error' : 'denied');
          setErrorDetail(info.userMessage);
          showToast(info.userMessage);
          return;
        }
        if (evt.error === 'network') {
          consecutiveNetErrorsRef.current += 1;
          if (consecutiveNetErrorsRef.current >= 8) {
            fatalErrorRef.current = true;
            setStandbyPhase('error');
            setErrorDetail(info.userMessage);
          }
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (
          activeRef.current &&
          !isSpeakingRef.current &&
          !isProcessingRef.current &&
          !fatalErrorRef.current
        ) {
          restartTimerRef.current = window.setTimeout(() => {
            startRecognitionRef.current();
          }, getRecommendedMicRestartDelayMs() + 80);
        }
      };

      recognitionRef.current = recognition;
      setErrorDetail(null);
      setStandbyPhase('listening');
      recognition.start();
    } catch {
      if (activeRef.current && !fatalErrorRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          startRecognitionRef.current();
        }, 700);
      }
    }
  }, [showToast, stopRecognitionOnly]);

  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

  const assistantNameRef = useRef(aiSettings.assistantName);
  assistantNameRef.current = aiSettings.assistantName;
  const setAiStandbySpeakingRef = useRef(setAiStandbySpeaking);
  setAiStandbySpeakingRef.current = setAiStandbySpeaking;
  const speakStandbyReplyRef = useRef(speakStandbyReply);
  speakStandbyReplyRef.current = speakStandbyReply;
  const stopRecognitionOnlyRef = useRef(stopRecognitionOnly);
  stopRecognitionOnlyRef.current = stopRecognitionOnly;

  useEffect(() => {
    if (!aiStandbyActive || !aiSettings.enabled) {
      fatalErrorRef.current = false;
      consecutiveNetErrorsRef.current = 0;
      isSpeakingRef.current = false;
      isProcessingRef.current = false;
      setAiStandbySpeakingRef.current(false);
      speechHandleRef.current?.cancel();
      speechHandleRef.current = null;
      stopRecognitionOnlyRef.current();
      cancelAllBrowserSpeech();
      setInterimText('');
      setErrorDetail(null);
      return;
    }

    fatalErrorRef.current = false;
    consecutiveNetErrorsRef.current = 0;
    setPlaybackBlocked(false);
    setMinimized(false);
    setErrorDetail(null);
    setSuggestedAction(null);
    const greetingText = buildStandbyGreetingText(assistantNameRef.current);
    setLastReplyText(greetingText);
    speakStandbyReplyRef.current(greetingText);

    return () => {
      setAiStandbySpeakingRef.current(false);
      speechHandleRef.current?.cancel();
      speechHandleRef.current = null;
      stopRecognitionOnlyRef.current();
      cancelAllBrowserSpeech();
    };
  }, [aiSettings.enabled, aiStandbyActive]);

  if (!aiStandbyActive || !aiSettings.enabled) return null;

  const isBalqisSpeaking = standbyPhase === 'speaking';
  const statusLabel =
    standbyPhase === 'denied'
      ? 'Izin mikrofon diperlukan'
      : standbyPhase === 'error'
        ? 'Koneksi suara terhenti'
        : standbyPhase === 'unsupported'
          ? 'Suara browser belum didukung'
          : standbyPhase === 'thinking'
            ? 'Memproses perintah & jawaban...'
            : isBalqisSpeaking
              ? 'Balqis sedang berbicara · Neon Aktif'
              : 'Standby Aktif · Ucapkan perintah / "off" / "selesai"';

  const hasNoBottomNavBar =
    screen === 'admin' ||
    screen === 'login-admin' ||
    screen === '3d-showroom' ||
    screen === 'map-nav';

  return (
    <aside
      aria-label="Status Mode Standby AI Stylist"
      className={`fixed ${
        hasNoBottomNavBar ? 'bottom-4' : 'bottom-[102px]'
      } md:bottom-5 right-3 left-3 md:left-auto md:w-[360px] z-[60] pointer-events-auto`}
    >
      <div
        className={`rounded-2xl bg-glass-surface/95 text-on-glass-surface border backdrop-blur-lg shadow-2xl overflow-hidden transition-all duration-300 ${
          isBalqisSpeaking
            ? 'border-pink-400 atelier-pink-neon-speaking'
            : 'border-pink-400/55 atelier-pink-neon-standby'
        }`}
      >
        <div
          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b transition-colors ${
            isBalqisSpeaking
              ? 'bg-pink-600/35 border-pink-300/45'
              : 'bg-light-primary-container/35 border-champagne-cream/25'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
              {(standbyPhase === 'listening' || isBalqisSpeaking) && (
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-80 ${
                    isBalqisSpeaking
                      ? 'bg-pink-400 atelier-pink-neon-ring'
                      : 'bg-pink-400 animate-ping'
                  }`}
                />
              )}
              <span
                className={`relative inline-flex rounded-full h-3 w-3 ${
                  standbyPhase === 'denied' || standbyPhase === 'unsupported'
                    ? 'bg-rose-400'
                    : isBalqisSpeaking
                      ? 'bg-pink-300 shadow-[0_0_10px_#ff4fa6]'
                      : standbyPhase === 'thinking'
                        ? 'bg-amber-300'
                        : 'bg-pink-400'
                }`}
              />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-body text-label-sm font-semibold text-pink-200 truncate">
                  {aiSettings.assistantName} Standby
                </p>
                {audioRoute.isBluetooth && (
                  <span
                    title={`Audio Bluetooth Aktif: ${audioRoute.outputLabel}`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-500/25 border border-sky-300/45 text-sky-100 font-body text-[9px] font-semibold shrink-0"
                  >
                    <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                      bluetooth_audio
                    </span>
                    <span>BT</span>
                  </span>
                )}
                {isBalqisSpeaking && (
                  <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                    <span className="w-[2.5px] h-full rounded-full bg-pink-300 atelier-pink-voice-bar" />
                    <span className="w-[2.5px] h-full rounded-full bg-pink-200 atelier-pink-voice-bar [animation-delay:0.18s]" />
                    <span className="w-[2.5px] h-full rounded-full bg-pink-300 atelier-pink-voice-bar [animation-delay:0.32s]" />
                  </span>
                )}
              </div>
              <p className="font-body text-[11px] text-on-glass-surface/85 truncate">{statusLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Perluas panel Standby' : 'Kecilkan panel Standby'}
              className="w-7 h-7 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 flex items-center justify-center text-on-glass-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {minimized ? 'expand_less' : 'expand_more'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAiStandbyActive(false)}
              aria-label="Matikan Mode Standby AI Stylist"
              className="px-2.5 py-1 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white font-body text-[11px] font-medium transition-colors"
            >
              Selesai / Off
            </button>
          </div>
        </div>

        {!minimized && (
          <div className="px-3.5 py-2.5 flex flex-col gap-2">
            {(interimText || lastHeardText) && (
              <div className="rounded-xl bg-on-glass-surface/10 px-2.5 py-1.5 border border-on-glass-surface/15">
                <p className="font-body text-[10px] uppercase tracking-wider text-champagne-cream/80">
                  {interimText ? 'Sedang didengar' : 'Ucapan terakhir'}
                </p>
                <p className="font-body text-label-sm text-on-glass-surface line-clamp-2">
                  “{interimText || lastHeardText}”
                </p>
              </div>
            )}

            {errorDetail && (
              <div className="rounded-xl bg-rose-500/20 border border-rose-300/40 px-2.5 py-2 flex flex-col gap-1.5">
                <p className="font-body text-[11px] text-white leading-snug">{errorDetail}</p>
                <button
                  type="button"
                  onClick={interruptSpeechAndListen}
                  className="self-start px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold"
                >
                  Hubungkan Mic Ulang
                </button>
              </div>
            )}

            {lastReplyText && (
              <p className="font-body text-label-sm text-on-glass-surface/90 leading-snug line-clamp-3">
                {lastReplyText}
              </p>
            )}

            {lastSources.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {lastSources.map((src, idx) => (
                  <a
                    key={`${src.url}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 border border-champagne-cream/35 text-champagne-cream font-body text-[10px] max-w-full"
                  >
                    <span className="truncate max-w-[180px]">{src.title}</span>
                    <span className="material-symbols-outlined text-[11px] shrink-0" aria-hidden="true">
                      open_in_new
                    </span>
                  </a>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {playbackBlocked && lastReplyText && (
                <button
                  type="button"
                  onClick={() => {
                    unlockBrowserSpeech();
                    setPlaybackBlocked(false);
                    speakStandbyReply(lastReplyText);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pink-500 hover:bg-pink-400 text-white font-body text-[11px] font-semibold animate-pulse"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    volume_up
                  </span>
                  <span>Putar Suara Balqis</span>
                </button>
              )}
              {standbyPhase === 'speaking' && (
                <button
                  type="button"
                  onClick={interruptSpeechAndListen}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-on-glass-surface/20 hover:bg-on-glass-surface/30 text-champagne-cream font-body text-[11px] font-semibold"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    mic
                  </span>
                  <span>Jeda &amp; Bicara</span>
                </button>
              )}
              {suggestedAction && (
                <button
                  type="button"
                  onClick={() => navigate(suggestedAction.screen, suggestedAction.params)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold"
                >
                  <span>{suggestedAction.label}</span>
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              )}
            </div>

            {matchedProducts.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {matchedProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-xl bg-on-glass-surface/10 border border-champagne-cream/30 p-2 flex items-center gap-2"
                  >
                    <div className="w-11 h-11 rounded-lg shrink-0 bg-glass-surface border border-champagne-cream/30 flex items-center justify-center p-0.5 overflow-hidden">
                      <AtelierImage
                        src={prod.img}
                        alt={prod.name}
                        className={`${getFrameScaleClass(prod.photoScaleMode)} rounded`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-[11px] font-semibold text-on-glass-surface truncate">
                        {prod.name}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-champagne-cream">
                        {formatRp(prod.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('detail', { productId: prod.id })}
                        className="px-2 py-1 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-[10px] font-semibold"
                      >
                        Lihat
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
                          showToast(`${prod.name} masuk keranjang`);
                        }}
                        aria-label={`Tambah ${prod.name} ke keranjang`}
                        className="px-2 py-1 rounded-md bg-on-glass-surface/20 text-on-glass-surface font-body text-[10px] font-semibold"
                      >
                        +Tas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-body text-[10px] text-champagne-cream/85 truncate">
                Ucapkan: Gosip &amp; viral · Hapus riwayat chat · Buka halaman
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {(historyRef.current.length > 0 || lastHeardText || lastReplyText) && (
                  <button
                    type="button"
                    onClick={handleClearStandbyHistory}
                    aria-label="Hapus riwayat chat dengan Balqis"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-on-glass-surface/15 hover:bg-rose-500/80 border border-on-glass-surface/25 text-on-glass-surface hover:text-white font-body text-[10px] font-semibold transition-colors"
                  >
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      delete_sweep
                    </span>
                    <span>Clear Chat</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('ai-assistant')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold hover:opacity-90"
                >
                  <span>Buka Chat</span>
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    open_in_new
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
