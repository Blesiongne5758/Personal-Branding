import { primeScreenWakeLockMedia } from '../hooks/useScreenWakeLock';
import {
  cleanSpeechText,
  DEFAULT_CASUAL_TTS_STYLE,
  detectBalqisSpeechMood,
  FLIRTING_OR_TEASING_REGEX,
  FLIRTING_TTS_STYLE,
  getTtsStyleForMood,
  isSingingReply,
  isSingingRequest,
  JOKING_OR_HUMOR_REGEX,
  JOKING_TTS_STYLE,
  SINGING_TTS_STYLE,
  type BalqisSpeechMood,
} from './speechTextNormalizer';

export {
  cleanSpeechText,
  DEFAULT_CASUAL_TTS_STYLE,
  detectBalqisSpeechMood,
  FLIRTING_TTS_STYLE,
  getTtsStyleForMood,
  isSingingReply,
  isSingingRequest,
  JOKING_TTS_STYLE,
  SINGING_TTS_STYLE,
  type BalqisSpeechMood,
};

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

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export type BluetoothAudioPreference = 'auto' | 'on' | 'off';

export interface AudioRouteState {
  isBluetooth: boolean;
  hasBluetoothHardware: boolean;
  bluetoothPreference: BluetoothAudioPreference;
  isExternalAudio: boolean;
  outputLabel: string;
  inputLabel: string;
  preferredSinkId: string | null;
  selectedInputDeviceId: string | null;
  selectedOutputDeviceId: string | null;
  availableInputs: AudioDeviceOption[];
  availableOutputs: AudioDeviceOption[];
  micPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  lastChangedAt: number;
}

export interface PlatformAudioCapabilities {
  osLabel: string;
  browserLabel: string;
  hasSpeechRecognition: boolean;
  hasMediaRecorder: boolean;
  supportedRecorderMime: string;
  supportsOutputSelection: boolean;
  supportsWakeLock: boolean;
}

const BLUETOOTH_DEVICE_REGEX =
  /\b(bluetooth|hands[- ]?free|headset|headphone|earbuds|airpods|buds|tws|jbl|sony\s+wh|sony\s+wf|bose|sennheiser|beats|a2dp|hfp|sco|car\s*audio|carplay|speaker\s*bt)\b/i;

const EXTERNAL_DEVICE_REGEX =
  /\b(headset|headphone|earphone|usb\s*audio|wired|aux|external|speaker|dongle|airpods|buds|bluetooth)\b/i;

const MIC_PREF_STORAGE_KEY = 'bunawan-balqis-mic-id';
const SPEAKER_PREF_STORAGE_KEY = 'bunawan-balqis-spk-id';
const BLUETOOTH_PREF_STORAGE_KEY = 'bunawan-balqis-bt-mode';

function readStoredDevicePref(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function readStoredBluetoothPref(): BluetoothAudioPreference {
  const raw = readStoredDevicePref(BLUETOOTH_PREF_STORAGE_KEY);
  if (raw === 'on' || raw === 'off' || raw === 'auto') return raw;
  return 'auto';
}

function writeStoredDevicePref(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value && value.trim()) {
      localStorage.setItem(key, value.trim());
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage limits
  }
}

const initialBtPref = readStoredBluetoothPref();

let cachedAudioRoute: AudioRouteState = {
  isBluetooth: initialBtPref === 'on',
  hasBluetoothHardware: false,
  bluetoothPreference: initialBtPref,
  isExternalAudio: initialBtPref === 'on',
  outputLabel: initialBtPref === 'on' ? 'Audio Bluetooth' : 'Speaker Perangkat',
  inputLabel: initialBtPref === 'on' ? 'Mic Bluetooth' : 'Mikrofon Perangkat',
  preferredSinkId: null,
  selectedInputDeviceId: readStoredDevicePref(MIC_PREF_STORAGE_KEY),
  selectedOutputDeviceId: readStoredDevicePref(SPEAKER_PREF_STORAGE_KEY),
  availableInputs: [],
  availableOutputs: [],
  micPermission: 'unknown',
  lastChangedAt: 0,
};

export type AvatarPersonaId = 'buna' | 'balqis';

export interface BalqisSpeechUiState {
  speaking: boolean;
  mood: BalqisSpeechMood;
  text: string;
  persona: AvatarPersonaId;
  updatedAt: number;
}

export interface AvatarHandoffState {
  persona: AvatarPersonaId;
  handoffActive: boolean;
  fromPersona: AvatarPersonaId | null;
  reason: string;
  triggeredAt: number;
}

export type BalqisAnimeViseme = 'rest' | 'mbp' | 'a' | 'i' | 'u' | 'e' | 'o';

export interface BalqisSpeechTelemetry {
  speaking: boolean;
  paused: boolean;
  mood: BalqisSpeechMood;
  level: number;
  syllablePulse: number;
  vowelBias: number;
  viseme: BalqisAnimeViseme;
}

interface AudioAmplitudeEnvelope {
  fps: number;
  peaks: Float32Array;
  /** Normalized [0..1] cumulative voiced-speech progress mapping pauses to flat plateaus */
  voicedCum: Float32Array;
  durationSec: number;
}

interface SpeechVisemeTimeline {
  visemes: BalqisAnimeViseme[];
  cumWeights: Float32Array;
  totalWeight: number;
  charStartIndices: Int32Array;
  isWordBoundary: Uint8Array;
  tokenVowelBias: Float32Array;
}

let activeAudioAnalyser: AnalyserNode | null = null;
let activeAnalyserBuf: Float32Array<ArrayBuffer> | null = null;
let activeHtmlEnvelope: AudioAmplitudeEnvelope | null = null;
let activeHtmlTimeline: SpeechVisemeTimeline | null = null;
let activeWebAudioCtx: AudioContext | null = null;
let activeWebAudioStartAt = 0;
let activeWebAudioDurationSec = 0;
let activeWebAudioEnvelope: AudioAmplitudeEnvelope | null = null;
let activeWebAudioTimeline: SpeechVisemeTimeline | null = null;
let activeBrowserSpeechActive = false;
let activeBrowserSpeechPaused = false;
let activeBrowserSegmentText = '';
let activeBrowserTimeline: SpeechVisemeTimeline | null = null;
let activeBrowserSegmentRate = 0.99;
let activeBrowserSegmentStartMs = 0;
let activeBrowserBoundaryMs = 0;
let activeBrowserBoundaryTokenIdx = 0;
let activeBrowserHasBoundary = false;
let smoothedTelemetryLevel = 0;
let externalAnalyserNode: AnalyserNode | null = null;

function clearVocalTelemetry(): void {
  activeAudioAnalyser = null;
  activeHtmlEnvelope = null;
  activeHtmlTimeline = null;
  activeWebAudioCtx = null;
  activeWebAudioStartAt = 0;
  activeWebAudioDurationSec = 0;
  activeWebAudioEnvelope = null;
  activeWebAudioTimeline = null;
  activeBrowserSpeechActive = false;
  activeBrowserSpeechPaused = false;
  activeBrowserSegmentText = '';
  activeBrowserTimeline = null;
  activeBrowserBoundaryTokenIdx = 0;
  activeBrowserHasBoundary = false;
  smoothedTelemetryLevel = 0;
}

export function setExternalBalqisAudioAnalyser(analyser: AnalyserNode | null): void {
  externalAnalyserNode = analyser;
}

function getVowelOpenBiasFromChar(ch: string): number {
  const c = ch.toLowerCase();
  if (c === 'a' || c === 'á' || c === 'o') return 0.96;
  if (c === 'e' || c === 'é' || c === 'è') return 0.72;
  if (c === 'i' || c === 'y' || c === 'u' || c === 'w') return 0.56;
  if (c === 'm' || c === 'b' || c === 'p' || c === 'f' || c === 'v') return 0.10;
  if (c === ' ' || c === ',' || c === '.' || c === '!' || c === '?') return 0.06;
  return 0.44;
}

function buildSpeechVisemeTimeline(rawText: string): SpeechVisemeTimeline {
  const text = (rawText || '').trim();
  if (!text) {
    return {
      visemes: ['rest'],
      cumWeights: new Float32Array([1]),
      totalWeight: 1,
      charStartIndices: new Int32Array([0]),
      isWordBoundary: new Uint8Array([1]),
      tokenVowelBias: new Float32Array([0.1]),
    };
  }

  const visemes: BalqisAnimeViseme[] = [];
  const weights: number[] = [];
  const charStarts: number[] = [];
  const boundaries: number[] = [];
  const biases: number[] = [];

  const pushToken = (
    viseme: BalqisAnimeViseme,
    weight: number,
    charIdx: number,
    isBoundary: number,
    bias: number
  ) => {
    visemes.push(viseme);
    weights.push(weight);
    charStarts.push(charIdx);
    boundaries.push(isBoundary);
    biases.push(bias);
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const c = ch.toLowerCase();
    const next = (text[i + 1] || '').toLowerCase();

    if (/[.!?;:\n]/.test(ch)) {
      pushToken('rest', 3.1, i, 1, 0.06);
      while (i + 1 < text.length && /[.!?;:\s\n]/.test(text[i + 1])) i++;
      i++;
      continue;
    }
    if (ch === ',' || ch === '—' || ch === '–' || ch === '(' || ch === ')') {
      pushToken('rest', 1.85, i, 1, 0.06);
      while (i + 1 < text.length && /[,\s—–]/.test(text[i + 1])) i++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      pushToken('rest', 0.42, i, 1, 0.08);
      while (i + 1 < text.length && /\s/.test(text[i + 1])) i++;
      i++;
      continue;
    }

    // Indonesian digraphs & diphthongs
    if ((c === 'n' && next === 'g') || (c === 'n' && next === 'y')) {
      pushToken('e', 0.52, i, 0, 0.42);
      i += 2;
      continue;
    }
    if (c === 's' && next === 'y') {
      pushToken('i', 0.52, i, 0, 0.48);
      i += 2;
      continue;
    }
    if (c === 'a' && next === 'i') {
      pushToken('a', 0.92, i, 0, 0.96);
      pushToken('i', 0.72, i + 1, 0, 0.58);
      i += 2;
      continue;
    }
    if (c === 'a' && next === 'u') {
      pushToken('a', 0.92, i, 0, 0.96);
      pushToken('u', 0.76, i + 1, 0, 0.56);
      i += 2;
      continue;
    }
    if (c === 'o' && next === 'i') {
      pushToken('o', 0.88, i, 0, 0.94);
      pushToken('i', 0.68, i + 1, 0, 0.58);
      i += 2;
      continue;
    }

    if (c === 'm' || c === 'b' || c === 'p' || c === 'f' || c === 'v') {
      pushToken('mbp', 0.68, i, 0, 0.08);
    } else if (c === 'a' || c === 'á' || c === 'à') {
      pushToken('a', 1.28, i, 0, 0.98);
    } else if (c === 'i' || c === 'y') {
      pushToken('i', 1.08, i, 0, 0.58);
    } else if (c === 'u' || c === 'w') {
      pushToken('u', 1.12, i, 0, 0.56);
    } else if (c === 'e' || c === 'é' || c === 'è') {
      pushToken('e', 1.10, i, 0, 0.74);
    } else if (c === 'o') {
      pushToken('o', 1.22, i, 0, 0.94);
    } else if (/[0-9]/.test(c)) {
      pushToken('a', 0.85, i, 0, 0.75);
      pushToken('u', 0.65, i, 0, 0.55);
    } else if (/[a-z]/.test(c)) {
      // Open consonants coarticulate slightly toward the upcoming vowel so lips never stutter awkwardly
      let coart: BalqisAnimeViseme = 'e';
      for (let k = i + 1; k < Math.min(text.length, i + 3); k++) {
        const lk = text[k].toLowerCase();
        if (lk === 'a') { coart = 'e'; break; }
        if (lk === 'o' || lk === 'u' || lk === 'w') { coart = 'u'; break; }
        if (lk === 'i' || lk === 'y') { coart = 'i'; break; }
        if (lk === 'e') { coart = 'e'; break; }
      }
      pushToken(coart, 0.42, i, 0, getVowelOpenBiasFromChar(c));
    }
    i++;
  }

  if (visemes.length === 0) {
    pushToken('rest', 1, 0, 1, 0.08);
  }

  const cumWeights = new Float32Array(weights.length);
  let acc = 0;
  for (let k = 0; k < weights.length; k++) {
    acc += weights[k];
    cumWeights[k] = acc;
  }

  return {
    visemes,
    cumWeights,
    totalWeight: Math.max(0.001, acc),
    charStartIndices: Int32Array.from(charStarts),
    isWordBoundary: Uint8Array.from(boundaries),
    tokenVowelBias: Float32Array.from(biases),
  };
}

