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
  createVadVoiceTurnCapture,
  detectPlatformAudioCapabilities,
  ensureDeviceAccessPreflight,
  getAudioRouteState,
  getPatientTurnWaitMs,
  getRecommendedMicRestartDelayMs,
  getSpeechRecognitionCtor,
  isSingingReply,
  isSingingRequest,
  notifyMicReleasedForBluetooth,
  setPreferredAudioInputDevice,
  setPreferredAudioOutputDevice,
  SpeakBrowserHandle,
  speakWithGeminiOrBrowser,
  subscribeAudioRouteChange,
  toggleBluetoothAudioMode,
  unlockBrowserSpeech,
  VadTurnCaptureHandle,
} from '../utils/stylistSpeech';
import {
  FeatureNavigationSuggestion,
  inferFeatureLinkFromQuestion,
  parseStylistVoiceCommand,
} from '../utils/voiceCommands';
import { AtelierImage } from './AtelierImage';

const STOP_STANDBY_PATTERN =
  /^(?:off|selesai|sudah\s+selesai|matikan|nonaktifkan|tutup|stop|berhenti|cukup(?:\s+dulu)?)(?:\s+(?:buna|balqis|my\s*ai|ai|standby|suara|asisten))?$|(?:\b(?:matikan|nonaktifkan|hentikan|berhenti|tutup|stop|akhiri|selesai)\s+(?:mode\s+)?(?:standby|buna|balqis|my\s*ai|asisten)\b|\b(?:standby|buna|balqis|my\s*ai)\s+(?:off|mati|selesai)\b|\bsudah\s+selesai\b)/i;

function buildWakeNameVariantsPattern(assistantName: string): string {
  const escaped = assistantName
    .trim()
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const base = ['buna', 'bu na', 'boona', 'balqis', 'balkis', 'balqiz', 'balkiz', 'balqish', 'balkeis'];
  if (escaped && !base.includes(assistantName.trim().toLowerCase())) {
    base.unshift(escaped);
  }
  return `(?:${base.join('|')})`;
}

const WAKE_PREFIX_GREETING =
  '(?:hai|halo|hello|helo|hey|hei|hi|oi|oy|eh|permisi|assalamualaikum|selamat\\s+(?:pagi|siang|sore|malam)|kak|mbak|mba|nona|bu|miss|ok|oke|okay|ya|yo)';
const WAKE_SUFFIX_CALL =
  '(?:halo|hai|dengar|denger|dengarkan|dengerin|aktif|standby|bangun|ready|siap|dimana|di\\s*mana|ada|ya|dong|nih|kak|tolong|bantu(?:\\s+saya|\\s+aku)?|bisa\\s+dengar)';

function buildWakeOnlyRegex(assistantName: string): RegExp {
  const name = buildWakeNameVariantsPattern(assistantName);
  return new RegExp(
    `^(?:${WAKE_PREFIX_GREETING}[,\\s]+)*${name}(?:[,\\s]+${WAKE_SUFFIX_CALL})*[.!?\\s]*$`,
    'i'
  );
}

function stripLeadingWakeName(
  text: string,
  assistantName: string
): { woke: boolean; remainder: string } {
  const name = buildWakeNameVariantsPattern(assistantName);
  const re = new RegExp(
    `^(?:${WAKE_PREFIX_GREETING}[,\\s]+)*${name}(?:[,\\s.!?:;-]+|$)`,
    'i'
  );
  const match = text.match(re);
  if (!match) return { woke: false, remainder: text };
  const remainder = text.slice(match[0].length).replace(/^[\s,.:;!?-]+/, '').trim();
  return { woke: true, remainder };
}

