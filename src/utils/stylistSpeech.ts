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

export interface AudioRouteState {
  isBluetooth: boolean;
  isExternalAudio: boolean;
  outputLabel: string;
  inputLabel: string;
  preferredSinkId: string | null;
  lastChangedAt: number;
}

const BLUETOOTH_DEVICE_REGEX =
  /\b(bluetooth|hands[- ]?free|headset|headphone|earbuds|airpods|buds|tws|jbl|sony\s+wh|sony\s+wf|bose|sennheiser|beats|a2dp|hfp|sco|car\s*audio|carplay|speaker\s*bt)\b/i;

const EXTERNAL_DEVICE_REGEX =
  /\b(headset|headphone|earphone|usb\s*audio|wired|aux|external|speaker|dongle|airpods|buds|bluetooth)\b/i;

let cachedAudioRoute: AudioRouteState = {
  isBluetooth: false,
  isExternalAudio: false,
  outputLabel: 'Speaker Perangkat',
  inputLabel: 'Mikrofon Perangkat',
  preferredSinkId: null,
  lastChangedAt: 0,
};

const routeChangeListeners = new Set<(route: AudioRouteState) => void>();
let deviceChangeAttached = false;
let lastMicReleaseTimestamp = 0;

export function notifyMicReleasedForBluetooth(): void {
  lastMicReleaseTimestamp = Date.now();
}

export function getAudioRouteState(): AudioRouteState {
  return cachedAudioRoute;
}

export function getRecommendedMicRestartDelayMs(): number {
  return cachedAudioRoute.isBluetooth ? 440 : 210;
}

export async function refreshAudioRouteState(): Promise<AudioRouteState> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return cachedAudioRoute;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    const inputs = devices.filter((d) => d.kind === 'audioinput');

    const btOutput = outputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const btInput = inputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const extOutput = outputs.find((d) => EXTERNAL_DEVICE_REGEX.test(d.label || ''));
    const extInput = inputs.find((d) => EXTERNAL_DEVICE_REGEX.test(d.label || ''));

    const chosenOut = btOutput || extOutput || outputs[0];
    const chosenIn = btInput || extInput || inputs[0];
    const isBluetooth = Boolean(btOutput || btInput);
    const isExternalAudio = Boolean(isBluetooth || extOutput || extInput);

    const nextState: AudioRouteState = {
      isBluetooth,
      isExternalAudio,
      outputLabel: (chosenOut?.label || '').trim() || (isBluetooth ? 'Audio Bluetooth' : 'Speaker Perangkat'),
      inputLabel: (chosenIn?.label || '').trim() || (isBluetooth ? 'Mic Bluetooth' : 'Mikrofon Perangkat'),
      preferredSinkId: chosenOut?.deviceId && chosenOut.deviceId !== 'default' ? chosenOut.deviceId : null,
      lastChangedAt: Date.now(),
    };

    const changed =
      nextState.isBluetooth !== cachedAudioRoute.isBluetooth ||
      nextState.isExternalAudio !== cachedAudioRoute.isExternalAudio ||
      nextState.outputLabel !== cachedAudioRoute.outputLabel ||
      nextState.preferredSinkId !== cachedAudioRoute.preferredSinkId;

    cachedAudioRoute = nextState;
    if (changed) {
      routeChangeListeners.forEach((cb) => {
        try {
          cb(nextState);
        } catch {
          // ignore subscriber errors
        }
      });
    }
    return nextState;
  } catch {
    return cachedAudioRoute;
  }
}

export function ensureAudioDeviceWatcher(): void {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;
  if (!deviceChangeAttached) {
    deviceChangeAttached = true;
    const onDeviceChange = () => {
      void refreshAudioRouteState();
    };
    navigator.mediaDevices.addEventListener?.('devicechange', onDeviceChange);
  }
  void refreshAudioRouteState();
}

export function subscribeAudioRouteChange(
  listener: (route: AudioRouteState) => void
): () => void {
  ensureAudioDeviceWatcher();
  routeChangeListeners.add(listener);
  listener(cachedAudioRoute);
  return () => {
    routeChangeListeners.delete(listener);
  };
}