function sampleTimelineAtProgress(
  timeline: SpeechVisemeTimeline,
  normProgress: number
): { viseme: BalqisAnimeViseme; vowelBias: number; tokenIdx: number } {
  const p = clampNumber(normProgress, 0, 1);
  const target = p * timeline.totalWeight;
  const cw = timeline.cumWeights;
  // Binary search cumulative weight
  let lo = 0;
  let hi = cw.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cw[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return {
    viseme: timeline.visemes[lo],
    vowelBias: timeline.tokenVowelBias[lo],
    tokenIdx: lo,
  };
}

function findTokenIndexForChar(timeline: SpeechVisemeTimeline, charIdx: number): number {
  const arr = timeline.charStartIndices;
  let lo = 0;
  let hi = arr.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= charIdx) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function computeVoicedCumulative(peaks: Float32Array): Float32Array {
  const n = peaks.length;
  const cum = new Float32Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    // Only voiced frames above noise floor advance text progress; dead silences stay flat
    const active = peaks[i] > 0.055 ? 0.25 + peaks[i] * 0.75 : 0.03;
    total += active;
    cum[i] = total;
  }
  const denom = Math.max(0.0001, total);
  for (let i = 0; i < n; i++) {
    cum[i] /= denom;
  }
  return cum;
}

function sampleEnvelopeAtTime(
  env: AudioAmplitudeEnvelope,
  tSec: number
): { level: number; voicedProgress: number } {
  const pos = tSec * env.fps;
  const maxIdx = env.peaks.length - 1;
  const i0 = Math.max(0, Math.min(maxIdx, Math.floor(pos)));
  const i1 = Math.min(maxIdx, i0 + 1);
  const frac = Math.max(0, Math.min(1, pos - i0));
  return {
    level: env.peaks[i0] * (1 - frac) + env.peaks[i1] * frac,
    voicedProgress: env.voicedCum[i0] * (1 - frac) + env.voicedCum[i1] * frac,
  };
}

function visemeFromAcousticFallback(level: number, vowelBias: number): BalqisAnimeViseme {
  if (level < 0.05) return 'rest';
  if (level < 0.16) return 'mbp';
  if (level < 0.34) return vowelBias > 0.6 ? 'u' : 'i';
  if (level < 0.60) return vowelBias > 0.68 ? 'o' : 'e';
  return vowelBias > 0.85 ? 'a' : 'o';
}

