let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const gameAudio = {
  select(muted: boolean) {
    if (muted) return;
    playTone(540, 0.06, 'triangle', 0.06);
  },
  match(muted: boolean, combo = 1) {
    if (muted) return;
    const base = 523.25 * Math.min(1.5, 1 + (combo - 1) * 0.08);
    playTone(base, 0.09, 'sine', 0.09, 0);
    playTone(base * 1.25, 0.13, 'sine', 0.09, 0.06);
  },
  mismatch(muted: boolean) {
    if (muted) return;
    playTone(210, 0.11, 'triangle', 0.06, 0);
    playTone(170, 0.12, 'triangle', 0.05, 0.06);
  },
  move(muted: boolean) {
    if (muted) return;
    playTone(320, 0.035, 'sine', 0.035);
  },
  rotate(muted: boolean) {
    if (muted) return;
    playTone(460, 0.055, 'triangle', 0.055);
  },
  drop(muted: boolean) {
    if (muted) return;
    playTone(190, 0.09, 'triangle', 0.08);
  },
  lineClear(muted: boolean, lines = 1) {
    if (muted) return;
    const notes = lines >= 4 ? [523, 659, 784, 1046] : [523, 659, 784].slice(0, lines + 1);
    notes.forEach((f, idx) => playTone(f, 0.12, 'triangle', 0.08, idx * 0.055));
  },
  win(muted: boolean) {
    if (muted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
      playTone(f, 0.18, 'sine', 0.09, idx * 0.09)
    );
  },
  gameOver(muted: boolean) {
    if (muted) return;
    [392, 349.23, 311.13, 261.63].forEach((f, idx) =>
      playTone(f, 0.18, 'sawtooth', 0.05, idx * 0.1)
    );
  },
  jump(muted: boolean) {
    if (muted) return;
    playTone(340, 0.07, 'square', 0.045, 0);
    playTone(540, 0.09, 'square', 0.04, 0.045);
  },
  coin(muted: boolean) {
    if (muted) return;
    playTone(987.77, 0.07, 'sine', 0.08, 0);
    playTone(1318.51, 0.14, 'sine', 0.08, 0.065);
  },
  stomp(muted: boolean) {
    if (muted) return;
    playTone(260, 0.06, 'triangle', 0.09, 0);
    playTone(420, 0.09, 'triangle', 0.07, 0.04);
  },
  flip(muted: boolean) {
    if (muted) return;
    playTone(480, 0.055, 'sine', 0.065, 0);
  },
  bubble(muted: boolean) {
    if (muted) return;
    playTone(620, 0.06, 'sine', 0.06, 0);
    playTone(760, 0.08, 'sine', 0.05, 0.04);
  },
};