export async function applyAudioSinkIfSupported(audioEl: HTMLAudioElement): Promise<void> {
  const sinkId = cachedAudioRoute.preferredSinkId;
  if (!sinkId) return;
  const sinkable = audioEl as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (typeof sinkable.setSinkId === 'function') {
    try {
      await sinkable.setSinkId(sinkId);
    } catch {
      // Fall back silently to system default Bluetooth/device output
    }
  }
}

let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Creates a WebAudio AudioContext with fallback when Bluetooth SCO/HFP headsets reject forced sample rates.
 */
export function createResilientAudioContext(preferredSampleRate?: number): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (preferredSampleRate) {
    try {
      return new AudioCtx({ sampleRate: preferredSampleRate });
    } catch {
      // Bluetooth SCO hardware may only support 48kHz / 44.1kHz; fall back cleanly to native rate
    }
  }
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

/**
 * Emits a tiny near-inaudible comfort silence on Bluetooth output so A2DP wakes up
 * cleanly before spoken syllables arrive (prevents BT headset first-word clipping).
 */
export function primeBluetoothAudioBeforeSpeech(durationMs?: number): Promise<void> {
  const isBt = cachedAudioRoute.isBluetooth;
  const recentlyMicActive = Date.now() - lastMicReleaseTimestamp < 1600;
  const settleMs = durationMs ?? (isBt ? (recentlyMicActive ? 230 : 150) : recentlyMicActive ? 95 : 0);
  if (settleMs <= 0) return Promise.resolve();

  const ctx = getSharedAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + Math.max(0.08, settleMs / 1000));
    } catch {
      // ignore WebAudio warm-up failure
    }
  }

  return new Promise((resolve) => {
    window.setTimeout(resolve, settleMs);
  });
}

function updateBalqisMediaSession(active: boolean, onStop?: () => void): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (!active) {
      ms.playbackState = 'none';
      return;
    }
    if (typeof window !== 'undefined' && 'MediaMetadata' in window) {
      ms.metadata = new MediaMetadata({
        title: 'Balqis AI Stylist · Bunawan Atelier',
        artist: cachedAudioRoute.isBluetooth
          ? `Audio Bluetooth (${cachedAudioRoute.outputLabel})`
          : 'Pemandu Suara Bunawan Atelier',
        album: 'Bunawan Atelier Concierge',
      });
    }
    ms.playbackState = 'playing';
    ms.setActionHandler('pause', () => onStop?.());
    ms.setActionHandler('stop', () => onStop?.());
  } catch {
    // ignore MediaSession errors on restricted browsers
  }
}

export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/\[\[BALQIS_ACTION:[\s\S]*?\]\]/gi, ' ')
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

export type BalqisSpeechMood = 'singing' | 'flirting' | 'joking' | 'casual';

const SINGING_REQUEST_REGEX =
  /\b(nyanyi|menyanyi|bernyanyi|nyanyiin|nyanyikan|nyanyian|senandung|karaoke|buatkan\s+lagu|bikin\s+lagu|lagu\s+dong|sing\s+a?\s*song|sing\s+for\s+me)\b/i;

const SINGING_REPLY_REGEX =
  /[🎵🎶♪]|\[(?:reff|chorus|verse|nyanyi(?:\s+balqis)?|lirik)\]/i;

const FLIRTING_OR_TEASING_REGEX =
  /\b(gombal|gombalin|goda|godain|menggoda|salting|baper|kangen|sayang|manja|cie+|peluk|tatap|kepikiran|kepincut|gebet|gemes\s+banget|bisikin|jangan\s+cuek|ngambek)\b/i;

const JOKING_OR_HUMOR_REGEX =
  /\b(ha(?:ha)+|he(?:he)+|hi(?:hi)+|wk(?:wk)+|kocak|ngakak|receh|candaa?n?|bercanda|jokes?|selengean|tengil|tebak-?tebakan|pingsan|roasting|ee+h+|waduh+)\b/i;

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

export function detectBalqisSpeechMood(
  rawText: string,
  opts?: { singing?: boolean }
): BalqisSpeechMood {
  const clean = rawText.trim();
  if (opts?.singing || isSingingReply(clean)) {
    return 'singing';
  }
  if (FLIRTING_OR_TEASING_REGEX.test(clean)) {
    return 'flirting';
  }
  if (JOKING_OR_HUMOR_REGEX.test(clean)) {
    return 'joking';
  }
  return 'casual';
}