function readAnalyserRms(analyser: AnalyserNode): number {
  try {
    const needed = analyser.fftSize;
    if (!activeAnalyserBuf || activeAnalyserBuf.length !== needed) {
      activeAnalyserBuf = new Float32Array(new ArrayBuffer(needed * 4));
    }
    analyser.getFloatTimeDomainData(activeAnalyserBuf);
    let sumSq = 0;
    for (let i = 0; i < needed; i++) {
      const s = activeAnalyserBuf[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / needed);
    // Speech signals typically land around 0.02..0.24 RMS; noise floor ~0.008
    return clampNumber((rms - 0.011) * 6.8, 0, 1);
  } catch {
    return 0;
  }
}

export function getBalqisSpeechTelemetry(): BalqisSpeechTelemetry {
  const speaking = cachedSpeechUiState.speaking;
  const mood = cachedSpeechUiState.mood;

  if (!speaking) {
    smoothedTelemetryLevel *= 0.65;
    return {
      speaking: false,
      paused: true,
      mood,
      level: smoothedTelemetryLevel > 0.01 ? smoothedTelemetryLevel : 0,
      syllablePulse: 0,
      vowelBias: 0.45,
      viseme: 'rest',
    };
  }

  let rawLevel = 0;
  let paused = false;
  let syllablePulse = 0;
  let vowelBias = 0.66;
  let viseme: BalqisAnimeViseme = 'rest';

  const analyser = activeAudioAnalyser || externalAnalyserNode;
  if (analyser) {
    rawLevel = readAnalyserRms(analyser);
    paused = rawLevel < 0.035;
    syllablePulse = clampNumber((rawLevel - smoothedTelemetryLevel) * 2.2, 0, 1);
    vowelBias = clampNumber(0.42 + rawLevel * 0.56, 0.3, 1);

    if (
      activeAudioAnalyser === analyser &&
      activeWebAudioCtx &&
      activeWebAudioTimeline &&
      activeWebAudioDurationSec > 0
    ) {
      const elapsedSec = Math.max(0, activeWebAudioCtx.currentTime - activeWebAudioStartAt);
      const progress = activeWebAudioEnvelope
        ? sampleEnvelopeAtTime(activeWebAudioEnvelope, elapsedSec).voicedProgress
        : clampNumber(elapsedSec / activeWebAudioDurationSec, 0, 1);
      const tok = sampleTimelineAtProgress(activeWebAudioTimeline, progress);
      vowelBias = tok.vowelBias;
      viseme = paused ? 'rest' : tok.viseme;
    } else {
      viseme = visemeFromAcousticFallback(rawLevel, vowelBias);
    }
  } else if (activeGeminiAudio && !activeGeminiAudio.paused && !activeGeminiAudio.ended) {
    const t = activeGeminiAudio.currentTime || 0;
    const dur = Number.isFinite(activeGeminiAudio.duration) && activeGeminiAudio.duration > 0
      ? activeGeminiAudio.duration
      : activeHtmlEnvelope?.durationSec || 0;
    let voicedProgress = dur > 0 ? clampNumber(t / dur, 0, 1) : 0;
    if (activeHtmlEnvelope && activeHtmlEnvelope.peaks.length > 0) {
      const sample = sampleEnvelopeAtTime(activeHtmlEnvelope, t);
      rawLevel = sample.level;
      voicedProgress = sample.voicedProgress;
      paused = rawLevel < 0.04;
      syllablePulse = clampNumber((rawLevel - smoothedTelemetryLevel) * 2.1, 0, 1);
    } else if (t > 0.02) {
      // Smooth fallback cadence gated cleanly to real playback progress
      const cad = 0.46 + 0.32 * Math.sin(t * 17.5) + 0.16 * Math.sin(t * 9.2);
      rawLevel = clampNumber(cad, 0.08, 0.88);
    }
    if (activeHtmlTimeline && dur > 0) {
      const tok = sampleTimelineAtProgress(activeHtmlTimeline, voicedProgress);
      vowelBias = tok.vowelBias;
      viseme = paused ? 'rest' : tok.viseme;
    } else {
      viseme = visemeFromAcousticFallback(rawLevel, vowelBias);
    }
  } else if (activeBrowserSpeechActive) {
    if (activeBrowserSpeechPaused) {
      rawLevel = 0;
      paused = true;
      vowelBias = 0.08;
      viseme = 'rest';
    } else {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const sinceBoundary = Math.max(0, now - activeBrowserBoundaryMs);
      const sinceStart = Math.max(0, now - activeBrowserSegmentStartMs);
      const rate = Math.max(0.6, activeBrowserSegmentRate || 1);
      const timeline = activeBrowserTimeline;

      if (timeline && timeline.visemes.length > 0) {
        let tokenIdx = 0;
        if (activeBrowserHasBoundary) {
          // Anchor directly to real onboundary word index & walk ONLY inside that word so lips never skip ahead
          const startIdx = Math.max(0, Math.min(timeline.visemes.length - 1, activeBrowserBoundaryTokenIdx));
          let wordEndIdx = startIdx;
          while (wordEndIdx + 1 < timeline.visemes.length && timeline.isWordBoundary[wordEndIdx + 1] === 0) {
            wordEndIdx++;
          }
          const tokensPerSec = 10.5 * rate;
          const offset = Math.floor((sinceBoundary / 1000) * tokensPerSec);
          tokenIdx = Math.min(wordEndIdx, startIdx + offset);
        } else {
          // Safari / Android fallback without onboundary: weighted Indonesian syllable pacing
          const textLen = Math.max(1, activeBrowserSegmentText.length);
          const estTotalMs = Math.max(850, (textLen / (11.8 * rate)) * 1000 + 260);
          const normProg = clampNumber(sinceStart / estTotalMs, 0, 1);
          tokenIdx = sampleTimelineAtProgress(timeline, normProg).tokenIdx;
        }
        viseme = timeline.visemes[tokenIdx];
        vowelBias = timeline.tokenVowelBias[tokenIdx];

        const beatSec = (activeBrowserHasBoundary ? sinceBoundary : sinceStart) / 1000;
        const syllableWave =
          0.62 +
          0.26 * Math.sin(beatSec * 18.5 * rate) +
          0.14 * Math.cos(beatSec * 10.6 * rate);
        const boundaryBoost = sinceBoundary < 130 ? Math.sin((sinceBoundary / 130) * Math.PI) * 0.24 : 0;
        const estTotalMs = Math.max(1100, (Math.max(1, activeBrowserSegmentText.length) / (11.5 * rate)) * 1000 + 550);
        const tailFade = sinceStart > estTotalMs ? Math.max(0.22, 1 - (sinceStart - estTotalMs) / 1200) : 1;

        if (viseme === 'rest') {
          rawLevel = 0.03;
          paused = true;
        } else if (viseme === 'mbp') {
          rawLevel = 0.14;
          paused = false;
        } else {
          rawLevel = clampNumber(
            (syllableWave * 0.72 + boundaryBoost) * (0.48 + vowelBias * 0.60) * tailFade,
            0.22,
            0.96
          );
          paused = false;
        }
        syllablePulse = clampNumber(boundaryBoost * 2.5, 0, 1);
      } else {
        rawLevel = 0.4;
        paused = false;
        viseme = visemeFromAcousticFallback(rawLevel, vowelBias);
      }
    }
  } else {
    // External live speaking without registered analyser yet
    const sec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    rawLevel = clampNumber(0.38 + 0.24 * Math.sin(sec * 13.5) + 0.12 * Math.sin(sec * 6.8), 0.1, 0.78);
    viseme = visemeFromAcousticFallback(rawLevel, vowelBias);
  }

  // Asymmetric smoothing: snappy jaw attack (~0.55), organic softer close (~0.32)
  const alpha = rawLevel > smoothedTelemetryLevel ? 0.56 : 0.34;
  smoothedTelemetryLevel = smoothedTelemetryLevel + (rawLevel - smoothedTelemetryLevel) * alpha;

  return {
    speaking: true,
    paused,
    mood,
    level: clampNumber(smoothedTelemetryLevel, 0, 1),
    syllablePulse,
    vowelBias,
    viseme,
  };
}

let cachedSpeechUiState: BalqisSpeechUiState = {
  speaking: false,
  mood: 'casual',
  text: '',
  persona: 'buna',
  updatedAt: 0,
};

let cachedAvatarHandoffState: AvatarHandoffState = {
  persona: 'buna',
  handoffActive: false,
  fromPersona: null,
  reason: '',
  triggeredAt: 0,
};

let handoffShowcaseTimer: number | null = null;

const speechStateListeners = new Set<(state: BalqisSpeechUiState) => void>();
const avatarHandoffListeners = new Set<(state: AvatarHandoffState) => void>();

function emitAvatarHandoffState(next: AvatarHandoffState): void {
  cachedAvatarHandoffState = next;
  avatarHandoffListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getActiveAvatarPersona(): AvatarPersonaId {
  return cachedAvatarHandoffState.persona;
}

export function getAvatarHandoffState(): AvatarHandoffState {
  return cachedAvatarHandoffState;
}

export function subscribeAvatarHandoff(
  listener: (state: AvatarHandoffState) => void
): () => void {
  avatarHandoffListeners.add(listener);
  listener(cachedAvatarHandoffState);
  return () => {
    avatarHandoffListeners.delete(listener);
  };
}

export function setActiveAvatarPersona(persona: AvatarPersonaId): void {
  if (cachedAvatarHandoffState.persona === persona && !cachedAvatarHandoffState.handoffActive) {
    return;
  }
  emitAvatarHandoffState({
    ...cachedAvatarHandoffState,
    persona,
    handoffActive: false,
    fromPersona: null,
    reason: '',
  });
  emitBalqisSpeechUiState({
    ...cachedSpeechUiState,
    persona,
    updatedAt: Date.now(),
  });
}

export function handoffFromBunaToBalqis(reason = 'Pembelian & Checkout', showcaseMs = 12000): void {
  if (typeof window !== 'undefined' && handoffShowcaseTimer !== null) {
    window.clearTimeout(handoffShowcaseTimer);
    handoffShowcaseTimer = null;
  }
  emitAvatarHandoffState({
    persona: 'balqis',
    handoffActive: true,
    fromPersona: 'buna',
    reason,
    triggeredAt: Date.now(),
  });
  emitBalqisSpeechUiState({
    ...cachedSpeechUiState,
    persona: 'balqis',
    updatedAt: Date.now(),
  });
  if (typeof window !== 'undefined' && showcaseMs > 0) {
    handoffShowcaseTimer = window.setTimeout(() => {
      handoffShowcaseTimer = null;
      if (cachedAvatarHandoffState.handoffActive && cachedAvatarHandoffState.persona === 'balqis') {
        emitAvatarHandoffState({
          ...cachedAvatarHandoffState,
          handoffActive: false,
        });
      }
    }, showcaseMs);
  }
}

export function handoffFromBalqisToBuna(reason = 'Styling & Mix-and-Match'): void {
  if (typeof window !== 'undefined' && handoffShowcaseTimer !== null) {
    window.clearTimeout(handoffShowcaseTimer);
    handoffShowcaseTimer = null;
  }
  emitAvatarHandoffState({
    persona: 'buna',
    handoffActive: false,
    fromPersona: 'balqis',
    reason,
    triggeredAt: Date.now(),
  });
  emitBalqisSpeechUiState({
    ...cachedSpeechUiState,
    persona: 'buna',
    updatedAt: Date.now(),
  });
}

export function clearAvatarHandoffShowcase(): void {
  if (typeof window !== 'undefined' && handoffShowcaseTimer !== null) {
    window.clearTimeout(handoffShowcaseTimer);
    handoffShowcaseTimer = null;
  }
  if (cachedAvatarHandoffState.handoffActive) {
    emitAvatarHandoffState({
      ...cachedAvatarHandoffState,
      handoffActive: false,
    });
  }
}

function emitBalqisSpeechUiState(nextState: BalqisSpeechUiState): void {
  const withPersona: BalqisSpeechUiState = {
    ...nextState,
    persona: nextState.persona || cachedAvatarHandoffState.persona,
  };
  if (
    cachedSpeechUiState.speaking === withPersona.speaking &&
    cachedSpeechUiState.mood === withPersona.mood &&
    cachedSpeechUiState.text === withPersona.text &&
    cachedSpeechUiState.persona === withPersona.persona
  ) {
    return;
  }
  cachedSpeechUiState = withPersona;
  speechStateListeners.forEach((cb) => {
    try {
      cb(withPersona);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getBalqisSpeechUiState(): BalqisSpeechUiState {
  return cachedSpeechUiState;
}

export function subscribeBalqisSpeechState(
  listener: (state: BalqisSpeechUiState) => void
): () => void {
  speechStateListeners.add(listener);
  listener(cachedSpeechUiState);
  return () => {
    speechStateListeners.delete(listener);
  };
}

export function setExternalBalqisSpeechState(
  speaking: boolean,
  text = '',
  mood: BalqisSpeechMood = 'casual',
  persona?: AvatarPersonaId
): void {
  if (!speaking) {
    clearVocalTelemetry();
  }
  emitBalqisSpeechUiState({
    speaking,
    mood: speaking ? mood : 'casual',
    text: speaking ? text.trim().slice(0, 180) : '',
    persona: persona || cachedAvatarHandoffState.persona,
    updatedAt: Date.now(),
  });
}

const routeChangeListeners = new Set<(route: AudioRouteState) => void>();
let deviceChangeAttached = false;
let passiveUnlockAttached = false;
let lastMicReleaseTimestamp = 0;

function emitAudioRouteChange(nextState: AudioRouteState): void {
  cachedAudioRoute = nextState;
  routeChangeListeners.forEach((cb) => {
    try {
      cb(nextState);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // ignore check error
    }
  }
  return '';
}

export function detectPlatformAudioCapabilities(): PlatformAudioCapabilities {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      osLabel: 'Perangkat Publik',
      browserLabel: 'Browser Web',
      hasSpeechRecognition: false,
      hasMediaRecorder: false,
      supportedRecorderMime: '',
      supportsOutputSelection: false,
      supportsWakeLock: false,
    };
  }
  const ua = navigator.userAgent || '';
  const platform = (navigator as unknown as { platform?: string }).platform || '';
  const isIPadOs =
    /iPad/i.test(ua) || (platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const osLabel =
    isIPadOs || /iPhone|iPod/i.test(ua)
      ? 'iPadOS / iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/i.test(ua)
            ? 'macOS'
            : 'Linux / ChromeOS';

  const browserLabel = /SamsungBrowser/i.test(ua)
    ? 'Samsung Internet'
    : /Edg\//i.test(ua)
      ? 'Microsoft Edge'
      : /Firefox|FxiOS/i.test(ua)
        ? 'Firefox'
        : /OPR|Opera/i.test(ua)
          ? 'Opera'
          : /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg/i.test(ua)
            ? 'Safari'
            : /Chrome|Chromium|CriOS/i.test(ua)
              ? 'Chrome'
              : 'Browser Web';

  const supportsOutputSelection =
    typeof HTMLMediaElement !== 'undefined' &&
    'setSinkId' in HTMLMediaElement.prototype;

  return {
    osLabel,
    browserLabel,
    hasSpeechRecognition: Boolean(getSpeechRecognitionCtor()),
    hasMediaRecorder: typeof MediaRecorder !== 'undefined',
    supportedRecorderMime: pickSupportedRecorderMimeType(),
    supportsOutputSelection,
    supportsWakeLock: 'wakeLock' in navigator,
  };
}

export function notifyMicReleasedForBluetooth(): void {
  lastMicReleaseTimestamp = Date.now();
}

export function getAudioRouteState(): AudioRouteState {
  return cachedAudioRoute;
}

export function getRecommendedMicRestartDelayMs(): number {
  return cachedAudioRoute.isBluetooth ? 200 : 60;
}

export function setPreferredAudioInputDevice(deviceId: string | null): void {
  const normalized = deviceId && deviceId !== 'default' ? deviceId : null;
  writeStoredDevicePref(MIC_PREF_STORAGE_KEY, normalized);
  const matched = cachedAudioRoute.availableInputs.find((d) => d.deviceId === normalized);
  const pickedBt = Boolean(matched && BLUETOOTH_DEVICE_REGEX.test(matched.label));
  if (pickedBt && cachedAudioRoute.bluetoothPreference === 'off') {
    writeStoredDevicePref(BLUETOOTH_PREF_STORAGE_KEY, 'auto');
  }
  emitAudioRouteChange({
    ...cachedAudioRoute,
    bluetoothPreference: pickedBt && cachedAudioRoute.bluetoothPreference === 'off' ? 'auto' : cachedAudioRoute.bluetoothPreference,
    isBluetooth: pickedBt ? true : cachedAudioRoute.isBluetooth,
    selectedInputDeviceId: normalized,
    inputLabel: matched?.label || cachedAudioRoute.inputLabel,
    lastChangedAt: Date.now(),
  });
}

export function setPreferredAudioOutputDevice(deviceId: string | null): void {
  const normalized = deviceId && deviceId !== 'default' ? deviceId : null;
  writeStoredDevicePref(SPEAKER_PREF_STORAGE_KEY, normalized);
  const matched = cachedAudioRoute.availableOutputs.find((d) => d.deviceId === normalized);
  const pickedBt = Boolean(matched && BLUETOOTH_DEVICE_REGEX.test(matched.label));
  if (pickedBt && cachedAudioRoute.bluetoothPreference === 'off') {
    writeStoredDevicePref(BLUETOOTH_PREF_STORAGE_KEY, 'auto');
  }
  emitAudioRouteChange({
    ...cachedAudioRoute,
    bluetoothPreference: pickedBt && cachedAudioRoute.bluetoothPreference === 'off' ? 'auto' : cachedAudioRoute.bluetoothPreference,
    isBluetooth: pickedBt ? true : cachedAudioRoute.isBluetooth,
    selectedOutputDeviceId: normalized,
    preferredSinkId: normalized || cachedAudioRoute.preferredSinkId,
    outputLabel: matched?.label || cachedAudioRoute.outputLabel,
    lastChangedAt: Date.now(),
  });
}

async function queryMicPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return cachedAudioRoute.micPermission;
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
  } catch {
    // Firefox / Safari may reject 'microphone' permission query
  }
  return cachedAudioRoute.micPermission;
}

export async function refreshAudioRouteState(): Promise<AudioRouteState> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return cachedAudioRoute;
  }
  try {
    const [devices, micPerm] = await Promise.all([
      navigator.mediaDevices.enumerateDevices(),
      queryMicPermissionState(),
    ]);
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    const inputs = devices.filter((d) => d.kind === 'audioinput');

    const availableInputs: AudioDeviceOption[] = inputs
      .filter((d) => Boolean(d.deviceId))
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: (d.label || '').trim() || (idx === 0 ? 'Mikrofon Utama' : `Mikrofon ${idx + 1}`),
      }));

    const availableOutputs: AudioDeviceOption[] = outputs
      .filter((d) => Boolean(d.deviceId))
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: (d.label || '').trim() || (idx === 0 ? 'Speaker Utama' : `Speaker ${idx + 1}`),
      }));

    const storedIn = cachedAudioRoute.selectedInputDeviceId;
    const validSelectedIn =
      storedIn && availableInputs.some((d) => d.deviceId === storedIn) ? storedIn : null;

    const storedOut = cachedAudioRoute.selectedOutputDeviceId;
    const validSelectedOut =
      storedOut && availableOutputs.some((d) => d.deviceId === storedOut) ? storedOut : null;

    const btOutput = outputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const btInput = inputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const nonBtOutput = outputs.find((d) => !BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const nonBtInput = inputs.find((d) => !BLUETOOTH_DEVICE_REGEX.test(d.label || ''));
    const extOutput = outputs.find((d) => EXTERNAL_DEVICE_REGEX.test(d.label || ''));
    const extInput = inputs.find((d) => EXTERNAL_DEVICE_REGEX.test(d.label || ''));

    const hasBluetoothHardware = Boolean(btOutput || btInput);
    const btPref = cachedAudioRoute.bluetoothPreference;

    const chosenOut =
      btPref === 'off'
        ? (validSelectedOut && !BLUETOOTH_DEVICE_REGEX.test(outputs.find((d) => d.deviceId === validSelectedOut)?.label || '')
            ? outputs.find((d) => d.deviceId === validSelectedOut)
            : undefined) ||
          nonBtOutput ||
          outputs[0]
        : (validSelectedOut ? outputs.find((d) => d.deviceId === validSelectedOut) : undefined) ||
          btOutput ||
          extOutput ||
          outputs[0];

    const chosenIn =
      btPref === 'off'
        ? (validSelectedIn && !BLUETOOTH_DEVICE_REGEX.test(inputs.find((d) => d.deviceId === validSelectedIn)?.label || '')
            ? inputs.find((d) => d.deviceId === validSelectedIn)
            : undefined) ||
          nonBtInput ||
          inputs[0]
        : (validSelectedIn ? inputs.find((d) => d.deviceId === validSelectedIn) : undefined) ||
          btInput ||
          extInput ||
          inputs[0];

    const isBluetooth =
      btPref === 'off'
        ? false
        : btPref === 'on'
          ? true
          : Boolean(
              (chosenOut && BLUETOOTH_DEVICE_REGEX.test(chosenOut.label || '')) ||
                (chosenIn && BLUETOOTH_DEVICE_REGEX.test(chosenIn.label || '')) ||
                hasBluetoothHardware
            );

    const isExternalAudio =
      btPref === 'off'
        ? Boolean(
            (chosenOut && EXTERNAL_DEVICE_REGEX.test(chosenOut.label || '') && !BLUETOOTH_DEVICE_REGEX.test(chosenOut.label || '')) ||
              (chosenIn && EXTERNAL_DEVICE_REGEX.test(chosenIn.label || '') && !BLUETOOTH_DEVICE_REGEX.test(chosenIn.label || ''))
          )
        : Boolean(isBluetooth || extOutput || extInput);

    const nextState: AudioRouteState = {
      isBluetooth,
      hasBluetoothHardware,
      bluetoothPreference: btPref,
      isExternalAudio,
      outputLabel: (chosenOut?.label || '').trim() || (isBluetooth ? 'Audio Bluetooth' : 'Speaker Perangkat'),
      inputLabel: (chosenIn?.label || '').trim() || (isBluetooth ? 'Mic Bluetooth' : 'Mikrofon Perangkat'),
      preferredSinkId:
        btPref === 'off'
          ? nonBtOutput?.deviceId && nonBtOutput.deviceId !== 'default'
            ? nonBtOutput.deviceId
            : null
          : validSelectedOut ||
            (chosenOut?.deviceId && chosenOut.deviceId !== 'default' ? chosenOut.deviceId : null),
      selectedInputDeviceId: btPref === 'off' && validSelectedIn && BLUETOOTH_DEVICE_REGEX.test(inputs.find((d) => d.deviceId === validSelectedIn)?.label || '')
        ? nonBtInput?.deviceId || null
        : validSelectedIn,
      selectedOutputDeviceId: btPref === 'off' && validSelectedOut && BLUETOOTH_DEVICE_REGEX.test(outputs.find((d) => d.deviceId === validSelectedOut)?.label || '')
        ? nonBtOutput?.deviceId || null
        : validSelectedOut,
      availableInputs,
      availableOutputs,
      micPermission: micPerm,
      lastChangedAt: Date.now(),
    };

    const changed =
      nextState.isBluetooth !== cachedAudioRoute.isBluetooth ||
      nextState.hasBluetoothHardware !== cachedAudioRoute.hasBluetoothHardware ||
      nextState.bluetoothPreference !== cachedAudioRoute.bluetoothPreference ||
      nextState.isExternalAudio !== cachedAudioRoute.isExternalAudio ||
      nextState.outputLabel !== cachedAudioRoute.outputLabel ||
      nextState.inputLabel !== cachedAudioRoute.inputLabel ||
      nextState.preferredSinkId !== cachedAudioRoute.preferredSinkId ||
      nextState.micPermission !== cachedAudioRoute.micPermission ||
      nextState.availableInputs.length !== cachedAudioRoute.availableInputs.length ||
      nextState.availableOutputs.length !== cachedAudioRoute.availableOutputs.length;

    if (changed) {
      emitAudioRouteChange(nextState);
    } else {
      cachedAudioRoute = nextState;
    }
    return nextState;
  } catch {
    return cachedAudioRoute;
  }
}

