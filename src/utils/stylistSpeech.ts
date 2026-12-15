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
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s*-\s+/g, ', ')
    .replace(/~+/g, '... ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,/g, ',')
    .trim();
}

export interface DynamicSpeechSegment {
  text: string;
  rate: number;
  pitch: number;
  pauseAfterMs: number;
}

export function splitSpeechIntoChunks(cleanText: string, maxLen = 128): string[] {
  const normalized = cleanText.trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized
    .split(/(?<=[.!?;\u2026])\s+|(?<=\.\.\.)\s+/)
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

function clampNumber(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

const SINGING_REQUEST_REGEX =
  /\b(nyanyi|menyanyi|bernyanyi|nyanyiin|nyanyikan|nyanyian|senandung|karaoke|buatkan\s+lagu|bikin\s+lagu|lagu\s+dong|sing\s+a?\s*song|sing\s+for\s+me)\b/i;

const SINGING_REPLY_REGEX =
  /[🎵🎶♪]|\[(?:reff|chorus|verse|nyanyi(?:\s+balqis)?|lirik)\]/i;

export function isSingingRequest(rawText: string): boolean {
  const clean = rawText.trim();
  if (!clean) return false;
  if (/\b(youtube|playlist|my\s*channel)\b/i.test(clean) && !/\b(balqis\s+nyanyi|kamu\s+nyanyi)\b/i.test(clean)) {
    return false;
  }
  return SINGING_REQUEST_REGEX.test(clean);
}

export function isSingingReply(rawText: string): boolean {
  const clean = rawText.trim();
  if (!clean) return false;
  return SINGING_REPLY_REGEX.test(clean) || /\b(?:la\s+la\s+la|na\s+na\s+na|hu+\s*hu+)\b/i.test(clean);
}

export function buildDynamicSpeechSegments(
  cleanText: string,
  baseRate = 0.98,
  opts?: { singing?: boolean }
): DynamicSpeechSegment[] {
  const isSinging = Boolean(opts?.singing);
  const chunks = splitSpeechIntoChunks(cleanText, isSinging ? 76 : 122);
  if (chunks.length === 0) return [];

  const melodicContour = [1.13, 1.21, 1.27, 1.18, 1.24, 1.15, 1.22, 1.10];
  let prevRate = isSinging ? Math.min(baseRate, 0.92) : baseRate;
  let prevPitch = isSinging ? 1.16 : 1.12;

  return chunks.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    const isEnding = idx === chunks.length - 1;

    if (isSinging) {
      const targetPitch = isEnding && idx > 0 ? 1.12 : melodicContour[idx % melodicContour.length];
      const isHumPhrase = /\b(la+|na+|hm+|oo+|hu+)\b/i.test(lower);
      const targetRate = isHumPhrase ? 0.87 : 0.90 + Math.sin(idx * 0.9) * 0.03;

      const blendedRate = clampNumber(prevRate * 0.30 + targetRate * 0.70, 0.84, 0.98);
      const blendedPitch = clampNumber(prevPitch * 0.25 + targetPitch * 0.75, 1.04, 1.28);
      prevRate = blendedRate;
      prevPitch = blendedPitch;

      const pauseAfterMs = isEnding ? 0 : /[!?.\u2026]$/.test(chunk) ? 165 : 105;
      return {
        text: chunk,
        rate: Number(blendedRate.toFixed(3)),
        pitch: Number(blendedPitch.toFixed(3)),
        pauseAfterMs,
      };
    }

    const isGreetingOrWarm =
      /\b(hai+|halo+|assalamu|bestie|sayang|manis|selamat|mampir|peluk|gemes|makasih|sama-sama)\b/i.test(
        lower
      );
    const isTeasingOrHumor =
      /\b(haha+|hehe+|wkwk+|kocak|ngakak|receh|candaa?n?|jokes?|nih|lho|sih|deh|dong|tuh)\b/i.test(
        lower
      ) || /\.\.\.$/.test(chunk);
    const isQuestion = /\?\s*$/.test(chunk);
    const isExcited = /!\s*$/.test(chunk) && !isGreetingOrWarm;

    let targetRate = baseRate;
    let targetPitch = 1.11;

    // Gentle organic ebb-and-flow contour across phrases so tempo never sounds flat
    const melodicWave = Math.sin(idx * 1.15) * 0.025;

    if (isGreetingOrWarm && idx === 0) {
      targetRate = baseRate - 0.05;
      targetPitch = 1.15;
    } else if (isTeasingOrHumor) {
      targetRate = baseRate - 0.04 + melodicWave * 0.5;
      targetPitch = 1.13;
    } else if (isQuestion) {
      targetRate = baseRate - 0.02;
      targetPitch = 1.17;
    } else if (isExcited) {
      targetRate = baseRate + 0.045;
      targetPitch = 1.15;
    } else {
      targetRate = baseRate + melodicWave;
      targetPitch = 1.10 + Math.cos(idx * 0.95) * 0.025;
    }

    if (isEnding && idx > 0) {
      targetRate = Math.min(targetRate, baseRate - 0.04);
      targetPitch = isQuestion ? 1.15 : 1.08;
    }

    // Smoothly blend consecutive chunks so tempo/pitch shifts glide naturally without abrupt jumps
    const blendedRate = clampNumber(prevRate * 0.34 + targetRate * 0.66, 0.86, 1.12);
    const blendedPitch = clampNumber(prevPitch * 0.34 + targetPitch * 0.66, 1.02, 1.22);
    prevRate = blendedRate;
    prevPitch = blendedPitch;

    let pauseAfterMs = 45;
    if (/\.\.\.\s*$/.test(chunk)) {
      pauseAfterMs = 155;
    } else if (/[!?]\s*$/.test(chunk)) {
      pauseAfterMs = 115;
    } else if (/\.\s*$/.test(chunk)) {
      pauseAfterMs = 95;
    } else if (/,\s*$/.test(chunk)) {
      pauseAfterMs = 60;
    }
    if (isEnding) {
      pauseAfterMs = 0;
    }

    return {
      text: chunk,
      rate: Number(blendedRate.toFixed(3)),
      pitch: Number(blendedPitch.toFixed(3)),
      pauseAfterMs,
    };
  });
}