export function buildDynamicSpeechSegments(
  cleanText: string,
  baseRate = 0.99,
  opts?: { singing?: boolean; mood?: BalqisSpeechMood }
): DynamicSpeechSegment[] {
  const mood: BalqisSpeechMood = opts?.mood || (opts?.singing ? 'singing' : 'casual');
  const isSinging = mood === 'singing' || Boolean(opts?.singing);
  const chunks = splitSpeechIntoChunks(cleanText, isSinging ? 76 : 122);
  if (chunks.length === 0) return [];

  const melodicContour = [1.13, 1.21, 1.27, 1.18, 1.24, 1.15, 1.22, 1.10];
  let prevRate = isSinging ? Math.min(baseRate, 0.92) : mood === 'flirting' ? baseRate - 0.04 : baseRate;
  let prevPitch = isSinging ? 1.16 : mood === 'joking' ? 1.15 : 1.12;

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
    const isFlirtyLine = FLIRTING_OR_TEASING_REGEX.test(lower);
    const isTeasingOrHumor = JOKING_OR_HUMOR_REGEX.test(lower) || /\.\.\.$/.test(chunk);
    const isQuestion = /\?\s*$/.test(chunk);
    const isExcited = /!\s*$/.test(chunk) && !isGreetingOrWarm;

    let targetRate = baseRate;
    let targetPitch = 1.11;

    const melodicWave = Math.sin(idx * 1.15) * 0.025;

    if (isFlirtyLine || mood === 'flirting') {
      targetRate = baseRate - 0.055 + melodicWave * 0.4;
      targetPitch = isQuestion ? 1.18 : 1.13 + Math.sin(idx * 1.3) * 0.03;
    } else if (isGreetingOrWarm && idx === 0) {
      targetRate = baseRate - 0.04;
      targetPitch = 1.15;
    } else if (isTeasingOrHumor || mood === 'joking') {
      targetRate = baseRate + (isExcited ? 0.045 : -0.02) + melodicWave * 0.5;
      targetPitch = 1.15 + Math.cos(idx * 1.2) * 0.03;
    } else if (isQuestion) {
      targetRate = baseRate - 0.015;
      targetPitch = 1.17;
    } else if (isExcited) {
      targetRate = baseRate + 0.05;
      targetPitch = 1.15;
    } else {
      targetRate = baseRate + melodicWave;
      targetPitch = 1.10 + Math.cos(idx * 0.95) * 0.025;
    }

    if (isEnding && idx > 0) {
      targetRate = Math.min(targetRate, baseRate - 0.035);
      targetPitch = isQuestion ? 1.16 : isFlirtyLine ? 1.12 : 1.09;
    }

    const blendedRate = clampNumber(prevRate * 0.34 + targetRate * 0.66, 0.86, 1.14);
    const blendedPitch = clampNumber(prevPitch * 0.34 + targetPitch * 0.66, 1.02, 1.24);
    prevRate = blendedRate;
    prevPitch = blendedPitch;

    let pauseAfterMs = 45;
    if (/\.\.\.\s*$/.test(chunk)) {
      pauseAfterMs = isFlirtyLine ? 165 : 140;
    } else if (/[!?]\s*$/.test(chunk)) {
      pauseAfterMs = 110;
    } else if (/\.\s*$/.test(chunk)) {
      pauseAfterMs = 85;
    } else if (/,\s*$/.test(chunk)) {
      pauseAfterMs = isFlirtyLine ? 80 : 55;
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
  mood?: BalqisSpeechMood;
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
  const ctx = getSharedAudioContext();
  if (!ctx) return () => {};

  try {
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
        window.setTimeout(() => {
          try {
            masterGain.disconnect();
            lowpass.disconnect();
          } catch {
            // ignore disconnect errors
          }
        }, 250);
      } catch {
        // ignore
      }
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
  updateBalqisMediaSession(false);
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
  updateBalqisMediaSession(false);
}

export function unlockBrowserSpeech(): void {
  if (typeof window === 'undefined') return;
  ensureAudioDeviceWatcher();
  const ctx = getSharedAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // ignore warm-up errors
    }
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

  ensureAudioDeviceWatcher();
  const sessionId = ++activeSpeechSession;
  stopActiveGeminiAudio();
  stopSingingAccompaniment();
  const mood = options.mood || detectBalqisSpeechMood(options.text, { singing: options.singing });
  const isSinging = mood === 'singing' || Boolean(options.singing || isSingingReply(options.text));
  const segments = buildDynamicSpeechSegments(clean, options.rate ?? 0.99, {
    singing: isSinging,
    mood,
  });
  let cancelled = false;
  let startTimer: number | null = null;
  let pauseTimer: number | null = null;
  let watchdogTimer: number | null = null;
  let chromeKeepAliveTimer: number | null = null;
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
    if (chromeKeepAliveTimer !== null) {
      window.clearInterval(chromeKeepAliveTimer);
      chromeKeepAliveTimer = null;
    }
  };

  const finishSession = () => {
    clearTimers();
    stopBacking?.();
    stopBacking = null;
    updateBalqisMediaSession(false);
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
    updateBalqisMediaSession(false);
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

      const estimatedMs = Math.min(18000, Math.max(3800, segment.text.length * 105 + 1800));
      watchdogTimer = window.setTimeout(advance, estimatedMs);

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utter);
    } catch {
      advance();
    }
  };

  // Bluetooth headsets need slightly more settling time (A2DP warm-up) so initial syllables aren't clipped
  const recentlyMicActive = Date.now() - lastMicReleaseTimestamp < 1600;
  const startDelayMs = cachedAudioRoute.isBluetooth
    ? recentlyMicActive
      ? 230
      : 165
    : recentlyMicActive
      ? 110
      : 45;

  startTimer = window.setTimeout(() => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    void primeBluetoothAudioBeforeSpeech(startDelayMs > 100 ? 120 : 0).then(() => {
      if (cancelled || sessionId !== activeSpeechSession) return;
      if (isSinging) {
        stopBacking = startSingingAccompaniment();
      }
      updateBalqisMediaSession(true, () => {
        cancel();
        options.onEnd?.();
      });
      chromeKeepAliveTimer = window.setInterval(() => {
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      }, 4500);
      options.onStart?.();
      speakChunk(0);
    });
  }, Math.min(90, startDelayMs));

  return { cancel, supported: true };
}

