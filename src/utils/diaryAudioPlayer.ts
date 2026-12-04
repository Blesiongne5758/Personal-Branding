import { isSafeMediaUrl } from '../data/initialData';
import { DiaryMusicTrackId } from '../types/atelier';

export interface DiaryAudioState {
  playing: boolean;
  trackId: DiaryMusicTrackId;
  volume: number;
}

type Listener = (state: DiaryAudioState) => void;

interface SynthPreset {
  stepMs: number;
  wave: OscillatorType;
  subWave: OscillatorType;
  cutoffHz: number;
  chords: number[][];
  melody: number[];
}

const SYNTH_PRESETS: Record<Exclude<DiaryMusicTrackId, 'none' | 'custom'>, SynthPreset> = {
  'morning-atelier': {
    stepMs: 900,
    wave: 'triangle',
    subWave: 'sine',
    cutoffHz: 1100,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    melody: [523.25, 659.25, 587.33, 493.88, 523.25, 440.0, 392.0, 440.0],
  },
  'paris-rain-lofi': {
    stepMs: 1050,
    wave: 'sine',
    subWave: 'triangle',
    cutoffHz: 820,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    melody: [440.0, 523.25, 493.88, 392.0, 349.23, 392.0, 329.63, 293.66],
  },
  'sakura-breeze': {
    stepMs: 780,
    wave: 'sine',
    subWave: 'sine',
    cutoffHz: 1450,
    chords: [
      [261.63, 293.66, 392.0, 440.0], // C pentatonic open
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 261.63, 293.66, 392.0],
    ],
    melody: [659.25, 783.99, 659.25, 523.25, 587.33, 659.25, 523.25, 440.0],
  },
  'sunset-terrace': {
    stepMs: 1120,
    wave: 'triangle',
    subWave: 'sine',
    cutoffHz: 900,
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7sus
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    melody: [440.0, 392.0, 329.63, 392.0, 523.25, 493.88, 392.0, 329.63],
  },
  'midnight-velvet': {
    stepMs: 1200,
    wave: 'sine',
    subWave: 'sine',
    cutoffHz: 700,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am9
      [196.0, 246.94, 293.66, 349.23], // G13
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    melody: [392.0, 440.0, 349.23, 329.63, 293.66, 329.63, 261.63, 246.94],
  },
  'happy-stroll': {
    stepMs: 650,
    wave: 'triangle',
    subWave: 'triangle',
    cutoffHz: 1650,
    chords: [
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
    ],
    melody: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25],
  },
};

class DiaryAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private timerId: number | null = null;
  private stepIndex = 0;
  private state: DiaryAudioState = {
    playing: false,
    trackId: 'morning-atelier',
    volume: 0.45,
  };
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): DiaryAudioState {
    return { ...this.state };
  }

  private emit() {
    const snap = { ...this.state };
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.volume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped * 0.28, this.ctx.currentTime, 0.05);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = clamped;
    }
    this.emit();
  }

  stop() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.htmlAudio) {
      try {
        this.htmlAudio.pause();
        this.htmlAudio.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      this.htmlAudio = null;
    }
    if (this.state.playing) {
      this.state.playing = false;
      this.emit();
    }
  }

  async play(trackId: DiaryMusicTrackId, customUrl?: string) {
    if (trackId === 'none') {
      this.stop();
      this.state.trackId = 'none';
      this.emit();
      return;
    }

    this.stop();
    this.state.trackId = trackId;

    if (trackId === 'custom' && customUrl && isSafeMediaUrl(customUrl)) {
      try {
        const audio = new Audio(customUrl);
        audio.loop = true;
        audio.volume = this.state.volume;
        this.htmlAudio = audio;
        await audio.play();
        this.state.playing = true;
        this.emit();
        return;
      } catch {
        // Fallback to ambient synth if external audio cannot autoplay/load
      }
    }

    const presetKey: Exclude<DiaryMusicTrackId, 'none' | 'custom'> =
      trackId === 'custom' ? 'morning-atelier' : trackId;
    const preset = SYNTH_PRESETS[presetKey] || SYNTH_PRESETS['morning-atelier'];

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (!this.masterGain) {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.state.volume * 0.28;
        this.masterGain.connect(this.ctx.destination);
      } else {
        this.masterGain.gain.setTargetAtTime(
          this.state.volume * 0.28,
          this.ctx.currentTime,
          0.05
        );
      }

      this.stepIndex = 0;
      const playStep = () => {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const chordIdx = Math.floor(this.stepIndex / 2) % preset.chords.length;
        const melodyFreq = preset.melody[this.stepIndex % preset.melody.length];

        if (this.stepIndex % 2 === 0) {
          const chord = preset.chords[chordIdx];
          for (const freq of chord) {
            this.triggerVoice(freq, preset.wave, preset.cutoffHz, preset.stepMs * 1.9, 0.22, now);
          }
        }

        if (melodyFreq) {
          this.triggerVoice(
            melodyFreq,
            preset.subWave,
            preset.cutoffHz * 1.25,
            preset.stepMs * 0.95,
            0.3,
            now
          );
        }

        this.stepIndex += 1;
      };

      playStep();
      this.timerId = window.setInterval(playStep, preset.stepMs);
      this.state.playing = true;
      this.emit();
    } catch {
      this.state.playing = false;
      this.emit();
    }
  }

  private triggerVoice(
    freq: number,
    type: OscillatorType,
    cutoffHz: number,
    durationMs: number,
    peakGain: number,
    startTime: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const durSec = Math.max(0.25, durationMs / 1000);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + durSec + 0.04);
  }
}

export const diaryAudioEngine = new DiaryAudioEngine();