export function pickIndonesianSpeechVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const preferredFemale = voices.find(
    (v) =>
      (v.lang.toLowerCase().startsWith('id') || /indonesia/i.test(v.name)) &&
      /gadis|female|natural|google\s+bahasa\s+indonesia|damayanti/i.test(v.name)
  );
  if (preferredFemale) return preferredFemale;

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
  singing?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface SpeakBrowserHandle {
  cancel: () => void;
  supported: boolean;
}

let activeSpeechSession = 0;
let activeGeminiAudio: HTMLAudioElement | null = null;
let activeAccompanimentStop: (() => void) | null = null;
const TTS_AUDIO_CACHE = new Map<string, string>();
let geminiTtsUnavailableSession = false;
let geminiTtsCooldownUntil = 0;

function stopSingingAccompaniment(): void {
  if (activeAccompanimentStop) {
    try {
      activeAccompanimentStop();
    } catch {
      // ignore cleanup errors
    }
    activeAccompanimentStop = null;
  }
}

function startSingingAccompaniment(): () => void {
  stopSingingAccompaniment();
  if (typeof window === 'undefined') return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.052, ctx.currentTime + 0.45);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1350, ctx.currentTime);
    lowpass.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Warm boutique acoustic pop progression: Cadd9 -> G/B -> Am7 -> Fmaj7
    const chordProgression = [
      [261.63, 329.63, 392.0, 587.33],
      [246.94, 392.0, 493.88, 587.33],
      [220.0, 329.63, 392.0, 523.25],
      [174.61, 261.63, 329.63, 440.0],
    ];

    let step = 0;
    let stopped = false;

    const triggerBar = () => {
      if (stopped || ctx.state === 'closed') return;
      const chord = chordProgression[step % chordProgression.length];
      step += 1;
      const now = ctx.currentTime;

      chord.forEach((freq, noteIdx) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = noteIdx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + noteIdx * 0.14);

        const startAt = now + noteIdx * 0.14;
        noteGain.gain.setValueAtTime(0.0001, startAt);
        noteGain.gain.linearRampToValueAtTime(noteIdx === 0 ? 0.55 : 0.32, startAt + 0.08);
        noteGain.gain.exponentialRampToValueAtTime(0.001, startAt + 1.55);

        osc.connect(noteGain);
        noteGain.connect(lowpass);
        osc.start(startAt);
        osc.stop(startAt + 1.62);
      });
    };

    triggerBar();
    const intervalId = window.setInterval(triggerBar, 1500);

    const stopFn = () => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(intervalId);
      try {
        masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 280);
    };

    activeAccompanimentStop = stopFn;
    return stopFn;
  } catch {
    return () => {};
  }
}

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
  stopSingingAccompaniment();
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
  stopSingingAccompaniment();
  const isSinging = Boolean(options.singing || isSingingReply(options.text));
  const segments = buildDynamicSpeechSegments(clean, options.rate ?? 0.98, {
    singing: isSinging,
  });
  let cancelled = false;
  let startTimer: number | null = null;
  let pauseTimer: number | null = null;
  let watchdogTimer: number | null = null;
  let stopBacking: (() => void) | null = null;

  const clearTimers = () => {
    if (startTimer !== null) {
      window.clearTimeout(startTimer);
      startTimer = null;
    }
    if (pauseTimer !== null) {
      window.clearTimeout(pauseTimer);
      pauseTimer = null;
    }
    if (watchdogTimer !== null) {
      window.clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const finishSession = () => {
    clearTimers();
    stopBacking?.();
    stopBacking = null;
    if (cancelled || sessionId !== activeSpeechSession) return;
    cancelled = true;
    options.onEnd?.();
  };

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    clearTimers();
    stopBacking?.();
    stopBacking = null;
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
    if (idx >= segments.length) {
      finishSession();
      return;
    }

    const segment = segments[idx];
    let advanced = false;

    const advance = () => {
      if (advanced) return;
      advanced = true;
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (cancelled || sessionId !== activeSpeechSession) return;
      if (segment.pauseAfterMs > 0 && idx + 1 < segments.length) {
        pauseTimer = window.setTimeout(() => {
          pauseTimer = null;
          speakChunk(idx + 1);
        }, segment.pauseAfterMs);
      } else {
        speakChunk(idx + 1);
      }
    };

    try {
      const utter = new SpeechSynthesisUtterance(segment.text);
      utter.lang = options.lang || 'id-ID';
      utter.rate = segment.rate;
      utter.pitch = segment.pitch;
      const voice = pickIndonesianSpeechVoice();
      if (voice) utter.voice = voice;

      utter.onend = advance;
      utter.onerror = advance;

      // Safety watchdog in case Chromium/Android drops speechSynthesis onend
      const estimatedMs = Math.min(18000, Math.max(4200, segment.text.length * 115 + 2000));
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
    if (isSinging) {
      stopBacking = startSingingAccompaniment();
    }
    options.onStart?.();
    speakChunk(0);
  }, 45);

  return { cancel, supported: true };
}