export async function setBluetoothAudioMode(
  enabled: boolean
): Promise<{
  enabled: boolean;
  hasBluetoothHardware: boolean;
  route: AudioRouteState;
  message: string;
}> {
  const nextPref: BluetoothAudioPreference = enabled ? 'on' : 'off';
  writeStoredDevicePref(BLUETOOTH_PREF_STORAGE_KEY, nextPref);

  if (enabled) {
    unlockBrowserSpeech();
    emitAudioRouteChange({
      ...cachedAudioRoute,
      bluetoothPreference: 'on',
      isBluetooth: true,
      isExternalAudio: true,
      lastChangedAt: Date.now(),
    });
    if (cachedAudioRoute.micPermission !== 'granted') {
      try {
        const probeStream = await acquireResilientMicrophoneStream();
        probeStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        notifyMicReleasedForBluetooth();
      } catch {
        // Proceed gracefully even if mic permission prompt is dismissed or offline
      }
    }
    const route = await refreshAudioRouteState();
    // Auto-select discovered BT input/output when available
    const btIn = route.availableInputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label));
    const btOut = route.availableOutputs.find((d) => BLUETOOTH_DEVICE_REGEX.test(d.label));
    if (btIn) {
      writeStoredDevicePref(MIC_PREF_STORAGE_KEY, btIn.deviceId);
    }
    if (btOut) {
      writeStoredDevicePref(SPEAKER_PREF_STORAGE_KEY, btOut.deviceId);
    }
    const finalRoute = btIn || btOut ? await refreshAudioRouteState() : route;
    void primeBluetoothAudioBeforeSpeech(140);
    const message = finalRoute.hasBluetoothHardware
      ? `Audio Bluetooth diaktifkan (${finalRoute.outputLabel})`
      : 'Mode Audio Bluetooth diaktifkan. Sambungkan headset/speaker Bluetooth di perangkat bila belum terdeteksi.';
    return {
      enabled: true,
      hasBluetoothHardware: finalRoute.hasBluetoothHardware,
      route: finalRoute,
      message,
    };
  }

  // Turn OFF Bluetooth routing & prefer device speaker/microphone
  const nonBtIn = cachedAudioRoute.availableInputs.find((d) => !BLUETOOTH_DEVICE_REGEX.test(d.label));
  const nonBtOut = cachedAudioRoute.availableOutputs.find((d) => !BLUETOOTH_DEVICE_REGEX.test(d.label));
  writeStoredDevicePref(MIC_PREF_STORAGE_KEY, nonBtIn?.deviceId || null);
  writeStoredDevicePref(SPEAKER_PREF_STORAGE_KEY, nonBtOut?.deviceId || null);
  emitAudioRouteChange({
    ...cachedAudioRoute,
    bluetoothPreference: 'off',
    isBluetooth: false,
    selectedInputDeviceId: nonBtIn?.deviceId || null,
    selectedOutputDeviceId: nonBtOut?.deviceId || null,
    preferredSinkId: nonBtOut?.deviceId && nonBtOut.deviceId !== 'default' ? nonBtOut.deviceId : null,
    lastChangedAt: Date.now(),
  });
  const route = await refreshAudioRouteState();
  return {
    enabled: false,
    hasBluetoothHardware: route.hasBluetoothHardware,
    route,
    message: `Audio Bluetooth dinonaktifkan (${route.outputLabel})`,
  };
}

