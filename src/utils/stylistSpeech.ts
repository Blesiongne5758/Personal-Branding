export interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

export interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, ' ')
    .replace(/•/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

export function splitSpeechIntoChunks(cleanText: string, maxLen = 155): string[] {
  const normalized = cleanText.trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized
    .split(/(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  const pushBuffer = () => {
    const trimmed = buffer.trim();
    if (trimmed) chunks.push(trimmed);
    buffer = '';
  };

  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      if ((buffer ? `${buffer} ${sentence}` : sentence).length <= maxLen) {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      } else {
        pushBuffer();
        buffer = sentence;
      }
      continue;
    }

    pushBuffer();
    const clauses = sentence
      .split(/(?<=,)\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      if (clause.length <= maxLen) {
        if ((buffer ? `${buffer} ${clause}` : clause).length <= maxLen) {
          buffer = buffer ? `${buffer} ${clause}` : clause;
        } else {
          pushBuffer();
          buffer = clause;
        }
        continue;
      }

      pushBuffer();
      const words = clause.split(/\s+/);
      for (const word of words) {
        if ((buffer ? `${buffer} ${word}` : word).length <= maxLen) {
          buffer = buffer ? `${buffer} ${word}` : word;
        } else {
          pushBuffer();
          buffer = word;
        }
      }
      pushBuffer();
    }
    pushBuffer();
  }

  pushBuffer();
  return chunks.length > 0 ? chunks : [normalized.slice(0, maxLen)];
}

export function pickIndonesianSpeechVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const exactId = voices.find((v) => /^id[-_]id$/i.test(v.lang));
  if (exactId) return exactId;

  const anyId = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
  if (anyId) return anyId;

  const namedId = voices.find((v) => /indonesia|gadis|ardi/i.test(v.name));
  if (namedId) return namedId;

  return voices.find((v) => v.default) || voices[0] || null;
}

export interface SpeakBrowserOptions {
  text: string;
  rate?: number;
  lang?: string;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface SpeakBrowserHandle {
  cancel: () => void;
  supported: boolean;
}

let activeSpeechSession = 0;
let activeGeminiAudio: HTMLAudioElement | null = null;
const TTS_AUDIO_CACHE = new Map<string, string>();
let geminiTtsUnavailableSession = false;
let geminiTtsCooldownUntil = 0;

function stopActiveGeminiAudio(): void {
  if (activeGeminiAudio) {
    try {
      activeGeminiAudio.onplay = null;
      activeGeminiAudio.onended = null;
      activeGeminiAudio.onerror = null;
      activeGeminiAudio.pause();
    } catch {
      // ignore pause errors
    }
    activeGeminiAudio = null;
  }
}

export function cancelAllBrowserSpeech(): void {
  activeSpeechSession += 1;
  stopActiveGeminiAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore cancel failures
    }
  }
}

export function unlockBrowserSpeech(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 250);
    }
  } catch {
    // ignore AudioContext unlock failure
  }
  if ('speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const utter = new SpeechSynthesisUtterance('');
      utter.volume = 0;
      utter.rate = 1;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore mobile speech unlock errors
    }
  }
}

export function speakWithBrowserSpeech(options: SpeakBrowserOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text);
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  const sessionId = ++activeSpeechSession;
  stopActiveGeminiAudio();
  const chunks = splitSpeechIntoChunks(clean, 155);
  let cancelled = false;
  let startTimer: number | null = null;
  let watchdogTimer: number | null = null;

  const clearTimers = () => {
    if (startTimer !== null) {
      window.clearTimeout(startTimer);
      startTimer = null;
    }
    if (watchdogTimer !== null) {
      window.clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const finishSession = () => {
    clearTimers();
    if (cancelled || sessionId !== activeSpeechSession) return;
    cancelled = true;
    options.onEnd?.();
  };

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    clearTimers();
    if (sessionId === activeSpeechSession && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const speakChunk = (idx: number) => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    if (idx >= chunks.length) {
      finishSession();
      return;
    }

    const chunkText = chunks[idx];
    let advanced = false;

    const advance = () => {
      if (advanced) return;
      advanced = true;
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (cancelled || sessionId !== activeSpeechSession) return;
      speakChunk(idx + 1);
    };

    try {
      const utter = new SpeechSynthesisUtterance(chunkText);
      utter.lang = options.lang || 'id-ID';
      utter.rate = options.rate ?? 1.02;
      utter.pitch = 1.12;
      const voice = pickIndonesianSpeechVoice();
      if (voice) utter.voice = voice;

      utter.onend = advance;
      utter.onerror = advance;

      // Safety watchdog in case Chromium/Android drops speechSynthesis onend
      const estimatedMs = Math.min(18000, Math.max(4200, chunkText.length * 110 + 2000));
      watchdogTimer = window.setTimeout(advance, estimatedMs);

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utter);
    } catch {
      advance();
    }
  };

  // Micro-delay prevents Chrome from dropping the utterance queued immediately after cancel()
  startTimer = window.setTimeout(() => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    options.onStart?.();
    speakChunk(0);
  }, 45);

  return { cancel, supported: true };
}

export interface SpeakGeminiOptions extends SpeakBrowserOptions {
  voiceName?: string;
  style?: string;
  preferGemini?: boolean;
}