export interface SpeakGeminiOptions extends SpeakBrowserOptions {
  voiceName?: string;
  style?: string;
  preferGemini?: boolean;
  singing?: boolean;
  mood?: BalqisSpeechMood;
}

export const DEFAULT_CASUAL_TTS_STYLE =
  'Very natural, human-sounding Indonesian Gen-Z/young-adult female bestie speaking spontaneously with a cheeky playful (selengean) yet affectionate and coquettish (manja) charm—use organic breath pauses, subtle amused giggles, realistic tempo shifts, expressive intonation rises and falls, and effortless Jakarta youth phrasing rather than sounding robotic or scripted';

export const SINGING_TTS_STYLE =
  'Melodically singing in a sweet, silky-smooth, joyful, cheeky-manja Indonesian young-female pop acoustic vocalist voice—sing the lyrics musically with clear pitch melody, warm light vibrato, lilting humming runs, gentle breaths between lyric bars, and playful charm rather than speaking flatly';

export const FLIRTING_TTS_STYLE =
  'Warm, breathy, sweetly coquettish (manja) and playfully teasing (menggoda) Indonesian young-female voice—speak softly and intimately with unhurried teasing pauses, a smiling upward vocal lilt, mischievous selengean charm, and shy soft giggles that sound genuinely human';

export const JOKING_TTS_STYLE =
  'Bright, cheeky (selengean), humorous, and expressive Indonesian young-female bestie voice—deliver jokes and witty banter with lively comedic timing, brief dramatic pauses before punchlines, playful sarcasm-with-a-smile, and natural chuckles';