export interface SpeakGeminiOptions extends SpeakBrowserOptions {
  voiceName?: string;
  style?: string;
  preferGemini?: boolean;
  singing?: boolean;
}

export const DEFAULT_CASUAL_TTS_STYLE =
  'Silky-smooth, warm, relaxed, slightly coquettish and affectionate (manja) Indonesian Gen-Z/young-adult female bestie speaking like a natural real conversation with organic dynamic tempo modulation (softly unhurried on warm greetings and teasing punchlines, gently lively on exciting tips), smooth pitch glides, subtle expressive breaths, soft giggles, and natural Jakarta youth slang';

export const SINGING_TTS_STYLE =
  'Melodically singing in a sweet, silky-smooth, joyful, slightly coquettish (manja) Indonesian young-female pop acoustic vocalist voice—sing the lyrics musically with clear pitch melody, warm light vibrato, lilting humming runs, gentle breaths between lyric bars, and playful charm rather than speaking flatly';

export function speakWithGeminiOrBrowser(options: SpeakGeminiOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text);
  if (!clean) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  const isSinging = Boolean(options.singing || isSingingReply(options.text));

  if (
    options.preferGemini === false ||
    geminiTtsUnavailableSession ||
    Date.now() < geminiTtsCooldownUntil ||
    typeof fetch === 'undefined'
  ) {
    return speakWithBrowserSpeech({ ...options, singing: isSinging });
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
      rate: options.rate ?? 0.98,
      lang: options.lang,
      singing: isSinging,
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
  const ttsSnippet = clean.slice(0, 820);
  const cacheKey = `${voiceName}:${isSinging ? 'sing:v1' : 'v2'}:${ttsSnippet}`;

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

  const timeoutId = window.setTimeout(() => abortController.abort(), isSinging ? 9500 : 5500);

  void fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: abortController.signal,
    body: JSON.stringify({
      text: ttsSnippet,
      voiceName,
      singing: isSinging,
      style: options.style || (isSinging ? SINGING_TTS_STYLE : DEFAULT_CASUAL_TTS_STYLE),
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