export const DEFAULT_CASUAL_TTS_STYLE =
  'Playful, sweet, slightly coquettish and affectionate (manja), cheerful, relaxed, witty Indonesian Gen-Z/young-adult female bestie speaking with bubbly lilting intonation, cute expressive pauses, gentle giggles, and humorous Jakarta youth slang';

export function speakWithGeminiOrBrowser(options: SpeakGeminiOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text);
  if (!clean) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  if (
    options.preferGemini === false ||
    geminiTtsUnavailableSession ||
    Date.now() < geminiTtsCooldownUntil ||
    typeof fetch === 'undefined'
  ) {
    return speakWithBrowserSpeech(options);
  }

  const sessionId = ++activeSpeechSession;
  stopActiveGeminiAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  let cancelled = false;
  let fallbackHandle: SpeakBrowserHandle | null = null;
  const abortController = new AbortController();

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    abortController.abort();
    if (sessionId === activeSpeechSession) {
      stopActiveGeminiAudio();
    }
    fallbackHandle?.cancel();
    fallbackHandle = null;
  };

  const triggerFallback = () => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    fallbackHandle = speakWithBrowserSpeech({
      text: clean,
      rate: options.rate ?? 1.04,
      lang: options.lang,
      onStart: options.onStart,
      onEnd: () => {
        fallbackHandle = null;
        if (!cancelled) {
          cancelled = true;
          options.onEnd?.();
        }
      },
    });
  };

  const voiceName = options.voiceName || 'Zephyr';
  const ttsSnippet = clean.slice(0, 720);
  const cacheKey = `${voiceName}:${ttsSnippet}`;

  const playDataUri = (dataUri: string) => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    try {
      const audio = new Audio(dataUri);
      activeGeminiAudio = audio;
      let ended = false;
      const done = () => {
        if (ended) return;
        ended = true;
        if (activeGeminiAudio === audio) {
          activeGeminiAudio = null;
        }
        if (!cancelled && sessionId === activeSpeechSession) {
          cancelled = true;
          options.onEnd?.();
        }
      };

      audio.onplay = () => {
        if (!cancelled && sessionId === activeSpeechSession) {
          options.onStart?.();
        }
      };
      audio.onended = done;
      audio.onerror = () => {
        if (activeGeminiAudio === audio) {
          activeGeminiAudio = null;
        }
        triggerFallback();
      };

      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (!cancelled && sessionId === activeSpeechSession) {
              options.onStart?.();
            }
          })
          .catch(() => {
            if (activeGeminiAudio === audio) {
              activeGeminiAudio = null;
            }
            triggerFallback();
          });
      }
    } catch {
      triggerFallback();
    }
  };

  const cachedUri = TTS_AUDIO_CACHE.get(cacheKey);
  if (cachedUri) {
    window.setTimeout(() => playDataUri(cachedUri), 15);
    return { cancel, supported: true };
  }

  const timeoutId = window.setTimeout(() => abortController.abort(), 5500);

  void fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: abortController.signal,
    body: JSON.stringify({
      text: ttsSnippet,
      voiceName,
      style: options.style || DEFAULT_CASUAL_TTS_STYLE,
    }),
  })
    .then(async (res) => {
      window.clearTimeout(timeoutId);
      if (cancelled || sessionId !== activeSpeechSession) return;
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        code?: string;
      };
      if (res.status === 503 && data.code === 'AI_SERVER_UNCONFIGURED') {
        geminiTtsUnavailableSession = true;
        triggerFallback();
        return;
      }
      if (res.status === 429) {
        geminiTtsCooldownUntil = Date.now() + 45_000;
        triggerFallback();
        return;
      }
      if (!res.ok || !data.audioBase64) {
        triggerFallback();
        return;
      }
      const dataUri = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      if (TTS_AUDIO_CACHE.size >= 20) {
        const firstKey = TTS_AUDIO_CACHE.keys().next().value;
        if (firstKey) TTS_AUDIO_CACHE.delete(firstKey);
      }
      TTS_AUDIO_CACHE.set(cacheKey, dataUri);
      playDataUri(dataUri);
    })
    .catch(() => {
      window.clearTimeout(timeoutId);
      triggerFallback();
    });

  return { cancel, supported: true };
}

export function classifySpeechRecognitionError(errorCode?: string): {
  fatal: boolean;
  silent: boolean;
  userMessage: string;
} {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        fatal: true,
        silent: false,
        userMessage:
          'Izin mikrofon diblokir browser. Aktifkan izin mikrofon pada pengaturan situs browser lalu coba lagi.',
      };
    case 'audio-capture':
      return {
        fatal: true,
        silent: false,
        userMessage:
          'Mikrofon tidak terdeteksi di perangkat ini. Pastikan mikrofon terpasang atau langsung ketik pesan.',
      };
    case 'network':
      return {
        fatal: false,
        silent: false,
        userMessage:
          'Pengenalan suara butuh koneksi internet stabil. Silakan coba bicara ulang atau ketik pesan.',
      };
    case 'no-speech':
      return {
        fatal: false,
        silent: false,
        userMessage: 'Suara belum terdengar jelas. Silakan bicara lebih dekat ke mikrofon.',
      };
    case 'aborted':
      return {
        fatal: false,
        silent: true,
        userMessage: '',
      };
    default:
      return {
        fatal: false,
        silent: false,
        userMessage: 'Pengenalan suara terhenti sementara. Ketuk mikrofon untuk berbicara lagi.',
      };
  }
}