export function getTtsStyleForMood(mood: BalqisSpeechMood): string {
  switch (mood) {
    case 'singing':
      return SINGING_TTS_STYLE;
    case 'flirting':
      return FLIRTING_TTS_STYLE;
    case 'joking':
      return JOKING_TTS_STYLE;
    default:
      return DEFAULT_CASUAL_TTS_STYLE;
  }
}

export function speakWithGeminiOrBrowser(options: SpeakGeminiOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text);
  if (!clean) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  ensureAudioDeviceWatcher();
  const mood = options.mood || detectBalqisSpeechMood(options.text, { singing: options.singing });
  const isSinging = mood === 'singing' || Boolean(options.singing || isSingingReply(options.text));

  if (
    options.preferGemini === false ||
    Date.now() < geminiTtsCooldownUntil ||
    typeof fetch === 'undefined'
  ) {
    return speakWithBrowserSpeech({ ...options, singing: isSinging, mood });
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
    updateBalqisMediaSession(false);
  };

  const triggerFallback = () => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    fallbackHandle = speakWithBrowserSpeech({
      text: clean,
      rate: options.rate ?? 0.99,
      lang: options.lang,
      singing: isSinging,
      mood,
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
  const cacheKey = `${voiceName}:${mood}:v3:${ttsSnippet}`;

  const playDataUri = (dataUri: string) => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    void primeBluetoothAudioBeforeSpeech().then(async () => {
      if (cancelled || sessionId !== activeSpeechSession) return;
      try {
        const audio = new Audio(dataUri);
        audio.preload = 'auto';
        await applyAudioSinkIfSupported(audio);
        if (cancelled || sessionId !== activeSpeechSession) return;

        activeGeminiAudio = audio;
        let ended = false;
        const done = () => {
          if (ended) return;
          ended = true;
          if (activeGeminiAudio === audio) {
            activeGeminiAudio = null;
          }
          updateBalqisMediaSession(false);
          if (!cancelled && sessionId === activeSpeechSession) {
            cancelled = true;
            options.onEnd?.();
          }
        };

        audio.onplay = () => {
          if (!cancelled && sessionId === activeSpeechSession) {
            updateBalqisMediaSession(true, () => {
              cancel();
              options.onEnd?.();
            });
            options.onStart?.();
          }
        };
        audio.onended = done;
        audio.onerror = () => {
          if (activeGeminiAudio === audio) {
            activeGeminiAudio = null;
          }
          updateBalqisMediaSession(false);
          triggerFallback();
        };

        const playPromise = audio.play();
        if (playPromise) {
          playPromise
            .then(() => {
              if (!cancelled && sessionId === activeSpeechSession) {
                updateBalqisMediaSession(true, () => {
                  cancel();
                  options.onEnd?.();
                });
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
    });
  };

  const cachedUri = TTS_AUDIO_CACHE.get(cacheKey);
  if (cachedUri) {
    window.setTimeout(() => playDataUri(cachedUri), 15);
    return { cancel, supported: true };
  }

  // Snappier timeout for responsive UX (falls back smoothly to browser voice if network is slow)
  const timeoutMs = isSinging ? 6500 : 2800;
  const timeoutId = window.setTimeout(() => abortController.abort(), timeoutMs);

  void fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: abortController.signal,
    body: JSON.stringify({
      text: ttsSnippet,
      voiceName,
      singing: isSinging,
      mood,
      style: options.style || getTtsStyleForMood(mood),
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
        geminiTtsCooldownUntil = Date.now() + 45_000;
        triggerFallback();
        return;
      }
      if (res.status === 429) {
        geminiTtsCooldownUntil = Date.now() + 15_000;
        triggerFallback();
        return;
      }
      if (!res.ok || !data.audioBase64) {
        triggerFallback();
        return;
      }
      geminiTtsCooldownUntil = 0;
      const dataUri = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      if (TTS_AUDIO_CACHE.size >= 24) {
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
        fatal: !cachedAudioRoute.isBluetooth,
        silent: false,
        userMessage: cachedAudioRoute.isBluetooth
          ? 'Mikrofon Bluetooth sedang mengalihkan profil audio... Mencoba menghubungkan ulang suara.'
          : 'Mikrofon tidak terdeteksi di perangkat ini. Pastikan mikrofon atau Bluetooth terpasang.',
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