export async function toggleBluetoothAudioMode(): Promise<{
  enabled: boolean;
  hasBluetoothHardware: boolean;
  route: AudioRouteState;
  message: string;
}> {
  return setBluetoothAudioMode(!cachedAudioRoute.isBluetooth);
}

export async function acquireResilientMicrophoneStream(
  preferredDeviceId?: string | null
): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Browser tidak mendukung akses mikrofon (getUserMedia).');
  }
  const targetId = preferredDeviceId ?? cachedAudioRoute.selectedInputDeviceId;
  const attempts: MediaStreamConstraints[] = [];

  if (targetId) {
    attempts.push({
      audio: {
        deviceId: { ideal: targetId },
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  }
  attempts.push({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  attempts.push({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
  });
  attempts.push({ audio: true });

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      emitAudioRouteChange({ ...cachedAudioRoute, micPermission: 'granted' });
      return stream;
    } catch (err) {
      lastErr = err;
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        emitAudioRouteChange({ ...cachedAudioRoute, micPermission: 'denied' });
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gagal mengakses mikrofon perangkat.');
}

export async function ensureDeviceAccessPreflight(): Promise<{
  ok: boolean;
  reason?: string;
  route: AudioRouteState;
}> {
  unlockBrowserSpeech();
  try {
    const stream = await acquireResilientMicrophoneStream();
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore stop failures
      }
    });
    notifyMicReleasedForBluetooth();
    const route = await refreshAudioRouteState();
    return { ok: true, route };
  } catch (err) {
    const route = await refreshAudioRouteState();
    const errName = (err as { name?: string })?.name || '';
    const reason =
      errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
        ? 'Izin mikrofon ditolak browser. Aktifkan izin mikrofon di pengaturan situs browser lalu coba lagi.'
        : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
          ? 'Mikrofon tidak ditemukan. Sambungkan headset, mic USB, atau aktifkan mikrofon perangkat.'
          : err instanceof Error && err.message
            ? err.message
            : 'Perangkat mikrofon belum dapat diakses.';
    return { ok: false, reason, route };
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
  const sinkId = cachedAudioRoute.selectedOutputDeviceId || cachedAudioRoute.preferredSinkId;
  if (!sinkId) return;
  const sinkable = audioEl as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (typeof sinkable.setSinkId === 'function') {
    try {
      await Promise.race([
        sinkable.setSinkId(sinkId),
        new Promise<void>((resolve) => window.setTimeout(resolve, 320)),
      ]);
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

function updateBalqisMediaSession(
  active: boolean,
  onStop?: () => void,
  context?: { text?: string; mood?: BalqisSpeechMood }
): void {
  const activePersona = cachedAvatarHandoffState.persona;
  emitBalqisSpeechUiState({
    speaking: active,
    mood: active ? context?.mood || 'casual' : 'casual',
    text: active ? (context?.text || '').trim().slice(0, 180) : '',
    persona: activePersona,
    updatedAt: Date.now(),
  });
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (!active) {
      ms.playbackState = 'none';
      return;
    }
    if (typeof window !== 'undefined' && 'MediaMetadata' in window) {
      ms.metadata = new MediaMetadata({
        title:
          activePersona === 'balqis'
            ? 'BALQIS AI Sales Agent · Bunawan AI'
            : 'BUNA AI Stylist · Bunawan AI',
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

export interface DynamicSpeechSegment {
  text: string;
  rate: number;
  pitch: number;
  pauseAfterMs: number;
}

const LAUGH_BURST_SPLIT_REGEX = /(\b(?:ha|he|hi)(?:\s+(?:ha|he|hi)){1,3}\b[!,]?)/gi;
const LAUGH_BURST_ONLY_REGEX = /^(?:ha|he|hi)(?:\s+(?:ha|he|hi)){1,3}[!,]?$/i;

export function splitSpeechIntoChunks(cleanText: string, maxLen = 128): string[] {
  const normalized = cleanText.trim();
  if (!normalized) return [];

  // Isolate laughter bursts so each laugh gets its own lively prosody contour
  const laughSplit = normalized
    .split(LAUGH_BURST_SPLIT_REGEX)
    .map((part) => part.trim())
    .filter((part) => /[a-zA-Z0-9\u00C0-\u024F]/.test(part));

  if (laughSplit.length > 1) {
    return laughSplit.flatMap((part) =>
      LAUGH_BURST_ONLY_REGEX.test(part) ? [part] : splitSpeechIntoChunks(part, maxLen)
    );
  }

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

function clampNumber(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function buildDynamicSpeechSegments(
  cleanText: string,
  baseRate = 0.92,
  opts?: { singing?: boolean; mood?: BalqisSpeechMood }
): DynamicSpeechSegment[] {
  const mood: BalqisSpeechMood = opts?.mood || (opts?.singing ? 'singing' : 'casual');
  const isSinging = mood === 'singing' || Boolean(opts?.singing);
  const chunks = splitSpeechIntoChunks(cleanText, isSinging ? 74 : 112);
  if (chunks.length === 0) return [];

  const melodicContour = [1.08, 1.15, 1.20, 1.12, 1.17, 1.10, 1.16, 1.05];
  let prevRate = isSinging ? Math.min(baseRate, 0.89) : Math.min(baseRate, 0.93);
  let prevPitch = isSinging ? 1.10 : mood === 'joking' ? 1.07 : 1.04;

  return chunks.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    const isEnding = idx === chunks.length - 1;
    const isLaughBurst = LAUGH_BURST_ONLY_REGEX.test(chunk);

    if (isLaughBurst && !isSinging) {
      const laughPitch = clampNumber(1.13 + (idx % 2) * 0.03, 1.10, 1.18);
      const laughRate = clampNumber(baseRate + 0.04, 0.94, 1.02);
      prevRate = laughRate;
      prevPitch = laughPitch;
      return {
        text: chunk,
        rate: Number(laughRate.toFixed(3)),
        pitch: Number(laughPitch.toFixed(3)),
        pauseAfterMs: isEnding ? 0 : 120,
      };
    }

    if (isSinging) {
      const targetPitch = isEnding && idx > 0 ? 1.08 : melodicContour[idx % melodicContour.length];
      const isHumPhrase = /\b(la+|na+|hm+|oo+|hu+)\b/i.test(lower);
      const targetRate = isHumPhrase ? 0.85 : 0.88 + Math.sin(idx * 0.9) * 0.025;

      const blendedRate = clampNumber(prevRate * 0.35 + targetRate * 0.65, 0.82, 0.95);
      const blendedPitch = clampNumber(prevPitch * 0.30 + targetPitch * 0.70, 1.01, 1.22);
      prevRate = blendedRate;
      prevPitch = blendedPitch;

      const pauseAfterMs = isEnding ? 0 : /[!?.\u2026]$/.test(chunk) ? 190 : 125;
      return {
        text: chunk,
        rate: Number(blendedRate.toFixed(3)),
        pitch: Number(blendedPitch.toFixed(3)),
        pauseAfterMs,
      };
    }

    const isGreetingOrWarm =
      /\b(hai+|halo+|assalamu|selamat|mampir|terima\s+kasih|makasih|sama-sama|senang|salam|hangat)\b/i.test(
        lower
      );
    const isTeasingOrHumor = JOKING_OR_HUMOR_REGEX.test(lower) || FLIRTING_OR_TEASING_REGEX.test(lower);
    const isSpontaneousReaction = /\b(wah+|oh+|nah+|ya\s+ampun|menarik|luar\s+biasa|nyaman)\b/i.test(lower);
    const isQuestion = /\?\s*$/.test(chunk);
    const isExcited = /!\s*$/.test(chunk) && !isGreetingOrWarm;

    // Natural, warm, calm human Indonesian female register (never squeaky or rushed)
    let targetRate = Math.min(baseRate, 0.92);
    let targetPitch = 1.045;

    const melodicWave = Math.sin(idx * 0.95) * 0.016;

    if (isSpontaneousReaction) {
      targetRate = Math.min(baseRate, 0.91) - 0.015;
      targetPitch = 1.07 + Math.sin(idx) * 0.015;
    } else if (isGreetingOrWarm && idx === 0) {
      targetRate = Math.min(baseRate, 0.90);
      targetPitch = 1.075;
    } else if (isTeasingOrHumor || mood === 'joking' || mood === 'flirting') {
      targetRate = Math.min(baseRate, 0.93) + (isExcited ? 0.02 : -0.01) + melodicWave * 0.35;
      targetPitch = 1.075 + Math.cos(idx * 1.05) * 0.018;
    } else if (isQuestion) {
      targetRate = Math.min(baseRate, 0.91);
      targetPitch = 1.09;
    } else if (isExcited) {
      targetRate = Math.min(baseRate, 0.94) + 0.015;
      targetPitch = 1.07;
    } else {
      targetRate = Math.min(baseRate, 0.92) + melodicWave;
      targetPitch = 1.045 + Math.cos(idx * 0.85) * 0.015;
    }

    if (isEnding && idx > 0) {
      targetRate = Math.min(targetRate, 0.89);
      targetPitch = isQuestion ? 1.075 : 1.03;
    }

    const blendedRate = clampNumber(prevRate * 0.42 + targetRate * 0.58, 0.84, 0.99);
    const blendedPitch = clampNumber(prevPitch * 0.42 + targetPitch * 0.58, 1.00, 1.13);
    prevRate = blendedRate;
    prevPitch = blendedPitch;

    // Gentle, realistic human breathing pauses between clauses and sentences
    let pauseAfterMs = 75;
    if (/[!?]\s*$/.test(chunk)) {
      pauseAfterMs = 175;
    } else if (/\.\s*$/.test(chunk)) {
      pauseAfterMs = 155;
    } else if (/,\s*$/.test(chunk)) {
      pauseAfterMs = 95;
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
  onPlaybackBlocked?: () => void;
}

export interface SpeakBrowserHandle {
  cancel: () => void;
  supported: boolean;
}

let activeSpeechSession = 0;
let activeGeminiAudio: HTMLAudioElement | null = null;
let activeGeminiSource: AudioBufferSourceNode | null = null;
let activeAccompanimentStop: (() => void) | null = null;
let sharedUnlockedAudioEl: HTMLAudioElement | null = null;
let hasUnlockedHtmlAudio = false;
let speechVoicesHooked = false;
const TTS_AUDIO_CACHE = new Map<string, string>();
const INFLIGHT_TTS_FETCHES = new Map<string, Promise<string | null>>();
let geminiTtsCooldownUntil = 0;

// Tiny valid silent 8kHz mono PCM WAV (~74 bytes) used strictly to unlock HTMLAudioElement inside user gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function ensureSpeechVoicesWarmed(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.getVoices();
    if (!speechVoicesHooked && typeof window.speechSynthesis.addEventListener === 'function') {
      speechVoicesHooked = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // ignore
  }
}

function getOrCreateUnlockedAudioEl(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedUnlockedAudioEl) {
    sharedUnlockedAudioEl = new Audio();
    sharedUnlockedAudioEl.preload = 'auto';
  }
  return sharedUnlockedAudioEl;
}

export function buildStandbyGreetingText(assistantName = 'BUNA'): string {
  const cleanName = (assistantName || 'BUNA').trim() || 'BUNA';
  return `Hai! Aku ${cleanName}, personal AI Stylist dari Bunawan AI. Aku siap bantu kamu menemukan kombinasi outfit yang paling cocok untuk setiap momen. Tell me your style! Kalau sudah selesai, tinggal bilang off atau selesai.`;
}

function base64DataUriToArrayBuffer(dataUri: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUri.indexOf(',');
    const b64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    const bin = window.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

function extractWavAmplitudeEnvelope(dataUri: string): AudioAmplitudeEnvelope | null {
  const buf = base64DataUriToArrayBuffer(dataUri);
  if (!buf || buf.byteLength < 44) return null;
  try {
    const view = new DataView(buf);
    // Check 'RIFF' and 'WAVE'
    if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
      return null;
    }
    let offset = 12;
    let channels = 1;
    let sampleRate = 24000;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataLength = 0;

    while (offset + 8 <= buf.byteLength) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 0x666d7420 && offset + 24 <= buf.byteLength) {
        channels = Math.max(1, view.getUint16(offset + 10, true));
        sampleRate = Math.max(8000, view.getUint32(offset + 12, true));
        bitsPerSample = view.getUint16(offset + 22, true) || 16;
      } else if (chunkId === 0x64617461) {
        dataOffset = offset + 8;
        dataLength = Math.min(chunkSize, buf.byteLength - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (dataOffset < 0 || dataLength <= 0 || bitsPerSample !== 16) {
      return null;
    }

    const totalFrames = Math.floor(dataLength / (2 * channels));
    if (totalFrames <= 0) return null;
    const fps = 50;
    const samplesPerBin = Math.max(1, Math.floor(sampleRate / fps));
    const numBins = Math.max(1, Math.ceil(totalFrames / samplesPerBin));
    const peaks = new Float32Array(numBins);

    for (let b = 0; b < numBins; b++) {
      const startFrame = b * samplesPerBin;
      const endFrame = Math.min(totalFrames, startFrame + samplesPerBin);
      let sumSq = 0;
      let count = 0;
      // Step by 4 samples for ultra-fast envelope computation (<0.25ms)
      for (let f = startFrame; f < endFrame; f += 4) {
        const byteIdx = dataOffset + f * channels * 2;
        if (byteIdx + 1 >= buf.byteLength) break;
        const s = view.getInt16(byteIdx, true) / 32768;
        sumSq += s * s;
        count += 1;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      peaks[b] = clampNumber((rms - 0.012) * 5.8, 0, 1);
    }

    return {
      fps,
      peaks,
      voicedCum: computeVoicedCumulative(peaks),
      durationSec: totalFrames / sampleRate,
    };
  } catch {
    return null;
  }
}

function buildEnvelopeFromAudioBuffer(buffer: AudioBuffer): AudioAmplitudeEnvelope | null {
  try {
    const channelData = buffer.getChannelData(0);
    const totalFrames = channelData.length;
    if (totalFrames <= 0 || buffer.sampleRate <= 0) return null;
    const fps = 50;
    const samplesPerBin = Math.max(1, Math.floor(buffer.sampleRate / fps));
    const numBins = Math.max(1, Math.ceil(totalFrames / samplesPerBin));
    const peaks = new Float32Array(numBins);

    for (let b = 0; b < numBins; b++) {
      const startFrame = b * samplesPerBin;
      const endFrame = Math.min(totalFrames, startFrame + samplesPerBin);
      let sumSq = 0;
      let count = 0;
      for (let f = startFrame; f < endFrame; f += 4) {
        const s = channelData[f];
        sumSq += s * s;
        count += 1;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      peaks[b] = clampNumber((rms - 0.012) * 5.8, 0, 1);
    }

    return {
      fps,
      peaks,
      voicedCum: computeVoicedCumulative(peaks),
      durationSec: buffer.duration || totalFrames / buffer.sampleRate,
    };
  } catch {
    return null;
  }
}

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
  activeAudioAnalyser = null;
  activeHtmlEnvelope = null;
  activeHtmlTimeline = null;
  activeWebAudioCtx = null;
  activeWebAudioStartAt = 0;
  activeWebAudioDurationSec = 0;
  activeWebAudioEnvelope = null;
  activeWebAudioTimeline = null;
  if (activeGeminiSource) {
    try {
      activeGeminiSource.onended = null;
      activeGeminiSource.stop();
      activeGeminiSource.disconnect();
    } catch {
      // ignore WebAudio stop errors
    }
    activeGeminiSource = null;
  }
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
  clearVocalTelemetry();
  stopActiveGeminiAudio();
  stopSingingAccompaniment();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore cancel failures
    }
  }
  updateBalqisMediaSession(false);
}

function ensurePassiveAudioUnlockListener(): void {
  if (typeof window === 'undefined' || passiveUnlockAttached) return;
  passiveUnlockAttached = true;
  const resumeQuietly = () => {
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', resumeQuietly, { passive: true });
  window.addEventListener('keydown', resumeQuietly, { passive: true });
}

export function unlockBrowserSpeech(): void {
  if (typeof window === 'undefined') return;
  primeScreenWakeLockMedia();
  ensureAudioDeviceWatcher();
  ensureSpeechVoicesWarmed();
  ensurePassiveAudioUnlockListener();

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
      osc.stop(ctx.currentTime + 0.08);
    } catch {
      // ignore warm-up errors
    }
  }

  // Unlock persistent HTMLAudioElement synchronously inside gesture so delayed async play() works on iOS/Safari/Desktop/Published apps
  // Never overwrite src when already unlocked or actively playing/loading real TTS audio
  const unlockedEl = getOrCreateUnlockedAudioEl();
  if (
    unlockedEl &&
    !hasUnlockedHtmlAudio &&
    !activeGeminiAudio &&
    (!unlockedEl.src || unlockedEl.src === SILENT_WAV_DATA_URI)
  ) {
    try {
      unlockedEl.src = SILENT_WAV_DATA_URI;
      unlockedEl.volume = 0.01;
      const p = unlockedEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          hasUnlockedHtmlAudio = true;
          if (unlockedEl.src === SILENT_WAV_DATA_URI) {
            unlockedEl.pause();
            unlockedEl.currentTime = 0;
          }
          unlockedEl.volume = 1;
        }).catch(() => {
          unlockedEl.volume = 1;
        });
      } else {
        hasUnlockedHtmlAudio = true;
      }
    } catch {
      // ignore audio element unlock errors
    }
  }

  if ('speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const isIos =
        typeof navigator !== 'undefined' &&
        (/iPad|iPhone|iPod/i.test(navigator.userAgent) ||
          ((navigator as unknown as { platform?: string }).platform === 'MacIntel' &&
            (navigator.maxTouchPoints || 0) > 1));
      if (isIos && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        const utter = new SpeechSynthesisUtterance('');
        utter.volume = 0;
        utter.rate = 10;
        utter.lang = 'id-ID';
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // ignore mobile/tablet speech unlock errors
    }
  }
}

export function recoverBalqisSpeechAudio(): void {
  geminiTtsCooldownUntil = 0;
  cancelAllBrowserSpeech();
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    try {
      void sharedAudioCtx.close().catch(() => {});
    } catch {
      // ignore
    }
    sharedAudioCtx = null;
  }
  unlockBrowserSpeech();
}

export function speakWithBrowserSpeech(options: SpeakBrowserOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text, { singing: options.singing });
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  ensureAudioDeviceWatcher();
  ensureSpeechVoicesWarmed();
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
  let anySegmentStarted = false;
  let blockedReported = false;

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
    activeBrowserSpeechActive = false;
    activeBrowserSpeechPaused = false;
    activeBrowserSegmentText = '';
    activeBrowserTimeline = null;
    activeBrowserBoundaryTokenIdx = 0;
    activeBrowserHasBoundary = false;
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
    activeBrowserSpeechActive = false;
    activeBrowserSpeechPaused = false;
    activeBrowserSegmentText = '';
    activeBrowserTimeline = null;
    activeBrowserBoundaryTokenIdx = 0;
    activeBrowserHasBoundary = false;
    stopBacking?.();
    stopBacking = null;
    updateBalqisMediaSession(false);
    if (sessionId === activeSpeechSession && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    }
  };

  let hadPriorSpeech = false;
  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      hadPriorSpeech = true;
      window.speechSynthesis.cancel();
    }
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
      activeBrowserSpeechPaused = true;
      if (segment.pauseAfterMs > 0 && idx + 1 < segments.length) {
        pauseTimer = window.setTimeout(() => {
          pauseTimer = null;
          speakChunk(idx + 1);
        }, segment.pauseAfterMs);
      } else {
        speakChunk(idx + 1);
      }
    };

    const speakAttempt = (allowExplicitVoice: boolean) => {
      if (cancelled || sessionId !== activeSpeechSession || advanced) return;
      let chunkStarted = false;
      let startStallTimer: number | null = null;

      const clearStartStall = () => {
        if (startStallTimer !== null) {
          window.clearTimeout(startStallTimer);
          startStallTimer = null;
        }
      };

      const finishSegment = () => {
        clearStartStall();
        advance();
      };

      try {
        const utter = new SpeechSynthesisUtterance(segment.text);
        utter.lang = options.lang || 'id-ID';
        utter.rate = segment.rate;
        utter.pitch = segment.pitch;
        utter.volume = 1;
        if (allowExplicitVoice) {
          const voice = pickIndonesianSpeechVoice();
          if (voice) utter.voice = voice;
        }

        utter.onstart = () => {
          chunkStarted = true;
          clearStartStall();
          const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          activeBrowserSpeechActive = true;
          activeBrowserSpeechPaused = false;
          activeBrowserSegmentText = segment.text;
          activeBrowserTimeline = buildSpeechVisemeTimeline(segment.text);
          activeBrowserSegmentRate = segment.rate;
          activeBrowserSegmentStartMs = nowMs;
          activeBrowserBoundaryMs = nowMs;
          activeBrowserBoundaryTokenIdx = 0;
          activeBrowserHasBoundary = false;

          if (!anySegmentStarted) {
            anySegmentStarted = true;
            updateBalqisMediaSession(
              true,
              () => {
                cancel();
                options.onEnd?.();
              },
              { text: clean, mood }
            );
            options.onStart?.();
          }
        };
        utter.onboundary = (evt) => {
          if (cancelled || sessionId !== activeSpeechSession) return;
          activeBrowserBoundaryMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (typeof evt.charIndex === 'number' && activeBrowserTimeline) {
            activeBrowserHasBoundary = true;
            activeBrowserBoundaryTokenIdx = findTokenIndexForChar(activeBrowserTimeline, evt.charIndex);
          }
        };
        utter.onend = finishSegment;
        utter.onerror = (evt) => {
          clearStartStall();
          const errCode = (evt as { error?: string })?.error;
          if (!chunkStarted && allowExplicitVoice && errCode !== 'canceled') {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            window.setTimeout(() => speakAttempt(false), 95);
            return;
          }
          if (
            !anySegmentStarted &&
            !blockedReported &&
            (errCode === 'not-allowed' || errCode === 'interrupted')
          ) {
            blockedReported = true;
            options.onPlaybackBlocked?.();
          }
          finishSegment();
        };

        startStallTimer = window.setTimeout(() => {
          if (chunkStarted || cancelled || sessionId !== activeSpeechSession || advanced) return;
          if (allowExplicitVoice) {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            window.setTimeout(() => speakAttempt(false), 95);
          } else {
            if (!anySegmentStarted && !blockedReported) {
              blockedReported = true;
              options.onPlaybackBlocked?.();
            }
            finishSegment();
          }
        }, 1600);

        if (watchdogTimer === null) {
          const estimatedMs = Math.min(20000, Math.max(4200, segment.text.length * 110 + 2200));
          watchdogTimer = window.setTimeout(finishSegment, estimatedMs);
        }

        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utter);
      } catch {
        clearStartStall();
        advance();
      }
    };

    speakAttempt(true);
  };

  // Bluetooth headsets need slightly more settling time (A2DP warm-up); also give Chromium 95ms after .cancel()
  const recentlyMicActive = Date.now() - lastMicReleaseTimestamp < 1600;
  const startDelayMs = Math.max(
    hadPriorSpeech ? 95 : 0,
    cachedAudioRoute.isBluetooth
      ? recentlyMicActive
        ? 230
        : 165
      : recentlyMicActive
        ? 110
        : 35
  );

  startTimer = window.setTimeout(() => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    void primeBluetoothAudioBeforeSpeech(startDelayMs > 100 ? 120 : 0).then(() => {
      if (cancelled || sessionId !== activeSpeechSession) return;
      if (isSinging) {
        stopBacking = startSingingAccompaniment();
      }
      chromeKeepAliveTimer = window.setInterval(() => {
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      }, 4500);
      speakChunk(0);
    });
  }, Math.min(130, startDelayMs));

  return { cancel, supported: true };
}