export function StylistStandbyController() {
  const {
    aiStandbyActive,
    setAiStandbyActive,
    setAiStandbySpeaking,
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
    paymentSettings,
    customMapDestinations,
    orders,
    activeAdminSession,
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
  const [devicePanelOpen, setDevicePanelOpen] = useState(false);
  const [deviceCheckBusy, setDeviceCheckBusy] = useState(false);
  const [bluetoothBusy, setBluetoothBusy] = useState(false);
  const [waitingUserFinish, setWaitingUserFinish] = useState(false);
  const [audioRoute, setAudioRoute] = useState<AudioRouteState>(() => getAudioRouteState());
  const platformCaps = useMemo(() => detectPlatformAudioCapabilities(), []);

  useEffect(() => subscribeAudioRouteChange(setAudioRoute), []);

  const activeRef = useRef(aiStandbyActive);
  const assistantNameRef = useRef(aiSettings.assistantName);
  assistantNameRef.current = aiSettings.assistantName;
  const voiceNameRef = useRef(aiSettings.voiceName || 'Zephyr');
  voiceNameRef.current = aiSettings.voiceName || 'Zephyr';
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const vadHandleRef = useRef<VadTurnCaptureHandle | null>(null);
  const useVadFallbackRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const utteranceCommitTimerRef = useRef<number | null>(null);
  const pendingUtteranceRef = useRef('');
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
        branches,
        diaryPosts,
        calendarEvents,
        movies,
        tvChannels,
        customMapDestinations,
        orders,
        activeTheme,
        activeHolidayCelebration,
        mapSettings,
        apkSettings,
        paymentSettings,
        mapProviderLabel: MAP_PROVIDER_PRESETS[mapSettings.provider]?.label,
        isAdminAuthed,
        activeRoleLabel: activeAdminSession?.role,
        formatRp,
      }),
    [
      activeAdminSession?.role,
      activeHolidayCelebration,
      activeTheme,
      aiSettings.includeCatalogContext,
      apkSettings,
      branches,
      calendarEvents,
      customMapDestinations,
      diaryPosts,
      isAdminAuthed,
      mapSettings,
      movies,
      orders,
      paymentSettings,
      preloved,
      products,
      trips,
      tvChannels,
    ]
  );

  const clearUtteranceBuffer = useCallback(() => {
    if (utteranceCommitTimerRef.current !== null) {
      window.clearTimeout(utteranceCommitTimerRef.current);
      utteranceCommitTimerRef.current = null;
    }
    pendingUtteranceRef.current = '';
    setWaitingUserFinish(false);
  }, []);

  const stopRecognitionOnly = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (utteranceCommitTimerRef.current !== null) {
      window.clearTimeout(utteranceCommitTimerRef.current);
      utteranceCommitTimerRef.current = null;
    }
    if (vadHandleRef.current) {
      vadHandleRef.current.stop();
      vadHandleRef.current = null;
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
    setWaitingUserFinish(false);
  }, []);

  const startRecognitionRef = useRef<() => void>(() => {});

  const speakStandbyReply = useCallback(
    (rawText: string, onDone?: () => void, opts?: { singing?: boolean }) => {
      speechHandleRef.current?.cancel();
      speechHandleRef.current = null;
      isSpeakingRef.current = true;
      setPlaybackBlocked(false);
      setStandbyPhase('speaking');
      stopRecognitionOnly();

      const handle = speakWithGeminiOrBrowser({
        text: rawText,
        voiceName: voiceNameRef.current,
        rate: 0.99,
        singing: opts?.singing,
        fast: !opts?.singing,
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
    clearUtteranceBuffer();
    isSpeakingRef.current = false;
    isProcessingRef.current = false;
    setAiStandbySpeaking(false);
    fatalErrorRef.current = false;
    consecutiveNetErrorsRef.current = 0;
    setErrorDetail(null);
    if (activeRef.current) {
      setStandbyPhase('listening');
      restartTimerRef.current = window.setTimeout(() => {
        startRecognitionRef.current();
      }, 90);
    }
  }, [clearUtteranceBuffer, setAiStandbySpeaking]);

  const handleSpokenUtterance = useCallback(
    async (utterance: string) => {
      const clean = utterance.trim();
      if (!clean || isProcessingRef.current || !activeRef.current) return;

      clearUtteranceBuffer();
      isProcessingRef.current = true;
      setLastHeardText(clean);
      setInterimText('');
      setErrorDetail(null);

      try {
        if (STOP_STANDBY_PATTERN.test(clean)) {
          const farewell =
            'Baik, terima kasih telah berbincang dengan Balqis. Mode standby saya nonaktifkan dulu ya, silakan panggil kembali kapan saja.';
          setLastReplyText(farewell);
          setLastSources([]);
          setSuggestedAction(null);
          speakStandbyReply(farewell, () => {
            setAiStandbySpeaking(false);
            setAiStandbyActive(false);
          });
          return;
        }

        const assistantDisplayName = aiSettings.assistantName?.trim() || 'Balqis';
        const wakeInfo = stripLeadingWakeName(clean, assistantDisplayName);
        if (
          buildWakeOnlyRegex(assistantDisplayName).test(clean) ||
          (wakeInfo.woke && !wakeInfo.remainder)
        ) {
          const wakeReply =
            screen === 'hiburan'
              ? 'Anda ingin lagu apa? Tinggal sebutkan saja ya.'
              : `Iya, ada yang bisa ${assistantDisplayName} bantu? Silakan sampaikan pertanyaan, permintaan lagu, atau halaman yang ingin Anda buka.`;
          setMatchedProducts([]);
          setLastSources([]);
          setSuggestedAction(null);
          setLastReplyText(wakeReply);
          speakStandbyReply(wakeReply);
          return;
        }

        const commandText =
          wakeInfo.woke && wakeInfo.remainder.length >= 2 ? wakeInfo.remainder : clean;

        const voiceCmd = parseStylistVoiceCommand(commandText, {
          products,
          movies,
          tvChannels,
          preloved,
          trips,
          orders,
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

        const chatCtrl = new AbortController();
        const chatTimer = window.setTimeout(() => chatCtrl.abort(), 9_500);
        let res: Response;
        try {
          res = await fetch('/api/ai/chat', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              ...getAdminAuthHeaders(),
            },
            signal: chatCtrl.signal,
            body: JSON.stringify({
              fastMode: true,
              agentRole: 'stylist',
              messages: [...historyRef.current.slice(-6), { role: 'user', text: commandText }],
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
          window.clearTimeout(chatTimer);
        }

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          sources?: AiChatSource[];
          error?: string;
        };

        const rawReply =
          data.reply?.trim() ||
          data.error ||
          'Maaf, suaranya tadi belum terdengar jelas. Boleh diulangi kembali?';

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

        const prodMatch = matchRecommendedProducts(commandText, replyText, products, preloved, 2);
        setMatchedProducts(
          prodMatch.productIds.length > 0
            ? products.filter((p) => prodMatch.productIds.includes(p.id)).slice(0, 2)
            : []
        );
        const guideLink = inferFeatureLinkFromQuestion(commandText, { trips, isAdminAuthed });
        setSuggestedAction(guideLink);

        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'user', text: commandText },
          { role: 'assistant', text: replyText },
        ];
        setLastReplyText(replyText);
        speakStandbyReply(replyText, undefined, {
          singing: isSingingRequest(commandText) || isSingingReply(replyText),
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
      clearUtteranceBuffer,
      executeBalqisAction,
      getAdminAuthHeaders,
      isAdminAuthed,
      movies,
      navigate,
      orders,
      preloved,
      products,
      screen,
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

  const flushPendingUtteranceNow = useCallback(() => {
    if (utteranceCommitTimerRef.current !== null) {
      window.clearTimeout(utteranceCommitTimerRef.current);
      utteranceCommitTimerRef.current = null;
    }
    const accumulated = pendingUtteranceRef.current.trim();
    pendingUtteranceRef.current = '';
    setWaitingUserFinish(false);
    if (accumulated && activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
      void handleSpokenUtteranceRef.current(accumulated);
    }
  }, []);

  const startVadStandbyListening = useCallback(() => {
    if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current || fatalErrorRef.current) {
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      fatalErrorRef.current = true;
      setStandbyPhase('unsupported');
      setErrorDetail('Browser belum mendukung mikrofon WebAudio maupun pengenalan suara.');
      return;
    }

    stopRecognitionOnly();
    setErrorDetail(null);
    setStandbyPhase('listening');
    setWaitingUserFinish(false);

    vadHandleRef.current = createVadVoiceTurnCapture({
      preferredDeviceId: getAudioRouteState().selectedInputDeviceId,
      silenceStopMs: 620,
      maxTurnMs: 14000,
      onSpeechDetected: () => {
        if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current) return;
        setWaitingUserFinish(true);
        setInterimText('Mendengarkan suara Anda... (tunggu selesai berbicara)');
      },
      onTranscript: (transcript) => {
        vadHandleRef.current = null;
        setWaitingUserFinish(false);
        setInterimText('');
        if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current) return;
        void handleSpokenUtteranceRef.current(transcript);
      },
      onEmpty: () => {
        vadHandleRef.current = null;
        setWaitingUserFinish(false);
        setInterimText('');
        if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current && !fatalErrorRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            startRecognitionRef.current();
          }, 160);
        }
      },
      onError: (reason, fatal) => {
        vadHandleRef.current = null;
        setWaitingUserFinish(false);
        setInterimText('');
        if (fatal) {
          fatalErrorRef.current = true;
          setStandbyPhase(reason.toLowerCase().includes('izin') ? 'denied' : 'error');
          setErrorDetail(reason);
          showToast(reason);
          return;
        }
        if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            startRecognitionRef.current();
          }, 550);
        }
      },
    });
  }, [showToast, stopRecognitionOnly]);

  const startRecognition = useCallback(() => {
    if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current || fatalErrorRef.current) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || useVadFallbackRef.current) {
      startVadStandbyListening();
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

        if (newlyFinal.trim()) {
          pendingUtteranceRef.current = `${pendingUtteranceRef.current} ${newlyFinal}`
            .replace(/\s+/g, ' ')
            .trim();
        }

        const combinedPreview = `${pendingUtteranceRef.current} ${interim}`.replace(/\s+/g, ' ').trim();
        setInterimText(combinedPreview);

        if (utteranceCommitTimerRef.current !== null) {
          window.clearTimeout(utteranceCommitTimerRef.current);
          utteranceCommitTimerRef.current = null;
        }

        const hasInterimTail = interim.trim().length > 0;
        const accumulated = pendingUtteranceRef.current.trim();

        if (hasInterimTail || accumulated) {
          setWaitingUserFinish(true);
        }

        if (!hasInterimTail && accumulated) {
          const isQuickPhrase =
            STOP_STANDBY_PATTERN.test(accumulated) ||
            buildWakeOnlyRegex(assistantNameRef.current || 'Balqis').test(accumulated);
          const waitMs = isQuickPhrase ? 280 : getPatientTurnWaitMs(accumulated);
          utteranceCommitTimerRef.current = window.setTimeout(() => {
            utteranceCommitTimerRef.current = null;
            flushPendingUtteranceNow();
          }, waitMs);
        } else if (hasInterimTail && combinedPreview.length >= 2) {
          // Safety auto-commit if mobile SpeechRecognition stalls without emitting isFinal.
          // Resets on every new spoken word so Balqis still never interrupts active speech.
          utteranceCommitTimerRef.current = window.setTimeout(() => {
            utteranceCommitTimerRef.current = null;
            if (!pendingUtteranceRef.current.trim() && combinedPreview) {
              pendingUtteranceRef.current = combinedPreview;
            }
            flushPendingUtteranceNow();
          }, 2400);
        }
      };

      recognition.onerror = (evt) => {
        if (evt.error === 'audio-capture' && consecutiveNetErrorsRef.current < 2) {
          consecutiveNetErrorsRef.current += 1;
          stopRecognitionOnly();
          if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
            restartTimerRef.current = window.setTimeout(() => {
              startRecognitionRef.current();
            }, getRecommendedMicRestartDelayMs() + 180);
          }
          return;
        }
        const info = classifySpeechRecognitionError(evt.error);
        if (evt.error === 'service-not-allowed' && typeof MediaRecorder !== 'undefined') {
          useVadFallbackRef.current = true;
          startVadStandbyListening();
          return;
        }
        if (info.fatal) {
          fatalErrorRef.current = true;
          setStandbyPhase(evt.error === 'audio-capture' ? 'error' : 'denied');
          setErrorDetail(info.userMessage);
          showToast(info.userMessage);
          return;
        }
        if (evt.error === 'network') {
          consecutiveNetErrorsRef.current += 1;
          if (consecutiveNetErrorsRef.current >= 3 && typeof MediaRecorder !== 'undefined') {
            useVadFallbackRef.current = true;
            startVadStandbyListening();
            return;
          }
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
          const pendingText = pendingUtteranceRef.current.trim();
          if (pendingText && utteranceCommitTimerRef.current === null) {
            const isQuickPhrase =
              STOP_STANDBY_PATTERN.test(pendingText) ||
              buildWakeOnlyRegex(assistantNameRef.current || 'Balqis').test(pendingText);
            const waitMs = isQuickPhrase
              ? 260
              : Math.min(1300, getPatientTurnWaitMs(pendingText));
            utteranceCommitTimerRef.current = window.setTimeout(() => {
              utteranceCommitTimerRef.current = null;
              flushPendingUtteranceNow();
            }, waitMs);
          }
          restartTimerRef.current = window.setTimeout(() => {
            startRecognitionRef.current();
          }, getRecommendedMicRestartDelayMs());
        }
      };

      recognitionRef.current = recognition;
      setErrorDetail(null);
      setStandbyPhase('listening');
      recognition.start();
    } catch {
      if (typeof MediaRecorder !== 'undefined') {
        useVadFallbackRef.current = true;
        startVadStandbyListening();
        return;
      }
      if (activeRef.current && !fatalErrorRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          startRecognitionRef.current();
        }, 700);
      }
    }
  }, [flushPendingUtteranceNow, showToast, startVadStandbyListening, stopRecognitionOnly]);

  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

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
              : waitingUserFinish
                ? 'Sabar mendengarkan... silakan lanjutkan sampai selesai'
                : 'Standby Aktif · Siap mendengarkan Anda dengan sabar';

  const handleRunDevicePreflight = async () => {
    setDeviceCheckBusy(true);
    const res = await ensureDeviceAccessPreflight();
    setDeviceCheckBusy(false);
    if (res.ok) {
      fatalErrorRef.current = false;
      consecutiveNetErrorsRef.current = 0;
      setErrorDetail(null);
      showToast(`Mic & speaker siap (${res.route.outputLabel})`);
      if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
        setStandbyPhase('listening');
        startRecognitionRef.current();
      }
    } else if (res.reason) {
      setErrorDetail(res.reason);
      showToast(res.reason);
    }
  };

  const handleToggleBluetooth = async () => {
    if (bluetoothBusy) return;
    setBluetoothBusy(true);
    try {
      const res = await toggleBluetoothAudioMode();
      showToast(res.message);
      if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
        stopRecognitionOnly();
        window.setTimeout(() => startRecognitionRef.current(), 220);
      }
    } finally {
      setBluetoothBusy(false);
    }
  };

  const hasNoBottomNavBar =
    screen === 'admin' ||
    screen === 'login-admin' ||
    screen === '3d-showroom' ||
    screen === 'map-nav';

  const isAiAssistantScreen = screen === 'ai-assistant';

  return (
    <aside
      aria-label="Status Mode Standby AI Stylist"
      className={`fixed ${
        hasNoBottomNavBar ? 'bottom-4' : 'bottom-[102px]'
      } ${
        isAiAssistantScreen ? 'md:bottom-5 md:left-5 md:right-auto' : 'md:bottom-[76px] md:left-auto md:right-6'
      } right-3 left-3 md:w-[360px] lg:w-[400px] z-[60] pointer-events-auto`}
    >
      <div
        className={`rounded-2xl bg-glass-surface/95 text-on-glass-surface border backdrop-blur-lg shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-116px)] ${
          isAiAssistantScreen ? 'md:max-h-[calc(100dvh-96px)]' : 'md:max-h-[calc(100dvh-156px)]'
        } transition-all duration-300 ${
          isBalqisSpeaking
            ? 'border-pink-400 atelier-pink-neon-speaking'
            : 'border-pink-400/55 atelier-pink-neon-standby'
        }`}
      >
        <div
          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b shrink-0 transition-colors ${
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
                <button
                  type="button"
                  disabled={bluetoothBusy}
                  onClick={() => void handleToggleBluetooth()}
                  aria-pressed={audioRoute.isBluetooth}
                  aria-label={
                    audioRoute.isBluetooth
                      ? 'Nonaktifkan audio Bluetooth Balqis'
                      : 'Aktifkan audio Bluetooth Balqis'
                  }
                  title={
                    audioRoute.isBluetooth
                      ? `Audio Bluetooth Aktif (${audioRoute.outputLabel}) — ketuk untuk menonaktifkan`
                      : 'Ketuk untuk mengaktifkan audio Bluetooth'
                  }
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border font-body text-[9px] font-semibold shrink-0 transition-colors disabled:opacity-60 ${
                    audioRoute.isBluetooth
                      ? 'bg-sky-500/25 border-sky-300/55 text-sky-100 hover:bg-sky-500/35'
                      : 'bg-on-glass-surface/10 border-on-glass-surface/25 text-on-glass-surface/75 hover:bg-on-glass-surface/20'
                  }`}
                >
                  <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                    {audioRoute.isBluetooth ? 'bluetooth_audio' : 'bluetooth'}
                  </span>
                  <span>{audioRoute.isBluetooth ? 'BT On' : 'BT Off'}</span>
                </button>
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
              onClick={() => setDevicePanelOpen((d) => !d)}
              aria-expanded={devicePanelOpen}
              aria-label="Pengaturan Perangkat Mic & Speaker Balqis"
              title="Pilih Mikrofon, Speaker & Uji Akses Perangkat"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                devicePanelOpen
                  ? 'bg-champagne-cream text-on-champagne-cream'
                  : 'bg-on-glass-surface/15 hover:bg-on-glass-surface/25 text-on-glass-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                settings_voice
              </span>
            </button>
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
          <div className="px-3.5 py-2.5 flex flex-col gap-2 overflow-y-auto overscroll-contain min-h-0">
            {devicePanelOpen && (
              <div className="rounded-xl bg-on-glass-surface/10 border border-champagne-cream/35 p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-[11px] font-semibold text-champagne-cream">
                    Perangkat &amp; Dukungan OS
                  </span>
                  <span className="font-body text-[10px] text-on-glass-surface/80 truncate">
                    {platformCaps.osLabel} · {platformCaps.browserLabel}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <label className="flex flex-col gap-0.5">
                    <span className="font-body text-[10px] text-on-glass-surface/75">
                      Mikrofon Input ({audioRoute.micPermission === 'granted' ? 'Aktif' : 'Perlu Izin'})
                    </span>
                    <select
                      aria-label="Pilih Mikrofon Balqis"
                      value={audioRoute.selectedInputDeviceId || ''}
                      onChange={(e) => {
                        setPreferredAudioInputDevice(e.target.value || null);
                        if (activeRef.current && !isSpeakingRef.current && !isProcessingRef.current) {
                          stopRecognitionOnly();
                          window.setTimeout(() => startRecognitionRef.current(), 120);
                        }
                      }}
                      className="w-full rounded-lg bg-glass-surface border border-on-glass-surface/25 px-2 py-1 font-body text-[11px] text-on-glass-surface focus:outline-none focus:border-champagne-cream"
                    >
                      <option value="">Otomatis ({audioRoute.inputLabel})</option>
                      {audioRoute.availableInputs.map((mic) => (
                        <option key={mic.deviceId} value={mic.deviceId}>
                          {mic.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {platformCaps.supportsOutputSelection && audioRoute.availableOutputs.length > 0 && (
                    <label className="flex flex-col gap-0.5">
                      <span className="font-body text-[10px] text-on-glass-surface/75">
                        Speaker / Headset Output
                      </span>
                      <select
                        aria-label="Pilih Speaker Output Balqis"
                        value={audioRoute.selectedOutputDeviceId || ''}
                        onChange={(e) => setPreferredAudioOutputDevice(e.target.value || null)}
                        className="w-full rounded-lg bg-glass-surface border border-on-glass-surface/25 px-2 py-1 font-body text-[11px] text-on-glass-surface focus:outline-none focus:border-champagne-cream"
                      >
                        <option value="">Otomatis ({audioRoute.outputLabel})</option>
                        {audioRoute.availableOutputs.map((spk) => (
                          <option key={spk.deviceId} value={spk.deviceId}>
                            {spk.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={bluetoothBusy}
                    onClick={() => void handleToggleBluetooth()}
                    aria-pressed={audioRoute.isBluetooth}
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                      audioRoute.isBluetooth
                        ? 'bg-sky-500/25 border-sky-300/55 text-sky-100 hover:bg-sky-500/35'
                        : 'bg-on-glass-surface/15 border-on-glass-surface/30 text-on-glass-surface hover:bg-on-glass-surface/25'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {audioRoute.isBluetooth ? 'bluetooth_audio' : 'bluetooth'}
                    </span>
                    <span>
                      {audioRoute.isBluetooth ? 'Bluetooth: Aktif' : 'Bluetooth: Nonaktif'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={deviceCheckBusy}
                    onClick={() => void handleRunDevicePreflight()}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold hover:opacity-95 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      verified_user
                    </span>
                    <span>{deviceCheckBusy ? 'Memeriksa...' : 'Uji Mic'}</span>
                  </button>
                </div>
              </div>
            )}

            {(interimText || lastHeardText) && (
              <div className="rounded-xl bg-on-glass-surface/10 px-2.5 py-1.5 border border-on-glass-surface/15">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-body text-[10px] uppercase tracking-wider text-champagne-cream/80">
                    {interimText
                      ? waitingUserFinish
                        ? 'Menunggu selesai bicara'
                        : 'Sedang didengar'
                      : 'Ucapan terakhir'}
                  </p>
                  {waitingUserFinish && pendingUtteranceRef.current.trim() && (
                    <button
                      type="button"
                      onClick={flushPendingUtteranceNow}
                      className="font-body text-[10px] font-semibold text-champagne-cream hover:underline shrink-0"
                    >
                      Kirim Sekarang
                    </button>
                  )}
                </div>
                <p className="font-body text-label-sm text-on-glass-surface line-clamp-2">
                  “{interimText || lastHeardText}”
                </p>
              </div>
            )}

            {errorDetail && (
              <div className="rounded-xl bg-rose-500/20 border border-rose-300/40 px-2.5 py-2 flex flex-col gap-1.5">
                <p className="font-body text-[11px] text-white leading-snug">{errorDetail}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deviceCheckBusy}
                    onClick={() => void handleRunDevicePreflight()}
                    className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold disabled:opacity-60"
                  >
                    {deviceCheckBusy ? 'Memeriksa...' : 'Izinkan Mic & Speaker'}
                  </button>
                  <button
                    type="button"
                    onClick={interruptSpeechAndListen}
                    className="px-2.5 py-1 rounded-full bg-on-glass-surface/20 text-white font-body text-[11px] font-semibold"
                  >
                    Hubungkan Mic Ulang
                  </button>
                </div>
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
