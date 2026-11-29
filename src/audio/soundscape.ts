import { LayerSlot, TendAction } from '../types/world';

const SOUND_MUTED_KEY = 'atoll_sound_muted_v1';

// Soft C-major / F-lydian inspired pentatonic palette (warm acoustic bell/marimba range)
const PENTATONIC_HZ = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
];

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let cachedMuted: boolean | null = null;

function readInitialMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      cachedMuted = window.localStorage.getItem(SOUND_MUTED_KEY) === '1';
      return cachedMuted;
    }
  } catch {
    // Ignore storage restriction errors
  }
  cachedMuted = false;
  return false;
}

export function isSoundMuted(): boolean {
  return readInitialMuted();
}

export function setSoundMuted(muted: boolean): boolean {
  cachedMuted = muted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SOUND_MUTED_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage restriction errors
  }
  if (masterGain && audioCtx) {
    try {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.24, audioCtx.currentTime, 0.03);
    } catch {
      // Ignore audio state errors
    }
  }
  return muted;
}

export function toggleSoundMuted(): boolean {
  return setSoundMuted(!isSoundMuted());
}

function getReadyAudio(): { ctx: AudioContext; out: GainNode } | null {
  if (isSoundMuted()) return null;
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
    if (!masterGain) return null;
    return { ctx: audioCtx, out: masterGain };
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  options: {
    type?: OscillatorType;
    overtoneType?: OscillatorType;
    overtoneRatio?: number;
    overtoneLevel?: number;
    delay?: number;
    attack?: number;
    decay?: number;
    peak?: number;
    glideTo?: number;
  } = {},
): void {
  const ready = getReadyAudio();
  if (!ready) return;

  const { ctx, out } = ready;
  const {
    type = 'sine',
    overtoneType = 'triangle',
    overtoneRatio = 2.0,
    overtoneLevel = 0.16,
    delay = 0,
    attack = 0.014,
    decay = 0.55,
    peak = 0.11,
    glideTo,
  } = options;

  try {
    const t0 = ctx.currentTime + delay;
    const tStop = t0 + attack + decay + 0.04;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.min(0.16, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, glideTo), t0 + attack + decay * 0.45);
    }
    osc.connect(gain);

    let overtone: OscillatorNode | null = null;
    let overtoneGain: GainNode | null = null;
    if (overtoneLevel > 0.01) {
      overtone = ctx.createOscillator();
      overtone.type = overtoneType;
      overtone.frequency.setValueAtTime(freq * overtoneRatio, t0);
      overtoneGain = ctx.createGain();
      overtoneGain.gain.value = overtoneLevel;
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
    }

    gain.connect(out);
    osc.start(t0);
    osc.stop(tStop);
    if (overtone) {
      overtone.start(t0);
      overtone.stop(tStop);
    }

    osc.onended = () => {
      try {
        osc.disconnect();
        overtone?.disconnect();
        overtoneGain?.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown race
      }
    };
  } catch {
    // Audio playback should never throw into UI handlers
  }
}

export function playTendSound(action: TendAction): void {
  if (action === 'moisture') {
    // Gentle raindrop shimmer with subtle upward pitch bend
    playTone(587.33, {
      type: 'sine',
      overtoneLevel: 0.1,
      attack: 0.008,
      decay: 0.34,
      peak: 0.09,
      glideTo: 783.99,
    });
    playTone(880.0, {
      type: 'sine',
      overtoneLevel: 0,
      delay: 0.085,
      attack: 0.01,
      decay: 0.42,
      peak: 0.06,
    });
  } else if (action === 'shelter') {
    // Warm wooden fifth chord
    playTone(261.63, { type: 'triangle', overtoneLevel: 0.08, attack: 0.01, decay: 0.4, peak: 0.085 });
    playTone(392.0, {
      type: 'sine',
      overtoneLevel: 0.06,
      delay: 0.04,
      attack: 0.014,
      decay: 0.48,
      peak: 0.075,
    });
  } else if (action === 'soil') {
    // Grounded warm earthy interval
    playTone(293.66, { type: 'triangle', overtoneLevel: 0.06, attack: 0.015, decay: 0.42, peak: 0.085 });
    playTone(440.0, {
      type: 'sine',
      overtoneLevel: 0.08,
      delay: 0.055,
      attack: 0.016,
      decay: 0.48,
      peak: 0.07,
    });
  } else {
    // Luminous nurture bell duet
    playTone(523.25, { type: 'sine', overtoneLevel: 0.14, attack: 0.012, decay: 0.55, peak: 0.095 });
    playTone(659.25, {
      type: 'sine',
      overtoneLevel: 0.12,
      delay: 0.065,
      attack: 0.012,
      decay: 0.62,
      peak: 0.085,
    });
  }
}