export interface SpeakGeminiOptions extends SpeakBrowserOptions {
  voiceName?: string;
  style?: string;
  preferGemini?: boolean;
  singing?: boolean;
  mood?: BalqisSpeechMood;
  fast?: boolean;
  persona?: 'buna' | 'balqis';
  onPlaybackBlocked?: () => void;
}

async function fetchOrReuseTtsDataUri(params: {
  cacheKey: string;
  text: string;
  voiceName: string;
  isSinging: boolean;
  mood: BalqisSpeechMood;
  style: string;
  fast?: boolean;
  persona?: 'buna' | 'balqis';
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<{ dataUri: string | null; cooldownMs?: number }> {
  const cached = TTS_AUDIO_CACHE.get(params.cacheKey);
  if (cached) return { dataUri: cached };

  const existingPromise = INFLIGHT_TTS_FETCHES.get(params.cacheKey);
  if (existingPromise) {
    const uri = await existingPromise;
    return { dataUri: uri };
  }

  let cooldownMs: number | undefined;
  const workPromise = (async (): Promise<string | null> => {
    const ctrl = new AbortController();
    const timerId = window.setTimeout(() => ctrl.abort(), params.timeoutMs);
    const onExternalAbort = () => ctrl.abort();
    params.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          text: params.text,
          voiceName: params.voiceName,
          singing: params.isSinging,
          mood: params.mood,
          style: params.style,
          fast: Boolean(params.fast),
          persona: params.persona,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        code?: string;
      };
      if (res.status === 503 && data.code === 'AI_SERVER_UNCONFIGURED') {
        cooldownMs = 45_000;
        geminiTtsCooldownUntil = Date.now() + 45_000;
        return null;
      }
      if (res.status === 429) {
        cooldownMs = 15_000;
        geminiTtsCooldownUntil = Date.now() + 15_000;
        return null;
      }
      if (!res.ok || !data.audioBase64) {
        return null;
      }
      geminiTtsCooldownUntil = 0;
      const dataUri = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      if (TTS_AUDIO_CACHE.size >= 40) {
        const firstKey = TTS_AUDIO_CACHE.keys().next().value;
        if (firstKey) TTS_AUDIO_CACHE.delete(firstKey);
      }
      TTS_AUDIO_CACHE.set(params.cacheKey, dataUri);
      return dataUri;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timerId);
      params.signal?.removeEventListener('abort', onExternalAbort);
      INFLIGHT_TTS_FETCHES.delete(params.cacheKey);
    }
  })();

  INFLIGHT_TTS_FETCHES.set(params.cacheKey, workPromise);
  const dataUri = await workPromise;
  return { dataUri, cooldownMs };
}

