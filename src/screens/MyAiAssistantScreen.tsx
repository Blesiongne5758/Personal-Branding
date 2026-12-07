import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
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
import { AiChatMessage, ScreenId, ScreenParams } from '../types/atelier';
import { parseStylistVoiceCommand } from '../utils/voiceCommands';

const AI_HISTORY_STORAGE_KEY = 'bunawan-ai-chat-v1';

type AiMode = 'text' | 'live';
type LiveVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

const VOICE_OPTIONS: { id: LiveVoiceName; label: string }[] = [
  { id: 'Zephyr', label: 'Zephyr (Lembut & Jernih)' },
  { id: 'Kore', label: 'Kore (Hangat & Butik)' },
  { id: 'Puck', label: 'Puck (Ceria & Ringan)' },
  { id: 'Charon', label: 'Charon (Tenang & Dalam)' },
  { id: 'Fenrir', label: 'Fenrir (Tegas & Jelas)' },
];

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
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
    aiSettings,
    products,
    preloved,
    trips,
    movies,
    addComment,
    paymentSettings,
    showToast,
    trackVisitorEvent,
    aiStandbyActive,
    setAiStandbyActive,
    toggleAiStandby,
  } = useAtelier();

  const standbyHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onLongPress: toggleAiStandby,
  });

  const [mode, setMode] = useState<AiMode>('text');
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
  const [fitPanelOpen, setFitPanelOpen] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceAutoSend, setVoiceAutoSend] = useState<boolean>(true);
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
  voiceAutoSendRef.current = voiceAutoSend;

  // TTS playback (gemini-3.8-flash-lite-tts)
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Record<string, string>>({});

  // Real-time Live Voice (gemini-3.8-live)
  const [voiceName, setVoiceName] = useState<LiveVoiceName>('Zephyr');
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveTranscripts, setLiveTranscripts] = useState<LiveTranscriptItem[]>([]);

  const liveWsRef = useRef<WebSocket | null>(null);
  const liveActiveRef = useRef(false);
  const liveMutedRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  liveMutedRef.current = liveMuted;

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
      localStorage.setItem(AI_HISTORY_STORAGE_KEY, JSON.stringify(nonError));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, liveTranscripts]);

  const stopLiveVoice = () => {
    liveActiveRef.current = false;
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
      stopLiveVoice();
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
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

  const catalogSummary = useMemo(() => {
    if (!aiSettings.includeCatalogContext) return '';

    const activeProducts = products
      .filter((p) => p.active)
      .slice(0, 24)
      .map(
        (p) =>
          `- ${p.name} (${p.catLabel} / ${p.sub}) | ${formatRp(p.price)} | ${
            p.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'
          } (Stok: ${p.stock})`
      );

    const activePreloved = preloved
      .filter((p) => !p.sold)
      .slice(0, 10)
      .map((p) => `- ${p.name} (${p.cat}, ${p.cond}) | ${formatRp(p.price)}`);

    const tripLines = trips.map(
      (t) =>
        `- ${t.dest} (${t.dates}, Tutup PO: ${t.closePo}, Tiba: ${t.eta}, Fee: ${formatRp(
          t.fee
        )}, Status: ${t.open ? 'Open PO' : 'Segera'})`
    );

    return [
      'PRODUK ETALASE:',
      ...activeProducts,
      '',
      'KOLEKSI PRELOVED TERSEDIA:',
      ...activePreloved,
      '',
      'JADWAL JASTIP:',
      ...tripLines,
      '',
      `PEMBAYARAN: Transfer Bank ${paymentSettings.bankName} atau QRIS (${paymentSettings.rekHolder}). Kode promo: BUNAWAN10 (diskon 10%). Private Fitting Booking DP Rp 150.000.`,
    ].join('\n');
  }, [aiSettings.includeCatalogContext, products, preloved, trips, paymentSettings]);

  const sendMessage = async (textOverride?: string, options?: { fromVoice?: boolean }) => {
    const clean = (textOverride ?? input).trim();
    if (!clean || loading || !aiSettings.enabled) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      time: formatNowTime(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');

    // Check deterministic voice/app action command (navigate, play YouTube, search product, add comment)
    const voiceCommand = parseStylistVoiceCommand(clean, {
      products,
      movies,
      preloved,
      trips,
    });

    if (voiceCommand) {
      if (voiceCommand.kind === 'add-comment') {
        addComment(voiceCommand.showcaseKey, voiceCommand.authorName, voiceCommand.commentText);
        showToast('Komentar publik berhasil ditambahkan');
      }

      const aiMsgId = `a-${Date.now()}`;
      const aiMsg: AiChatMessage = {
        id: aiMsgId,
        role: 'assistant',
        text: voiceCommand.replyText,
        time: formatNowTime(),
        modelUsed: 'voice-command',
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

      if (options?.fromVoice) {
        const plainSpeech = voiceCommand.replyText.replace(/[*_`#]/g, '').replace(/\n+/g, '. ');
        speakWithBrowserFallback(aiMsgId, plainSpeech);
      }

      if (pendingNavTimerRef.current !== null) {
        window.clearTimeout(pendingNavTimerRef.current);
      }
      pendingNavTimerRef.current = window.setTimeout(() => {
        navigate(voiceCommand.screen, voiceCommand.params);
      }, options?.fromVoice ? 1100 : 750);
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
        .map((m) => ({ role: m.role, text: m.text }));

      const profileContext = formatStyleProfileContext(fitProfile);
      const effectiveSystemPrompt = [aiSettings.systemPrompt, profileContext].filter(Boolean).join('\n');

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: apiMessages,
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
        modelUsed?: string;
        error?: string;
      };

      const replyText = data.reply;
      if (!res.ok || !replyText) {
        const errText =
          res.status === 503
            ? 'Respon otomatis AI Agent Stylist masih dalam pengembangan. Anda tetap dapat menggunakan Perintah Suara untuk membuka halaman atau mencari produk.'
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

      const aiMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        time: formatNowTime(),
        modelUsed: data.modelUsed,
      };
      setMessages((prev) => [...prev, aiMsg]);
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

  const startBrowserSpeechDictation = (): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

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
            finalSeg += text;
          } else {
            interimSeg += text;
          }
        }
        const combined = `${finalSeg} ${interimSeg}`.trim();
        spokenTranscriptRef.current = combined;
        const base = dictationBaseRef.current;
        setInput(base ? `${base} ${combined}`.trim() : combined);
      };

      recognition.onerror = (evt) => {
        setIsRecording(false);
        recognitionRef.current = null;
        spokenTranscriptRef.current = '';
        if (evt.error === 'not-allowed' || evt.error === 'service-not-allowed') {
          showToast('Izin mikrofon diperlukan untuk perintah & dikte suara');
        } else if (evt.error === 'no-speech') {
          showToast('Suara tidak terdeteksi. Silakan coba berbicara lebih dekat.');
        } else {
          setDictationNotice('Fitur dikte suara masih dalam pengembangan untuk perangkat ini.');
        }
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
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    // Use native browser SpeechRecognition directly when server Gemini transcription isn't active
    if (!aiStatus.transcribeAvailable) {
      if (!startBrowserSpeechDictation()) {
        const msg = 'Dikte suara masih dalam pengembangan untuk browser ini.';
        setDictationNotice(msg);
        showToast(msg);
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (!startBrowserSpeechDictation()) {
        const msg = 'Dikte suara masih dalam pengembangan untuk perangkat ini.';
        setDictationNotice(msg);
        showToast(msg);
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        const mimeType = recorder.mimeType || 'audio/webm';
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
          } else {
            const msg =
              res.status === 503
                ? 'Transkripsi AI server belum aktif; mencoba mode browser jika tersedia.'
                : data.error || 'Gagal mentranskripsi suara';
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
        showToast('Izin mikrofon diperlukan untuk merekam suara');
        setIsRecording(false);
      }
    }
  };

  const speakWithBrowserFallback = (msgId: string, text: string): boolean => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'id-ID';
    utter.rate = 1.0;
    utter.onend = () => setTtsPlayingId(null);
    utter.onerror = () => setTtsPlayingId(null);
    setTtsPlayingId(msgId);
    window.speechSynthesis.speak(utter);
    return true;
  };

  const handlePlayTts = async (msgId: string, text: string) => {
    if (ttsPlayingId === msgId) {
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setTtsPlayingId(null);
      return;
    }

    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsPlayingId(null);

    const cached = ttsCacheRef.current[msgId];
    if (cached) {
      const audio = new Audio(cached);
      ttsAudioRef.current = audio;
      setTtsPlayingId(msgId);
      audio.onended = () => setTtsPlayingId(null);
      audio.play().catch(() => setTtsPlayingId(null));
      return;
    }

    if (aiStatus.checked && !aiStatus.ttsAvailable) {
      if (!speakWithBrowserFallback(msgId, text)) {
        showToast('Fitur suara perangkat tidak tersedia di browser ini');
      }
      return;
    }

    setTtsLoadingId(msgId);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text, voiceName: 'Kore' }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        code?: string;
        error?: string;
      };
      if (res.status === 503 || data.code === 'AI_SERVER_UNCONFIGURED') {
        if (!speakWithBrowserFallback(msgId, text)) {
          showToast('Fitur suara perangkat tidak tersedia di browser ini');
        }
        return;
      }
      if (!res.ok || !data.audioBase64) {
        if (!speakWithBrowserFallback(msgId, text)) {
          showToast(data.error || 'Audio suara belum tersedia');
        }
        return;
      }
      const dataUri = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      ttsCacheRef.current[msgId] = dataUri;
      const audio = new Audio(dataUri);
      ttsAudioRef.current = audio;
      setTtsPlayingId(msgId);
      audio.onended = () => setTtsPlayingId(null);
      await audio.play();
    } catch {
      if (!speakWithBrowserFallback(msgId, text)) {
        showToast('Gagal memutar suara asisten');
      }
    } finally {
      setTtsLoadingId(null);
    }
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
    if (!ctx) return;

    const bytes = base64ToUint8Array(base64Pcm);
    const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const startLiveVoice = async () => {
    if (liveStatus === 'connecting' || liveStatus === 'connected') return;

    if (aiStatus.checked && !aiStatus.liveAvailable) {
      setLiveError('Live Voice Call dengan AI Agent masih dalam pengembangan.');
      setLiveStatus('error');
      return;
    }

    setLiveError(null);
    setLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      micStreamRef.current = stream;

      const playbackCtx = new AudioContext({ sampleRate: 24000 });
      playbackCtxRef.current = playbackCtx;
      nextPlayTimeRef.current = playbackCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        name: aiSettings.assistantName,
        voice: voiceName,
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
            interrupted?: boolean;
          };

          if (msg.error) {
            setLiveError(msg.error);
            setLiveStatus('error');
            stopLiveVoice();
            return;
          }

          if (msg.ready) {
            liveActiveRef.current = true;
            setLiveStatus('connected');

            const inputCtx = new AudioContext({ sampleRate: 16000 });
            inputAudioCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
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
            processor.connect(inputCtx.destination);
          }

          if (msg.inputTranscript) {
            appendLiveTranscript('user', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendLiveTranscript('assistant', msg.outputTranscript);
          }
          if (msg.interrupted) {
            activeSourcesRef.current.forEach((src) => {
              try {
                src.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current.clear();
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
      setLiveError('Izin mikrofon diperlukan untuk percakapan suara real-time.');
      setLiveStatus('error');
      stopLiveVoice();
    }
  };

  const handleClearChat = () => {
    const initialMsgs: AiChatMessage[] = [
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: aiSettings.welcomeMessage,
        time: formatNowTime(),
      },
    ];
    setMessages(initialMsgs);
    try {
      localStorage.setItem(AI_HISTORY_STORAGE_KEY, JSON.stringify(initialMsgs));
    } catch {
      // ignore
    }
    showToast('Percakapan AI dimulai ulang');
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

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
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
              <p className="font-body text-label-sm text-light-primary truncate">
                {aiSettings.tagline}
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                {aiSettings.assistantName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {aiSettings.enabled && (
              <button
                type="button"
                onClick={toggleAiStandby}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-body text-label-sm border transition-colors ${
                  aiStandbyActive
                    ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant hover:border-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {aiStandbyActive ? 'graphic_eq' : 'mic'}
                </span>
                <span>{aiStandbyActive ? 'Standby Aktif' : 'Mode Standby'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              <span>Chat Baru</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-48 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        {/* Left Sidebar: Assistant Identity & Quick Prompts */}
        <aside className="md:col-span-5 lg:col-span-4 flex flex-col gap-3.5">
          <section className="rounded-xl bg-glass-surface text-on-glass-surface p-4 shadow-md flex flex-col gap-3">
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
            </div>
          </section>

          {/* Personal Body Fit & Activity Profile */}
          {aiSettings.enabled && (
            <section
              aria-label="Profil Ukuran Tubuh dan Aktivitas"
              className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col gap-3"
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
                  <div className="grid grid-cols-3 gap-2">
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
          {aiSettings.enabled && aiSettings.quickPrompts.length > 0 && mode === 'text' && (
            <section
              aria-label="Pertanyaan Cepat"
              className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Saran Pertanyaan Cepat
                </h2>
                <span className="font-body text-label-sm text-light-primary">Ketuk tanya</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {aiSettings.quickPrompts.map((prompt, idx) => (
                  <button
                    key={`${idx}-${prompt}`}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendMessage(prompt)}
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

          {/* Direct Store Shortcuts */}
          <section className="hidden md:flex flex-col gap-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5">
            <h2 className="font-body text-label-lg text-light-on-surface">Akses Cepat Toko</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Semua Produk
              </button>
              <button
                type="button"
                onClick={() => navigate('3d-showroom')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Atelier 3D
              </button>
              <button
                type="button"
                onClick={() => navigate('jastip')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Pemesanan Jastip
              </button>
              <button
                type="button"
                onClick={() => navigate('booking')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Private Fitting
              </button>
            </div>
          </section>
        </aside>

        {/* Right Chat Stage */}
        <section
          aria-label="Ruang Percakapan My AI Assistant"
          className="md:col-span-7 lg:col-span-8 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 shadow-sm flex flex-col min-h-[460px] md:h-[calc(100vh-180px)] overflow-hidden"
        >
          {/* Mode Bar: Text + Dictate/TTS vs Real-Time Voice Call */}
          {aiSettings.enabled && (
            <div className="border-b border-light-outline-variant/60 bg-light-surface-container-lowest px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-light-surface-container-high">
                <button
                  type="button"
                  onClick={() => {
                    if (liveStatus === 'connected') stopLiveVoice();
                    setMode('text');
                  }}
                  className={`px-3 py-1 rounded-full font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
                    mode === 'text'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    chat
                  </span>
                  <span>Chat &amp; Dikte</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
                    mode === 'live'
                      ? 'bg-glass-surface text-champagne-cream shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    graphic_eq
                  </span>
                  <span>Live Voice Call</span>
                </button>
              </div>
              <span className="hidden sm:inline font-body text-label-sm text-light-on-surface-variant">
                {mode === 'live' ? 'Percakapan Suara 2 Arah' : 'Suara & Teks'}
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
            <div className="flex-1 flex flex-col justify-between p-4 md:p-5 gap-4 overflow-y-auto">
              <div className="rounded-xl bg-glass-surface text-on-glass-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 border-2 ${
                      liveStatus === 'connected'
                        ? 'bg-champagne-cream text-on-champagne-cream border-white'
                        : 'bg-on-glass-surface/15 text-champagne-cream border-champagne-cream/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                      {liveStatus === 'connected' ? 'record_voice_over' : 'mic'}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-headline text-title-md text-champagne-cream">
                      Stylist Suara Real-Time
                    </h3>
                    <p className="font-body text-label-sm text-on-glass-surface/85">
                      {liveStatus === 'connected'
                        ? 'Tersambung — silakan berbicara langsung ke mikrofon'
                        : liveStatus === 'connecting'
                          ? 'Menghubungkan sesi suara...'
                          : 'Pilih karakter suara lalu mulai panggilan langsung'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Pilih Suara Stylist"
                    value={voiceName}
                    disabled={liveStatus === 'connected' || liveStatus === 'connecting'}
                    onChange={(e) => setVoiceName(e.target.value as LiveVoiceName)}
                    className="rounded-full bg-on-glass-surface/15 border border-champagne-cream/50 px-3 py-1.5 font-body text-label-sm text-on-glass-surface focus:outline-none disabled:opacity-60"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id} className="text-light-on-surface bg-light-surface">
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {aiStatus.checked && !aiStatus.liveAvailable && (
                <div className="rounded-xl bg-champagne-cream/35 border border-light-primary/35 px-4 py-3 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                    construction
                  </span>
                  <div className="min-w-0">
                    <p className="font-body text-title-md text-light-on-surface">
                      Live Voice Call — Masih Dalam Pengembangan
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                      Fitur percakapan suara real-time 2 arah dengan AI Agent saat ini masih dalam pengembangan. Anda tetap dapat menggunakan fitur <strong>Dikte Suara</strong> di tab Chat &amp; Dikte.
                    </p>
                  </div>
                </div>
              )}

              {liveError && !(aiStatus.checked && !aiStatus.liveAvailable) && (
                <div className="rounded-lg bg-light-error-container text-light-on-error-container px-3.5 py-2 font-body text-label-sm">
                  {liveError}
                </div>
              )}

              {/* Live Transcriptions Feed */}
              <div className="flex-1 min-h-[180px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 overflow-y-auto flex flex-col gap-2.5">
                {liveTranscripts.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 text-light-on-surface-variant py-8">
                    <span className="material-symbols-outlined text-[30px] text-light-primary" aria-hidden="true">
                      hearing
                    </span>
                    <p className="font-body text-label-lg text-light-on-surface">
                      Transkrip Suara Langsung
                    </p>
                    <p className="font-body text-label-sm max-w-sm">
                      {aiStatus.checked && !aiStatus.liveAvailable
                        ? 'Panggilan suara langsung dengan AI Agent masih dalam pengembangan.'
                        : 'Tanyakan saran outfit, ketersediaan tas jastip, atau jadwal fitting secara lisan dalam Bahasa Indonesia.'}
                    </p>
                  </div>
                ) : (
                  liveTranscripts.map((item) => (
                    <div
                      key={item.id}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 font-body text-body-md ${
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
              </div>

              {/* Call Controls */}
              <div className="flex items-center justify-center gap-3 pt-1">
                {liveStatus === 'connected' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setLiveMuted((m) => !m)}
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
                    <button
                      type="button"
                      onClick={stopLiveVoice}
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
                    disabled={liveStatus === 'connecting' || (aiStatus.checked && !aiStatus.liveAvailable)}
                    onClick={() => void startLiveVoice()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container disabled:opacity-55"
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                      {aiStatus.checked && !aiStatus.liveAvailable ? 'engineering' : 'call'}
                    </span>
                    <span>
                      {aiStatus.checked && !aiStatus.liveAvailable
                        ? 'Masih Dalam Pengembangan'
                        : liveStatus === 'connecting'
                          ? 'Menghubungkan...'
                          : 'Mulai Live Voice Call'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-light-outline-variant/50 bg-light-surface-container-lowest/90 px-3.5 py-2 flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-light-primary shrink-0" aria-hidden="true">
                  auto_awesome
                </span>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Bebas tanya (di dalam &amp; luar aplikasi): <strong className="text-light-on-surface">Fashion &amp; Stylist</strong> · <strong className="text-light-on-surface">Pastry</strong> · <strong className="text-light-on-surface">Jewelry</strong> · <strong className="text-light-on-surface">Food</strong> · <strong className="text-light-on-surface">Travelling</strong> · <strong className="text-light-on-surface">Produk &amp; Webapp</strong>
                </p>
              </div>
              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-3.5 md:p-5 flex flex-col gap-3">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isSpeaking = ttsPlayingId === msg.id;
                  const isSynthLoading = ttsLoadingId === msg.id;
                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col max-w-[88%] md:max-w-[80%] ${
                        isUser ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 shadow-sm whitespace-pre-wrap font-body text-body-md leading-relaxed ${
                          isUser
                            ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                            : msg.error
                              ? 'bg-light-error-container text-light-on-error-container border border-light-error/30 rounded-bl-sm'
                              : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant/60 rounded-bl-sm'
                        }`}
                      >
                        <p>{msg.text}</p>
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
                                {isSpeaking ? 'stop_circle' : 'volume_up'}
                              </span>
                              <span>
                                {isSynthLoading ? 'Memuat...' : isSpeaking ? 'Berhenti' : 'Dengarkan'}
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

              {/* Voice Command Quick Strip & Auto-Execute Toggle */}
              <div className="border-t border-light-outline-variant/40 bg-light-surface-container-low/80 px-3 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-body text-[11px] font-semibold text-light-primary whitespace-nowrap">
                    Perintah Suara:
                  </span>
                  {[
                    'Putar playlist YouTube',
                    'Cari produk tas',
                    'Buka Free TV Live',
                    'Beri komentar produknya sangat elegan',
                  ].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(cmd, { fromVoice: true })}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[11px] text-light-on-surface whitespace-nowrap transition-colors"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceAutoSend((v) => !v)}
                  aria-pressed={voiceAutoSend}
                  className={`shrink-0 px-2.5 py-1 rounded-full font-body text-[11px] font-medium border whitespace-nowrap transition-colors ${
                    voiceAutoSend
                      ? 'bg-light-primary/15 text-light-primary border-light-primary/40'
                      : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  {voiceAutoSend ? 'Auto-Jalankan Suara: Aktif' : 'Auto-Jalankan Suara: Manual'}
                </button>
              </div>

              {/* Input Composer with Voice Command & Dictation */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest p-3 flex items-center gap-2"
              >
                <button
                  type="button"
                  {...standbyHold.bind}
                  onClick={standbyHold.wrapClick(() => void handleToggleDictation())}
                  disabled={loading || isTranscribing}
                  aria-label={
                    aiStandbyActive
                      ? 'Mode Standby aktif — ketuk untuk matikan'
                      : isRecording
                        ? 'Hentikan rekaman perintah suara'
                        : 'Ucapkan perintah suara atau tahan 3 detik untuk Standby'
                  }
                  title="Ketuk: Dikte Suara · Tahan 3 detik: Standby Terus-Menerus"
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors select-none ${
                    aiStandbyActive
                      ? 'bg-emerald-600 text-white animate-pulse'
                      : isRecording
                        ? 'bg-light-error text-light-on-error animate-pulse'
                        : standbyHold.isHolding
                          ? 'bg-champagne-cream text-on-champagne-cream ring-2 ring-light-primary'
                          : 'bg-light-surface-container-high text-light-primary hover:bg-light-primary-container hover:text-light-on-primary-container'
                  } disabled:opacity-50`}
                >
                  <span
                    className={`material-symbols-outlined text-[19px] ${isTranscribing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  >
                    {isTranscribing
                      ? 'progress_activity'
                      : aiStandbyActive
                        ? 'graphic_eq'
                        : isRecording
                          ? 'stop'
                          : 'mic'}
                  </span>
                </button>

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                  placeholder={
                    isRecording
                      ? 'Mendengarkan perintah suara... ucapkan misal: Putar playlist YouTube'
                      : isTranscribing
                        ? 'Mengubah suara menjadi teks...'
                        : `Tanya stylist atau beri perintah ke ${aiSettings.assistantName}...`
                  }
                  aria-label="Tulis pesan atau perintah untuk My AI Assistant"
                  className="flex-1 min-w-0 rounded-full bg-light-surface-container-low border border-light-outline-variant px-4 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-50 shrink-0"
                >
                  <span>Kirim</span>
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    send
                  </span>
                </button>
              </form>
            </>
          )}
        </section>
      </main>

      {/* Mobile Floating Bottom Navigation Below Footer */}
      <MobileFloatingFooterDock activeScreen="ai-assistant" variant="home" />
    </div>
  );
}