export function playRechargeTapSound(): void {
  playTone(220, {
    type: 'sine',
    overtoneLevel: 0,
    attack: 0.008,
    decay: 0.16,
    peak: 0.045,
    glideTo: 185,
  });
}

export function playEmergeChime(slot: LayerSlot, isBiome = false): void {
  const baseIdx = Math.min(PENTATONIC_HZ.length - 4, Math.max(0, slot - 1));
  if (isBiome) {
    playTone(196.0, { type: 'triangle', overtoneLevel: 0.08, attack: 0.03, decay: 0.85, peak: 0.08 });
  }
  playTone(PENTATONIC_HZ[baseIdx], { attack: 0.014, decay: 0.65, peak: 0.095 });
  playTone(PENTATONIC_HZ[baseIdx + 1], { delay: 0.085, attack: 0.014, decay: 0.7, peak: 0.085 });
  playTone(PENTATONIC_HZ[baseIdx + 3], { delay: 0.17, attack: 0.014, decay: 0.9, peak: 0.09 });
}

export function playMilestoneChime(): void {
  const notes = [587.33, 659.25, 880.0, 1046.5];
  notes.forEach((hz, idx) => {
    playTone(hz, {
      type: 'sine',
      overtoneType: 'triangle',
      overtoneRatio: 2.005,
      overtoneLevel: 0.18,
      delay: idx * 0.085,
      attack: 0.014,
      decay: 0.85 + idx * 0.12,
      peak: 0.09,
    });
  });
}

export function playBuildPlotSound(kind: 'add' | 'remove' | 'limit'): void {
  if (kind === 'add') {
    playTone(329.63, { type: 'triangle', overtoneLevel: 0.1, attack: 0.008, decay: 0.28, peak: 0.085 });
    playTone(523.25, { delay: 0.06, attack: 0.01, decay: 0.36, peak: 0.08 });
  } else if (kind === 'remove') {
    playTone(440.0, { type: 'sine', overtoneLevel: 0.05, attack: 0.008, decay: 0.24, peak: 0.07 });
    playTone(329.63, { delay: 0.055, attack: 0.008, decay: 0.26, peak: 0.06 });
  } else {
    playTone(220.0, { type: 'triangle', overtoneLevel: 0, attack: 0.008, decay: 0.14, peak: 0.06 });
    playTone(196.0, { type: 'triangle', overtoneLevel: 0, delay: 0.09, attack: 0.008, decay: 0.16, peak: 0.055 });
  }
}

export function playObservatoryToggleSound(enabled: boolean): void {
  if (enabled) {
    [523.25, 783.99, 1046.5].forEach((hz, i) => {
      playTone(hz, {
        type: 'sine',
        overtoneLevel: 0.2,
        overtoneRatio: 2.0,
        delay: i * 0.075,
        attack: 0.018,
        decay: 0.95,
        peak: 0.085,
      });
    });
  } else {
    [783.99, 587.33, 392.0].forEach((hz, i) => {
      playTone(hz, {
        type: 'sine',
        overtoneLevel: 0.08,
        delay: i * 0.07,
        attack: 0.014,
        decay: 0.55,
        peak: 0.07,
      });
    });
  }
}

export function playUiSteerSound(): void {
  playTone(659.25, {
    type: 'sine',
    overtoneLevel: 0.08,
    attack: 0.008,
    decay: 0.24,
    peak: 0.06,
  });
}