export function prefetchBalqisTts(options: {
  text: string;
  voiceName?: string;
  singing?: boolean;
  fast?: boolean;
  persona?: 'buna' | 'balqis';
}): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (Date.now() < geminiTtsCooldownUntil) return;
  const clean = cleanSpeechText(options.text);
  if (!clean) return;
  const mood = detectBalqisSpeechMood(options.text, { singing: options.singing });
  const isSinging = mood === 'singing' || Boolean(options.singing || isSingingReply(options.text));
  const persona: 'buna' | 'balqis' = options.persona === 'balqis' ? 'balqis' : 'buna';
  const voiceName = options.voiceName || (persona === 'balqis' ? 'Kore' : 'Zephyr');
  const ttsSnippet = clean.slice(0, 820);
  const cacheKey = `${persona}:${voiceName}:${mood}:v5:${ttsSnippet}`;
  if (TTS_AUDIO_CACHE.has(cacheKey) || INFLIGHT_TTS_FETCHES.has(cacheKey)) return;

  void fetchOrReuseTtsDataUri({
    cacheKey,
    text: ttsSnippet,
    voiceName,
    isSinging,
    mood,
    style: getTtsStyleForMood(mood),
    fast: options.fast,
    persona,
    timeoutMs: isSinging ? 8500 : options.fast ? 4200 : 6500,
  });
}

export function speakWithGeminiOrBrowser(options: SpeakGeminiOptions): SpeakBrowserHandle {
  const clean = cleanSpeechText(options.text, { singing: options.singing });
  if (!clean) {
    options.onEnd?.();
    return { cancel: () => {}, supported: false };
  }

  ensureAudioDeviceWatcher();
  ensureSpeechVoicesWarmed();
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
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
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
      onPlaybackBlocked: options.onPlaybackBlocked,
      onEnd: () => {
        fallbackHandle = null;
        if (!cancelled) {
          cancelled = true;
          options.onEnd?.();
        }
      },
    });
  };

  const persona: 'buna' | 'balqis' = options.persona === 'balqis' ? 'balqis' : 'buna';
  const voiceName = options.voiceName || (persona === 'balqis' ? 'Kore' : 'Zephyr');
  const ttsSnippet = clean.slice(0, 820);
  const cacheKey = `${persona}:${voiceName}:${mood}:v5:${ttsSnippet}`;

  const playViaHtmlAudio = async (dataUri: string): Promise<boolean> => {
    if (cancelled || sessionId !== activeSpeechSession) return false;
    const audio = getOrCreateUnlockedAudioEl() || new Audio();
    audio.onplay = null;
    audio.onended = null;
    audio.onerror = null;
    audio.onloadedmetadata = null;
    audio.pause();
    audio.preload = 'auto';
    audio.volume = 1;
    audio.src = dataUri;
    if (cachedAudioRoute.preferredSinkId) {
      await applyAudioSinkIfSupported(audio);
      if (cancelled || sessionId !== activeSpeechSession) return false;
    }

    activeGeminiAudio = audio;
    activeHtmlEnvelope = extractWavAmplitudeEnvelope(dataUri);
    activeHtmlTimeline = buildSpeechVisemeTimeline(ttsSnippet);
    let ended = false;
    let startFired = false;
    let safetyTimer: number | null = null;
    const emitStartOnce = () => {
      if (startFired || ended || cancelled || sessionId !== activeSpeechSession) return;
      startFired = true;
      updateBalqisMediaSession(
        true,
        () => {
          clearSafety();
          cancel();
          options.onEnd?.();
        },
        { text: clean, mood }
      );
      options.onStart?.();
    };
    const clearSafety = () => {
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
    };
    const done = () => {
      clearSafety();
      if (ended) return;
      ended = true;
      activeHtmlEnvelope = null;
      activeHtmlTimeline = null;
      if (activeGeminiAudio === audio) {
        activeGeminiAudio = null;
      }
      updateBalqisMediaSession(false);
      if (!cancelled && sessionId === activeSpeechSession) {
        cancelled = true;
        options.onEnd?.();
      }
    };

    audio.onloadedmetadata = () => {
      if (ended || cancelled || sessionId !== activeSpeechSession) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        clearSafety();
        safetyTimer = window.setTimeout(done, Math.ceil(audio.duration * 1000) + 1500);
      }
    };
    audio.onplay = emitStartOnce;
    audio.onended = done;
    audio.onerror = () => {
      clearSafety();
      if (ended || cancelled || sessionId !== activeSpeechSession) return;
      activeHtmlEnvelope = null;
      activeHtmlTimeline = null;
      if (activeGeminiAudio === audio) {
        activeGeminiAudio = null;
      }
      updateBalqisMediaSession(false);
      // If playback already started and failed mid-stream, fall back immediately;
      // otherwise let executePlay() try WebAudio first before falling back to browser TTS.
      if (startFired) {
        triggerFallback();
      }
    };

    try {
      await audio.play();
      if (audio.paused) {
        clearSafety();
        activeHtmlEnvelope = null;
        activeHtmlTimeline = null;
        if (activeGeminiAudio === audio) {
          activeGeminiAudio = null;
        }
        return false;
      }
      if (safetyTimer === null) {
        const estMs = Math.min(34000, Math.max(8000, clean.length * 105 + 3000));
        safetyTimer = window.setTimeout(done, estMs);
      }
      emitStartOnce();
      return true;
    } catch {
      clearSafety();
      activeHtmlEnvelope = null;
      activeHtmlTimeline = null;
      if (activeGeminiAudio === audio) {
        activeGeminiAudio = null;
      }
      return false;
    }
  };

  const playViaWebAudioCtx = async (dataUri: string): Promise<boolean> => {
    if (cancelled || sessionId !== activeSpeechSession) return false;
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 700)),
        ]);
      }
      if (ctx.state !== 'running') {
        return false;
      }
      const arrBuf = base64DataUriToArrayBuffer(dataUri);
      if (!arrBuf) return false;
      const decoded = await ctx.decodeAudioData(arrBuf);
      if (cancelled || sessionId !== activeSpeechSession) return false;

      const source = ctx.createBufferSource();
      source.buffer = decoded;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.45;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      activeAudioAnalyser = analyser;
      activeGeminiSource = source;
      activeWebAudioCtx = ctx;
      activeWebAudioDurationSec = decoded.duration || 0;
      activeWebAudioEnvelope = buildEnvelopeFromAudioBuffer(decoded);
      activeWebAudioTimeline = buildSpeechVisemeTimeline(ttsSnippet);

      let finished = false;
      let ctxWatchdog: number | null = null;
      const finishCtx = () => {
        if (ctxWatchdog !== null) {
          window.clearTimeout(ctxWatchdog);
          ctxWatchdog = null;
        }
        if (finished) return;
        finished = true;
        if (activeAudioAnalyser === analyser) {
          activeAudioAnalyser = null;
          activeWebAudioCtx = null;
          activeWebAudioStartAt = 0;
          activeWebAudioDurationSec = 0;
          activeWebAudioEnvelope = null;
          activeWebAudioTimeline = null;
        }
        if (activeGeminiSource === source) {
          activeGeminiSource = null;
        }
        updateBalqisMediaSession(false);
        if (!cancelled && sessionId === activeSpeechSession) {
          cancelled = true;
          options.onEnd?.();
        }
      };

      source.onended = finishCtx;
      ctxWatchdog = window.setTimeout(
        finishCtx,
        Math.max(2000, Math.ceil((decoded.duration || 8) * 1000) + 1200)
      );

      updateBalqisMediaSession(
        true,
        () => {
          if (ctxWatchdog !== null) {
            window.clearTimeout(ctxWatchdog);
            ctxWatchdog = null;
          }
          cancel();
          options.onEnd?.();
        },
        { text: clean, mood }
      );
      options.onStart?.();
      activeWebAudioStartAt = ctx.currentTime;
      source.start(0);
      return true;
    } catch {
      if (activeGeminiSource) {
        try {
          activeGeminiSource.stop();
        } catch {
          // ignore
        }
        activeGeminiSource = null;
      }
      return false;
    }
  };

  const playDataUri = (dataUri: string) => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    const executePlay = async () => {
      if (cancelled || sessionId !== activeSpeechSession) return;

      // Prefer unlocked HTMLAudioElement when already primed inside user gesture or external Bluetooth/sinkId route
      // because Chromium/Safari frequently suspend WebAudio AudioContext once SpeechRecognition acquires the mic
      const preferHtmlFirst =
        hasUnlockedHtmlAudio ||
        Boolean(cachedAudioRoute.preferredSinkId) ||
        cachedAudioRoute.isBluetooth;

      if (preferHtmlFirst) {
        if (await playViaHtmlAudio(dataUri)) return;
        if (await playViaWebAudioCtx(dataUri)) return;
      } else {
        if (await playViaWebAudioCtx(dataUri)) return;
        if (await playViaHtmlAudio(dataUri)) return;
      }
      triggerFallback();
    };

    const isBt = cachedAudioRoute.isBluetooth;
    const recentlyMicActive = Date.now() - lastMicReleaseTimestamp < 1600;
    if (!isBt && !recentlyMicActive) {
      void executePlay();
      return;
    }
    void primeBluetoothAudioBeforeSpeech().then(() => executePlay());
  };

  const cachedUri = TTS_AUDIO_CACHE.get(cacheKey);
  if (cachedUri) {
    playDataUri(cachedUri);
    return { cancel, supported: true };
  }

  void fetchOrReuseTtsDataUri({
    cacheKey,
    text: ttsSnippet,
    voiceName,
    isSinging,
    mood,
    style: options.style || getTtsStyleForMood(mood),
    fast: options.fast,
    persona,
    timeoutMs: isSinging ? 8500 : options.fast ? 3800 : 6500,
    signal: abortController.signal,
  }).then(({ dataUri }) => {
    if (cancelled || sessionId !== activeSpeechSession) return;
    if (!dataUri) {
      triggerFallback();
      return;
    }
    playDataUri(dataUri);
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

const TRAILING_CONTINUATION_REGEX =
  /(?:,|\.{3}|—|\b(?:dan|atau|yang|untuk|buat|ke|di|dari|sama|dengan|kalau|karena|jadi|terus|lalu|nah|eh|anu|tolong|coba|mau|ingin|cari|carikan|buka|putar|tambah|tambahkan|masukkan|masukin|sekitar|dekat|daerah|jalan|alamat))$/i;

/**
 * Computes how long Balqis waits silently before deciding the speaker has finished their turn.
 * Hospitality priority: wait patiently so users never feel rushed or interrupted mid-thought.
 */
export function getPatientTurnWaitMs(text: string): number {
  const clean = text.trim();
  if (!clean) return 720;
  if (/[?!]\s*$/.test(clean)) return 520;
  const words = clean.split(/\s+/).filter(Boolean);
  if (TRAILING_CONTINUATION_REGEX.test(clean)) {
    return 1450;
  }
  if (words.length <= 2) {
    return 880;
  }
  return 680;
}

export interface VadTurnCaptureOptions {
  preferredDeviceId?: string | null;
  silenceStopMs?: number;
  maxTurnMs?: number;
  onSpeechDetected?: () => void;
  onTranscript: (transcript: string) => void;
  onEmpty?: () => void;
  onError?: (reason: string, fatal: boolean) => void;
}

export interface VadTurnCaptureHandle {
  stop: () => void;
}

function blobArrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

/**
 * Universal cross-browser / cross-OS voice turn capture using WebAudio VAD + MediaRecorder + /api/ai/transcribe.
 * Enables hands-free Standby and Live Voice Call on Firefox, Brave, Linux, Safari WebViews, and USB/BT hardware
 * when native SpeechRecognition is unavailable or unstable.
 */
export function createVadVoiceTurnCapture(options: VadTurnCaptureOptions): VadTurnCaptureHandle {
  let stopped = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audioCtx: AudioContext | null = null;
  let pollTimer: number | null = null;
  let maxTimer: number | null = null;
  const chunks: Blob[] = [];

  const cleanupResources = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (audioCtx) {
      try {
        void audioCtx.close().catch(() => {});
      } catch {
        // ignore
      }
      audioCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      stream = null;
      notifyMicReleasedForBluetooth();
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      } catch {
        // ignore
      }
    }
    recorder = null;
    cleanupResources();
  };

  void (async () => {
    try {
      if (typeof MediaRecorder === 'undefined') {
        options.onError?.('Browser tidak mendukung perekam suara.', true);
        return;
      }

      const micStream = await acquireResilientMicrophoneStream(options.preferredDeviceId);
      if (stopped) {
        micStream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = micStream;

      const mimeType = pickSupportedRecorderMimeType();
      const rec = mimeType ? new MediaRecorder(micStream, { mimeType }) : new MediaRecorder(micStream);
      recorder = rec;
      const effectiveMime = rec.mimeType || mimeType || 'audio/webm';

      let speechStarted = false;
      let lastSpeechAt = 0;
      const startedAt = Date.now();
      const silenceMs = options.silenceStopMs ?? 780;
      const maxMs = options.maxTurnMs ?? 15000;

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      rec.onstop = async () => {
        cleanupResources();
        if (stopped) return;
        const blob = new Blob(chunks, { type: effectiveMime });
        if (!speechStarted || blob.size < 900) {
          options.onEmpty?.();
          return;
        }
        const txCtrl = new AbortController();
        const txTimer = window.setTimeout(() => txCtrl.abort(), 9000);
        try {
          const buf = await blob.arrayBuffer();
          if (stopped) return;
          const audioBase64 = blobArrayBufferToBase64(buf);
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: txCtrl.signal,
            body: JSON.stringify({ audioBase64, mimeType: effectiveMime }),
          });
          if (stopped) return;
          const data = (await res.json().catch(() => ({}))) as {
            transcript?: string;
            error?: string;
          };
          const transcript = (data.transcript || '').trim();
          if (res.ok && transcript) {
            options.onTranscript(transcript);
          } else if (res.status === 503) {
            options.onError?.('Layanan transkripsi suara server belum aktif.', true);
          } else {
            options.onEmpty?.();
          }
        } catch {
          if (!stopped) {
            options.onEmpty?.();
          }
        } finally {
          window.clearTimeout(txTimer);
        }
      };

      const vadCtx = createResilientAudioContext();
      if (vadCtx) {
        audioCtx = vadCtx;
        if (vadCtx.state === 'suspended') {
          void vadCtx.resume().catch(() => {});
        }
        const src = vadCtx.createMediaStreamSource(micStream);
        const analyser = vadCtx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        const pcmBuf = new Float32Array(analyser.fftSize);

        pollTimer = window.setInterval(() => {
          if (stopped || rec.state !== 'recording') return;
          analyser.getFloatTimeDomainData(pcmBuf);
          let sumSq = 0;
          for (let i = 0; i < pcmBuf.length; i++) {
            sumSq += pcmBuf[i] * pcmBuf[i];
          }
          const rms = Math.sqrt(sumSq / pcmBuf.length);
          const now = Date.now();
          if (rms >= 0.017) {
            if (!speechStarted) {
              speechStarted = true;
              options.onSpeechDetected?.();
            }
            lastSpeechAt = now;
          } else if (speechStarted && now - lastSpeechAt >= silenceMs) {
            try {
              rec.stop();
            } catch {
              cleanupResources();
            }
          } else if (!speechStarted && now - startedAt >= 6500) {
            // Cycle silently to avoid unbounded memory buffers when room is silent
            try {
              rec.stop();
            } catch {
              cleanupResources();
            }
          }
        }, 90);
      }

      maxTimer = window.setTimeout(() => {
        if (!stopped && rec.state === 'recording') {
          speechStarted = speechStarted || chunks.length > 0;
          try {
            rec.stop();
          } catch {
            cleanupResources();
          }
        }
      }, maxMs);

      rec.start(250);
    } catch (err) {
      cleanupResources();
      if (stopped) return;
      const errName = (err as { name?: string })?.name || '';
      const fatal = errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'NotFoundError';
      const msg =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Izin mikrofon diblokir browser. Aktifkan izin mikrofon di pengaturan browser lalu coba lagi.'
          : errName === 'NotFoundError'
            ? 'Mikrofon tidak ditemukan di perangkat ini.'
            : 'Gagal memulai pendengar mikrofon perangkat.';
      options.onError?.(msg, fatal);
    }
  })();

  return { stop };
}
